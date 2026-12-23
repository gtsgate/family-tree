// Tests for js/core/special-trees.js — «شجرة السادة آل البيت» (config.json "specialTrees"): the Imams in their order
// with their numbers, the line through the daughter of "through" — and how the general engine of the home trees
// (js/views/tree-layout.js) draws it: a base trunk from the Prophet ﷺ up to علي and فاطمة (one couple box in the men's
// colours), then a fork into the big trunks of their sons — الحسن المجتبى's (the Idrisi Hasani line of آل الزواوي, up to
// محمد الزواوي and his children) and الحسين الشهيد's, which forks again at جعفر الصادق (موسى الكاظم … أحمد صدقي, علي
// العريضي … عبدالله) — every man of the line a name or a leaf (no grouping, no link cards), الحسن العسكري and محمد
// المهدي (11, 12) a side branch beside علي الهادي; the config checks; missing or wrong ids left out safely; the general
// rule of short side families on synthetic ones; and the home page's treatment (homeView, the order and hide keys;
// owner.js patchHome).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { normalizeData } from '../js/core/schema.js';
import { buildGraph } from '../js/core/graph.js';
import { specialTreeConfigs, resolveSpecialTree, specialTrees, specialTreeWarnings, specialHideKeys, specialOrderKey, numberText, TREE_ID_RE } from '../js/core/special-trees.js';
import { familyTrees, familyBridges, homeView, homeSpecials, homeOrderFor, treeHiddenBy, homeHidden, hasCrown, hideKeyOf, orderKeyOf, trunkLine, forkOf, FORK_MIN, shortFamily, SHORT_MAX } from '../js/views/home-tree.js';
import { layoutFamily } from '../js/views/tree-layout.js';
import { imamNumber, imamRole } from '../js/views/tree-draw.js';
import { treeProblems } from './home-tree-rules.mjs';
import { synthGraph, man } from './home-tree-helpers.mjs';
import { patchHome } from '../js/owner.js';
import { homeConfigWarnings } from '../scripts/validate-data.mjs';

const read = (f) => JSON.parse(readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8'));
const raw = read('./fixtures/family.json');
const CONFIG = read('../config.json');
const G = buildGraph(normalizeData(raw));
const ENTRY = CONFIG.specialTrees.find((x) => x.id === 'ahl-al-bayt');
const ROOT = ENTRY.root;
const IMAMS = ENTRY.imams;
const FATIMA = 'pk7bry62';
const ALI = 'pesyxd0p';
const AQEEL = 'p4un24wu';
const ZAWAWI = 'pgwcl9rj'; // محمد الزواوي
const ar = (p) => p?.name?.ar;
const entry = (over = {}) => ({ ...specialTreeConfigs({ specialTrees: [ENTRY] })[0], ...over });

/** The male line of the tree in the data: the root, the husband of the daughter it passes through, and every man
 * descending from her through sons only (a daughter's children belong to her husband's family). */
function maleLine(g = G) {
  const men = new Set([ROOT, ALI]);
  const stack = [...(g.children(FATIMA) || [])].filter((c) => c.gender === 'm').map((c) => c.id);
  while (stack.length) {
    const id = stack.pop();
    if (men.has(id)) continue;
    men.add(id);
    for (const c of g.children(id) || []) if (c.gender === 'm') stack.push(c.id);
  }
  return men;
}
/** The women of the line, counted as on every tree: the daughters of its men (and of فاطمة), the wives of its men who
 * are walked (علي, her husband, is counted among the men but his other wives are not of this line) — a divorced wife
 * with no children from that marriage left the family. */
function lineWomen(g = G) {
  const out = new Set();
  for (const id of [...maleLine(g)].filter((x) => x !== ALI).concat(FATIMA)) {
    for (const c of g.children(id) || []) if (c.gender === 'f') out.add(c.id);
    if (id === FATIMA) continue;
    for (const s of g.spouses(id) || []) {
      if (s.person?.gender !== 'f') continue;
      if (s.union?.status === 'divorced' && !(g.childrenOfUnion(s.union.id) || []).length) continue;
      out.add(s.person.id);
    }
  }
  return out;
}
/** Everyone the model of a tree draws: its trunks' names (a couple: both), side shoots, crowns — forks included. */
function drawnOf(fam) {
  const out = [];
  const walk = (f) => {
    for (const p of f.chain) { out.push(p); if (f.husbands?.get(p.id)) out.push(f.husbands.get(p.id)); }
    const crown = (items) => { for (const it of items) { out.push(it.p, ...(it.wives || []).map((w) => w.p)); crown(it.children || []); } };
    for (const x of f.side) crown(x.items);
    crown(f.items);
    for (const k of f.forks || []) walk(k);
  };
  walk(fam);
  return out;
}

describe('special trees — «شجرة السادة آل البيت» on the real data', () => {
  const s = resolveSpecialTree(G, entry());
  test('every id of the config is in the data; the root is the Prophet ﷺ, with his honorific; the line passes through his daughter', () => {
    for (const id of [ROOT, ...IMAMS, ...ENTRY.through]) assert.ok(G.person(id), `${id} is not in family.json`);
    assert.equal(ar(G.person(ROOT)), 'محمد');
    assert.equal(G.person(ROOT).nickname.ar, 'صلى الله عليه وآله وسلم');
    assert.deepEqual(ENTRY.through, [FATIMA]);
    assert.deepEqual(s.through.map(ar), ['فاطمة الزهراء']);
    assert.ok(G.children(ROOT).some((c) => c.id === FATIMA));
    assert.equal(ENTRY.lines, undefined, 'no "lines": every member is drawn');
  });
  test('the Imams in their order, numbered by their place in the list; the list is data-driven (12 today)', () => {
    assert.equal(s.imams.length, IMAMS.length);
    assert.equal(s.imams.length, 12);
    assert.deepEqual(s.imams.map((x) => x.n), IMAMS.map((_, i) => i + 1));
    assert.deepEqual(s.imams.map((x) => x.p.id), IMAMS);
    assert.deepEqual([...s.numbers], IMAMS.map((id, i) => [id, i + 1]));
    assert.deepEqual(s.imams.map((x) => ar(x.p)), ['علي بن أبي طالب', 'الحسن المجتبى', 'الحسين الشهيد', 'علي السجاد', 'محمد الباقر', 'جعفر الصادق', 'موسى الكاظم', 'علي الرضا', 'محمد الجواد', 'علي الهادي', 'الحسن العسكري', 'محمد المهدي']);
    assert.equal(G.father(IMAMS[11]).id, IMAMS[10], 'محمد المهدي is the son of الحسن العسكري');
  });
  test('specialTrees(config) → the one tree, with its key; hide keys are its own id (never its root)', () => {
    const list = specialTrees(G, CONFIG);
    assert.equal(list.length, 1);
    assert.equal(list[0].key, 'tree:ahl-al-bayt');
    assert.deepEqual(list[0].title, { ar: 'شجرة السادة آل البيت', en: 'The Ahl al-Bayt tree' });
    assert.deepEqual(list[0].short, { ar: 'آل البيت', en: 'Ahl al-Bayt' });
    assert.deepEqual(specialHideKeys(list[0]), ['ahl-al-bayt', 'tree:ahl-al-bayt']);
    assert.equal(specialOrderKey('ahl-al-bayt'), 'tree:ahl-al-bayt');
  });
  test('the config as it stands raises no warning', () => {
    assert.deepEqual(specialTreeWarnings(CONFIG.specialTrees, raw, G), []);
  });
});

describe('special trees — drawn by the general rules (home-tree.js buildFamily)', () => {
  for (const [opt, show] of [['men', {}], ['daughters', { daughters: true }], ['wives', { wives: true }], ['both', { wives: true, daughters: true }]]) {
    const [sp] = homeSpecials(G, CONFIG, show);
    test(`${opt}: the base trunk from the Prophet ﷺ to فاطمة, then a fork into the trunks of الحسن and الحسين — الحسين's forking again at جعفر الصادق — each with its crown`, () => {
      assert.deepEqual(sp.chain.map(ar), ['محمد', 'فاطمة الزهراء']);
      assert.equal(sp.husbands.get(FATIMA).id, ALI, 'فاطمة is drawn with علي (at the fork too: their sons are its trunks)');
      assert.deepEqual(sp.side, [], 'her sons are the trunks of the fork');
      assert.deepEqual(sp.items, [], 'no crown at the fork: its trunks carry on');
      assert.deepEqual(sp.forks.map((f) => ar(f.head)), ['الحسن المجتبى', 'الحسين الشهيد'], 'the first-born first');
      const [hasan, hussein] = sp.forks;
      // الحسن's line (the Idrisi Hasani line of آل الزواوي): one long trunk up to محمد الزواوي, his children its crown
      assert.deepEqual([ar(hasan.chain[0]), hasan.top.id, hasan.chain.length], ['الحسن المجتبى', ZAWAWI, 35]);
      assert.deepEqual(hasan.items.map((it) => ar(it.p)), show.daughters ? ['فيصل', 'لينة'] : ['فيصل']);
      assert.deepEqual(hasan.side.map((x) => [x.person.id, x.items.map((it) => `${ar(it.p)}/${it.cat}`)]), show.wives ? [[ZAWAWI, ['لجين/wife']]] : []);
      assert.ok(hasan.crown && !hasan.forks);
      // الحسين's line: a trunk up to جعفر الصادق, where it forks again
      assert.deepEqual(hussein.chain.map(ar), ['الحسين الشهيد', 'علي السجاد', 'محمد الباقر', 'جعفر الصادق']);
      assert.deepEqual([hussein.items, hussein.side], [[], []]);
      assert.equal(hussein.forks.length, 2);
      const [kazim, uraidhi] = hussein.forks;
      assert.deepEqual([ar(kazim.chain[0]), ar(kazim.top), kazim.chain.length], ['موسى الكاظم', 'أحمد صدقي', 32]);
      // (الحسن العسكري's family is short — he and his son محمد المهدي: a side branch beside علي الهادي, whose trunk goes
      // on through جعفر الزكي's long line)
      assert.deepEqual(kazim.side.map((x) => [ar(x.person), x.items.map((it) => [ar(it.p), ...(it.children || []).map((c) => ar(c.p))].join(' > '))]), [['علي الهادي', ['الحسن العسكري > محمد المهدي']]]);
      assert.ok(kazim.chain.some((p) => ar(p) === 'جعفر الزكي'));
      assert.deepEqual(kazim.items.map((it) => ar(it.p)), show.daughters ? ['أسماء', 'سمية', 'زهراء', 'طارق', 'هشام', 'أفنان', 'زلفى', 'تسنيم'] : ['طارق', 'هشام']);
      // the sons carry their children; a daughter's children are her husband's family's (زلفى's: on آل عالم's tree)
      assert.deepEqual(kazim.items.filter((it) => it.children?.length).map((it) => ar(it.p)), ['طارق', 'هشام']);
      assert.ok(kazim.items.every((it) => it.p.gender === 'm' || !it.children?.length));
      assert.deepEqual([ar(uraidhi.chain[0]), uraidhi.top.id, uraidhi.chain.length], ['علي العريضي', AQEEL, 34]);
      assert.deepEqual(uraidhi.items.map((it) => ar(it.p)), ['خالد'], 'a line that never branches: its last man is its crown');
      assert.ok(!kazim.forks && !uraidhi.forks);
    });
    test(`${opt}: every man of the line is drawn, once — none grouped, none left out`, () => {
      const drawn = drawnOf(sp);
      const men = drawn.filter((p) => p.gender === 'm').map((p) => p.id);
      assert.equal(new Set(men).size, men.length, 'nobody twice');
      assert.deepEqual(new Set(men), maleLine());
      assert.equal(men.length, 117);
      assert.ok(drawn.some((p) => p.id === FATIMA));
      // the header counts them, as on every tree («117 رجلاً · 18 امرأة»): the men drawn, and the women of the line —
      // its men's daughters and wives (and فاطمة's daughters), not the Imams
      // (and «أبناء البنات»: زلفى's four children, on آل عالم's tree in their own father's line)
      assert.deepEqual(sp.stats, { men: men.length, women: lineWomen().size, grand: 4, gens: 41 });
    });
  }
  test('the general rules: a man whose other sons have no children, or a short family, does not end the trunk; a fork needs long lines', () => {
    const line = trunkLine(G, G.person('ptubwvn5')); // موسى الكاظم
    assert.equal(line.length, 32);
    assert.ok(line.some((p) => ar(p) === 'علي الهادي') && !line.some((p) => ar(p) === 'الحسن العسكري'));
    assert.deepEqual(forkOf(G, G.person('pjknjm7z')).map(ar), ['موسى الكاظم', 'علي العريضي']);
    assert.deepEqual(forkOf(G, G.person(FATIMA)).map(ar), ['الحسن المجتبى', 'الحسين الشهيد'], 'فاطمة: two long lines — a fork');
    assert.deepEqual(trunkLine(G, G.person(ROOT), { through: new Set([FATIMA]) }).map(ar), ['محمد', 'فاطمة الزهراء']);
    assert.equal(forkOf(G, G.person('pxzjtpni')), null, 'علي الهادي: one long line and a short family — no fork');
    assert.ok(shortFamily(G, G.person(IMAMS[10])), 'الحسن العسكري: he and his son — a short family');
    const at = line.findIndex((p) => p.id === 'pxzjtpni');
    assert.equal(ar(line[at + 1]), 'جعفر الزكي', 'the trunk goes on through جعفر الزكي');
    assert.ok(!shortFamily(G, line[at + 1]));
    assert.equal(FORK_MIN, 4);
    // (without "through", the root's own family stops at him: the family trees follow sons)
    const plain = familyTrees(G, {}).find((f) => f.head.id === ROOT);
    assert.deepEqual(plain.chain.map(ar), ['محمد']);
    assert.ok(!plain.forks && !hasCrown(plain));
  });
  test('the general rule (synthetic families): a short family beside a long line is a side branch; else a crown or a fork, as before', () => {
    // أحمد's sons: محمد, whose line goes on long (محمد → علي → حسن → عبدالرحمن, then خالد and يوسف: FORK_MIN names before
    // it branches), and إبراهيم, with a family of his own
    const longLine = () => man(1, [man(2, [man(3, [man(4, [man(5), man(6)])])])]);
    const famOf = (spec, show = {}) => familyTrees(synthGraph(spec), show)[0];
    const sideOf = (f) => f.side.map((x) => [ar(x.person), x.items.map((it) => [ar(it.p), ...(it.children || []).map((c) => ar(c.p))].join(' > '))]);
    // a short family: he and one son → a side branch beside أحمد, the trunk going on up the long line
    let f = famOf(man(0, [longLine(), man(7, [man(8)])]));
    assert.deepEqual(f.chain.map(ar), ['أحمد', 'محمد', 'علي', 'حسن', 'عبدالرحمن']);
    assert.deepEqual(sideOf(f), [['أحمد', ['إبراهيم > عمر']]]);
    assert.deepEqual(f.items.map((it) => ar(it.p)), ['خالد', 'يوسف']);
    // as many as SHORT_MAX people (he and three children; his daughter counts, drawn with the option): still short
    assert.equal(SHORT_MAX, 4);
    f = famOf(man(0, [longLine(), man(7, [man(8), man(9)], { daughters: 1 })]), { daughters: true });
    assert.equal(sideOf(f)[0][1][0].split(' > ').length, 4);
    // not short — three generations, or more than SHORT_MAX people (a daughter not drawn counts too) — the trunk ends
    // at أحمد, a crown as before
    for (const other of [man(7, [man(8, [man(9)])]), man(7, [man(8), man(9), man(10), man(11)]), man(7, [man(8), man(9), man(10)], { daughters: 1 })]) {
      f = famOf(man(0, [longLine(), other]));
      assert.deepEqual(f.chain.map(ar), ['أحمد']);
      assert.deepEqual(f.side, []);
    }
    // a short family beside a line that branches soon (not long): a crown as before
    f = famOf(man(0, [man(1, [man(2, [man(3), man(4)])]), man(7, [man(8)])]));
    assert.deepEqual(f.chain.map(ar), ['أحمد']);
    // two long lines and a short family: a fork, the short family beside the man at the fork
    f = famOf(man(0, [longLine(), longLine(), man(7, [man(8)])]));
    assert.equal(f.forks.length, 2);
    assert.deepEqual(sideOf(f), [['أحمد', ['إبراهيم > عمر']]]);
    // laid out: beside the trunk, his children climb from his tag — from his wife's pill, when she is drawn —, as every family's
    for (const [spec, show] of [[man(0, [longLine(), man(7, [man(8)])]), {}], [man(0, [longLine(), man(7, [man(8), man(9)], { daughters: 1 })]), { daughters: true, wives: true }], [man(0, [longLine(), longLine(), man(7, [man(8)])]), {}]]) {
      for (const [l, rtl] of [['ar', true], ['en', false]]) {
        const lay = layoutFamily(famOf(spec, show), { rtl, lang: l });
        const father = lay.items.find((it) => it.side && it.p.name.ar === 'إبراهيم');
        assert.equal(father.kind, 'tag');
        const his = lay.items.filter((it) => it.kind === 'leaf' && it.rel?.id === father.p.id);
        assert.equal(his.length, show.daughters ? 3 : 1, `${l}: every child of his is drawn`);
        const from = lay.bunches.find((b) => b.members.includes(his[0]));
        assert.deepEqual(new Set(from.members), new Set(his));
        assert.equal(from.father, show.wives ? father.wives[0] : father);
        for (const c of his) assert.ok(c.y < father.y && Math.sign(c.x) === Math.sign(father.x), `${l}: ${c.text} above him, on his side of the trunk`);
        assert.deepEqual(treeProblems(lay, { rtl }), {}, l);
      }
    }
  });
  test('the general rule (synthetic families): forks nest — a trunk of a fork that forks again carries trunks of its own, each with its crown', () => {
    // أحمد's sons: محمد, a long line with its crown, and the line of a later son that forks again after FORK_MIN names
    // (with a short family beside its first man)
    const longLine = () => man(1, [man(2, [man(3, [man(4, [man(5), man(6)])])])]);
    const spec = man(0, [longLine(), man(9, [man(10, [man(11, [man(12, [man(13, [longLine(), longLine()])])])]), man(7, [man(8)])])]);
    for (const show of [{}, { wives: true, daughters: true }]) {
      const fam = familyTrees(synthGraph(spec), show)[0];
      assert.equal(fam.chain.length, 1);
      assert.equal(fam.forks.length, 2);
      const [first, second] = fam.forks;
      assert.ok(first.items.length && !first.forks, 'the first-born: a long line and its crown');
      assert.equal(second.chain.length, 5);
      assert.equal(second.forks.length, 2, 'the second son\'s line forks again');
      assert.deepEqual(second.side.flatMap((x) => x.items.filter((it) => it.children?.length).map((it) => [x.person.id, it.children.length])), [[second.chain[0].id, 1]], 'its short family beside its first man');
      assert.ok(second.forks.every((k) => k.items.length && !k.forks));
      for (const [l, rtl] of [['ar', true], ['en', false]]) {
        const lay = layoutFamily(fam, { rtl, lang: l });
        assert.equal(lay.parts.length, 5);
        assert.equal(lay.trunks.length, 5);
        const k = lay.parts.findIndex((pt) => pt.carrier);
        assert.ok(k > 0 && lay.parts.filter((pt) => pt.carrier).length === 1);
        assert.deepEqual(lay.parts.map((pt) => pt.from ?? null), lay.parts.map((pt, i) => (i === 0 ? null : i === k + 1 || i === k + 2 ? k : 0)));
        assert.equal(lay.parts[k].lay.names.length, 5);
        assert.ok(lay.fades[k] && lay.fades.filter(Boolean).length === 1);
        // the first-born on the side read first at both forks; the second fork on its own side of the first-born's trunk
        for (const [from, firstBorn] of [[0, first], [k, second.forks[0]]]) {
          const kids = lay.parts.filter((pt, i) => i && pt.from === from);
          const fb = kids.find((pt) => pt.lay.fam.head.id === firstBorn.head.id);
          assert.equal(fb.dx, (rtl ? Math.max : Math.min)(...kids.map((pt) => pt.dx)), `${l}: the fork at part ${from}`);
        }
        const hisSide = (pt) => Math.sign(pt.dx - lay.parts.find((q) => q.lay.fam.head.id === first.head.id).dx);
        assert.ok([k, k + 1, k + 2].every((i) => hisSide(lay.parts[i]) === (rtl ? -1 : 1)), 'the second fork beside the first-born\'s trunk, on its own side');
        // every part keeps every rule, and nothing of one part touches another or its trunk
        assert.deepEqual(treeProblems(lay, { rtl }), {}, l);
        // (the check is not blind to a nested fork: its two trunks in each other's place, one moved onto the other)
        const [one, two] = [k + 1, k + 2].map((i) => lay.parts[i].dx);
        const at = (dx1, dx2) => ({ ...lay, parts: lay.parts.map((pt, i) => (i === k + 1 ? { ...pt, dx: dx1 } : i === k + 2 ? { ...pt, dx: dx2 } : pt)) });
        assert.ok(treeProblems(at(two, one), { rtl, only: ['sides'] }).sides);
        assert.ok(treeProblems(at(one, one + 20), { rtl, only: ['apart'] }).apart);
        assert.ok(treeProblems({ ...lay, trunks: lay.trunks.map((d, i) => (i === k + 2 ? lay.trunks[k + 1] : d)) }, { rtl, only: ['trunk'] }).trunk);
      }
    }
  });
});

describe('special trees — the drawing (tree-layout.js layoutFamily, layoutForked)', () => {
  for (const [l, rtl] of [['ar', true], ['en', false]]) {
    for (const [opt, show] of [['men', {}], ['both', { wives: true, daughters: true }]]) {
      test(`${l} ${opt}: a base trunk forking into الحسن's trunk and الحسين's, which forks again: three trunks of names with their crowns, the first-born on the side read first at each fork; every rule kept`, () => {
        const [sp] = homeSpecials(G, CONFIG, show);
        const lay = layoutFamily(sp, { rtl, lang: l });
        // (nested forks flattened: the base, then each trunk of the fork — a trunk that forks again followed by its own)
        assert.equal(lay.parts.length, 5);
        assert.equal(lay.trunks.length, 5);
        const base = lay.parts[0];
        const partOf = (name) => lay.parts.find((pt) => ar(pt.lay.names[pt.lay.names.length - 1].p) === name);
        const [hasan, hussein, kazim, uraidhi] = ['الحسن المجتبى', 'الحسين الشهيد', 'موسى الكاظم', 'علي العريضي'].map(partOf);
        const at = (pt) => lay.parts.indexOf(pt);
        assert.deepEqual(base.lay.names.map((n) => ar(n.p)), ['فاطمة الزهراء', 'محمد']);
        assert.deepEqual(hussein.lay.names.map((n) => ar(n.p)), ['جعفر الصادق', 'محمد الباقر', 'علي السجاد', 'الحسين الشهيد']);
        assert.equal(lay.names.length, 2 + 35 + 4 + 32 + 34);
        // who rises from whom: الحسن and الحسين from the base, موسى الكاظم and علي العريضي from الحسين — whose trunk
        // carries them (a collar under their feet, fading out over them), not a crown
        assert.deepEqual([hasan, hussein, kazim, uraidhi].map((pt) => pt.from), [0, 0, at(hussein), at(hussein)]);
        assert.deepEqual([hasan, hussein, kazim, uraidhi].map((pt) => !!pt.carrier), [false, true, false, false]);
        assert.ok(lay.fades[at(hussein)] && !lay.fades[at(hasan)] && !lay.fades[at(kazim)] && !lay.fades[at(uraidhi)]);
        assert.deepEqual(lay.parts.map((pt) => pt.lay.items.filter((it) => !it.side).length > 0), lay.parts.map((pt, i) => i > 0 && !pt.carrier), 'a crown on every trunk that does not fork');
        assert.deepEqual(hasan.lay.items.filter((it) => !it.side && it.rel?.id === ZAWAWI && it.cat !== 'wife').map((it) => it.p.id).sort(), hasan.lay.fam.items.map((it) => it.p.id).sort());
        assert.deepEqual(lay.parts.map((pt) => !!pt.lay.crown), lay.parts.map((pt, i) => i > 0 && !pt.carrier), 'one crown on each of them, none on the others');
        assert.equal(hasan.lay.names[0].p.id, ZAWAWI, 'the trunk of الحسن up to محمد الزواوي, his children its crown');
        // the first-born on the side read first (the right in Arabic), at each fork; each trunk rises from the top of
        // the one it forks from, and الحسين's own fork stays on his side of الحسن's trunk
        assert.equal(Math.sign(hasan.dx - hussein.dx), rtl ? 1 : -1);
        assert.equal(Math.sign(kazim.dx - uraidhi.dx), rtl ? 1 : -1);
        assert.ok([kazim, uraidhi].every((pt) => Math.sign(hasan.dx - pt.dx) === (rtl ? 1 : -1)));
        assert.ok(hasan.dy + hasan.lay.trunkH < 0 && hussein.dy + hussein.lay.trunkH < 0, 'the trunks of the fork rise from the top of the base');
        assert.ok(kazim.dy + kazim.lay.trunkH < hussein.dy && uraidhi.dy + uraidhi.lay.trunkH < hussein.dy, 'the trunks of the second fork rise from the top of the trunk of الحسين');
        // the couple box: at the top of the base (where the first fork starts), علي first (the side read first), both of
        // the line; الحسن المجتبى (2) at the foot of his trunk
        const couple = base.lay.names[0];
        assert.ok(couple.couple, 'the couple box tops the base');
        assert.deepEqual(couple.couple.map((x) => x.p.id), [ALI, FATIMA]);
        assert.equal(Math.sign(couple.couple[0].cx), rtl ? 1 : -1);
        assert.equal(couple.couple[0].num, 1);
        assert.notEqual(couple.joint, null, 'a dot where they meet');
        assert.equal(hasan.lay.names[hasan.lay.names.length - 1].num, 2);
        // numbers: every Imam's name carries his number — on the trunk, a couple box or a leaf
        const nums = new Map();
        for (const n of lay.names) { if (n.num) nums.set(n.p.id, n.num); for (const x of n.couple || []) if (x.num) nums.set(x.p.id, x.num); }
        for (const it of lay.items) if (sp.numbers.get(it.p.id)) nums.set(it.p.id, sp.numbers.get(it.p.id));
        assert.deepEqual([...nums.keys()].sort(), [...IMAMS].sort());
        // the root's honorific under his name
        const root = base.lay.names[base.lay.names.length - 1];
        assert.equal(root.sub.join(' '), l === 'ar' ? 'صلى الله عليه وآله وسلم' : 'Peace and blessings be upon him and his family');
        // each part's own rules, and how they are put together
        assert.deepEqual(treeProblems(lay, { rtl }), {});
        // the side branch beside علي الهادي: الحسن العسكري (11), and his son محمد المهدي (12) on a stem out of his tag
        const hadi = kazim.lay.names.find((n) => ar(n.p) === 'علي الهادي');
        const [askari, mahdi] = [IMAMS[10], IMAMS[11]].map((id) => kazim.lay.items.find((it) => it.p.id === id));
        assert.ok(askari.side && mahdi.side && askari.rel === hadi.p && mahdi.rel === askari.p);
        assert.equal(kazim.lay.bunches.find((b) => b.members.includes(mahdi)).father, askari);
        const next = kazim.lay.names[kazim.lay.names.indexOf(hadi) + 1];
        const [, from] = kazim.lay.wood.find((w) => w.to === askari).pts[0];
        assert.ok(from > hadi.y && from < next.y && Math.abs(askari.y - hadi.y) < 12 && mahdi.y < askari.y, 'out of the trunk between his father\'s name and his grandfather\'s, level with his father, his son above him');
        assert.deepEqual([askari, mahdi].map((it) => [it.num, sp.numbers.get(it.p.id)]), [[11, 11], [12, 12]]);
        assert.ok(kazim.lay.names.some((n) => ar(n.p) === 'أحمد صدقي'), 'the trunk still reaches أحمد صدقي');
      });
    }
  }
  test('beside the first fork — a third son of فاطمة الزهراء with three sons, or زينب with four children (synthetic): off the trunks that rise there, and off her name', () => {
    const withChild = (child, partners, children) => {
      const data = JSON.parse(JSON.stringify(raw));
      const [one, ...others] = [child, ...partners, ...children].map(([name, gender], i) => { const id = `pforktest${i}`; data.people[id] = { id, name: { ar: name }, gender }; return id; });
      Object.values(data.unions).find((u) => u.partners.includes(FATIMA)).children.push(one);
      data.unions.uforktest = { id: 'uforktest', partners: [one, ...others.slice(0, partners.length)], children: others.slice(partners.length), status: 'married' };
      return buildGraph(normalizeData(data));
    };
    const [aoun, muhammad, ali] = ['عون', 'محمد', 'علي'].map((name) => [name, 'm']);
    const son = withChild(['العباس', 'm'], [], [aoun, muhammad, ali]);
    const daughter = withChild(['زينب', 'f'], [['عبدالله', 'm']], [aoun, muhammad, ali, ['أم كلثوم', 'f']]);
    for (const [g, show, lang, fit, beside] of [[son, {}, 'ar', 'phone', 4], [son, {}, 'en', 'wide', 4], [daughter, { grand: true }, 'ar', 'half', 5], [daughter, { grand: true }, 'en', 'phone', 5], [daughter, { wives: true, daughters: true, grand: true }, 'ar', 'wide', 6]]) {
      const lay = layoutFamily(homeSpecials(g, CONFIG, show)[0], { rtl: lang === 'ar', lang, fit });
      assert.equal(lay.parts[0].lay.items.length, beside, 'beside her name');
      assert.deepEqual(treeProblems(lay, { rtl: lang === 'ar' }), {}, `${lang}, ${fit}`);
    }
  });
  test('numbers: Arabic-Indic digits in Arabic; ordinal roles up to the twelfth, then «الإمام رقم ١٣»', () => {
    assert.equal(imamNumber(11, 'ar'), '١١');
    assert.equal(imamNumber(11, 'en'), '11');
    assert.equal(numberText(7, 'ar'), '٧');
    assert.equal(imamRole(12).length > 0, true);
    assert.ok(/13/.test(imamRole(13)));
  });
});

describe('special trees — missing and wrong ids are left out safely', () => {
  test('an Imam missing from the data: the others keep their numbers', () => {
    const imams = IMAMS.slice();
    imams[3] = 'pnobody00'; // (Imam 4, علي السجاد)
    const s = resolveSpecialTree(G, entry({ imams }));
    assert.equal(s.imams.length, 11);
    assert.deepEqual(s.imams.map((x) => x.n), [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12]);
    assert.equal(s.numbers.get(IMAMS[4]), 5);
  });
  test('a root not in the data → no tree; malformed entries are dropped', () => {
    assert.equal(resolveSpecialTree(G, entry({ root: 'pnobody00' })), null);
    assert.deepEqual(specialTrees(G, { specialTrees: [{ ...ENTRY, root: 'pnobody00' }] }), []);
    const list = specialTreeConfigs({ specialTrees: [null, 7, { id: 'x y', root: ROOT, title: 'T' }, { id: 'ok-tree', root: 'nope', title: 'T' }, { id: 'no-title', root: ROOT }, { id: 'ok-tree', root: ROOT, title: 'T', imams: 'x', through: [FATIMA, 3] }, { id: 'ok-tree', root: ROOT, title: 'Again' }] });
    assert.deepEqual(list, [{ id: 'ok-tree', root: ROOT, title: { ar: 'T', en: 'T' }, short: { ar: 'T', en: 'T' }, imams: [], through: [FATIMA] }]);
    assert.deepEqual(specialTreeConfigs({}), []);
    assert.deepEqual(specialTreeConfigs(null), []);
  });
  test('the header counts the men the tree draws: a husband of a "through" daughter it does not draw is not counted (synthetic)', () => {
    const P = (n, ar, gender) => [`p${String(n).padStart(7, '0')}`, { id: `p${String(n).padStart(7, '0')}`, name: { ar }, gender }];
    const U = (n, a, b, children) => [`u${String(n).padStart(7, '0')}`, { id: `u${String(n).padStart(7, '0')}`, partners: [a, b], children, status: 'married' }];
    const graphOf = (people, unions) => buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: people[0][0] }, people: Object.fromEntries(people), unions: Object.fromEntries(unions) }));
    const cfg = (root, daughter) => ({ specialTrees: [{ id: 'syn-tree', root, title: 'T', through: [daughter], imams: [] }] });
    const menDrawn = (sp) => new Set(drawnOf(sp).filter((p) => p.gender === 'm').map((p) => p.id)).size;
    const id = (n) => `p${String(n).padStart(7, '0')}`;
    // (a) the daughter the line passes through has only a daughter: her husband is not on the tree
    let g = graphOf([P(1, 'أحمد', 'm'), P(2, 'فاطمة', 'f'), P(3, 'علي', 'm'), P(4, 'مريم', 'f'), P(5, 'زينب', 'f')], [U(1, id(1), id(5), [id(2)]), U(2, id(3), id(2), [id(4)])]);
    for (const show of [{}, { wives: true, daughters: true }]) {
      const [sp] = homeSpecials(g, cfg(id(1), id(2)), show);
      assert.equal(sp.stats.men, menDrawn(sp), JSON.stringify(sp.stats));
    }
    // (b) two husbands: the line goes on long through the first's son; the second's son has no children
    const line = [6, 7, 8, 9, 10].map((n) => P(n, 'محمد', 'm'));
    g = graphOf([P(1, 'أحمد', 'm'), P(2, 'فاطمة', 'f'), P(3, 'علي', 'm'), P(4, 'عمر', 'm'), P(5, 'زينب', 'f'), ...line, P(11, 'خالد', 'm'), P(12, 'يوسف', 'm'), P(13, 'حسن', 'm')],
      [U(1, id(1), id(5), [id(2)]), U(2, id(3), id(2), [id(6)]), U(3, id(4), id(2), [id(13)]), U(4, id(6), null, [id(7)]), U(5, id(7), null, [id(8)]), U(6, id(8), null, [id(9)]), U(7, id(9), null, [id(10)]), U(8, id(10), null, [id(11), id(12)])].map(([k, u]) => [k, { ...u, partners: u.partners.filter(Boolean) }]));
    for (const show of [{}, { wives: true, daughters: true }]) {
      const [sp] = homeSpecials(g, cfg(id(1), id(2)), show);
      assert.equal(sp.stats.men, menDrawn(sp), JSON.stringify(sp.stats));
    }
  });
  test('without "through" the tree is the root alone (the trunk follows sons), still a card', () => {
    const [sp] = homeSpecials(G, { specialTrees: [{ ...ENTRY, through: [] }] }, {});
    assert.deepEqual(sp.chain.map(ar), ['محمد']);
    assert.ok(hasCrown(sp));
    assert.doesNotThrow(() => layoutFamily(sp, { rtl: true, lang: 'ar' }));
  });
  test('tree ids never read as a person id or a temporary id', () => {
    assert.ok(TREE_ID_RE.test('ahl-al-bayt'));
    for (const x of ['p2on1fpy', 'new3', 'Ahl', 'a', 'tree:ahl-al-bayt']) assert.ok(!TREE_ID_RE.test(x), x);
  });
  test('warnings name what is wrong', () => {
    const w = specialTreeWarnings([{ ...ENTRY, imams: [...IMAMS.slice(0, 2), 'pnobody00', IMAMS[0], 'pg8caja6'], through: ['pnobody01', ALI, 'pgrp61y2'], lines: [], extra: 1 }, { id: 'ahl-al-bayt', root: ROOT }, 5], raw, G);
    const has = (re) => assert.ok(w.some((x) => re.test(x)), `${re} in ${JSON.stringify(w, null, 1)}`);
    has(/extra is not a known setting/);
    has(/lines is not a known setting/);
    has(/imams\[2\]: unknown person pnobody00/);
    has(/imams\[3\]: pesyxd0p is listed twice/);
    has(/imams: pg8caja6 is not on the tree/);
    has(/through\[0\]: unknown person pnobody01/);
    has(/through: pesyxd0p is not a woman/);
    has(/through: pgrp61y2 is not a woman|through: pgrp61y2 does not descend from the root/);
    has(/\[1\]"\.id "ahl-al-bayt" is used twice/);
    has(/\[1\]"\.title must be/);
    has(/\[2\]" must be an object/);
    assert.deepEqual(specialTreeWarnings(undefined, raw, G), []);
    assert.deepEqual(specialTreeWarnings({}, raw, G), ['"specialTrees" must be a list']);
  });
});

describe('special trees — the 12th Imam (محمد المهدي, the son of الحسن العسكري) simply works', () => {
  test('numbered 12, «الإمام الثاني عشر», drawn with his number in every option', () => {
    const s = resolveSpecialTree(G, entry());
    assert.equal(s.numbers.get(IMAMS[11]), 12);
    assert.equal(ar(G.person(IMAMS[11])), 'محمد المهدي');
    assert.match(imamRole(12), /الثاني عشر|twelfth/);
    for (const show of [{}, { wives: true, daughters: true }]) {
      const [sp] = homeSpecials(G, CONFIG, show);
      assert.ok(drawnOf(sp).some((p) => p.id === IMAMS[11]));
      const lay = layoutFamily(sp, { rtl: true, lang: 'ar' });
      assert.ok(lay.items.some((it) => it.p.id === IMAMS[11]));
    }
  });
});

describe('special trees on the home page (home-tree.js)', () => {
  const all = familyTrees(G, {});
  const bridges = familyBridges(G, all);
  const specials = homeSpecials(G, CONFIG);
  const [sp] = specials;
  const plain = all.find((f) => f.head.id === ROOT);
  test('one card: its own title (never «عائلة محمد …»), short name for the phone switch, a crown, its keys', () => {
    assert.equal(specials.length, 1);
    assert.deepEqual(sp.family, { ar: 'شجرة السادة آل البيت', en: 'The Ahl al-Bayt tree' });
    assert.deepEqual(sp.short, { ar: 'آل البيت', en: 'Ahl al-Bayt' });
    assert.ok(hasCrown(sp));
    assert.equal(sp.head.id, ROOT);
    assert.equal(hideKeyOf(sp), 'ahl-al-bayt');
    assert.equal(orderKeyOf(sp), 'tree:ahl-al-bayt');
    assert.ok(!/عائلة محمد/.test(sp.family.ar));
  });
  test('drawn first when unlisted; its root\'s own family («السادة آل البيت») is never also named under «عائلات أخرى»', () => {
    assert.ok(plain && !hasCrown(plain), 'the root heads a family branch without a crown');
    const v = homeView(all, bridges, undefined, specials);
    assert.equal(v.illustrated[0], sp);
    assert.ok(!v.others.includes(plain) && !v.trees.includes(plain) && !v.ordered.includes(plain));
    assert.equal(plain.absorbedBy, sp);
    // without special trees, the same family is named as before
    const v0 = homeView(familyTrees(G, {}), bridges, undefined, []);
    assert.ok(v0.others.some((f) => f.head.id === ROOT));
  });
  test('hidden by its own id ("ahl-al-bayt", or "tree:ahl-al-bayt") — no longer by its root\'s id', () => {
    for (const k of ['ahl-al-bayt', 'tree:ahl-al-bayt']) {
      const v = homeView(all, bridges, { hiddenTrees: [k] }, specials);
      assert.ok(!v.illustrated.includes(sp) && v.hiddenTrees.includes(sp), k);
      assert.ok(!v.others.includes(plain), 'its root\'s family does not come back when it is hidden');
      assert.deepEqual(treeHiddenBy(plain, homeHidden({ hiddenTrees: [k] })), [k], 'its family\'s «يلتقي» lines go with it');
    }
    const v = homeView(all, bridges, { hiddenTrees: [ROOT] }, specials);
    assert.ok(v.illustrated.includes(sp) && !v.hiddenTrees.includes(sp));
    assert.deepEqual(CONFIG.home.hiddenTrees.filter((x) => x === ROOT), [], 'config.json no longer hides p2on1fpy');
  });
  test('placed by home.order: "tree:ahl-al-bayt", or its root\'s id (the order saved before it was drawn)', () => {
    const drawn = all.filter(hasCrown).map((f) => f.head.id);
    const at = (order) => homeView(all, bridges, { order }, specials).illustrated.map((f) => f.head.id);
    assert.deepEqual(at([drawn[0], 'tree:ahl-al-bayt']), [drawn[0], ROOT, ...drawn.slice(1)]);
    assert.deepEqual(at([...drawn, ROOT]), [...drawn, ROOT]);
    assert.deepEqual(at(CONFIG.home.order).indexOf(ROOT), CONFIG.home.order.filter((id) => id === ROOT || drawn.includes(id)).indexOf(ROOT));
  });
  test('the panel\'s order: the special tree written as "tree:ahl-al-bayt"; natural (it first) → nothing stored', () => {
    const entries = [...specials, ...all.filter((f) => !f.absorbedBy)];
    const drawn = entries.filter(hasCrown).map((f) => f.head.id);
    const others = entries.filter((f) => !hasCrown(f)).map((f) => f.head.id);
    assert.equal(drawn[0], ROOT);
    assert.deepEqual(homeOrderFor(entries, [...drawn, ...others], []), []);
    const moved = [...drawn.slice(1), ROOT];
    assert.deepEqual(homeOrderFor(entries, [...moved, ...others], []), [...moved.map((id) => (id === ROOT ? 'tree:ahl-al-bayt' : id)), ...others]);
    // its own entry of the saved order is placed by the panel (not carried over like an unknown special item)
    assert.deepEqual(homeOrderFor(entries, [...moved, ...others], ['tree:ahl-al-bayt', 'tree:other']).filter((x) => x.startsWith('tree:')), ['tree:other', 'tree:ahl-al-bayt']);
  });
  test('validate-data: home.hiddenTrees may name a special tree of "specialTrees" by its id', () => {
    assert.deepEqual(homeConfigWarnings({ hiddenTrees: ['ahl-al-bayt', 'tree:ahl-al-bayt'] }, raw, G, CONFIG.specialTrees), []);
    assert.deepEqual(homeConfigWarnings({ hiddenTrees: ['other-tree'] }, raw, G, CONFIG.specialTrees), ['"home.hiddenTrees": "other-tree" is not a special tree of "specialTrees" (hides nothing)']);
  });
  test('owner.js writes its id to home.hiddenTrees (and never a temporary id)', () => {
    assert.deepEqual(patchHome(undefined, { hideTrees: ['ahl-al-bayt', 'new3'] }), { hiddenTrees: ['ahl-al-bayt'] });
    assert.equal(patchHome({ hiddenTrees: ['ahl-al-bayt'] }, { showTrees: ['ahl-al-bayt'] }), undefined);
  });
});
