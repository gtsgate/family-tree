// Tests for js/core/special-trees.js — «شجرة السادة آل البيت» (config.json "specialTrees"): the Imams in their order
// with their numbers, the main line and the Imam off it, the two lines leaving the Imams (to زلفى الريس from علي الهادي
// through جعفر الزكي; to عبدالله العقيل from جعفر الصادق through علي العريضي) with their generation counts — checked
// against findRelationship — missing or wrong ids left out safely, a 12th Imam working by itself, the config checks;
// and how the home page treats it (js/views/home-tree.js: homeView, the order and hide keys; owner.js patchHome).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { normalizeData } from '../js/core/schema.js';
import { buildGraph } from '../js/core/graph.js';
import { findRelationship } from '../js/core/kinship.js';
import { specialTreeConfigs, resolveSpecialTree, specialTrees, specialTreeWarnings, specialHideKeys, specialOrderKey, TREE_ID_RE } from '../js/core/special-trees.js';
import { familyTrees, familyBridges, homeView, homeSpecials, homeOrderFor, treeHiddenBy, homeHidden, hasCrown, hideKeyOf, orderKeyOf } from '../js/views/home-tree.js';
import { patchHome } from '../js/owner.js';
import { homeConfigWarnings } from '../scripts/validate-data.mjs';
import { layoutSpecial, imamNumber, imamRole } from '../js/views/home-special.js';

const read = (f) => JSON.parse(readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8'));
const raw = read('../data/family.json');
const CONFIG = read('../config.json');
const G = buildGraph(normalizeData(raw));
const ENTRY = CONFIG.specialTrees.find((x) => x.id === 'ahl-al-bayt');
const ROOT = ENTRY.root;
const IMAMS = ENTRY.imams;
const ZULFA = 'petlxraf';
const AQEEL = 'p4un24wu';
const ar = (p) => p?.name?.ar;
const entry = (over = {}) => ({ ...specialTreeConfigs({ specialTrees: [ENTRY] })[0], ...over });

describe('special trees — «شجرة السادة آل البيت» on the real data', () => {
  const s = resolveSpecialTree(G, entry());
  test('every id of the config is in the data; the root is the Prophet ﷺ, with his honorific', () => {
    for (const id of [ROOT, ...IMAMS, ...ENTRY.lines]) assert.ok(G.person(id), `${id} is not in family.json`);
    assert.equal(ar(G.person(ROOT)), 'محمد');
    assert.equal(G.person(ROOT).nickname.ar, 'صلى الله عليه وآله وسلم');
    assert.deepEqual(ENTRY.lines, [ZULFA, AQEEL]);
    assert.equal(ar(G.person(ZULFA)), 'زلفى');
  });
  test('the Imams in their order, numbered by their place in the list; the count is data-driven (11 today)', () => {
    assert.equal(s.imams.length, IMAMS.length);
    assert.equal(s.imams.length, 11);
    assert.deepEqual(s.imams.map((x) => x.n), IMAMS.map((_, i) => i + 1));
    assert.deepEqual(s.imams.map((x) => x.p.id), IMAMS);
    assert.deepEqual(s.imams.map((x) => ar(x.p)), ['علي بن أبي طالب', 'الحسن المجتبى', 'الحسين الشهيد', 'علي السجاد', 'محمد الباقر', 'جعفر الصادق', 'موسى الكاظم', 'علي الرضا', 'محمد الجواد', 'علي الهادي', 'الحسن العسكري']);
  });
  test('the first Imam with his wife, the root\'s daughter; the main line 1, 3, 4 … 11; الحسن المجتبى (2) a limb of 1', () => {
    assert.equal(ar(s.first.spouse), 'فاطمة الزهراء');
    assert.ok(G.children(ROOT).some((c) => c.id === s.first.spouse.id));
    assert.deepEqual(s.spine.map((n) => n.n), [1, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const two = s.nodes.get(IMAMS[1]);
    assert.equal(two.parent.n, 1);
    assert.deepEqual(s.first.kids.map((k) => k.n), [2, 3]);
    for (const n of s.spine.slice(1)) assert.equal(G.father(n.p.id).id, n.parent.p.id, `Imam ${n.n} hangs from his father`);
  });
  test('two lines: to زلفى الريس from علي الهادي (10) through جعفر الزكي — 28 generations; to عبدالله العقيل from جعفر الصادق (6) through علي العريضي — 33', () => {
    assert.equal(s.lines.length, 2);
    const [z, q] = s.lines;
    assert.deepEqual([z.at.n, ar(z.at.p), z.from.id, ar(z.from), z.to.id, z.gens], [10, 'علي الهادي', 'pehbwp5j', 'جعفر الزكي', ZULFA, 28]);
    assert.deepEqual([q.at.n, ar(q.at.p), ar(q.from), z.to.id === ZULFA && q.to.id, q.gens], [6, 'جعفر الصادق', 'علي العريضي', AQEEL, 33]);
    // The same as the relationship path from the root: …, the Imam, the first person of the line, …, the person.
    for (const line of s.lines) {
      const r = findRelationship(G, ROOT, line.to.id);
      assert.equal(r.type, 'blood');
      const i = r.path.indexOf(line.at.p.id);
      assert.ok(i > 0, 'the Imam is on the path');
      assert.equal(r.path[i + 1], line.from.id, 'the first person of the line is the Imam\'s son on the path');
      assert.ok(!IMAMS.includes(line.from.id), 'the first person of the line is not an Imam');
      assert.ok(r.path.slice(i + 1).every((id) => !IMAMS.includes(id)), 'no Imam below the one the line leaves');
      assert.equal(r.path.length - 1 - (i + 1), line.gens, 'generations from the first person down');
      assert.equal(G.descendants(line.from.id).get(line.to.id), line.gens);
    }
  });
  test('a line naming the first person himself has no generations (no card is drawn); the order of "lines" is kept', () => {
    const t = resolveSpecialTree(G, entry({ lines: [AQEEL, 'pehbwp5j'] }));
    assert.deepEqual(t.lines.map((x) => [ar(x.from), x.gens]), [['علي العريضي', 33], ['جعفر الزكي', 0]]);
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

describe('special trees — missing and wrong ids are left out safely', () => {
  test('an Imam missing from the data: the others keep their numbers, the line still finds its Imam', () => {
    const imams = IMAMS.slice();
    imams[3] = 'pnobody00'; // (Imam 4, علي السجاد)
    const s = resolveSpecialTree(G, entry({ imams }));
    assert.equal(s.imams.length, 10);
    assert.deepEqual(s.imams.map((x) => x.n), [1, 2, 3, 5, 6, 7, 8, 9, 10, 11]);
    assert.equal(s.nodes.get(IMAMS[4]).parent.n, 3, 'محمد الباقر hangs from the nearest Imam among his forefathers');
    assert.deepEqual(s.lines.map((x) => [x.at.n, x.gens]), [[10, 28], [6, 33]]);
  });
  test('fewer Imams listed: a line leaves the nearest one listed, and its first person is the next man down', () => {
    const s = resolveSpecialTree(G, entry({ imams: IMAMS.slice(0, 9) }));
    assert.equal(s.imams.length, 9);
    const z = s.lines[0];
    assert.deepEqual([z.at.n, ar(z.from), z.gens], [9, 'علي الهادي', 29]);
  });
  test('lines naming nobody, an Imam, the root, or the same person twice are left out', () => {
    const s = resolveSpecialTree(G, entry({ lines: ['pnobody00', IMAMS[5], ROOT, ZULFA, ZULFA, '', 'bad id'] }));
    assert.deepEqual(s.lines.map((x) => x.to.id), [ZULFA]);
  });
  test('a root not in the data → no tree; malformed entries are dropped', () => {
    assert.equal(resolveSpecialTree(G, entry({ root: 'pnobody00' })), null);
    assert.deepEqual(specialTrees(G, { specialTrees: [{ ...ENTRY, root: 'pnobody00' }] }), []);
    const list = specialTreeConfigs({ specialTrees: [null, 7, { id: 'x y', root: ROOT, title: 'T' }, { id: 'ok-tree', root: 'nope', title: 'T' }, { id: 'no-title', root: ROOT }, { id: 'ok-tree', root: ROOT, title: 'T', imams: 'x', lines: [ZULFA, 3] }, { id: 'ok-tree', root: ROOT, title: 'Again' }] });
    assert.deepEqual(list, [{ id: 'ok-tree', root: ROOT, title: { ar: 'T', en: 'T' }, short: { ar: 'T', en: 'T' }, imams: [], lines: [ZULFA] }]);
    assert.deepEqual(specialTreeConfigs({}), []);
    assert.deepEqual(specialTreeConfigs(null), []);
    // (no Imams in the data: the trunk alone, no lines)
    const bare = resolveSpecialTree(G, entry({ imams: ['pnobody00'] }));
    assert.deepEqual([bare.imams.length, bare.first, bare.spine.length, bare.lines.length], [0, null, 0, 0]);
  });
  test('tree ids never read as a person id or a temporary id', () => {
    assert.ok(TREE_ID_RE.test('ahl-al-bayt'));
    for (const x of ['p2on1fpy', 'new3', 'Ahl', 'a', 'tree:ahl-al-bayt']) assert.ok(!TREE_ID_RE.test(x), x);
  });
  test('warnings name what is wrong', () => {
    const w = specialTreeWarnings([{ ...ENTRY, imams: [...IMAMS.slice(0, 2), 'pnobody00', IMAMS[0]], lines: ['pnobody01', IMAMS[1], ROOT], extra: 1 }, { id: 'ahl-al-bayt', root: ROOT }, 5], raw, G);
    const has = (re) => assert.ok(w.some((x) => re.test(x)), `${re} in ${JSON.stringify(w, null, 1)}`);
    has(/extra is not a known setting/);
    has(/imams\[2\]: unknown person pnobody00/);
    has(/imams\[3\]: pesyxd0p is listed twice/);
    has(/lines\[0\]: unknown person pnobody01/);
    has(/lines: pthhtr71 is one of the Imams/);
    has(/lines: p2on1fpy has no Imam of the list among his forefathers/);
    has(/\[1\]"\.id "ahl-al-bayt" is used twice/);
    has(/\[1\]"\.title must be/);
    has(/\[2\]" must be an object/);
    assert.deepEqual(specialTreeWarnings(undefined, raw, G), []);
    assert.deepEqual(specialTreeWarnings({}, raw, G), ['"specialTrees" must be a list']);
  });
});

describe('special trees — a 12th Imam added to the list simply works', () => {
  // (synthetic: a son of الحسن العسكري, listed as the 12th — the keeper has not decided; this only shows it would work)
  const data = JSON.parse(JSON.stringify(raw));
  data.people.ptwelfth1 = { id: 'ptwelfth1', name: { ar: 'الإمام التجريبي' }, gender: 'm', history: [] };
  data.unions.utwelfth1 = { id: 'utwelfth1', partners: [IMAMS[10]], children: ['ptwelfth1'] };
  const g = buildGraph(normalizeData(data));
  test('numbered 12, on the main line above 11; the lines unchanged', () => {
    const s = resolveSpecialTree(g, entry({ imams: [...IMAMS, 'ptwelfth1'] }));
    assert.equal(s.imams.length, 12);
    assert.deepEqual(s.spine.map((n) => n.n), [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    assert.equal(s.nodes.get('ptwelfth1').parent.n, 11);
    assert.deepEqual(s.lines.map((x) => [x.at.n, x.gens]), [[10, 28], [6, 33]]);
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

describe('special trees — the drawing\'s layout (home-special.js)', () => {
  const fam = homeSpecials(G, CONFIG)[0];
  for (const [l, rtl] of [['ar', true], ['en', false]]) {
    test(`${l}: one plaque per Imam with his number, one card per line, nothing overlapping, all inside the drawing`, () => {
      const lay = layoutSpecial(fam, { rtl, lang: l });
      const numbered = lay.items.filter((it) => it.n && (it.kind === 'gold' || it.kind === 'half'));
      assert.deepEqual(numbered.map((it) => it.n), fam.special.imams.map((x) => x.n), 'in reading / keyboard order');
      assert.equal(lay.items.filter((it) => it.kind === 'link').length, 2);
      assert.deepEqual(lay.items.filter((it) => it.kind === 'plain').map((it) => it.p.id), ['po7twz0v', 'pehbwp5j']);
      assert.equal(lay.items.find((it) => it.kind === 'gold' && it.n === 4).role, imamRole(4)); // («الإمام الرابع» in the page's language)
      const boxes = lay.items.filter((it) => ['gold', 'couple', 'plain', 'link'].includes(it.kind)).map((it) => [it.x - it.w / 2, it.x + it.w / 2, it.y - it.h / 2, it.y + it.h / 2]);
      for (let i = 0; i < boxes.length; i++) {
        const [a0, a1, a2, a3] = boxes[i];
        assert.ok(a0 >= lay.bbox.x && a1 <= lay.bbox.x + lay.bbox.w && a2 >= lay.bbox.y && a3 <= lay.bbox.y + lay.bbox.h, 'inside the viewBox');
        for (let j = i + 1; j < boxes.length; j++) {
          const [b0, b1, b2, b3] = boxes[j];
          assert.ok(a1 <= b0 || b1 <= a0 || a3 <= b2 || b3 <= a2, `plaques ${i} and ${j} overlap`);
        }
      }
      // the lines grow on the side of their Imam, outwards
      for (const it of lay.items.filter((x) => x.kind === 'plain')) assert.equal(Math.sign(it.x), rtl ? 1 : -1);
    });
  }
  test('numbers: Arabic-Indic digits in Arabic; ordinal roles up to the twelfth, then «الإمام رقم ١٣»', () => {
    assert.equal(imamNumber(11, 'ar'), '١١');
    assert.equal(imamNumber(11, 'en'), '11');
    assert.equal(imamRole(12).length > 0, true);
    assert.ok(/13/.test(imamRole(13)));
  });
});
