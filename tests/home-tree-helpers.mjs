// What the tests of the home page's trees share (tests/home-tree*.test.mjs, tests/special-trees.test.mjs): the real
// data, frozen; synthetic and seeded families; the option sets. The rules a drawn tree keeps: ./home-tree-rules.mjs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { normalizeData } from '../js/core/schema.js';
import { buildGraph } from '../js/core/graph.js';
import { personName } from '../js/core/names.js';
import { familyTrees, homeSpecials, hasCrown } from '../js/views/home-tree.js';

const read = (f) => JSON.parse(readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8'));
export const raw = read('./fixtures/family.json');
export const CONFIG = read('../config.json');
export const G = buildGraph(normalizeData(raw));
export const ALL = { wives: true, daughters: true, grand: true };
/** Every way the three options of the page can be set: [name, show]. */
export const OPTION_SETS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
  const show = Object.fromEntries(['wives', 'daughters', 'grand'].filter((_, i) => k & (1 << i)).map((o) => [o, true]));
  return [Object.keys(show).join('+') || 'men', show];
});

/** Every tree the home page draws: the families with a crown, then the special tree. */
export const realTrees = (show) => [...familyTrees(G, show).filter(hasCrown), ...homeSpecials(G, CONFIG, show)];

/** Everybody of a tree but the men on its trunks: its crown (depth-first, each one's partners after them), then the trunk's side shoots — of a forked tree, the same for each of its trunks. */
export function itemsOf(fam) {
  const out = [];
  const walk = (items) => { for (const it of items || []) { out.push(it, ...(it.wives || [])); walk(it.children); } };
  walk(fam.items);
  for (const s of fam.side || []) walk(s.items);
  for (const f of fam.forks || []) out.push(...itemsOf(f));
  return out;
}
export const names = (list) => list.map((x) => personName(x.p || x, 'ar'));

/** A synthetic family: spec = [name, [child specs…], {wives: n, daughters: n}] (men; the first is the founder). */
export function synthGraph(spec) {
  const people = {};
  const unions = {};
  let n = 0;
  const person = (ar, gender) => { const id = `p${String(++n).padStart(7, '0')}`; people[id] = { id, name: { ar }, gender }; return id; };
  const WOMEN = ['فاطمة', 'مريم', 'زينب', 'نورة', 'سارة', 'هند', 'أمل'];
  const grow = ([name, kids = [], extra = {}]) => {
    const id = person(name, 'm');
    const children = kids.map(grow);
    for (let i = 0; i < (extra.daughters || 0); i++) children.push(person(WOMEN[(n + i) % WOMEN.length], 'f'));
    const wives = Math.max(extra.wives || 0, children.length ? 1 : 0);
    for (let w = 0; w < wives; w++) {
      const uid = `u${String(++n).padStart(7, '0')}`;
      unions[uid] = { id: uid, partners: [id, person(WOMEN[(n + w) % WOMEN.length], 'f')], children: w === 0 ? children : [], status: 'married' };
    }
    return id;
  };
  const root = grow(spec);
  return buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: root }, people, unions }));
}
const MEN = ['أحمد', 'محمد', 'علي', 'حسن', 'عبدالرحمن', 'خالد', 'يوسف', 'إبراهيم', 'عمر', 'طارق', 'فيصل', 'عبدالله'];
export const man = (i, kids = [], extra) => [MEN[i % MEN.length], kids, extra];

/** A family of so many men, each with one wife, one to four sons and up to two daughters. */
export function bigFamily(most) {
  const people = {};
  const unions = {};
  let n = 0;
  let seed = 11;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const WOMEN = ['فاطمة', 'مريم', 'زينب', 'نورة', 'سارة', 'هند', 'أمل'];
  const person = (gender, of) => { const id = `p${String(++n).padStart(7, '0')}`; people[id] = { id, name: { ar: of[Math.floor(rnd() * of.length)] }, gender }; return id; };
  let last = [person('m', ['سالم'])];
  for (let men = 1; men < most;) {
    const next = [];
    for (const father of last) {
      if (men >= most) break;
      const mother = person('f', WOMEN);
      const children = [];
      for (let i = 1 + Math.floor(rnd() * 4); i > 0 && men < most; i--, men++) { const c = person('m', MEN); children.push(c); next.push(c); }
      for (let i = Math.floor(rnd() * 3); i > 0; i--) children.push(person('f', WOMEN));
      const uid = `u${String(++n).padStart(7, '0')}`;
      unions[uid] = { id: uid, partners: [father, mother], children, status: 'married' };
    }
    last = next;
  }
  return buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: 'p0000001' }, people, unions }));
}

/** A seeded synthetic family: random sizes, 1–8 children, 1–5 generations, some daughters, some second wives. */
export function seededFamily(seed) {
  let s = seed * 7919 + 17;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const MEN_ = ['أحمد', 'محمد', 'علي', 'حسن', 'عبدالرحمن', 'خالد', 'يوسف', 'إبراهيم', 'عمر', 'طارق', 'فيصل', 'عبدالله', 'عماد الدين', 'سامي'];
  const WOMEN = ['فاطمة', 'مريم', 'زينب', 'نورة', 'سارة', 'هند', 'أمل', 'هيفاء', 'سلوى'];
  const people = {};
  const unions = {};
  let n = 0;
  let men = 0;
  const person = (ar, gender) => { const id = `p${String(++n).padStart(7, '0')}`; people[id] = { id, name: { ar }, gender }; if (gender === 'm') men++; return id; };
  const gens = 1 + Math.floor(rnd() * 5);
  const cap = 20 + Math.floor(rnd() * 90);
  const grow = (d) => {
    const id = person(MEN_[Math.floor(rnd() * MEN_.length)], 'm');
    const kids = [];
    if (d <= gens && (d === 1 || rnd() < 0.62) && men < cap) {
      const k = 1 + Math.floor(rnd() * 8);
      for (let i = 0; i < k && men < cap; i++) kids.push(rnd() < 0.3 ? person(WOMEN[Math.floor(rnd() * WOMEN.length)], 'f') : grow(d + 1));
      if (!kids.some((c) => people[c].gender === 'm')) kids.push(grow(d + 1));
    }
    const wives = kids.length ? 1 + (rnd() < 0.2 ? 1 : 0) : (rnd() < 0.25 ? 1 : 0);
    for (let w = 0; w < wives; w++) {
      const uid = `u${String(++n).padStart(7, '0')}`;
      unions[uid] = { id: uid, partners: [id, person(WOMEN[Math.floor(rnd() * WOMEN.length)], 'f')], children: w === 0 ? kids : [], status: 'married' };
    }
    return id;
  };
  const root = grow(0);
  return buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: root }, people, unions }));
}

/**
 * A seeded family of men with SEVERAL wives (as the reviewers' stress families): 2–4 generations, 1–4 wives per father,
 * his children spread over their mothers (some with no recorded mother), a divorced mother now and then, daughters.
 */
export function multiWifeFamily(seed) {
  let s = seed * 104729 + 7;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const MEN_ = ['أحمد', 'محمد', 'علي', 'حسن', 'عبدالرحمن', 'خالد', 'يوسف', 'إبراهيم', 'عمر', 'محمد علي', 'عبداللطيف', 'سامي'];
  const WOMEN = ['فاطمة', 'مريم', 'زينب', 'نورة', 'سارة', 'هند', 'أمل', 'هيفاء', 'سلوى', 'سَكِينة', 'بلقيس', 'لمياء'];
  const people = {};
  const unions = {};
  let n = 0;
  let men = 0;
  const person = (ar, gender) => { const id = `p${String(++n).padStart(7, '0')}`; people[id] = { id, name: { ar }, gender }; if (gender === 'm') men++; return id; };
  const union = (partners, children, status = 'married') => { const id = `u${String(++n).padStart(7, '0')}`; unions[id] = { id, partners, children, status }; };
  const gens = 2 + Math.floor(rnd() * 3);
  const cap = 10 + Math.floor(rnd() * 22);
  const grow = (d) => {
    const id = person(pick(MEN_), 'm');
    const kids = [];
    if (d <= gens && (d <= 1 || rnd() < 0.55) && men < cap) {
      for (let i = 1 + Math.floor(rnd() * 5); i > 0 && men < cap; i--) kids.push(rnd() < 0.3 ? person(pick(WOMEN), 'f') : grow(d + 1));
      if (!kids.some((c) => people[c].gender === 'm')) kids.push(grow(d + 1));
    }
    const nw = kids.length ? 1 + Math.floor(rnd() * 4) : (rnd() < 0.4 ? 1 : 0);
    const wives = Array.from({ length: nw }, () => person(pick(WOMEN), 'f'));
    const byW = wives.map(() => []);
    const none = [];
    for (const c of kids) (nw && rnd() > 0.1 ? byW[Math.floor(rnd() * nw)] : none).push(c);
    wives.forEach((w, i) => union([id, w], byW[i], rnd() < 0.12 && byW[i].length ? 'divorced' : 'married'));
    if (none.length) union([id], none);
    return id;
  };
  const root = grow(0);
  return buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: root }, people, unions }));
}

/**
 * A seeded family with everything a real one has: a line of ancestors with other children and wives beside the trunk, men
 * with several wives, DAUGHTERS WITH CHILDREN (now and then of two marriages, or with a husband nobody knows, or married to
 * a man of the family), children of an unrecorded gender or mother, long and unknown names.
 */
export function mixedFamily(seed) {
  let s = seed * 15485863 + 11;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const upTo = (k) => Math.floor(rnd() * (k + 1));
  const MEN_ = ['أحمد', 'محمد', 'علي', 'حسن', 'عبدالرحمن', 'خالد', 'يوسف', 'إبراهيم', 'عمر', 'محمد علي', 'عبداللطيف', 'سامي', 'زين العابدين علي', 'دان'];
  const WOMEN = ['فاطمة', 'مريم', 'زينب', 'نورة', 'سارة', 'هند', 'أمل', 'هيفاء', 'سلوى', 'سَكِينة', 'بلقيس', 'لمياء', 'فاطمة الزهراء', 'مي'];
  const people = {};
  const unions = {};
  let n = 0;
  const person = (gender, name = pick(gender === 'f' ? WOMEN : MEN_)) => { const id = `p${String(++n).padStart(7, '0')}`; people[id] = { id, ...(name ? { name: { ar: name } } : { nameStatus: 'unknown' }), ...(gender ? { gender } : {}) }; return id; };
  const union = (partners, children, status = 'married') => { const id = `u${String(++n).padStart(7, '0')}`; unions[id] = { id, partners, children, status }; };
  const gens = 1 + upTo(2);
  const cap = 25 + upTo(60);
  const single = [];
  const grow = (d, id = person('m')) => {
    if (d > gens || (d > 1 && rnd() > 0.6) || n > cap) { if (rnd() < 0.3) union([id, person('f')], []); else single.push([id, d]); return id; }
    const wives = Array.from({ length: rnd() < 0.7 ? 1 : 2 + upTo(2) }, () => person('f', rnd() < 0.08 ? '' : undefined));
    const kids = wives.map(() => []);
    const loose = [];
    for (let i = 1 + upTo(6); i > 0 && n < cap; i--) (rnd() < 0.07 ? loose : pick(kids)).push(rnd() < 0.42 ? daughter(d + 1) : rnd() < 0.03 ? person('') : grow(d + 1));
    wives.forEach((w, i) => union([id, w], kids[i], rnd() < 0.12 ? 'divorced' : 'married'));
    if (loose.length) union([id], loose);
    return id;
  };
  const daughter = (d) => {
    const id = person('f');
    if (rnd() > 0.45) return id;
    for (let m = rnd() < 0.15 ? 2 : 1; m > 0; m--) {
      const own = rnd() < 0.12 ? single.findIndex((x) => x[1] === d) : -1;
      const him = own >= 0 ? single.splice(own, 1)[0][0] : rnd() < 0.1 ? null : person('m');
      union(him ? [him, id] : [id], Array.from({ length: 1 + upTo(5) }, () => person(rnd() < 0.5 ? 'f' : 'm')), m > 1 ? 'divorced' : 'married');
    }
    return id;
  };
  // (the line above him: each a son of the one before, with other children and wives beside the trunk)
  let top = person('m');
  const root = top;
  for (let k = upTo(5); k > 0; k--) {
    const son = person('m');
    union(rnd() < 0.5 ? [top, person('f')] : [top], [son, ...Array.from({ length: upTo(2) }, () => person(rnd() < 0.4 ? 'f' : 'm'))]);
    top = son;
  }
  grow(0, top);
  return buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: root }, people, unions }));
}

/** What the kinds below are made with: the numbers of a seed, people and marriages, and the graph of them all. */
function maker(from) {
  let s = from;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const people = {};
  const unions = {};
  let n = 0;
  const id = (kind) => `${kind}${String(++n).padStart(7, '0')}`;
  return {
    rnd,
    pick: (a) => a[Math.floor(rnd() * a.length)],
    person: (ar, gender) => { const p = id('p'); people[p] = { id: p, name: { ar }, gender }; return p; },
    union: (partners, children) => { const u = id('u'); unions[u] = { id: u, partners, children, status: 'married' }; },
    graph: (root) => buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: root }, people, unions })),
  };
}

/**
 * A seeded family of many marriages: three brothers, the first with three to six wives, each a mother, and mostly with a
 * child of no recorded mother as well; every other son is married, and most of those have no children.
 */
export function manyWivesFamily(seed) {
  const { rnd, pick, person, union, graph } = maker(seed * 32452843 + 5);
  const him = () => person(pick(['علي', 'عمر', 'زيد', 'خالد', 'محمد', 'عبدالله', 'سعد', 'عبدالرحمن']), 'm');
  const her = () => person(pick(['هند', 'مي', 'فاطمة', 'ليلى', 'زينب', 'سارة', 'بلقيس']), 'f');
  const child = () => {
    const x = rnd();
    if (x < 0.15) return her();
    const son = him();
    if (x < 0.7) union([son, her()], x < 0.3 ? [him()] : []);
    return son;
  };
  const father = (wives, loose = 0) => {
    const man = him();
    if (loose) union([man], [child()]);
    for (let i = 0; i < wives; i++) union([man, her()], [child(), ...(rnd() < 0.5 ? [child()] : [])]);
    return man;
  };
  const root = person('سالم', 'm');
  union([root, her()], [father(3 + (seed % 4), rnd() < 0.75), father(1), father(1)]);
  return graph(root);
}

/**
 * A seeded family with much beside its trunk: one to three ancestors, each with other children of one wife or two and of no
 * recorded mother, and beside one of them a brother or a daughter of two to five marriages, to people with long names.
 */
export function ancestorsFamily(seed) {
  const { rnd, pick, person, union, graph } = maker(seed * 49979687 + 5);
  const him = () => person(pick(['علي', 'عمر', 'محمد', 'عبدالرحمن', 'إبراهيم', 'محمد علي', 'يوسف']), 'm');
  const her = () => person(pick(['هند', 'فاطمة', 'زينب', 'مريم', 'نورة', 'فاطمة الزهراء']), 'f');
  const some = (most) => Array.from({ length: Math.floor(rnd() * (most + 1)) }, () => (rnd() < 0.3 ? her() : him()));
  const married = () => {
    const woman = rnd() < 0.5;
    const one = person(woman ? 'فاطمة الزهراء' : 'محمد علي', woman ? 'f' : 'm');
    for (let k = 2 + Math.floor(rnd() * 4); k > 0; k--) {
      const other = woman ? person(pick(['عبدالرحمن محمد', 'محمد عبدالله', 'عبدالله محمد']), 'm') : person(pick(['نورة الزهراء', 'أم كلثوم', 'فاطمة الزهراء']), 'f');
      union([other, one], woman ? [him()] : k === 2 ? [him()] : []);
    }
    return one;
  };
  let man = him();
  const root = man;
  const line = 1 + (seed % 3);
  for (let k = 0; k < line; k++) {
    const heir = him();
    const wives = 1 + Math.floor(rnd() * 2);
    for (let w = 0; w < wives; w++) union([man, her()], [...(w ? [] : [heir]), ...(k === line - 1 && !w ? [married()] : []), ...some(2)]);
    union([man], [...some(2), him()]);
    man = heir;
  }
  // (the crown: his sons' sons)
  union([man, her()], [0, 1].map(() => { const son = him(); union([son, her()], [him(), him(), ...some(1)]); return son; }));
  return graph(root);
}

/**
 * A seeded family that forks: up to three generations, then two or three sons, each with a long line of his own before it
 * branches — or forks again, as that of «شجرة السادة آل البيت» does —, here and there with a brother or a sister beside it.
 */
export function forkedFamily(seed) {
  const { rnd, pick, person, union, graph } = maker(seed * 86028121 + 5);
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const him = () => person(pick(['علي', 'عمر', 'محمد', 'عبدالرحمن', 'إبراهيم', 'محمد علي', 'يوسف', 'عبدالله الرضا']), 'm');
  const her = () => person(pick(['هند', 'فاطمة', 'زينب', 'مريم', 'فاطمة الزهراء']), 'f');
  const father = (children) => { const man = him(); union([man, her()], children); return man; };
  const line = (generations, top) => (generations ? father([line(generations - 1, top), ...(rnd() < 0.2 ? [rnd() < 0.5 ? him() : her()] : [])]) : father(top()));
  const crown = () => Array.from({ length: int(2, 6) }, () => (rnd() < 0.5 ? father(rnd() < 0.5 ? [him()] : [him(), him()]) : him()));
  const fork = () => [line(int(4, 6), crown), line(int(4, 6), crown)];
  return graph(line(int(0, 3), () => Array.from({ length: int(2, 3) }, () => line(int(3, 9), rnd() < 0.3 ? fork : crown))));
}
