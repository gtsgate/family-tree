// Kinship: "what is B to A?" — finds the relationship between two people and names it in Arabic and English.
// Pure ES module — runs unchanged in modern browsers and Node ≥ 20 (no DOM, no fetch, no node: imports).
// See docs/SPEC.md §4 (kinship.js).
//
//   findRelationship(graph, aId, bId) → Relationship (plain data, see below)
//   relationLabel(rel, graph, lang, {you = true, name, showDivorce = false}) → "عمّك" / "your paternal uncle"
//   relationship(graph, aId, bId, lang, opts)  convenience: both in one call
//   relationLabelWithMilk(rel, graph, lang, opts)  the label plus «، وأخوك من الرضاع» when rel.alsoMilk is set
//   pathSteps(rel, graph, lang)                the path person by person, for the "how are we related?" view
//
// Relationship = {
//   type:  "self" | "blood" | "spouse" | "affinal" | "milk" | "tie" | "none",
//   a, b:  the two person ids ("what is b to a"),
//   up, down: generations from a up to the common ancestor and from it down to b (blood; for affinal: of the first
//          blood segment; 0/0 for self/spouse/tie; null for none),
//   path:  person ids from a to b (inclusive),
//   steps: [{from, to, kind: "parent"|"child"|"spouse"|"tie", tieType?}] one per edge of `path` (tieType on tie
//          steps: "milk-child-of" | "foster-child-of"),
//   lca:   the common ancestor (blood) — for full siblings the father (or the first parent),
//   half:  true = the two lines meet in ONE shared parent (half-siblings at the top), false = full, null = unknown
//          (single-parent / parentless family records) or not applicable,
//   via:   "father" | "mother" | null — the shared parent of the two lines when they are not known to be full,
//   side:  "paternal" | "maternal" | null — a's parent on the path (up ≥ 2), or the shared parent of half-siblings,
//   segments: [Segment] from a to b — blood segments, spouse links and tie links (the label is composed from them),
//   union?:     the union of a spouse relationship (type spouse) or of the first marriage link (affinal),
//   spouseVia?: affinal only — "a": b is a blood relative of a's spouse ("your wife's brother");
//               "b": b is the spouse of a's blood relative ("your brother's wife"); "both": anything longer,
//   tie?:       type tie only (kafala) — {type: "foster-child-of", direction: "to"|"from"}
//   milk?:      type milk only — {nursling, parent}: the first milk link of the path (nursling milk-child-of parent)
//   alsoMilk?:  blood / affinal only — the milk Relationship between the same two people when there is one within
//               MILK_MAX_STEPS ("your cousin, and your milk brother": the reason families record rada'a)
// }
// Segment = {kind:"blood", from, to, up, down, lca, half, via, side, path, milk?}   (milk: a path through a milk link)
//         | {kind:"spouse", from, to, union, status}
//         | {kind:"tie", from, to, type, direction, path}
//
// Choosing between several connections ("shortest path"): every edge counts one step; a blood relationship is
// preferred unless an in-law path is more than two steps shorter (so a first cousin who married your brother is
// still "your first cousin", but a fifth cousin who married your brother is "your brother's wife"). Among blood paths
// of equal length (cousin marriages, double cousins) the one with the nearest common ancestor wins, then the one
// through a's father, then a male common ancestor.
//
// Milk kinship (rada'a, يحرم من الرضاع ما يحرم من النسب): the "milk view" of the graph adds every milk parent (the woman
// who nursed, and her husband when he is recorded as milk father — a second milk-child-of tie) as a parent, so
// the blood search names the milk family exactly like the blood one: «جدّتك / خالك / عمّتك / ابن أخيك من الرضاع». It spreads
// to the milk family and to the nursling's descendants only — never to the nursling's own parents or siblings
// (they are not below the milk link). A milk path must contain at least one milk link and stay within
// MILK_MAX_STEPS (up + down ≤ 3: no milk cousins or in-laws); it costs up + down + 1 and ranks right after blood
// at equal cost (a co-wife who nursed you is «أمك من الرضاع», not «زوجة أبيك»). Milk labels carry no لأب / لأم or
// paternal / maternal qualifier; the milk parent is أب / أم, never the birth words والد / والدة («جدّ أمك من الرضاع»).
// Foster ties (kafala) never spread: direct only, two extra steps, and at equal cost they still beat an in-law path
// (a kafil who is your sister's husband is «كافلك»). Order at equal cost: blood, milk, foster, in-law.

import { displayName } from './names.js';

// =========================================================================================================
// Small helpers

const langOf = (lang) => (lang === 'en' ? 'en' : 'ar');
const genderOf = (p) => (p && (p.gender === 'm' || p.gender === 'f') ? p.gender : '');

/** A visible person by id (following merges when the graph supports it). */
function personOf(graph, id) {
  if (!graph || id == null) return null;
  return graph.person?.(id) || graph.resolve?.(id) || null;
}

/** Distinct visible partner ids of a union. */
function partnerIds(graph, u) {
  const out = [];
  for (const pid of Array.isArray(u?.partners) ? u.partners : []) {
    if (!out.includes(pid) && personOf(graph, pid)) out.push(pid);
  }
  return out;
}

/** Child ids of x through every union where x is a partner (blood line). */
function childIdsOf(graph, x) {
  const out = [];
  for (const u of graph.unionsOf?.(x) || []) {
    for (const c of graph.childrenOfUnion?.(u.id) || []) out.push(c.id);
  }
  return out;
}

// =========================================================================================================
// Blood relationships

/**
 * Ancestors of `id` (including itself at depth 0) by breadth-first search over parents.
 * Map id → {depth, child} where `child` is the next person toward `id`. Insertion order = by depth, and within a
 * depth the father's side first (graph.parents lists the father first), which gives the paternal preference.
 */
function ancestorTree(graph, id) {
  const out = new Map([[id, { depth: 0, child: null }]]);
  let frontier = [id];
  while (frontier.length) {
    const next = [];
    for (const x of frontier) {
      const depth = out.get(x).depth + 1;
      for (const p of graph.parents?.(x) || []) {
        if (out.has(p.id)) continue;
        out.set(p.id, { depth, child: x });
        next.push(p.id);
      }
    }
    frontier = next;
  }
  return out;
}

/** Is the pair of children (on the two lines below the common ancestor) full, half or unknown siblings? */
function siblingKind(graph, x, y, lcaId) {
  const ux = graph.birthUnion?.(x);
  const uy = graph.birthUnion?.(y);
  if (!ux || !uy) return { half: null, via: null };
  const lca = personOf(graph, lcaId);
  const via = genderOf(lca) === 'm' ? 'father' : genderOf(lca) === 'f' ? 'mother' : null;
  if (ux === uy || ux.id === uy.id) {
    // Same family record: full siblings when it names both parents, else unknown.
    return partnerIds(graph, ux).length === 2 ? { half: false, via: null } : { half: null, via };
  }
  // Different family records sharing the common ancestor: clearly half when both name two parents.
  const clear = partnerIds(graph, ux).length === 2 && partnerIds(graph, uy).length === 2;
  return { half: clear ? true : null, via };
}

/**
 * Blood relationship "what is y to x": the common ancestor minimizing up + down (then smallest up, then x's
 * father's side, then a male ancestor). Returns a blood Segment or null.
 */
function bloodSegment(graph, x, y) {
  if (x === y) return { kind: 'blood', from: x, to: y, up: 0, down: 0, lca: x, half: null, via: null, side: null, path: [x] };
  const ax = ancestorTree(graph, x);
  const ay = ancestorTree(graph, y);
  let best = null;
  for (const [c, ix] of ax) {
    const iy = ay.get(c);
    if (!iy) continue;
    const total = ix.depth + iy.depth;
    if (!best || total < best.total) best = { c, up: ix.depth, down: iy.depth, total };
  }
  if (!best) return null;
  // x … c (follow child pointers of ax from c back to x), then c … y (child pointers of ay).
  const upPath = [];
  for (let cur = best.c; cur != null; cur = ax.get(cur).child) upPath.push(cur);
  upPath.reverse();
  const downPath = [];
  for (let cur = ay.get(best.c).child; cur != null; cur = ay.get(cur).child) downPath.push(cur);
  const path = [...upPath, ...downPath];
  const { up, down } = best;
  let half = null;
  let via = null;
  if (up >= 1 && down >= 1) ({ half, via } = siblingKind(graph, path[up - 1], path[up + 1], best.c));
  let side = null;
  if (up >= 2) {
    const g = genderOf(personOf(graph, path[1]));
    side = g === 'm' ? 'paternal' : g === 'f' ? 'maternal' : null;
  } else if (up === 1 && half !== false && via) {
    side = via === 'father' ? 'paternal' : 'maternal';
  }
  return { kind: 'blood', from: x, to: y, up, down, lca: best.c, half, via, side, path };
}

// Per-graph cache of blood-distance maps (graphs are immutable, so the cache never goes stale).
const distanceCache = new WeakMap();

/**
 * Blood distance (up + down) from `id` to every blood relative: Map id → steps. Multi-source breadth-first
 * search downward from every ancestor, each starting at its own depth. O(people + unions).
 */
function bloodDistances(graph, id) {
  let perGraph = distanceCache.get(graph);
  if (!perGraph) {
    perGraph = new Map();
    try { distanceCache.set(graph, perGraph); } catch { /* not an object: no cache */ }
  }
  if (perGraph.has(id)) return perGraph.get(id);
  const dist = new Map();
  const buckets = [];
  for (const [c, info] of ancestorTree(graph, id)) (buckets[info.depth] ||= []).push(c);
  for (let d = 0; d < buckets.length; d++) {
    for (const x of buckets[d] || []) {
      if (dist.has(x)) continue;
      dist.set(x, d);
      for (const c of childIdsOf(graph, x)) if (!dist.has(c)) (buckets[d + 1] ||= []).push(c);
    }
  }
  if (perGraph.size > 64) perGraph.clear();
  perGraph.set(id, dist);
  return dist;
}

// =========================================================================================================
// Milk kinship (rada'a)

/** How far milk labels reach around the milk link (up + down). */
export const MILK_MAX_STEPS = 3;

const milkViewCache = new WeakMap();

/**
 * Ids of the visible people `id` is recorded as milk child of (milk mother, milk father). A tie to one's own blood
 * parent adds nothing and is left out (his other wife nursed his child: he stays the father, never also a milk
 * father), so the result does not depend on whether the parentage or the nursing was recorded first.
 */
function milkParentIds(graph, id) {
  const p = personOf(graph, id);
  const blood = new Set((graph.parents?.(id) || []).map((x) => x.id));
  const out = [];
  for (const t of Array.isArray(p?.ties) ? p.ties : []) {
    if (t?.type !== 'milk-child-of') continue;
    const x = personOf(graph, t.person)?.id;
    if (x && !blood.has(x) && !out.includes(x)) out.push(x);
  }
  return out;
}

/**
 * The graph with milk parents added to the blood parents (blood first, then the milk father, then the milk
 * mother — the same paternal preference as graph.parents). Cached per graph; null when no milk tie exists.
 * The graph is frozen, so this is a shallow copy with its own parents() (Object.create cannot shadow it).
 */
function milkView(graph) {
  if (!graph || typeof graph !== 'object') return null;
  if (milkViewCache.has(graph)) return milkViewCache.get(graph);
  const any = (graph.people?.() || []).some((p) => (Array.isArray(p.ties) ? p.ties : []).some((t) => t?.type === 'milk-child-of'));
  let view = null;
  if (any) {
    view = { ...graph };
    view.parents = (id) => {
      const blood = graph.parents?.(id) || [];
      const milk = milkParentIds(graph, id).map((x) => personOf(graph, x)).filter((x) => x && !blood.some((b) => b.id === x.id));
      milk.sort((x, y) => (x.gender === 'm' ? 0 : 1) - (y.gender === 'm' ? 0 : 1));
      return [...blood, ...milk];
    };
    view.isMilkEdge = (child, parent) => milkParentIds(graph, child).includes(parent);
  }
  try { milkViewCache.set(graph, view); } catch { /* not cacheable */ }
  return view;
}

/** Is the edge path[i] – path[i+1] of a segment a milk link? (child → parent going up, parent → child going down) */
function milkEdgeAt(view, seg, i) {
  const [child, parent] = i < seg.up ? [seg.path[i], seg.path[i + 1]] : [seg.path[i + 1], seg.path[i]];
  return view.isMilkEdge(child, parent);
}

/**
 * Milk relationship "what is b to a" as a blood-shaped segment with milk:true, or null: the shortest path of the
 * milk view, when it goes through at least one milk link and up + down ≤ MILK_MAX_STEPS. No half / side qualifier.
 * Milk brothers and sisters meet in the woman who nursed when she is a common parent too (not in her husband).
 */
function milkSegment(graph, a, b) {
  const view = milkView(graph);
  if (!view || a === b) return null;
  const seg = bloodSegment(view, a, b);
  if (!seg || seg.up + seg.down > MILK_MAX_STEPS) return null;
  let milk = false;
  for (let i = 0; i < seg.path.length - 1; i++) if (milkEdgeAt(view, seg, i)) { milk = true; break; }
  if (!milk) return null;
  const out = { ...seg, path: seg.path.slice(), milk: true, half: null, via: null, side: null };
  if (out.up >= 1 && out.down >= 1 && genderOf(personOf(graph, out.lca)) === 'm') {
    const x = out.path[out.up - 1];
    const y = out.path[out.up + 1];
    const common = view.parents(x).filter((p) => p.gender === 'f' && view.parents(y).some((q) => q.id === p.id));
    const her = common.find((p) => view.isMilkEdge(x, p.id) || view.isMilkEdge(y, p.id)) || null;
    if (her) { out.path[out.up] = her.id; out.lca = her.id; }
  }
  return out;
}

/** The first milk link of a milk segment: {nursling, parent}. */
function milkLinkOf(graph, seg) {
  const view = milkView(graph);
  for (let i = 0; view && i < seg.path.length - 1; i++) {
    if (!milkEdgeAt(view, seg, i)) continue;
    return i < seg.up ? { nursling: seg.path[i], parent: seg.path[i + 1] } : { nursling: seg.path[i + 1], parent: seg.path[i] };
  }
  return null;
}

// =========================================================================================================
// Spouse, in-law and tie connections

function spouseSegment(from, to, union) {
  return { kind: 'spouse', from, to, union: union.id, status: union.status || 'unknown' };
}

/** The active union in which a and b are the two partners, or null. */
function unionBetween(graph, a, b) {
  for (const s of graph.spouses?.(a) || []) if (s.person.id === b) return s.union;
  return null;
}

/**
 * Best in-law path, as segments, or null. Two shapes are searched:
 *   one marriage link:  a ~blood~ R = S ~blood~ b   (R or S may be a / b themselves)
 *   two marriage links: a = S1 ~blood~ R2 = b       (spouse of your spouse's relative; co-wives)
 * Cost = number of edges (each marriage link counts one).
 */
function affinalPath(graph, a, b) {
  const da = bloodDistances(graph, a);
  const db = bloodDistances(graph, b);
  let best = null; // {cost, pref, build}
  const consider = (cost, pref, build) => {
    if (!best || cost < best.cost || (cost === best.cost && pref < best.pref)) best = { cost, pref, build };
  };

  for (const u of graph.unions?.() || []) {
    const ps = partnerIds(graph, u);
    if (ps.length !== 2) continue;
    for (const [R, S] of [[ps[0], ps[1]], [ps[1], ps[0]]]) {
      if (S === a || R === b || (R === a && S === b)) continue;
      const dr = da.get(R);
      const ds = db.get(S);
      if (dr === undefined || ds === undefined) continue;
      // Prefer "b is the spouse of a's relative", then "b is a relative of a's spouse", then longer shapes.
      const pref = S === b ? 0 : R === a ? 1 : 2;
      consider(dr + 1 + ds, pref, () => {
        const segs = [];
        if (R !== a) segs.push(bloodSegment(graph, a, R));
        segs.push(spouseSegment(R, S, u));
        if (S !== b) segs.push(bloodSegment(graph, S, b));
        return segs;
      });
    }
  }

  for (const s1 of graph.spouses?.(a) || []) {
    for (const r2 of graph.spouses?.(b) || []) {
      const S1 = s1.person.id;
      const R2 = r2.person.id;
      if (S1 === b || R2 === a || s1.union === r2.union) continue;
      if (S1 === R2) {
        consider(2, 3, () => [spouseSegment(a, S1, s1.union), spouseSegment(S1, b, r2.union)]);
        continue;
      }
      const seg = bloodSegment(graph, S1, R2);
      if (!seg) continue;
      consider(2 + seg.up + seg.down, 3, () => [spouseSegment(a, S1, s1.union), seg, spouseSegment(R2, b, r2.union)]);
    }
  }
  if (!best) return null;
  const segments = best.build();
  return { cost: best.cost, segments };
}

/** Foster (kafala) tie between a and b, as a segment, or null: direct only (kafala creates no kinship and never spreads). */
function tieSegment(graph, a, b) {
  for (const t of graph.ties?.(a) || []) {
    if (t.type === 'milk-child-of' || t.person?.id !== b) continue;
    return { kind: 'tie', from: a, to: b, type: t.type, direction: t.direction, path: [a, b] };
  }
  return null;
}

// =========================================================================================================
// findRelationship

function emptyRel(type, a, b) {
  return {
    type, a, b, up: null, down: null, path: [], steps: [], lca: null, half: null, via: null, side: null, segments: [],
  };
}

/** Edges of a segment as steps. */
function segmentSteps(graph, seg) {
  if (seg.kind === 'spouse') return [{ from: seg.from, to: seg.to, kind: 'spouse' }];
  if (seg.kind === 'tie') {
    const out = [];
    for (let i = 1; i < seg.path.length; i++) out.push({ from: seg.path[i - 1], to: seg.path[i], kind: 'tie', tieType: seg.type });
    return out;
  }
  const out = [];
  const view = seg.milk ? milkView(graph) : null;
  for (let i = 1; i < seg.path.length; i++) {
    const step = { from: seg.path[i - 1], to: seg.path[i], kind: i <= seg.up ? 'parent' : 'child' };
    // a milk link: kind tie, typed (the same woman may also be the kafil's wife who raised him: never «كافلة» here)
    if (view && milkEdgeAt(view, seg, i - 1)) Object.assign(step, { kind: 'tie', tieType: 'milk-child-of' });
    out.push(step);
  }
  return out;
}

/** Assemble a Relationship from segments. */
function fromSegments(graph, type, a, b, segments, extra = {}) {
  const rel = emptyRel(type, a, b);
  rel.segments = segments;
  const path = [a];
  for (const seg of segments) {
    const p = seg.kind === 'spouse' ? [seg.from, seg.to] : seg.path;
    for (let i = 1; i < p.length; i++) path.push(p[i]);
  }
  rel.path = path;
  rel.steps = segments.flatMap((s) => segmentSteps(graph, s));
  const blood = segments.find((s) => s.kind === 'blood');
  if (blood) {
    for (const k of ['up', 'down', 'lca', 'half', 'via', 'side']) rel[k] = blood[k];
  } else {
    rel.up = 0;
    rel.down = 0;
  }
  return Object.assign(rel, extra);
}

/**
 * What is b to a? See the header comment for the result shape and how competing paths are chosen.
 * Unknown / removed ids give type "none".
 */
export function findRelationship(graph, aId, bId) {
  const pa = personOf(graph, aId);
  const pb = personOf(graph, bId);
  if (!pa || !pb) return emptyRel('none', pa?.id ?? aId ?? null, pb?.id ?? bId ?? null);
  const a = pa.id;
  const b = pb.id;
  if (a === b) return { ...emptyRel('self', a, b), up: 0, down: 0, path: [a] };

  const union = unionBetween(graph, a, b);
  if (union) {
    const seg = spouseSegment(a, b, union);
    return fromSegments(graph, 'spouse', a, b, [seg], { union: union.id, status: seg.status });
  }

  const blood = bloodSegment(graph, a, b);
  const bloodCost = blood ? blood.up + blood.down - 2 : Infinity; // blood preferred by two steps
  // Close blood relatives cannot be beaten (an in-law path has ≥ 2 edges, a tie costs ≥ 3): skip the searches.
  const affinal = bloodCost > 2 ? affinalPath(graph, a, b) : null;
  const tie = bloodCost > 3 ? tieSegment(graph, a, b) : null;
  // Computed even for close blood relatives: a cousin who is also a milk brother says so (alsoMilk).
  const milk = milkSegment(graph, a, b);
  const milkRel = () => fromSegments(graph, 'milk', a, b, [milk], { milk: milkLinkOf(graph, milk) });

  const candidates = [];
  if (blood) candidates.push({ cost: bloodCost, rank: 0, make: () => fromSegments(graph, 'blood', a, b, [blood]) });
  if (milk) candidates.push({ cost: milk.up + milk.down + 1, rank: 1, milk: true, make: milkRel });
  if (tie) {
    candidates.push({
      cost: 3, rank: 2,
      make: () => fromSegments(graph, 'tie', a, b, [tie], { tie: { type: tie.type, direction: tie.direction } }),
    });
  }
  if (affinal) {
    candidates.push({
      cost: affinal.cost, rank: 3,
      make: () => {
        const segs = affinal.segments;
        const spouses = segs.filter((s) => s.kind === 'spouse');
        const spouseVia = spouses.length > 1 ? 'both'
          : segs[0].kind === 'spouse' ? 'a'
            : segs[segs.length - 1].kind === 'spouse' ? 'b' : 'both';
        return fromSegments(graph, 'affinal', a, b, segs, { spouseVia, union: spouses[0].union });
      },
    });
  }
  if (!candidates.length) return emptyRel('none', a, b);
  candidates.sort((x, y) => x.cost - y.cost || x.rank - y.rank);
  const rel = candidates[0].make();
  if (milk && !candidates[0].milk && (rel.type === 'blood' || rel.type === 'affinal')) rel.alsoMilk = milkRel();
  return rel;
}

// =========================================================================================================
// Arabic labels
//
// A label is an idafa chain read from b back to a: "ابن ابن عمّ والدك" = b is the son of the son of the paternal
// uncle of your father. Each link is a token {key, g}; the first token is nominative, the others genitive; the
// last one takes the pronoun suffix ("ك") or is followed by the name ("عمّ أحمد"). Modifiers that describe b
// ("الراحل", "من الرضاع") follow the chain; a side qualifier ("لأبيك") describing the link next to a comes last.

const AR_WORDS = {
  parent: { m: 'والد', f: 'والدة', n: 'أحد والدَي' },
  grandparent: { m: 'جدّ', f: 'جدّة', n: 'أحد أجداد' },
  child: { m: 'ابن', f: 'ابنة', n: 'أحد أبناء' },
  grandchild: { m: 'حفيد', f: 'حفيدة', n: 'أحد أحفاد' },
  sibling: { m: 'أخ', f: 'أخت', n: 'أحد إخوة' },
  fullSibling: { m: 'شقيق', f: 'شقيقة', n: 'أحد أشقاء' },
  uncleP: { m: 'عمّ', f: 'عمّة', n: 'أحد أعمام' },
  uncleM: { m: 'خال', f: 'خالة', n: 'أحد أخوال' },
  spouse: { m: 'زوج', f: 'زوجة', n: 'زوج' },
  widow: { m: 'أرمل', f: 'أرملة', n: 'أرمل' },
  parentInLaw: { m: 'حم', f: 'حماة', n: 'أحد والدَي' },
  milkParent: { m: 'أب', f: 'أم', n: 'أحد والدَي' },
  fosterParent: { m: 'كافل', f: 'كافلة', n: 'كافل' },
  fosterChild: { m: 'مكفول', f: 'مكفولة', n: 'مكفول' },
  relative: { m: 'قريب', f: 'قريبة', n: 'أحد أقارب' },
};

// The "five nouns" change their ending with case: أخو (nominative construct) / أخي (genitive construct).
const FIVE_NOUNS = { 'أخ': ['أخو', 'أخي'], 'أب': ['أبو', 'أبي'], 'حم': ['حمو', 'حمي'] };

const AR_MODIFIERS = {
  late: { m: 'الراحل', f: 'الراحلة', n: 'الراحل' },
  former: { m: 'السابق', f: 'السابقة', n: 'السابق' },
  milk: { m: 'من الرضاع', f: 'من الرضاع', n: 'من الرضاع' },
  inLaw: { m: 'بالمصاهرة', f: 'بالمصاهرة', n: 'بالمصاهرة' },
};

// "لأبيك" = on your father's side (grandparents) / through your father (half-siblings).
const AR_QUALIFIERS = {
  paternal: { you: 'لأبيك', m: 'لأبيه', f: 'لأبيها' },
  maternal: { you: 'لأمك', m: 'لأمه', f: 'لأمها' },
};

const tok = (key, person, extra) => ({ key, g: genderOf(person), ...extra });

/** Attach a pronoun suffix (ك / ه / ها) to the last word of a phrase with Arabic spelling rules. */
function attachSuffix(phrase, suffix) {
  const words = phrase.split(' ');
  let w = words.pop();
  if (w.endsWith('ة')) w = `${w.slice(0, -1)}ت`;
  else if (w.endsWith('اء')) w = `${w.slice(0, -1)}ئ`; // أبناء → أبنائك (genitive after أحد)
  w = w.replace(/َ/g, ''); // والدَي + ك → والديك
  words.push(w + suffix);
  return words.join(' ');
}

/** Render one token: case "nom" | "gen", followed by a suffix (string) or by another word (suffix null). */
function renderToken(t, kase, suffix, beforeName = false) {
  // "زوجة أخي محمد" reads as "my brother Muhammad's wife": a full brother right before a name is شقيق instead.
  const key = beforeName && kase === 'gen' && t.key === 'sibling' && t.full && t.g === 'm' ? 'fullSibling' : t.key;
  let word = AR_WORDS[key][t.g || 'n'];
  const five = FIVE_NOUNS[word];
  if (five) word = five[kase === 'nom' ? 0 : 1];
  return suffix ? attachSuffix(word, suffix) : word;
}

/**
 * Render a token chain. owner = {suffix:"ك"} (you) or {name:"أحمد"}.
 * modifier: key of AR_MODIFIERS (agrees with the head token); qualifier: "paternal" | "maternal" (the pronoun
 * refers to a: لأبيك / لأبيه / لأبيها by a's gender).
 */
function renderArabic(tokens, owner, { modifier = null, qualifier = null, ownerGender = '' } = {}) {
  const parts = tokens.map((t, i) => {
    const last = i === tokens.length - 1;
    return renderToken(t, i === 0 ? 'nom' : 'gen', last && owner.suffix ? owner.suffix : null, last && !owner.suffix);
  });
  let text = parts.join(' ');
  if (!owner.suffix) text += ` ${owner.name}`;
  if (modifier) text += ` ${AR_MODIFIERS[modifier][tokens[0].g || 'n']}`;
  if (qualifier) {
    const q = AR_QUALIFIERS[qualifier];
    text += ` ${owner.suffix ? q.you : ownerGender === 'f' ? q.f : q.m}`;
  }
  return text;
}

/**
 * Tokens describing path[k] (an ancestor) relative to path[0]: والد / جدّ / جدّ والد / جدّ جدّ … — the parent next to
 * path[0] is أب / أم when that edge is a milk link (milkAt(0): «جدّ أمك من الرضاع», not «جدّ والدتك»).
 */
function ancestorTokens(graph, path, k, milkAt = () => false) {
  const out = [];
  while (k > 0) {
    if (k === 1) {
      out.push(tok(milkAt(0) ? 'milkParent' : 'parent', personOf(graph, path[1])));
      k = 0;
    } else {
      out.push(tok('grandparent', personOf(graph, path[k])));
      k -= 2;
    }
  }
  return out;
}

/** Tokens describing the person `n` generations below the anchor: ابن / حفيد / حفيد ابن … (at(j) = person j below). */
function descendantTokens(graph, at, n) {
  const out = [];
  while (n > 0) {
    if (n === 1) {
      out.push(tok('child', personOf(graph, at(1))));
      n = 0;
    } else {
      out.push(tok('grandchild', personOf(graph, at(n))));
      n -= 2;
    }
  }
  return out;
}

const sideOf = (person) => (genderOf(person) === 'm' ? 'paternal' : genderOf(person) === 'f' ? 'maternal' : null);

/**
 * Arabic tokens of a blood segment (b relative to a), plus the side qualifier of the link next to a.
 * isHead: the segment is the whole relationship (pure blood) — a full sibling is then شقيق/شقيقة; inside in-law
 * chains the everyday أخ/أخت reads better ("أخو زوجك").
 */
function bloodTokens(graph, seg, isHead) {
  const { up, down, path } = seg;
  const P = (i) => personOf(graph, path[i]);
  const view = seg.milk ? milkView(graph) : null;
  const milkAt = (i) => !!view && i >= 0 && milkEdgeAt(view, seg, i);
  if (down === 0) {
    const tokens = ancestorTokens(graph, path, up, milkAt);
    const qualifier = up % 2 === 0 ? sideOf(P(1)) : null; // "جدّك لأبيك"
    return { tokens, qualifier };
  }
  if (up === 0) return { tokens: descendantTokens(graph, (j) => path[j], down), qualifier: null };

  const tokens = [];
  for (let j = down; j >= 2; j--) tokens.push(tok('child', P(up + j)));
  const s = P(up + 1); // child of the common ancestor on b's side
  let qualifier = null;
  if (up === 1) {
    tokens.push(tok(isHead && down === 1 && seg.half === false ? 'fullSibling' : 'sibling', s, { full: seg.half === false }));
    if (seg.half === true && seg.via) qualifier = seg.via === 'father' ? 'paternal' : 'maternal';
  } else {
    const t = P(up - 1); // child of the common ancestor on a's side
    const tg = genderOf(t);
    if (tg && genderOf(s)) tokens.push(tok(tg === 'm' ? 'uncleP' : 'uncleM', s));
    else tokens.push(tok('sibling', s), tok(milkAt(up - 2) ? 'milkParent' : 'parent', t));
    tokens.push(...ancestorTokens(graph, path, up - 2, milkAt));
    if (up > 2 && (up - 2) % 2 === 0) qualifier = sideOf(P(1)); // "عمّ جدّك لأبيك"
  }
  return { tokens, qualifier };
}

/** Arabic tokens of a (foster) tie segment, b relative to a: كافل / مكفول. Milk is named through the milk view. */
function tieTokens(graph, seg) {
  const b = personOf(graph, seg.to);
  return { tokens: [tok(seg.direction === 'to' ? 'fosterParent' : 'fosterChild', b)] };
}

/** How a spouse link is qualified: late (b deceased), former (divorced, when shown), widow (a deceased). */
function spouseState(graph, seg, showDivorce) {
  const from = personOf(graph, seg.from);
  const to = personOf(graph, seg.to);
  if (seg.status === 'divorced') return showDivorce ? 'former' : null;
  if (to?.deceased) return 'late';
  if (from?.deceased && (seg.status === 'married' || seg.status === 'widowed')) return 'widow';
  return null;
}

const isBlood = (s, up, down) => s && s.kind === 'blood' && s.up === up && s.down === down;

/** Arabic label of a relationship. */
function arabicLabel(rel, graph, owner, ownerGender, showDivorce) {
  const segs = rel.segments;
  // Build tokens from b back to a. Index i walks the segments from the b end.
  const tokens = [];
  let modifier = null;
  let qualifier = null;
  for (let i = segs.length - 1; i >= 0; i--) {
    const seg = segs[i];
    const isHead = i === segs.length - 1;
    if (seg.kind === 'blood') {
      // In-law compression: the parent of a spouse is حمو / حماة.
      const prev = segs[i - 1];
      if (isBlood(seg, 1, 0) && prev?.kind === 'spouse' && genderOf(personOf(graph, seg.to))) {
        tokens.push(tok('parentInLaw', personOf(graph, seg.to)));
        i--; // the spouse link is part of the word
        continue;
      }
      // A milk path: «أمك / أبوك من الرضاع» (not والدتك; bloodTokens), no لأبيك / لأمك, no شقيق.
      const r = bloodTokens(graph, seg, segs.length === 1 && !seg.milk);
      tokens.push(...r.tokens);
      if (i === 0 && !seg.milk) qualifier = r.qualifier;
      if (seg.milk) modifier = 'milk';
    } else if (seg.kind === 'spouse') {
      const state = isHead ? spouseState(graph, seg, showDivorce) : null;
      if (state === 'widow') tokens.push(tok('widow', personOf(graph, seg.to)));
      else {
        tokens.push(tok('spouse', personOf(graph, seg.to)));
        if (state) modifier = state;
      }
    } else if (seg.kind === 'tie') {
      const r = tieTokens(graph, seg);
      tokens.push(...r.tokens);
      if (isHead && r.modifier) modifier = r.modifier;
    }
  }
  // Very long chains read badly: fall back to "قريبك (الجدّ المشترك: …)" / "قريبك بالمصاهرة".
  if (tokens.length > 7) {
    const b = personOf(graph, rel.b);
    const text = renderArabic([tok('relative', b)], owner, { modifier: rel.type === 'affinal' ? 'inLaw' : rel.type === 'milk' ? 'milk' : null });
    const lca = rel.type === 'blood' ? personOf(graph, rel.lca) : null;
    const lcaName = lca ? displayName(lca, 'ar', graph, { kunya: false }) : '';
    if (!lcaName) return text;
    return `${text} (${genderOf(lca) === 'f' ? 'الجدّة المشتركة' : 'الجدّ المشترك'}: ${lcaName})`;
  }
  return renderArabic(tokens, owner, { modifier, qualifier, ownerGender });
}

// =========================================================================================================
// English labels

const EN_WORDS = {
  parent: { m: 'father', f: 'mother', n: 'parent' },
  grandparent: { m: 'grandfather', f: 'grandmother', n: 'grandparent' },
  child: { m: 'son', f: 'daughter', n: 'child' },
  grandchild: { m: 'grandson', f: 'granddaughter', n: 'grandchild' },
  sibling: { m: 'brother', f: 'sister', n: 'sibling' },
  uncle: { m: 'uncle', f: 'aunt', n: '' },
  nephew: { m: 'nephew', f: 'niece', n: '' },
  grandnephew: { m: 'grandnephew', f: 'grandniece', n: '' },
  spouse: { m: 'husband', f: 'wife', n: 'spouse' },
  widow: { m: 'widower', f: 'widow', n: 'surviving spouse' },
  parentInLaw: { m: 'father-in-law', f: 'mother-in-law', n: 'parent-in-law' },
  siblingInLaw: { m: 'brother-in-law', f: 'sister-in-law', n: 'sibling-in-law' },
  childInLaw: { m: 'son-in-law', f: 'daughter-in-law', n: 'child-in-law' },
  stepParent: { m: 'stepfather', f: 'stepmother', n: 'step-parent' },
  stepChild: { m: 'stepson', f: 'stepdaughter', n: 'stepchild' },
  milkParent: { m: 'milk father', f: 'milk mother', n: 'milk parent' },
  milkChild: { m: 'milk son', f: 'milk daughter', n: 'milk child' },
  fosterParent: { m: 'foster father', f: 'foster mother', n: 'foster parent' },
  fosterChild: { m: 'foster son', f: 'foster daughter', n: 'foster child' },
};

const ORDINAL_WORDS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const TIMES_WORDS = ['', 'once', 'twice', 'three times', 'four times', 'five times', 'six times', 'seven times',
  'eight times', 'nine times', 'ten times'];

function ordinalNumber(n) {
  const mod100 = n % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return `${n}${suffix}`;
}

/** "great-" prefixes: 1 → "great-", 2 → "great-great-", 3 → "3rd great-". */
function greats(count) {
  if (count <= 0) return '';
  if (count === 1) return 'great-';
  if (count === 2) return 'great-great-';
  return `${ordinalNumber(count)} great-`;
}

const enWord = (key, person) => EN_WORDS[key][genderOf(person) || 'n'];
const sidePrefix = (side) => (side ? `${side} ` : '');

/**
 * English noun phrases ("units") of a blood segment, joined later as a possessive chain. Usually one unit
 * ("paternal uncle", "second cousin once removed"); two when b's gender is unknown and English has no neutral
 * word ("father" + "sibling" → "your father's sibling").
 */
function bloodUnitsEn(graph, seg) {
  const { up, down, path, side } = seg;
  const P = (i) => personOf(graph, path[i]);
  const b = P(path.length - 1);
  const g = genderOf(b);
  if (down === 0) {
    if (up === 1) return [enWord('parent', b)];
    return [`${sidePrefix(side)}${greats(up - 2)}${enWord('grandparent', b)}`];
  }
  if (up === 0) {
    if (down === 1) return [enWord('child', b)];
    return [`${greats(down - 2)}${enWord('grandchild', b)}`];
  }
  if (up === 1 && down === 1) {
    const w = enWord('sibling', b);
    return [seg.half === true && seg.via ? `half-${w} (same ${seg.via})` : w];
  }
  if (down === 1) {
    // uncle / aunt, great-uncle …; neutral → "your father's sibling"
    if (g) return [`${sidePrefix(side)}${greats(up - 2)}${EN_WORDS.uncle[g]}`];
    const anc = { ...seg, down: 0, up: up - 1, path: path.slice(0, up) };
    return [...bloodUnitsEn(graph, anc), 'sibling'];
  }
  if (up === 1) {
    // nephew / niece, grandnephew …; neutral → "your brother's child"
    if (g) {
      if (down === 2) return [EN_WORDS.nephew[g]];
      return [`${greats(down - 3)}${EN_WORDS.grandnephew[g]}`];
    }
    const s = P(2);
    const desc = down - 1 === 1 ? 'child' : `${greats(down - 3)}grandchild`;
    return [enWord('sibling', s), desc];
  }
  // cousins
  const degree = Math.min(up, down) - 1;
  const removed = Math.abs(up - down);
  const ord = ORDINAL_WORDS[degree] || ordinalNumber(degree);
  const rem = removed ? ` ${TIMES_WORDS[removed] || `${removed} times`} removed` : '';
  return [`${ord} cousin${rem}`];
}

/**
 * English units of a milk segment: "milk" on the unit that holds the milk link, with no paternal / maternal —
 * "your milk uncle", "your milk mother's sibling" (the nursling → her sibling of unknown gender), "your brother's
 * milk child" (a milk child of your brother) but "your milk brother's child".
 */
function milkUnitsEn(graph, seg) {
  const view = milkView(graph);
  const u = bloodUnitsEn(graph, seg);
  const milk = (x) => `milk ${x.replace(/^(paternal|maternal) /, '')}`;
  if (u.length === 1) return [milk(u[0])];
  // Two units (b's gender unknown): the first one covers the edges before `cut` — "your mother's | sibling"
  // (edges up to her), "your brother's | child" (edges up to him).
  const cut = seg.up === 1 ? 2 : seg.up - 1;
  const edges = [];
  for (let i = 0; view && i < seg.path.length - 1; i++) if (milkEdgeAt(view, seg, i)) edges.push(i);
  return u.map((x, k) => (edges.some((i) => (k === 0 ? i < cut : i >= cut)) ? milk(x) : x));
}

/** English units of a spouse segment (b relative to a). */
function spouseUnitEn(graph, seg, state) {
  const to = personOf(graph, seg.to);
  if (state === 'widow') return enWord('widow', to);
  const w = enWord('spouse', to);
  return state === 'late' ? `late ${w}` : state === 'former' ? `former ${w}` : w;
}

/** English unit of a (foster) tie segment: foster father / foster son. */
function tieUnitEn(graph, seg) {
  return enWord(seg.direction === 'to' ? 'fosterParent' : 'fosterChild', personOf(graph, seg.to));
}

/** English label of a relationship. possessor = "your" | "Ahmad's". */
function englishLabel(rel, graph, possessor, showDivorce) {
  const segs = rel.segments;
  // Units from a to b; in-law pairs collapse into one word (father-in-law, brother-in-law, stepson …).
  const units = [];
  let lastIsSpouse = false;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const next = segs[i + 1];
    const isLast = (k) => k === segs.length - 1;
    if (seg.kind === 'spouse' && next?.kind === 'blood') {
      const target = personOf(graph, next.to);
      const pair = isBlood(next, 1, 0) ? 'parentInLaw' : isBlood(next, 1, 1) ? 'siblingInLaw' : isBlood(next, 0, 1) ? 'stepChild' : null;
      if (pair) {
        units.push(enWord(pair, target));
        lastIsSpouse = false;
        i++;
        continue;
      }
    }
    if (seg.kind === 'blood' && next?.kind === 'spouse' && isLast(i + 1)) {
      const target = personOf(graph, next.to);
      const pair = isBlood(seg, 1, 1) ? 'siblingInLaw' : isBlood(seg, 0, 1) ? 'childInLaw' : isBlood(seg, 1, 0) ? 'stepParent' : null;
      if (pair) {
        units.push(enWord(pair, target));
        lastIsSpouse = false;
        i++;
        continue;
      }
    }
    if (seg.kind === 'blood' && seg.milk) {
      units.push(...milkUnitsEn(graph, seg));
      lastIsSpouse = false;
    } else if (seg.kind === 'blood') {
      units.push(...bloodUnitsEn(graph, seg));
      lastIsSpouse = false;
    } else if (seg.kind === 'spouse') {
      const state = isLast(i) ? spouseState(graph, seg, showDivorce) : null;
      // co-wives / co-husbands: "your husband's other wife"
      const prev = segs[i - 1];
      const unit = spouseUnitEn(graph, seg, state);
      units.push(prev?.kind === 'spouse' && prev.from !== seg.to ? `other ${unit}` : unit);
      lastIsSpouse = true;
    } else if (seg.kind === 'tie') {
      units.push(tieUnitEn(graph, seg));
      lastIsSpouse = false;
    }
  }
  if (units.length > 4) return `${possessor} ${rel.type === 'affinal' ? 'relative by marriage' : rel.type === 'milk' ? 'milk relative' : 'relative'}`;
  const chain = (list) => `${possessor} ${list.join("'s ")}`;
  if (units.length >= 2 && lastIsSpouse && !units[units.length - 1].startsWith('other ')) {
    // "wife of your paternal uncle"
    return `${units[units.length - 1]} of ${chain(units.slice(0, -1))}`;
  }
  return chain(units);
}

// =========================================================================================================
// relationLabel

/**
 * Name a relationship ("what is b to a").
 *   you:true  → EN "your paternal uncle", AR "عمّك" (the suffix ك is the same for both genders when unvowelled)
 *   you:false → EN "Ahmad's paternal uncle", AR "عمّ أحمد"; `name` defaults to a's display name.
 *   showDivorce: say "former" for divorced spouses (config.showDivorce); otherwise they read like any marriage.
 */
export function relationLabel(rel, graph, lang = 'ar', { you = true, name, showDivorce = false } = {}) {
  const L = langOf(lang);
  if (!rel) return '';
  const aPerson = personOf(graph, rel.a);
  const ownerName = you ? '' : (name || displayName(aPerson, L, graph, { kunya: false }) || (L === 'ar' ? 'غير معروف' : 'Unknown'));
  if (rel.type === 'self') return you ? (L === 'ar' ? 'أنت' : 'you') : ownerName;
  if (rel.type === 'none' || !rel.segments?.length) {
    if (L === 'ar') return you ? 'لا توجد صلة قرابة معروفة' : `لا توجد صلة قرابة معروفة مع ${ownerName}`;
    return you ? 'no known relation' : `no known relation to ${ownerName}`;
  }
  if (L === 'ar') {
    const owner = you ? { suffix: 'ك' } : { name: ownerName };
    return arabicLabel(rel, graph, owner, genderOf(aPerson), showDivorce);
  }
  return englishLabel(rel, graph, you ? 'your' : `${ownerName}'s`, showDivorce);
}

/**
 * The label plus the milk relation the same two people also have (rel.alsoMilk): «ابن عمّتك، وأخوك من الرضاع» /
 * "your first cousin, and your milk brother". Same options as relationLabel.
 */
export function relationLabelWithMilk(rel, graph, lang = 'ar', opts = {}) {
  const label = relationLabel(rel, graph, lang, opts);
  if (!rel?.alsoMilk || !label) return label;
  const milk = relationLabel(rel.alsoMilk, graph, lang, opts);
  if (!milk) return label;
  return langOf(lang) === 'ar' ? `${label}، و${milk}` : `${label}, and ${milk}`;
}

/** Convenience: findRelationship + relationLabel. */
export function relationship(graph, aId, bId, lang = 'ar', opts = {}) {
  const rel = findRelationship(graph, aId, bId);
  return { rel, label: relationLabel(rel, graph, lang, opts) };
}

// =========================================================================================================
// Path steps (for the relationship view)

// Stand-alone role words (no possessor follows, so the neutral Arabic forms differ from AR_WORDS).
const ROLE_WORDS = {
  ar: {
    parent: { m: 'والد', f: 'والدة', n: 'أحد الوالدين' },
    child: { m: 'ابن', f: 'ابنة', n: 'من الأبناء' },
    spouse: { m: 'زوج', f: 'زوجة', n: 'زوج' },
    milkParent: { m: 'أب من الرضاع', f: 'أم من الرضاع', n: 'من الرضاع' },
    milkChild: { m: 'ابن من الرضاع', f: 'ابنة من الرضاع', n: 'من الرضاع' },
    fosterParent: AR_WORDS.fosterParent,
    fosterChild: AR_WORDS.fosterChild,
  },
  en: EN_WORDS,
};

/** What `to` is to `from` along one edge of a path: parent / child / spouse / milk or foster parent / child. */
function stepKey(graph, step) {
  if (step.kind !== 'tie') return step.kind;
  const from = personOf(graph, step.from);
  const to = personOf(graph, step.to);
  const tieTo = (x, y) => (Array.isArray(x?.ties) ? x.ties : []).find((t) => t?.person === y?.id && (!step.tieType || t.type === step.tieType));
  const up = tieTo(from, to); // `to` nursed / raised `from`
  if (up) return up.type === 'foster-child-of' ? 'fosterParent' : 'milkParent';
  const down = tieTo(to, from); // `from` nursed / raised `to`
  if (down) return down.type === 'foster-child-of' ? 'fosterChild' : 'milkChild';
  // A biological link inside a milk-sibling path.
  return (graph.parents?.(step.from) || []).some((p) => p.id === step.to) ? 'parent' : 'child';
}

/**
 * The path person by person: [{id, person, role}] where role says what this person is to the previous one
 * ("father", "daughter", "wife", "milk mother" / "والد", "ابنة", "زوجة", "أم من الرضاع"); the first has role "".
 */
export function pathSteps(rel, graph, lang = 'ar') {
  const L = langOf(lang);
  if (!rel?.path?.length) return [];
  const out = [{ id: rel.path[0], person: personOf(graph, rel.path[0]), role: '' }];
  for (const step of rel.steps || []) {
    const p = personOf(graph, step.to);
    const role = ROLE_WORDS[L][stepKey(graph, step)][genderOf(p) || 'n'];
    out.push({ id: step.to, person: p, role });
  }
  return out;
}
