// Special trees (config.json "specialTrees", docs/SPEC.md §6.1 / §7.2) — pure logic, no DOM.
//
// A special tree is a card of its own on the home page, drawn by the same engine as the family trees (home-tree.js:
// its trunks, forks, side shoots and crowns follow the general rules) with a few things of its own from the config.
// The one in use, «شجرة السادة آل البيت» / "The Ahl al-Bayt tree", grows from the Prophet ﷺ (its root), passes through
// his daughter فاطمة الزهراء, and numbers the Imams on their names:
//
//   { "id": "ahl-al-bayt", "root": "<person id>", "title": {"ar": "…", "en": "…"}, "short": {"ar": "…", "en": "…"},
//     "through": ["<person id>", …], "imams": ["<person id>", …] }
//
//   id       its name in config.json "home": hiddenTrees ("ahl-al-bayt") and order ("tree:ahl-al-bayt").
//   through  the daughters the line passes through (the family trees follow sons): on the trunk, each is drawn with her
//            husband — the father of the next man of the line — as ONE couple, both in the men's colours, always shown.
//   imams    in order: the n-th id is Imam n (the number disc on his name). Adding the next id at the end is all it
//            takes. An id missing from the data is left out; the others keep their numbers. (The header counts the
//            line's men and women, as on every tree — not the Imams.)
//   short    optional: the short name for the phone switch (absent: the title).
//
//   specialTreeConfigs(config) → normalized entries (malformed ones dropped)
//   resolveSpecialTree(graph, entry) → { id, key, config, root, title, short, imams:[{p, n}], numbers, through } | null
//   specialTrees(graph, config) → resolved trees whose root is in the data (config order)
//   specialOrderKey(id) → "tree:<id>" (its entry in home.order); specialHideKeys(s) → its entries in home.hiddenTrees
//   numberText(n, lang) → an Imam's number as written on his disc (Arabic-Indic digits in Arabic)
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

/** config.json "specialTrees" → [{id, root, title, short, imams: [ids], through: [ids]}] (malformed entries dropped). */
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
      through: Array.isArray(x.through) ? x.through.map(pid).filter(Boolean) : [],
    });
  }
  return out;
}

const resolveId = (graph, id) => {
  if (!id) return null;
  try { return (graph.resolve ? graph.resolve(id) : null) || graph.person(id) || null; } catch { return null; }
};

/** An Imam's number as written on his disc: Arabic-Indic digits in Arabic (١ … ١١), Western digits in English. */
export function numberText(n, l) {
  const s = String(n);
  return l === 'ar' ? s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]) : s;
}

/**
 * A special tree as it is drawn: → null when its root is not in the data, else
 *   { id, key ("tree:<id>"), config, root, title, short,
 *     imams:   [{p, n}] the Imams found in the data, in order (n = the number on his disc: his place in the list),
 *     numbers: Map person id → n (the same, for the drawing),
 *     through: [persons] the daughters the line passes through (in the data) }
 * Where each Imam stands is the drawing's business: the tree follows the data (home-tree.js).
 */
export function resolveSpecialTree(graph, entry) {
  if (!graph || !entry) return null;
  const root = resolveId(graph, entry.root);
  if (!root) return null;
  const imams = [];
  const numbers = new Map();
  (entry.imams || []).forEach((id, i) => {
    const p = resolveId(graph, id);
    if (!p || numbers.has(p.id) || p.id === root.id) return;
    numbers.set(p.id, i + 1);
    imams.push({ p, n: i + 1 });
  });
  const through = [];
  for (const id of entry.through || []) {
    const p = resolveId(graph, id);
    if (p && p.id !== root.id && !through.includes(p)) through.push(p);
  }
  return {
    id: entry.id,
    key: specialOrderKey(entry.id),
    config: entry,
    root,
    title: entry.title,
    short: entry.short || entry.title,
    imams,
    numbers,
    through,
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
  const KEYS = ['id', 'root', 'title', 'short', 'imams', 'through'];
  const ids = new Set();
  list.forEach((x, i) => {
    const at = `"specialTrees[${i}]"`;
    if (!isObj(x)) { out.push(`${at} must be an object {id, root, title, through, imams}`); return; }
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
    for (const k of ['imams', 'through']) if (x[k] !== undefined && !Array.isArray(x[k])) out.push(`${at}.${k} must be a list of person ids`);
    const imams = Array.isArray(x.imams) ? x.imams : [];
    const through = Array.isArray(x.through) ? x.through : [];
    const seen = new Set();
    imams.forEach((id, j) => {
      if (person(`imams[${j}]`, id, 'left out; the others keep their numbers') && seen.has(id)) out.push(`${at}.imams[${j}]: ${id} is listed twice`);
      seen.add(id);
    });
    const thr = through.filter((id, j) => person(`through[${j}]`, id, 'the line does not pass through her'));
    if (!graph || !rootOk) return;
    // On the data as the site reads it: each daughter of "through" descends from the root; each Imam is on the tree —
    // the root's descendant, or the husband of a daughter the line passes through.
    try {
      const below = (id) => { try { return graph.ancestors(id).has(x.root); } catch { return false; } };
      for (const id of thr) {
        if (!graph.person(id)) continue;
        if (graph.person(id).gender !== 'f') out.push(`${at}.through: ${id} is not a woman (the line follows sons)`);
        else if (!below(id)) out.push(`${at}.through: ${id} does not descend from the root`);
      }
      const husbands = new Set(thr.flatMap((id) => (graph.spouses(id) || []).map((s) => s?.person?.id)).filter(Boolean));
      for (const id of imams) {
        if (!pid(id) || !graph.person(id) || id === x.root) continue;
        if (!below(id) && !husbands.has(id)) out.push(`${at}.imams: ${id} is not on the tree (neither a descendant of the root nor the husband of a daughter of "through")`);
      }
    } catch { /* the graph could not answer: the shape checks above are enough */ }
  });
  return out;
}
