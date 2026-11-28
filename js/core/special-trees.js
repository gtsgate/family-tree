// Special trees (config.json "specialTrees", docs/SPEC.md §6.1 / §7.2) — pure logic, no DOM.
//
// A special tree is drawn on the home page in its own way instead of as an ordinary family tree. The one in use,
// «شجرة السادة آل البيت» / "The Ahl al-Bayt tree", grows from the Prophet ﷺ (its root) and carries the Imams in
// their order, each with his number:
//
//   { "id": "ahl-al-bayt", "root": "<person id>", "title": {"ar": "…", "en": "…"}, "short": {"ar": "…", "en": "…"},
//     "imams": ["<person id>", …], "lineTo": "<person id>", "lineEnd": "<person id>" }
//
//   imams   in order: the n-th id is Imam n (its number badge). Adding the next id at the end is all it takes to draw
//           him: each Imam hangs from the nearest Imam among his forefathers (else from the previous one).
//   lineTo  optional: where the family's own line leaves the Imams (a son of one of them); the tree shows him on a
//           side branch of the nearest Imam among his forefathers, with a link down to `lineEnd`.
//   lineEnd optional: the descendant of `lineTo` that link leads to. Absent: the first descendant (nearest generation
//           first) married into one of the ordinary family trees — where the line meets the family; else the end of
//           the single line of children below `lineTo`.
//   short   optional: the short name for the phone switch (absent: the title).
//
//   specialTreeConfigs(config) → normalized entries (malformed ones dropped)
//   resolveSpecialTree(graph, entry) → { id, root, title, short, imams:[{p, n}], first, nodes, spine, line } | null
//   specialTrees(graph, config) → resolved trees whose root is in the data
//   specialTitleOf(config, personId) → the title {ar, en} of the special tree rooted at that person, else null
//   specialTreeWarnings(list, data, graph) → config problems (validate-data)

const PID_RE = /^p[a-z0-9]{3,24}$/;
const TREE_ID_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const biText = (v) => (isObj(v) ? { ar: text(v.ar), en: text(v.en) } : typeof v === 'string' ? { ar: text(v), en: text(v) } : { ar: '', en: '' });
const pid = (v) => (typeof v === 'string' && PID_RE.test(v) ? v : '');

/** config.json "specialTrees" → [{id, root, title, short, imams: [ids], lineTo, lineEnd}] (malformed entries dropped). */
export function specialTreeConfigs(config) {
  const list = Array.isArray(config?.specialTrees) ? config.specialTrees : [];
  const out = [];
  const seen = new Set();
  for (const x of list) {
    if (!isObj(x)) continue;
    const id = typeof x.id === 'string' && TREE_ID_RE.test(x.id) ? x.id : '';
    const root = pid(x.root);
    if (!id || !root || seen.has(id)) continue;
    seen.add(id);
    const title = biText(x.title);
    if (!title.ar && !title.en) continue;
    out.push({
      id,
      root,
      title,
      short: biText(x.short),
      imams: Array.isArray(x.imams) ? x.imams.map(pid) : [], // '' keeps the numbering of the others
      lineTo: pid(x.lineTo),
      lineEnd: pid(x.lineEnd),
    });
  }
  return out;
}

const resolveId = (graph, id) => {
  if (!id) return null;
  try { return (graph.resolve ? graph.resolve(id) : null) || graph.person(id) || null; } catch { return null; }
};
const fatherOf = (graph, id) => graph.father?.(id) || (graph.parents(id) || [])[0] || null;

/** The nearest of `ids` among the forefathers of `id` (father, grandfather… — mothers when no father), else null. */
function nearestForefather(graph, id, ids) {
  const seen = new Set([id]);
  let cur = fatherOf(graph, id);
  for (let guard = 0; cur && guard < 400 && !seen.has(cur.id); guard++) {
    if (ids.has(cur.id)) return cur.id;
    seen.add(cur.id);
    cur = fatherOf(graph, cur.id);
  }
  return null;
}

/** Men of the male line of every ordinary family branch (not a special root): where a line "meets the family". */
function ordinaryMaleLines(graph, specialRoots) {
  const out = new Set();
  let branches = [];
  try { branches = graph.branches() || []; } catch { branches = []; }
  for (const b of branches) {
    if (!b?.person || specialRoots.has(b.person.id)) continue;
    const stack = [b.person.id];
    while (stack.length) {
      const id = stack.pop();
      if (out.has(id)) continue;
      out.add(id);
      for (const c of graph.children(id) || []) if (c && c.gender === 'm') stack.push(c.id);
    }
  }
  return out;
}

/**
 * Where the link below `from` leads: `wanted` when it descends from `from`; else the first descendant (nearest
 * generation first, in birth order) with a spouse on an ordinary family's male line; else the end of the single line
 * of children below `from`. → {end, gens} | null (gens = generations from `from` down to `end`).
 */
function lineEndOf(graph, from, wanted, specialRoots) {
  const depth = (() => { try { return graph.descendants(from.id); } catch { return new Map(); } })();
  if (wanted && depth.has(wanted.id)) return { end: wanted, gens: depth.get(wanted.id) };
  const lines = ordinaryMaleLines(graph, specialRoots);
  let frontier = [from];
  const seen = new Set([from.id]);
  for (let gen = 1; frontier.length && gen < 400; gen++) {
    const next = [];
    for (const p of frontier) {
      for (const c of graph.children(p.id) || []) {
        if (!c || seen.has(c.id)) continue;
        seen.add(c.id);
        if ((graph.spouses(c.id) || []).some((s) => s?.person && lines.has(s.person.id))) return { end: c, gens: gen };
        next.push(c);
      }
    }
    frontier = next;
  }
  let cur = from;
  let gens = 0;
  const walked = new Set([from.id]);
  for (let guard = 0; guard < 400; guard++) {
    const kids = graph.children(cur.id) || [];
    if (kids.length !== 1 || walked.has(kids[0].id)) break;
    cur = kids[0];
    walked.add(cur.id);
    gens++;
  }
  return gens ? { end: cur, gens } : null;
}

/**
 * A special tree as it is drawn: → null when its root is not in the data, else
 *   { id, config, root, title, short,
 *     imams:  [{p, n}] the Imams found in the data, in order (n = the number of his badge: his place in the list),
 *     first:  the first Imam's node — joined with `spouse` (his wife who is a child of the root) when there is one,
 *     nodes:  Map id → {p, n, parent: node|null, kids: [nodes], spouse?},
 *     spine:  [nodes] from the first Imam to the last one listed (the main line of the drawing),
 *     line:   {at: node (the Imam it leaves from), from: person (lineTo), end: person, gens} | null }
 */
export function resolveSpecialTree(graph, entry, { specialRoots = null } = {}) {
  if (!graph || !entry) return null;
  const root = resolveId(graph, entry.root);
  if (!root) return null;
  const imams = [];
  const ids = new Set();
  (entry.imams || []).forEach((id, i) => {
    const p = resolveId(graph, id);
    if (!p || ids.has(p.id) || p.id === root.id) return;
    ids.add(p.id);
    imams.push({ p, n: i + 1 });
  });
  const nodes = new Map();
  let prev = null;
  for (const im of imams) {
    const node = { p: im.p, n: im.n, parent: null, kids: [] };
    if (prev) {
      const up = nearestForefather(graph, im.p.id, new Set([...nodes.keys()]));
      node.parent = up ? nodes.get(up) : prev;
      node.parent.kids.push(node);
    }
    nodes.set(im.p.id, node);
    prev = node;
  }
  const first = imams.length ? nodes.get(imams[0].p.id) : null;
  if (first) {
    // The first Imam is drawn with his wife when she is the root's child (علي بن أبي طالب · فاطمة الزهراء).
    const kids = new Set((graph.children(root.id) || []).map((c) => c.id));
    first.spouse = kids.has(first.p.id) ? null : ((graph.spouses(first.p.id) || []).map((s) => s?.person).find((q) => q && kids.has(q.id)) || null);
  }
  const spine = [];
  for (let n = prev; n; n = n.parent) spine.unshift(n);
  let line = null;
  const from = resolveId(graph, entry.lineTo);
  if (from && !nodes.has(from.id) && from.id !== root.id) {
    const at = nearestForefather(graph, from.id, new Set(nodes.keys()));
    const roots = specialRoots || new Set([root.id]);
    const endInfo = at ? lineEndOf(graph, from, resolveId(graph, entry.lineEnd), roots) : null;
    if (at) line = { at: nodes.get(at), from, end: endInfo?.end || null, gens: endInfo?.gens || 0 };
  }
  return {
    id: entry.id,
    config: entry,
    root,
    title: entry.title,
    short: entry.short?.ar || entry.short?.en ? entry.short : entry.title,
    imams,
    first,
    nodes,
    spine,
    line,
  };
}

/** The special trees of config.json whose root is in the data (in config order). */
export function specialTrees(graph, config) {
  const entries = specialTreeConfigs(config);
  const roots = new Set();
  for (const e of entries) { const r = resolveId(graph, e.root); if (r) roots.add(r.id); }
  const out = [];
  const seenRoots = new Set();
  for (const e of entries) {
    const s = resolveSpecialTree(graph, e, { specialRoots: roots });
    if (!s || seenRoots.has(s.root.id)) continue;
    seenRoots.add(s.root.id);
    out.push(s);
  }
  return out;
}

/** The title {ar, en} of the special tree rooted at `personId` (the detailed tree's heading), else null. */
export function specialTitleOf(config, personId) {
  if (!personId) return null;
  return specialTreeConfigs(config).find((e) => e.root === personId)?.title || null;
}

/** The ids that may name a special tree in config.home.hiddenTrees: its own id and its root's id. */
export const specialHideKeys = (s) => [...new Set([s.id, s.root?.id, s.config?.root].filter(Boolean))];

/**
 * Problems in config.json "specialTrees" (warnings: the site leaves out what it cannot use). `data` = raw
 * family.json (or undefined), `graph` = its graph (or null).
 */
export function specialTreeWarnings(list, data, graph = null) {
  const out = [];
  if (list === undefined) return out;
  if (!Array.isArray(list)) return ['"specialTrees" must be a list'];
  const people = isObj(data?.people) ? data.people : null;
  const known = (id) => !people || (Object.prototype.hasOwnProperty.call(people, id) && people[id] && !people[id].removed);
  const KEYS = ['id', 'root', 'title', 'short', 'imams', 'lineTo', 'lineEnd'];
  const ids = new Set();
  list.forEach((x, i) => {
    const at = `"specialTrees[${i}]"`;
    if (!isObj(x)) { out.push(`${at} must be an object {id, root, title, imams}`); return; }
    for (const k of Object.keys(x)) if (!KEYS.includes(k)) out.push(`${at}.${k} is not a known setting (ignored)`);
    if (typeof x.id !== 'string' || !TREE_ID_RE.test(x.id)) out.push(`${at}.id must be a short lowercase name such as "ahl-al-bayt" (the tree is left out)`);
    else if (ids.has(x.id)) out.push(`${at}.id ${JSON.stringify(x.id)} is used twice (the second is left out)`);
    else ids.add(x.id);
    const title = biText(x.title);
    if (!title.ar && !title.en) out.push(`${at}.title must be {"ar": "…", "en": "…"} (the tree is left out)`);
    else if (!title.ar || !title.en) out.push(`${at}.title has no ${title.ar ? 'English' : 'Arabic'} text (the other language is shown)`);
    const person = (k, v, what) => {
      if (v === undefined || v === '') return false;
      if (!pid(v)) { out.push(`${at}.${k}: ${JSON.stringify(v)} is not a person id (${what})`); return false; }
      if (!known(v)) { out.push(`${at}.${k}: unknown person ${v} (${what})`); return false; }
      return true;
    };
    if (x.root === undefined) out.push(`${at}.root is missing (the tree is left out)`);
    const rootOk = person('root', x.root, 'the tree is left out');
    if (x.imams !== undefined && !Array.isArray(x.imams)) out.push(`${at}.imams must be a list of person ids`);
    const imams = Array.isArray(x.imams) ? x.imams : [];
    const seen = new Set();
    imams.forEach((id, j) => {
      if (person(`imams[${j}]`, id, 'left out; the others keep their numbers') && seen.has(id)) out.push(`${at}.imams[${j}]: ${id} is listed twice`);
      seen.add(id);
    });
    const lineToOk = person('lineTo', x.lineTo, 'no link is drawn');
    const lineEndOk = person('lineEnd', x.lineEnd, 'the link is found automatically');
    if (lineEndOk && !lineToOk) out.push(`${at}.lineEnd needs "lineTo" (ignored)`);
    if (!graph || !rootOk) return;
    // Order and links, on the data as the site reads it.
    try {
      const known2 = imams.filter((id) => pid(id) && graph.person(id));
      const before = new Set();
      known2.forEach((id, j) => {
        if (j > 0 && !nearestForefather(graph, id, before)) out.push(`${at}.imams: ${id} has no earlier Imam among his forefathers (drawn after the previous one)`);
        before.add(id);
      });
      if (known2.length) {
        const first = known2[0];
        const rootKids = new Set((graph.children(x.root) || []).map((c) => c.id));
        const married = (graph.spouses(first) || []).some((s) => s?.person && rootKids.has(s.person.id));
        if (!rootKids.has(first) && !married) out.push(`${at}.imams[0]: ${first} is neither a child of the root nor married to one`);
      }
      if (lineToOk) {
        if (!nearestForefather(graph, x.lineTo, new Set(known2))) out.push(`${at}.lineTo: ${x.lineTo} has no Imam of the list among his forefathers (no link is drawn)`);
        else if (lineEndOk && !graph.isAncestor(x.lineTo, x.lineEnd)) out.push(`${at}.lineEnd: ${x.lineEnd} does not descend from ${x.lineTo} (the link is found automatically)`);
      }
    } catch { /* the graph could not answer: the shape checks above are enough */ }
  });
  return out;
}
