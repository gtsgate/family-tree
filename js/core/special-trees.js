// Special trees (config.json "specialTrees", docs/SPEC.md §6.1 / §7.2) — pure logic, no DOM.
//
// A special tree is drawn on the home page in its own way instead of as an ordinary family tree. The one in use,
// «شجرة السادة آل البيت» / "The Ahl al-Bayt tree", grows from the Prophet ﷺ (its root) and carries the Imams in their
// order, each with his number (js/views/home-special.js draws it):
//
//   { "id": "ahl-al-bayt", "root": "<person id>", "title": {"ar": "…", "en": "…"}, "short": {"ar": "…", "en": "…"},
//     "imams": ["<person id>", …], "lines": ["<person id>", …] }
//
//   id     its name in config.json "home": hiddenTrees ("ahl-al-bayt") and order ("tree:ahl-al-bayt").
//   imams  in order: the n-th id is Imam n (his number badge; the count in the header is how many are in the data).
//          Adding the next id at the end is all it takes to draw him: each Imam hangs from the nearest Imam among his
//          forefathers (else from the previous one). An id missing from the data is left out; the others keep their
//          numbers.
//   lines  the people the tree leads down to (each a descendant of an Imam): a line leaves the nearest Imam among that
//          person's forefathers on a side branch carrying the first person on the way down (a son of that Imam, not an
//          Imam himself: «جعفر الزكي», «علي العريضي»), and ends in a link card «إلى زلفى الريس — 28 جيلاً» (the
//          generations from that first person down to the one named). Ids missing from the data are left out.
//   short  optional: the short name for the phone switch (absent: the title).
//
//   specialTreeConfigs(config) → normalized entries (malformed ones dropped)
//   resolveSpecialTree(graph, entry) → { id, key, root, title, short, imams:[{p, n}], first, nodes, spine, lines } | null
//   specialTrees(graph, config) → resolved trees whose root is in the data (config order)
//   specialOrderKey(id) → "tree:<id>" (its entry in home.order); specialHideKeys(s) → its entries in home.hiddenTrees
//   specialTreeWarnings(list, data, graph) → config problems (scripts/validate-data.mjs)

const PID_RE = /^p[a-z0-9]{3,24}$/;
// A special tree's id: a short lowercase name ("ahl-al-bayt") — never one that reads as a person id ("p…") or as the
// temporary id of someone not saved yet ("new3"): config.home.hiddenTrees holds both kinds.
export const TREE_ID_RE = /^(?!p[a-z0-9]{3,24}$)(?!new\d*$)[a-z][a-z0-9-]{1,40}$/;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const biText = (v) => (isObj(v) ? { ar: text(v.ar), en: text(v.en) } : typeof v === 'string' ? { ar: text(v), en: text(v) } : { ar: '', en: '' });
const pid = (v) => (typeof v === 'string' && PID_RE.test(v) ? v : '');
const filled = (b) => ({ ar: b.ar || b.en, en: b.en || b.ar });

/** The entry of config.home.order that places a special tree among the families: "tree:<id>". */
export const specialOrderKey = (id) => `tree:${id}`;

/** config.json "specialTrees" → [{id, root, title, short, imams: [ids], lines: [ids]}] (malformed entries dropped). */
export function specialTreeConfigs(config) {
  const list = Array.isArray(config?.specialTrees) ? config.specialTrees : [];
  const out = [];
  const seen = new Set();
  for (const x of list) {
    if (!isObj(x)) continue;
    const id = typeof x.id === 'string' && TREE_ID_RE.test(x.id) ? x.id : '';
    const root = pid(x.root);
    if (!id || !root || seen.has(id)) continue;
    const title = biText(x.title);
    if (!title.ar && !title.en) continue;
    seen.add(id);
    const short = biText(x.short);
    out.push({
      id,
      root,
      title: filled(title),
      short: short.ar || short.en ? filled(short) : filled(title),
      imams: Array.isArray(x.imams) ? x.imams.map(pid) : [], // ('' keeps the numbering of the others)
      lines: Array.isArray(x.lines) ? x.lines.map(pid).filter(Boolean) : [],
    });
  }
  return out;
}

const resolveId = (graph, id) => {
  if (!id) return null;
  try { return (graph.resolve ? graph.resolve(id) : null) || graph.person(id) || null; } catch { return null; }
};
const fatherOf = (graph, id) => graph.father?.(id) || (graph.parents(id) || [])[0] || null;

/**
 * The nearest of `ids` among the forefathers of `id`: up the father's line first (father, grandfather… — the mother
 * when there is no father), else the nearest by generations among all the blood ancestors. → {id, path} | null, where
 * path = the people from `id` up to (not including) that forefather, nearest first.
 */
function nearestForefather(graph, id, ids) {
  const seen = new Set([id]);
  const path = [graph.person(id)];
  let cur = fatherOf(graph, id);
  for (let guard = 0; cur && guard < 400 && !seen.has(cur.id); guard++) {
    if (ids.has(cur.id)) return { id: cur.id, path };
    seen.add(cur.id);
    path.push(cur);
    cur = fatherOf(graph, cur.id);
  }
  let anc;
  try { anc = graph.ancestors(id); } catch { return null; }
  let best = null;
  for (const a of ids) { const d = anc.get(a); if (d !== undefined && (!best || d < best.d)) best = { id: a, d }; }
  if (!best) return null;
  // (the way down from it: a child of `best` that `id` descends from, nearest first, then down to `id`)
  const way = [];
  let at = best.id;
  for (let guard = 0; at !== id && guard < 400; guard++) {
    const down = (graph.children(at) || []).filter((c) => c && (c.id === id || anc.has(c.id)));
    if (!down.length) return null;
    const next = down.sort((a, b) => (a.id === id ? -1 : b.id === id ? 1 : (anc.get(a.id) || 0) - (anc.get(b.id) || 0)))[0];
    way.push(next);
    at = next.id;
  }
  return { id: best.id, path: way.reverse() };
}

/**
 * A special tree as it is drawn: → null when its root is not in the data, else
 *   { id, key ("tree:<id>"), config, root, title, short,
 *     imams:  [{p, n}] the Imams found in the data, in order (n = the number of his badge: his place in the list),
 *     first:  the first Imam's node — with `spouse` (his wife who is a child of the root) when there is one,
 *     nodes:  Map id → {p, n, parent: node|null, kids: [nodes], spouse?},
 *     spine:  [nodes] from the first Imam to the last one listed (the main line of the drawing),
 *     lines:  [{at: node (the Imam it leaves), from: person (the first on the way down), to: person, gens}] —
 *             gens = generations from `from` down to `to` (0 when `to` is `from` himself) }
 */
export function resolveSpecialTree(graph, entry) {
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
      const up = nearestForefather(graph, im.p.id, new Set(nodes.keys()));
      node.parent = up ? nodes.get(up.id) : prev;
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
  const lines = [];
  const used = new Set();
  for (const id of entry.lines || []) {
    const to = resolveId(graph, id);
    if (!to || used.has(to.id) || nodes.has(to.id) || to.id === root.id) continue;
    const up = nearestForefather(graph, to.id, ids);
    if (!up || !up.path.length) continue;
    used.add(to.id);
    const from = up.path[up.path.length - 1];
    lines.push({ at: nodes.get(up.id), from, to, gens: up.path.length - 1 });
  }
  return {
    id: entry.id,
    key: specialOrderKey(entry.id),
    config: entry,
    root,
    title: entry.title,
    short: entry.short || entry.title,
    imams,
    first,
    nodes,
    spine,
    lines,
  };
}

/** The special trees of config.json whose root is in the data (in config order; one per root). */
export function specialTrees(graph, config) {
  const out = [];
  const roots = new Set();
  for (const e of specialTreeConfigs(config)) {
    let s = null;
    try { s = resolveSpecialTree(graph, e); } catch { s = null; }
    if (!s || roots.has(s.root.id)) continue;
    roots.add(s.root.id);
    out.push(s);
  }
  return out;
}

/** The entries of config.home.hiddenTrees that hide a special tree: its id ("ahl-al-bayt"), or "tree:<id>". */
export const specialHideKeys = (s) => [s.id, specialOrderKey(s.id)];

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
  const KEYS = ['id', 'root', 'title', 'short', 'imams', 'lines'];
  const ids = new Set();
  list.forEach((x, i) => {
    const at = `"specialTrees[${i}]"`;
    if (!isObj(x)) { out.push(`${at} must be an object {id, root, title, imams, lines}`); return; }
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
    for (const k of ['imams', 'lines']) if (x[k] !== undefined && !Array.isArray(x[k])) out.push(`${at}.${k} must be a list of person ids`);
    const imams = Array.isArray(x.imams) ? x.imams : [];
    const lines = Array.isArray(x.lines) ? x.lines : [];
    const seen = new Set();
    imams.forEach((id, j) => {
      if (person(`imams[${j}]`, id, 'left out; the others keep their numbers') && seen.has(id)) out.push(`${at}.imams[${j}]: ${id} is listed twice`);
      seen.add(id);
    });
    const lineIds = lines.filter((id, j) => person(`lines[${j}]`, id, 'no link is drawn'));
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
      const all = new Set(known2);
      for (const id of lineIds) {
        if (all.has(id)) out.push(`${at}.lines: ${id} is one of the Imams (no link is drawn)`);
        else if (!nearestForefather(graph, id, all)) out.push(`${at}.lines: ${id} has no Imam of the list among his forefathers (no link is drawn)`);
      }
    } catch { /* the graph could not answer: the shape checks above are enough */ }
  });
  return out;
}
