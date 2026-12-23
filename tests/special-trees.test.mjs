// Tests for js/core/special-trees.js — «شجرة السادة آل البيت» (config.json "specialTrees"): the Imams in their order
// with their numbers, the line through the daughter of "through" — and how the general engine of the home trees
// (js/views/tree-layout.js) draws it: a trunk of two names, the Prophet ﷺ and over him علي and فاطمة (one couple box in the
// men's colours), and ONE crown with everybody after them, however long the lines — الحسن المجتبى's (the Idrisi Hasani line of
// آل الزواوي, up to محمد الزواوي and his children) and الحسين الشهيد's, which parts at جعفر الصادق (موسى الكاظم … أحمد صدقي,
// علي العريضي … عبدالله) —, every man a tag or a leaf over his father's (no grouping, no link cards), with no count of its
// people and no key of its generations; the config checks; missing or wrong ids left out safely; the general rule of short
// side families on synthetic ones; and the home page's treatment (homeView, the order and hide keys; owner.js patchHome).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { normalizeData } from '../js/core/schema.js';
import { buildGraph } from '../js/core/graph.js';
import { specialTreeConfigs, resolveSpecialTree, specialTrees, specialTreeWarnings, specialHideKeys, specialOrderKey, numberText, TREE_ID_RE } from '../js/core/special-trees.js';
import { familyTrees, familyBridges, homeView, homeSpecials, homeOrderFor, treeHiddenBy, homeHidden, hasCrown, hideKeyOf, orderKeyOf, trunkLine, LONG_LINE, shortFamily, SHORT_MAX } from '../js/views/home-tree.js';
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
/** Everyone the model of a tree draws: its trunk's names (a couple: both), side shoots, crown. */
function drawnOf(fam) {
  const out = [];
  for (const p of fam.chain) { out.push(p); if (fam.husbands?.get(p.id)) out.push(fam.husbands.get(p.id)); }
  const crown = (items) => { for (const it of items) { out.push(it.p, ...(it.wives || []).map((w) => w.p)); crown(it.children || []); } };
  for (const x of fam.side) crown(x.items);
  crown(fam.items);
  return out;
}
/** The line from a man of a crown up: at each one the son whose own line is the longest, as long as he has children. */
const generations = (it) => 1 + Math.max(0, ...(it.children || []).map(generations));
const lineOf = (it) => {
  const [next] = it.children.filter((c) => c.children?.length).sort((a, b) => generations(b) - generations(a));
  return [it, ...(next ? lineOf(next) : [])];
};
/** The person of that name in a crown. */
const inCrown = (items, name) => { for (const it of items || []) { const at = ar(it.p) === name ? it : inCrown(it.children, name); if (at) return at; } return null; };
const kidsOf = (it) => it.children.map((c) => ar(c.p));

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
    test(`${opt}: the trunk from the Prophet ﷺ to فاطمة and علي; everybody after them in one crown, however long the lines`, () => {
      assert.deepEqual(sp.chain.map(ar), ['محمد', 'فاطمة الزهراء']);
      assert.equal(sp.husbands.get(FATIMA).id, ALI, 'فاطمة is drawn with علي, the father of her sons');
      assert.deepEqual(sp.side, []);
      assert.deepEqual(sp.items.map((it) => [it.kind, ar(it.p)]), [['tag', 'الحسن المجتبى'], ['tag', 'الحسين الشهيد']], 'the first-born first');
      const [hasan, hussein] = sp.items.map(lineOf);
      // الحسن's line (the Idrisi Hasani line of آل الزواوي): son after son up to محمد الزواوي and his children
      assert.deepEqual([hasan.length, hasan.at(-1).p.id], [35, ZAWAWI]);
      assert.deepEqual(kidsOf(hasan.at(-1)), show.daughters ? ['فيصل', 'لينة'] : ['فيصل']);
      assert.deepEqual((hasan.at(-1).wives || []).map((w) => ar(w.p)), show.wives ? ['لجين'] : []);
      // الحسين's: up to جعفر الصادق, where it parts
      assert.deepEqual(hussein.slice(0, 4).map((it) => ar(it.p)), ['الحسين الشهيد', 'علي السجاد', 'محمد الباقر', 'جعفر الصادق']);
      assert.deepEqual(kidsOf(hussein[3]), ['موسى الكاظم', 'علي العريضي']);
      const [kazim, uraidhi] = hussein[3].children.map(lineOf);
      const sidqi = kazim[31];
      assert.equal(ar(sidqi.p), 'أحمد صدقي');
      // (الحسن العسكري and his son محمد المهدي: beside جعفر الزكي, whose line goes on)
      const hadi = kazim.find((it) => ar(it.p) === 'علي الهادي');
      assert.deepEqual(kidsOf(hadi).sort(), ['الحسن العسكري', 'جعفر الزكي'].sort());
      assert.deepEqual(kidsOf(inCrown(hadi.children, 'الحسن العسكري')), ['محمد المهدي']);
      assert.deepEqual(kidsOf(sidqi), show.daughters ? ['أسماء', 'سمية', 'زهراء', 'طارق', 'هشام', 'أفنان', 'زلفى', 'تسنيم'] : ['طارق', 'هشام']);
      // the sons carry their children; a daughter's children are her husband's family's (زلفى's: on آل عالم's tree)
      assert.deepEqual(sidqi.children.filter((it) => it.children?.length).map((it) => ar(it.p)), ['طارق', 'هشام']);
      assert.deepEqual([uraidhi.length, uraidhi.at(-1).p.id], [34, AQEEL]);
      assert.deepEqual(kidsOf(uraidhi.at(-1)), ['خالد']);
    });
    test(`${opt}: every man of the line is drawn, once — none grouped, none left out`, () => {
      const drawn = drawnOf(sp);
      const men = drawn.filter((p) => p.gender === 'm').map((p) => p.id);
      assert.equal(new Set(men).size, men.length, 'nobody twice');
      assert.deepEqual(new Set(men), maleLine());
      assert.equal(men.length, 117);
      assert.ok(drawn.some((p) => p.id === FATIMA));
      // (it says nothing of how many they are: the keeper's wish; how deep it is tells how it is laid out — in a column)
      assert.deepEqual([sp.stats.men, sp.stats.gens], [undefined, 41]);
    });
  }
  test('the general rules: a man whose other sons have no children, or a short family, does not end the trunk; two sons whose lines go on do', () => {
    const line = trunkLine(G, G.person('ptubwvn5')); // موسى الكاظم
    assert.equal(line.length, 32);
    assert.ok(line.some((p) => ar(p) === 'علي الهادي') && !line.some((p) => ar(p) === 'الحسن العسكري'));
    assert.deepEqual(trunkLine(G, G.person(ROOT), { through: new Set([FATIMA]) }).map(ar), ['محمد', 'فاطمة الزهراء'], 'فاطمة: the lines of two sons go on');
    assert.deepEqual(trunkLine(G, G.person(IMAMS[2])).map(ar), ['الحسين الشهيد', 'علي السجاد', 'محمد الباقر', 'جعفر الصادق'], 'جعفر الصادق: two again');
    assert.ok(shortFamily(G, G.person(IMAMS[10])), 'الحسن العسكري: he and his son — a short family');
    const at = line.findIndex((p) => p.id === 'pxzjtpni');
    assert.equal(ar(line[at + 1]), 'جعفر الزكي', 'the trunk goes on through جعفر الزكي');
    assert.ok(!shortFamily(G, line[at + 1]));
    assert.equal(LONG_LINE, 4);
    // (without "through", the root's own family stops at him: the family trees follow sons)
    const plain = familyTrees(G, {}).find((f) => f.head.id === ROOT);
    assert.deepEqual(plain.chain.map(ar), ['محمد']);
    assert.ok(!hasCrown(plain));
  });
  test('the general rule (synthetic families): a short family beside a long line is a side branch; else the crown begins', () => {
    // أحمد's sons: محمد, whose line goes on long (محمد → علي → حسن → عبدالرحمن, then خالد and يوسف: LONG_LINE names before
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
    // at أحمد, and the long line climbs in the crown
    for (const other of [man(7, [man(8, [man(9)])]), man(7, [man(8), man(9), man(10), man(11)]), man(7, [man(8), man(9), man(10)], { daughters: 1 })]) {
      f = famOf(man(0, [longLine(), other]));
      assert.deepEqual(f.chain.map(ar), ['أحمد']);
      assert.deepEqual(f.side, []);
    }
    // a short family beside a line that branches soon (not long): the crown, too
    f = famOf(man(0, [man(1, [man(2, [man(3), man(4)])]), man(7, [man(8)])]));
    assert.deepEqual(f.chain.map(ar), ['أحمد']);
    // two long lines and a short family: all three in the crown
    f = famOf(man(0, [longLine(), longLine(), man(7, [man(8)])]));
    assert.deepEqual([f.chain.map(ar), f.items.map((it) => ar(it.p)), sideOf(f)], [['أحمد'], ['محمد', 'محمد', 'إبراهيم'], []]);
    // laid out: beside the trunk, his children climb from his tag — from his wife's pill, when she is drawn —, as every family's
    for (const [spec, show] of [[man(0, [longLine(), man(7, [man(8)])]), {}], [man(0, [longLine(), man(7, [man(8), man(9)], { daughters: 1 })]), { daughters: true, wives: true }]]) {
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
  test('the general rule (synthetic families): a line that runs out in a single man is the crown from the last one who has another son on', () => {
    // (a line of eight men, the last one without a son; another son for one of them)
    const line = (n, brotherOf, k = 0) => man(k, k === n - 1 ? [] : [line(n, brotherOf, k + 1), ...(k === brotherOf ? [man(11)] : [])]);
    for (const brotherOf of [0, 3, 4, 6]) {
      const f = familyTrees(synthGraph(line(8, brotherOf)), {})[0];
      assert.deepEqual([f.chain.length, f.items.length, f.side], [brotherOf + 1, 2, []], `a brother for the son of number ${brotherOf + 1}`);
    }
  });
  test('sons and families added anywhere on the real tree: still one trunk of the same two names and one crown with everybody else, and every rule is kept', () => {
    const [HASAN, IDRIS, SAJJAD, SADIQ] = ['pthhtr71', 'psnrue8n', 'p4x1ft8n', 'pjknjm7z'];
    // (a son is his name and his own sons)
    const added = (all, hide) => {
      const d = JSON.parse(JSON.stringify(raw));
      let n = 0;
      const born = (father, sons) => {
        const ids = sons.map(([name, his = []]) => { const id = `pnew${String(++n).padStart(5, '0')}`; d.people[id] = { id, name: { ar: name }, gender: his === 'f' ? 'f' : 'm' }; if (his.length && his !== 'f') born(id, his); return id; });
        const u = Object.values(d.unions).find((x) => x.partners.includes(father) && x.children.length);
        if (u) u.children.push(...ids); else d.unions[`unew${father.slice(-5)}`] = { id: `unew${father.slice(-5)}`, partners: [father], children: ids, status: 'married' };
      };
      for (const [father, sons] of all) born(father, sons);
      if (hide) d.people[ROOT].hideKunya = true;
      return [homeSpecials(buildGraph(normalizeData(d)), CONFIG, hide ? {} : { wives: true, daughters: true, grand: true })[0], n];
    };
    for (const all of [
      // sons without sons, along the lines (زيد, a leaf beside الحسن المثنى) and beside the root's own name, under the box of the couple above it
      [[HASAN, [['زيد'], ['القاسم']]], [IDRIS, [['محمد']]], [ROOT, [['القاسم'], ['عبدالله'], ['إبراهيم'], ['زينب', 'f']]]],
      // families of three generations, and a third son and a daughter of فاطمة and علي with children
      [[SAJJAD, [['زيد', [['يحيى'], ['عيسى', [['أحمد'], ['محمد']]]]]]], [SADIQ, [['إسماعيل', [['محمد', [['جعفر'], ['عبدالله']]]]]]], [FATIMA, [['العباس', [['عون'], ['محمد']]], ['زينب', 'f']]]],
    ]) {
      for (const [hide, o] of [[false, { rtl: true, lang: 'ar', fit: 'phone' }], [true, { rtl: false, lang: 'en', fit: 'half' }]]) {
        const [fam, more] = added(all, hide);
        assert.deepEqual(fam.chain.map(ar), ['محمد', 'فاطمة الزهراء']);
        const drawn = drawnOf(fam).filter((p) => p.gender === 'm' && maleLine().has(p.id) !== p.id.startsWith('pnew')).map((p) => p.id);
        assert.equal(new Set(drawn).size, 117 + more - 1, 'everybody, and every son that was added (one of the added is a daughter)');
        const lay = layoutFamily(fam, o);
        assert.equal(lay.names.length, 2);
        assert.deepEqual(treeProblems(lay, o), {}, o.lang);
      }
    }
  });
});

describe('special trees — the drawing (tree-layout.js layoutFamily)', () => {
  for (const [l, rtl] of [['ar', true], ['en', false]]) {
    for (const [opt, show] of [['men', {}], ['both', { wives: true, daughters: true }]]) {
      test(`${l} ${opt}: one trunk of two names and one crown, the first-born's line on the side read first; every rule kept`, () => {
        const [sp] = homeSpecials(G, CONFIG, show);
        const lay = layoutFamily(sp, { rtl, lang: l });
        assert.deepEqual(lay.names.map((n) => ar(n.p)), ['فاطمة الزهراء', 'محمد']);
        assert.ok(lay.crown);
        assert.equal(new Set(lay.items.map((it) => it.p.id)).size, lay.items.length);
        const at = (id) => lay.items.find((it) => it.p.id === id);
        const [hasan, hussein, kazim, askari, mahdi] = [1, 2, 6, 10, 11].map((k) => at(IMAMS[k]));
        // الحسن on the side read first (the right in Arabic), الحسين on the top of the trunk's stem; each generation over the last
        const first = rtl ? 1 : -1;
        assert.ok(hasan.x * first > 0 && (hasan.x - hussein.x) * first > 0 && hussein.y < hasan.y);
        assert.ok(kazim.y < hussein.y && mahdi.y < askari.y);
        assert.equal(lay.bunches.find((b) => b.members.includes(mahdi)).father, askari);
        // the couple box on the trunk's top: علي first (the side read first), a dot where the two meet; no limb leaves the trunk beside it
        const [couple, root] = lay.names;
        assert.deepEqual(couple.couple.map((x) => x.p.id), [ALI, FATIMA]);
        assert.equal(Math.sign(couple.couple[0].cx), first);
        assert.notEqual(couple.joint, null, 'a dot where they meet');
        for (const w of lay.wood.filter((x) => x.to && x.bunch === 0)) assert.ok(w.pts[0][1] <= couple.y - couple.h / 2, `${w.to.text}'s limb leaves over it`);
        // numbers: every Imam's name carries his own — علي's in the couple box, the others' in their tags
        const nums = [...couple.couple, ...lay.items].filter((x) => x.num).map((x) => [x.p.id, x.num]);
        assert.deepEqual(new Map(nums), new Map(IMAMS.map((id, k) => [id, k + 1])));
        assert.equal(nums.length, IMAMS.length);
        // the root's honorific under his name
        assert.equal(root.sub.join(' '), l === 'ar' ? 'صلى الله عليه وآله وسلم' : 'Peace and blessings be upon him and his family');
        assert.deepEqual(treeProblems(lay, { rtl }), {});
      });
    }
  }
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
  test('a daughter of "through" is drawn with the father of the son the line goes on through — without a son, alone (synthetic)', () => {
    const P = (n, ar, gender) => [`p${String(n).padStart(7, '0')}`, { id: `p${String(n).padStart(7, '0')}`, name: { ar }, gender }];
    const U = (n, a, b, children) => [`u${String(n).padStart(7, '0')}`, { id: `u${String(n).padStart(7, '0')}`, partners: [a, b], children, status: 'married' }];
    const graphOf = (people, unions) => buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: people[0][0] }, people: Object.fromEntries(people), unions: Object.fromEntries(unions) }));
    const cfg = (root, daughter) => ({ specialTrees: [{ id: 'syn-tree', root, title: 'T', through: [daughter], imams: [] }] });
    const menDrawn = (sp) => drawnOf(sp).filter((p) => p.gender === 'm').map(ar);
    const id = (n) => `p${String(n).padStart(7, '0')}`;
    // (a) the daughter the line passes through has only a daughter: her husband is not on the tree
    let g = graphOf([P(1, 'أحمد', 'm'), P(2, 'فاطمة', 'f'), P(3, 'علي', 'm'), P(4, 'مريم', 'f'), P(5, 'زينب', 'f')], [U(1, id(1), id(5), [id(2)]), U(2, id(3), id(2), [id(4)])]);
    for (const show of [{}, { wives: true, daughters: true }]) {
      const [sp] = homeSpecials(g, cfg(id(1), id(2)), show);
      assert.deepEqual([sp.chain.map(ar), menDrawn(sp)], [['أحمد', 'فاطمة'], ['أحمد']]);
    }
    // (b) two husbands: the line goes on long through the first's son; the second's son has no children
    const line = [6, 7, 8, 9, 10].map((n) => P(n, 'محمد', 'm'));
    g = graphOf([P(1, 'أحمد', 'm'), P(2, 'فاطمة', 'f'), P(3, 'علي', 'm'), P(4, 'عمر', 'm'), P(5, 'زينب', 'f'), ...line, P(11, 'خالد', 'm'), P(12, 'يوسف', 'm'), P(13, 'حسن', 'm')],
      [U(1, id(1), id(5), [id(2)]), U(2, id(3), id(2), [id(6)]), U(3, id(4), id(2), [id(13)]), U(4, id(6), null, [id(7)]), U(5, id(7), null, [id(8)]), U(6, id(8), null, [id(9)]), U(7, id(9), null, [id(10)]), U(8, id(10), null, [id(11), id(12)])].map(([k, u]) => [k, { ...u, partners: u.partners.filter(Boolean) }]));
    for (const show of [{}, { wives: true, daughters: true }]) {
      const [sp] = homeSpecials(g, cfg(id(1), id(2)), show);
      assert.equal(ar(sp.husbands.get(id(2))), 'علي');
      assert.deepEqual(menDrawn(sp).filter((name) => name === 'عمر' || name === 'حسن'), ['حسن'], 'the son of the other one beside her name, that one himself not drawn');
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
