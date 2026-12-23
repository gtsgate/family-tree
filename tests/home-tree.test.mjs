// Tests for js/views/home-tree.js — the family trees of the home page, what stands on them: who appears on each tree for
// each option («الأزواج», «البنات», «أبناء البنات»), the trunk (founder + single line of ancestors), which families
// are drawn (a crown) and which are only named, marriages joining two families, the home-page settings and the order.
// How a tree is laid out and drawn: ./home-tree-layout.test.mjs; the rules every drawn tree keeps, on every screen:
// ./home-tree-{phone,half,wide}.test.mjs, on made-up families: ./home-tree-{seeded,wives,mixed}.test.mjs.
//
// The keeper keeps adding families (those of people who married in), so nothing here depends on how many families
// the real data has: assertions about آل عالم / آل محمود use the two main families (mainOf: by their founders — the
// order of the family branches, by size, moves as other lines grow: the Prophet's ﷺ line, drawn as a special tree, is
// now larger than آل محمود); the invariants hold for every one.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { normalizeData } from '../js/core/schema.js';
import { buildGraph } from '../js/core/graph.js';
import { personName } from '../js/core/names.js';
import { raw, G, ALL, CONFIG, OPTION_SETS, itemsOf, names, realTrees, mixedFamily } from './home-tree-helpers.mjs';
import { homeSpecials, familyTrees, familyBridges, homeView, homeHidden, bridgeKey, bridgeHiddenBy, bridgeShownBy, bridgeToggle, treeHiddenBy, canHideTree, canHideBridge, hasCrown, orderFamilies, homeOrder, homeOrderFor, isSpecialOrderItem, idleKeeps, treeOrderSig, rememberedFamily, LEAF_CATS } from '../js/views/home-tree.js';
import { relationOf } from '../js/views/tree-draw.js';
import { patchHome, homeDiff } from '../js/owner.js';
import { store } from '../js/store.js';
import { nameOf } from '../js/ui.js';
import { t, lang, setLang } from '../js/i18n.js';

/** آل عالم and آل محمود (by their founders, سالم and محمد علي) among the families of the real data. */
const MAIN_IDS = ['pg8caja6', 'pptg72ck'];
const mainOf = (fams) => MAIN_IDS.map((id) => fams.find((f) => f.head.id === id));

/** Adds people and marriages to data: person(name, 'm' | 'f' | null, what else is known) → their id ('' for a name: not known); union(partners, children, status). */
function adder({ people, unions }) {
  let n = 0;
  const id = (k) => `${k}${String(++n).padStart(7, '0')}`;
  return {
    person: (ar, gender, more = {}) => { const p = id('p'); people[p] = { id: p, ...(ar ? { name: { ar } } : { nameStatus: 'unknown' }), ...(gender ? { gender } : {}), ...more }; return p; },
    union: (partners, children, status = 'married') => { const u = id('u'); unions[u] = { id: u, partners, children, status }; },
  };
}
/** A made-up family: `build(person, union)` → what the test needs to know of it; the first person is its root. */
function madeUp(build) {
  const [people, unions] = [{}, {}];
  const { person, union } = adder({ people, unions });
  const told = build(person, union);
  return [buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: Object.keys(people)[0] }, people, unions })), told];
}
/** With the store as the page has it — its graph, the keeper's settings —, for the test's own time. */
function withStore(values, fn) {
  const before = Object.fromEntries(Object.keys(values).map((k) => [k, store[k]]));
  Object.assign(store, values);
  try { return fn(); } finally { Object.assign(store, before); }
}
/** With the page in that language, for the test's own time. */
function inLang(l, fn) {
  const before = lang();
  setLang(l);
  try { return fn(); } finally { setLang(before); }
}

describe('familyTrees — real data', () => {
  const fams = familyTrees(G, {});
  const famsAll = familyTrees(G, ALL);
  const sonsOf = (p) => G.children(p.id).filter((c) => c.gender === 'm');
  test('one tree per family branch, titled from branches(); the first two are «آل عالم» / «آل محمود»', () => {
    const br = G.branches();
    assert.ok(br.length >= 2);
    assert.equal(fams.length, br.length);
    fams.forEach((f, i) => {
      assert.equal(f.index, i);
      assert.equal(f.head.id, br[i].person.id);
      assert.deepEqual(f.family, br[i].family);
    });
    assert.deepEqual(mainOf(fams).map((f) => f.family.ar), ['آل عالم', 'آل محمود']);
    assert.deepEqual(mainOf(fams).map((f) => f.family.en), ['The Alam family', 'The Mahmoud family']);
    assert.equal(fams[0].family.ar, 'آل عالم', 'the root person\'s family first');
  });
  test('the trunk carries the founder and the single line above him: سالم ← حسن ← محمد', () => {
    const [alam, mahmoud] = mainOf(fams);
    assert.deepEqual(names(alam.chain), ['سالم', 'حسن', 'محمد']);
    assert.equal(personName(alam.top, 'ar'), 'محمد');
    assert.deepEqual(names(mahmoud.chain), ['محمد علي']);
  });
  test('every trunk: the founder, then each man’s only son, up to the first man with no son or several', () => {
    for (const fam of fams) {
      assert.equal(fam.chain[0].id, fam.head.id);
      assert.equal(fam.chain[fam.chain.length - 1].id, fam.top.id);
      for (let i = 0; i < fam.chain.length - 1; i++) assert.deepEqual(sonsOf(fam.chain[i]).map((c) => c.id), [fam.chain[i + 1].id]);
      assert.notEqual(sonsOf(fam.top).length, 1, `${fam.family.ar}: the trunk stops too early`);
    }
  });
  test('by default only the men: sons with sons are name tags, the others leaves; every man exactly once', () => {
    for (const fam of fams) {
      const items = itemsOf(fam);
      assert.ok(items.every((it) => it.cat === 'man' && it.p.gender === 'm'), fam.family.ar);
      for (const it of items) {
        const hasSons = G.children(it.p.id).some((c) => c.gender === 'm');
        assert.equal(it.kind === 'tag', hasSons, `${personName(it.p, 'ar')}: tag iff he has sons`);
      }
      assert.deepEqual(fam.side, [], 'with men only, the trunk has no side shoots');
      // every man of the male line appears exactly once (on the trunk or in the crown)
      const ids = [...fam.chain, ...items.map((it) => it.p)].map((p) => p.id);
      assert.equal(new Set(ids).size, ids.length, fam.family.ar);
      assert.equal(ids.length, fam.stats.men, fam.family.ar);
    }
  });
  test('a crown iff the male line goes on above the trunk — the same with every option; the first two have one', () => {
    for (const [i, fam] of fams.entries()) {
      const crown = itemsOf(fam).length > 0; // men only: tags / leaves above the trunk
      assert.equal(hasCrown(fam), crown, fam.family.ar);
      assert.equal(hasCrown(fam), sonsOf(fam.top).length > 0, fam.family.ar);
      assert.equal(hasCrown(famsAll[i]), crown, `${fam.family.ar}: the options change the crown`);
      if (!crown) {
        // a single line of men: every man is on the trunk
        assert.equal(fam.chain.length, fam.stats.men, fam.family.ar);
        assert.equal(fam.stats.gens, fam.chain.length, fam.family.ar);
      }
    }
    assert.ok(mainOf(fams).every(hasCrown));
  });
  test('options add mothers & wives (one option), daughters, and the daughters\' children — and nothing else', () => {
    const [alam, mahmoud] = mainOf(famsAll);
    const a = itemsOf(alam);
    const byId = (items, id) => items.filter((it) => it.p.id === id);
    // فايزة, mother of علي's children, is a "wife" leaf; سوسن, divorced from عصام with no children, is not drawn
    assert.equal(byId(a, 'p10p5jzy')[0]?.cat, 'wife');
    assert.equal(byId(a, 'po3n142y').length, 0);
    // every wife leaf is a living marriage or one with children
    for (const it of famsAll.flatMap(itemsOf).filter((x) => x.cat === 'wife')) {
      const u = (G.unionsOf(it.rel.id) || []).find((x) => (x.partners || []).includes(it.p.id));
      assert.ok(u && !(u.status === 'divorced' && !(G.childrenOfUnion(u.id) || []).length), it.p.id);
    }
    assert.ok(a.some((it) => it.cat === 'daughter'));
    // علاء is a son of the line
    assert.equal(byId(itemsOf(mahmoud), 'po3uyog1')[0]?.cat, 'man');
    // there is no "others" category: everybody is a man, a mother or wife, a daughter, one of the daughters' children or
    // the husband of a daughter with children; a child whose gender is not recorded yet is not drawn
    const cats = new Set(famsAll.flatMap(itemsOf).map((it) => it.cat));
    assert.deepEqual([...cats].sort(), ['daughter', 'granddaughter', 'grandson', 'husband', 'man', 'wife']);
    assert.ok(famsAll.flatMap(itemsOf).every((it) => it.p.gender === 'm' || it.p.gender === 'f'));
    assert.deepEqual(LEAF_CATS, ['wives', 'daughters', 'grand']);
    // with every option, the men are the same as with none (the options only add people); someone is a name tag iff
    // children hang from them or a partner is fused to them (a couple is one unit, with or without children)
    famsAll.forEach((f, i) => {
      const men = (fam) => itemsOf(fam).filter((it) => it.cat === 'man').map((it) => it.p.id).sort();
      assert.deepEqual(men(f), men(fams[i]), f.family.ar);
      assert.ok(itemsOf(f).every((it) => (it.kind === 'tag') === ((it.children || []).length > 0 || (it.wives || []).length > 0)), f.family.ar);
      assert.ok(itemsOf(f).every((it) => (it.kind === 'pill') === !!it.fused), f.family.ar);
    });
    // only mothers & wives
    for (const f of familyTrees(G, { wives: true })) {
      assert.ok(itemsOf(f).every((it) => it.cat === 'man' || it.cat === 'wife'), f.family.ar);
    }
    // (only daughters: leaves — their children and husbands are another option)
    for (const f of familyTrees(G, { daughters: true })) {
      assert.ok(itemsOf(f).every((it) => it.cat === 'man' || (it.cat === 'daughter' && it.kind === 'leaf')), f.family.ar);
    }
    const only = itemsOf(familyTrees(G, { wives: true })[0]);
    assert.ok(only.some((it) => it.cat === 'wife'));
    assert.ok(!only.some((it) => it.p.id === 'po3n142y'), 'a divorced wife with no children is not drawn');
  });
  test('counts: men of the line, women around them', () => {
    const [alam] = fams;
    // The tree grows as edits are approved: at least the imported family (17 men, 6 generations).
    assert.ok(alam.stats.men >= 17, `men ${alam.stats.men}`);
    assert.ok(alam.stats.women > 0 && alam.stats.gens >= 6);
    for (const f of fams) assert.ok(f.stats.men >= f.chain.length && f.stats.gens >= f.chain.length && f.stats.women >= 0, f.family.ar);
  });
  test('marriages joining two families: علي (آل عالم) and فايزة (آل محمود); every bridge is a real cross-family marriage', () => {
    const bridges = familyBridges(G, fams);
    const aliFaiza = bridges.find((b) => b.wife.id === 'p10p5jzy');
    assert.ok(aliFaiza, 'the marriage of علي and فايزة is a bridge');
    assert.equal(personName(aliFaiza.husband, 'ar'), 'علي');
    assert.deepEqual([aliFaiza.from, aliFaiza.to], mainOf(fams).map((f) => f.index));
    const lineOf = (f) => new Set([...f.chain, ...itemsOf(f).map((it) => it.p)].map((p) => p.id));
    for (const b of bridges) {
      assert.notEqual(b.from, b.to);
      assert.ok(lineOf(fams[b.from]).has(b.husband.id), 'the husband is a man of the first family');
      assert.ok(lineOf(fams[b.to]).has(G.father(b.wife.id).id), 'the wife is a daughter of the second family');
      assert.ok(G.spouses(b.husband.id).some((s) => s.person.id === b.wife.id));
    }
    assert.equal(new Set(bridges.map(bridgeKey)).size, bridges.length);
  });
});

describe('«أبناء البنات»: the children of the family\'s daughters', () => {
  const GRAND = { grand: true };
  const mothersOf = (fam) => itemsOf(fam).filter((it) => it.cat === 'daughter' && it.children?.length);
  const childrenOf = (fam) => itemsOf(fam).filter((it) => it.cat === 'grandson' || it.cat === 'granddaughter');
  test('each daughter with children is a name her children grow from, whatever else is shown; the others only with «البنات»', () => {
    const [alam, mahmoud] = mainOf(familyTrees(G, GRAND));
    const [house] = homeSpecials(G, CONFIG, GRAND);
    assert.deepEqual([alam, mahmoud, house].map((f) => [mothersOf(f).length, childrenOf(f).length]), [[9, 38], [5, 20], [1, 4]]);
    // عواطف (آل عالم): her six children, sons and daughters, in birth order, under her own name
    const awatif = mothersOf(alam).find((it) => personName(it.p, 'ar') === 'عواطف');
    assert.deepEqual(names(awatif.children), ['حسن', 'هديل', 'حسام', 'هبة', 'محمد', 'هلا']);
    assert.deepEqual(awatif.children.map((c) => c.p.id), G.children(awatif.p.id).map((c) => c.id));
    assert.ok(awatif.kind === 'tag' && awatif.children.every((c) => c.kind === 'leaf' && c.rel.id === awatif.p.id));
    for (const show of [GRAND, { ...GRAND, wives: true }]) assert.ok(realTrees(show).flatMap(itemsOf).every((it) => it.cat !== 'daughter' || it.children?.length));
    const every = realTrees({ ...GRAND, daughters: true }).flatMap(itemsOf).filter((it) => it.cat === 'daughter');
    assert.ok(every.some((it) => it.kind === 'leaf') && every.some((it) => it.kind === 'tag'));
    // (without the option: no child of a daughter, no husband)
    for (const show of [{}, { wives: true }, { daughters: true }, { wives: true, daughters: true }]) assert.ok(realTrees(show).flatMap(itemsOf).every((it) => !['grandson', 'granddaughter', 'husband'].includes(it.cat)));
  });
  test('the counts line says how many there are — the people the tree can show —, whatever the options; a special tree counts nobody', () => {
    const all = (show) => [...mainOf(familyTrees(G, show)), ...[1, 2, 3, 4, 5, 6].flatMap((seed) => familyTrees(mixedFamily(seed), show))];
    const count = (fam, ...cats) => new Set([...itemsOf(fam).filter((it) => cats.includes(it.cat)), ...(cats.includes('daughter') ? fam.chain.filter((p) => p.gender === 'f').map((p) => ({ p })) : [])].map((it) => it.p.id)).size;
    for (const [i, fam] of all(ALL).entries()) {
      assert.equal(fam.stats.grand, count(fam, 'grandson', 'granddaughter'), `${fam.family.ar}: the daughters' children`);
      assert.equal(fam.stats.women, count(fam, 'wife', 'daughter'), `${fam.family.ar}: the women`);
      for (const [opt, show] of OPTION_SETS) assert.deepEqual(all(show)[i].stats, fam.stats, `${fam.family.ar} ${opt}`);
    }
    for (const [opt, show] of OPTION_SETS) assert.deepEqual(homeSpecials(G, CONFIG, show)[0].stats, { gens: 41 }, opt);
  });
  test('beside the trunk of a special tree: a child of its root with a family too long to stand there is drawn, his children are not', () => {
    const data = structuredClone(raw);
    const { person, union } = adder(data);
    const { root, through } = CONFIG.specialTrees[0];
    const [qasim, son, daughter, theirs] = [person('القاسم', 'm'), person('يحيى', 'm'), person('ليلى', 'f'), person('سعد', 'm')];
    Object.values(data.unions).find((u) => u.children?.includes(through[0])).children.push(qasim);
    union([qasim, person('هالة', 'f')], [son, daughter]);
    union([person('زيد', 'm'), daughter], [theirs]);
    const g = buildGraph(normalizeData(data));
    const people = new Set(itemsOf(homeSpecials(g, CONFIG, ALL)[0]).map((it) => it.p.id));
    assert.equal(g.father(qasim).id, root);
    assert.deepEqual([qasim, son, daughter, theirs].map((id) => people.has(id)), [true, false, false, false]);
  });
  test('one generation: a daughter\'s child with a family of their own (عصام, son of فايزة) is still one leaf — that family is on their father\'s tree', () => {
    const [alam, mahmoud] = mainOf(familyTrees(G, ALL));
    assert.ok(childrenOf(mahmoud).every((it) => it.kind === 'leaf' && !it.children && !it.wives));
    const essam = childrenOf(mahmoud).find((it) => personName(it.p, 'ar') === 'عصام');
    assert.ok(G.children(essam.p.id).length > 0);
    assert.ok(itemsOf(alam).find((it) => it.p.id === essam.p.id).children.length > 0, 'and on آل عالم with his children');
  });
  test('with «الأزواج» too, her husband is joined to her — read first; without it he is not drawn', () => {
    for (const fam of realTrees(ALL)) {
      for (const it of mothersOf(fam)) {
        assert.deepEqual(it.wives.map((w) => w.p.id).sort(), G.spouses(it.p.id).map((s) => s.person.id).sort(), it.p.id);
        assert.ok(it.wives.every((w) => w.cat === 'husband' && w.kind === 'pill' && w.fused === it));
      }
    }
    assert.ok(realTrees({ grand: true, daughters: true }).flatMap(itemsOf).every((it) => it.cat !== 'husband' && !it.fused));
  });
  test('a daughter\'s children by several husbands each grow from their own father (زلفى: علي, علياء and علاء from عصام, نوف from عبدالرحمن)', () => {
    const zulfa = (show) => mothersOf(homeSpecials(G, CONFIG, show)[0]).find((it) => personName(it.p, 'ar') === 'زلفى');
    const it = zulfa(ALL);
    assert.deepEqual(names(it.wives), ['عصام', 'عبدالرحمن']);
    assert.deepEqual(it.children.map((c) => [personName(c.p, 'ar'), personName(c.mother.p, 'ar')]), [['علي', 'عصام'], ['علياء', 'عصام'], ['علاء', 'عصام'], ['نوف', 'عبدالرحمن']]);
    // (husbands not shown: all four from her own name — and of one husband, always)
    assert.deepEqual(zulfa(GRAND).children.map((c) => [personName(c.p, 'ar'), c.mother]), [['علي', null], ['علياء', null], ['علاء', null], ['نوف', null]]);
    assert.ok(mothersOf(mainOf(familyTrees(G, ALL))[0]).every((m) => m.wives.length === 1 && m.children.every((c) => !c.mother)));
    // the general rule, on made-up families: the pill a child grows from is always its father
    let several = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const g = mixedFamily(seed);
      for (const m of familyTrees(g, ALL).flatMap(mothersOf)) {
        if (!(m.wives?.length > 1)) continue;
        several++;
        for (const c of m.children) assert.equal(c.mother?.p.id ?? null, g.father(c.p.id)?.id ?? null, `family ${seed}: ${c.p.id}`);
      }
    }
    assert.ok(several >= 10, `${several} daughters with several husbands`);
  });
  test('one husband who is not the father of them all: his children grow from him, the others from her', () => {
    const [g, { zayd, his, other }] = madeUp((person, union) => {
      const [top, maryam, zayd] = [person('سالم', 'm'), person('مريم', 'f'), person('زيد', 'm')];
      const [his, other] = [person('خالد', 'm'), person('ليلى', 'f')];
      union([top], [maryam]);
      union([zayd, maryam], [his]);
      union([maryam], [other]); // (a father who is not recorded)
      return { zayd, his, other };
    });
    const [m] = mothersOf(familyTrees(g, ALL)[0]);
    assert.deepEqual(m.wives.map((w) => w.p.id), [zayd]);
    assert.deepEqual(m.children.map((c) => [c.p.id, c.mother?.p.id ?? null]), [[other, null], [his, zayd]]);
  });
  test('a marriage that ended always shows on the trees — «طليقة», «طليق» —, whatever the keeper\'s setting for the rest of the site (config "showDivorce")', () => {
    const couples = () => realTrees(ALL).flatMap(itemsOf).filter((it) => it.cat === 'wife' || it.cat === 'husband');
    const parted = (it) => G.unionsOf(it.p.id).some((u) => u.partners.includes(it.rel.id) && u.status === 'divorced');
    const words = () => couples().filter(parted).map((it) => `${personName(it.p, 'ar')} ${relationOf(it)}`).sort();
    for (const showDivorce of [false, true]) {
      withStore({ config: { ...CONFIG, showDivorce } }, () => {
        assert.ok(couples().every((it) => it.divorced === parted(it)));
        // (زلفى: once a wife on عصام's tree; the mother of four on her own family's, with both men)
        assert.deepEqual(words(), ['زلفى exWife', 'عبدالرحمن exHusband', 'عصام exHusband']);
      });
    }
  });
  test('the options of the trees, by name', () => {
    const names = () => LEAF_CATS.map((c) => t(`ht.cat.${c}`));
    inLang('ar', () => assert.deepEqual(names(), ['الأزواج', 'البنات', 'أبناء البنات']));
    inLang('en', () => assert.deepEqual(names(), ['Spouses', 'Daughters', 'Daughters’ children']));
  });
  test('the relation («زوج …», «ابن …») is left out only when the name shown says it already: neither a name nor a kunya', () => {
    const [g, ids] = madeUp((person, union) => {
      const [top, maryam, hind, noura] = [person('سالم', 'm'), person('مريم', 'f'), person('هند', 'f'), person('نورة', 'f')];
      const [him, child, father, khalid, zayd, girl, wife] = [person('', 'm'), person('', 'm'), person('', 'm'), person('خالد', 'm'), person('زيد', 'm'), person('', 'f'), person('', 'f')];
      union([top, wife], [maryam, hind, noura]);
      union([him, maryam], [child]);
      union([father, hind], [khalid]);
      union([zayd, noura], [girl]);
      return { him, child, father, khalid, zayd, girl, wife };
    });
    for (const l of ['en', 'ar']) {
      withStore({ working: g }, () => inLang(l, () => {
        const said = Object.fromEntries(itemsOf(familyTrees(g, ALL)[0]).map((it) => [it.p.id, relationOf(it)]));
        assert.equal(said[ids.him], '', '«زوج مريم سالم»');
        assert.equal(said[ids.child], '', '«ابن مريم سالم»');
        assert.equal(said[ids.father], 'husband', '«أبو خالد»');
        assert.equal(said[ids.girl], 'daughter', '«ابنة زيد»: her father, not her mother');
        assert.equal(said[ids.wife], 'wife', '«أم مريم»');
        assert.deepEqual([said[ids.khalid], said[ids.zayd]], ['son', 'husband']);
      }));
      // (that a marriage ended is always said: the name shown has «زوج مريم سالم»)
      withStore({ working: g }, () => inLang(l, () => {
        const [him] = itemsOf(familyTrees(g, ALL)[0]).filter((it) => it.p.id === ids.him);
        assert.equal(relationOf({ ...him, divorced: true }), 'exHusband');
      }));
    }
  });
  test('a nameless wife of a man known by his kunya: «زوجة أبي نايف» is not said again as «زوجة أبو نايف»', () => {
    const [g, { wife }] = madeUp((person, union) => {
      const [top, him, wife, son] = [person('سالم', 'm'), person('', 'm', { nameStatus: 'known', nickname: { ar: 'أبو نايف', en: 'Abu Nayef' } }), person('', 'f'), person('زيد', 'm')];
      union([top], [him]);
      union([him], [son]);
      union([him, wife], []);
      return { wife };
    });
    for (const l of ['en', 'ar']) withStore({ working: g }, () => inLang(l, () => {
      const [it] = itemsOf(familyTrees(g, ALL)[0]).filter((x) => x.p.id === wife);
      assert.match(nameOf(it.p), l === 'ar' ? /زوجة أبي نايف/ : /Wife of Abi Nayef/);
      assert.equal(relationOf(it), '');
    }));
  });
  test('the counts line in English: one daughter\'s child, many daughters\' children', () => {
    inLang('en', () => assert.deepEqual([t('ht.grand.one', { n: 1 }), t('ht.grand.other', { n: 38 })], ['1 daughter’s child', '38 daughters’ children']));
  });
  test('the children of a daughter and a man of the family are drawn once, under him; she is his wife there, too', () => {
    const [g, { khalid, hind, saeed, reem, maryam, layla }] = madeUp((person, union) => {
      const [top, ahmad, ali, maryam] = [person('سالم', 'm'), person('أحمد', 'm'), person('علي', 'm'), person('مريم', 'f')];
      const [khalid, hind, saeed, reem] = [person('خالد', 'm'), person('هند', 'f'), person('سعيد', 'm'), person('ريم', 'f')];
      const [yasir, layla, unknown] = [person('ياسر', 'm'), person('ليلى', 'f'), person('طفل', null)];
      union([top], [ahmad, ali, maryam]);
      union([ahmad], [khalid]);
      union([ali], [hind]);
      union([khalid, hind], [saeed, reem]); // (cousins)
      union([yasir, maryam], [layla, unknown]);
      return { khalid, hind, saeed, reem, maryam, layla };
    });
    const [fam] = familyTrees(g, ALL);
    const items = itemsOf(fam);
    assert.deepEqual(items.filter((it) => it.p.id === saeed).map((it) => [it.cat, it.rel.id]), [['man', khalid]]);
    assert.deepEqual(items.filter((it) => it.p.id === hind).map((it) => [it.cat, it.kind]).sort(), [['daughter', 'leaf'], ['wife', 'pill']], 'a daughter of the family, and a wife in it');
    assert.deepEqual(items.find((it) => it.p.id === maryam).children.map((c) => c.p.id), [layla], 'a child of no recorded gender is not drawn');
    assert.equal(fam.stats.grand, 1);
    // (she and her daughters are the line's own: they come with «البنات», not with «أبناء البنات»)
    const on = (show) => [hind, reem].map((id) => itemsOf(familyTrees(g, show)[0]).some((it) => it.p.id === id));
    assert.deepEqual([on(GRAND), on({ daughters: true })], [[false, false], [true, true]]);
    for (const show of [GRAND, ALL]) {
      for (const f of [...realTrees(show), fam]) {
        const own = new Set(itemsOf(f).filter((it) => it.cat === 'man' || it.cat === 'daughter').map((it) => it.p.id));
        const kin = childrenOf(f).map((it) => it.p.id);
        assert.equal(new Set(kin).size, kin.length, f.family.ar);
        assert.ok(kin.every((id) => !own.has(id)), f.family.ar);
      }
    }
  });
});

describe('the trunk of a long line', () => {
  test('forty ancestors, each with a brother who has a small family: the work to find it does not double at every step', () => {
    const [g, tops] = madeUp((person, union) => {
      let top = person('جدّ', 'm');
      const line = [top];
      for (let i = 0; i < 44; i++) { // (the last four without a brother: the line goes on long)
        const [son, brother] = [person('ابن', 'm'), i < 40 && person('أخ', 'm')];
        union([top], brother ? [son, brother] : [son]);
        if (brother) union([brother], [person('حفيد', 'm')]);
        line.push(top = son);
      }
      union([top], [person('أحمد', 'm'), person('علي', 'm')]); // (the crown)
      return line;
    });
    let asked = 0;
    const counted = { ...g, children: (id) => { if (++asked > 40000) throw new Error('the work doubles at every step'); return g.children(id); } };
    const [fam] = familyTrees(counted, {});
    assert.deepEqual(fam.chain.map((p) => p.id), tops);
    assert.equal(fam.side.length, 40, 'each brother beside his father\'s name');
  });
});

describe('familyTrees / familyBridges never read milk or foster ties', () => {
  test('the same trees and «يلتقي» lines with and without ties', () => {
    const strip = (d) => ({ ...d, people: Object.fromEntries(Object.entries(d.people).map(([id, p]) => [id, { ...p, ties: [] }])) });
    const withTies = normalizeData(raw);
    // more ties than the real data has: a woman of one family nursed a child of another
    const ids = Object.keys(withTies.people);
    const women = ids.filter((id) => withTies.people[id].gender === 'f' && G.children(id).length);
    for (let i = 0; i < 12; i++) {
      const child = ids[(i * 37 + 3) % ids.length];
      const w = women[(i * 7) % women.length];
      if (child !== w && !G.parents(child).some((x) => x.id === w)) withTies.people[child].ties.push({ type: 'milk-child-of', person: w, note: { ar: '', en: '' } });
    }
    const gT = buildGraph(withTies);
    const g0 = buildGraph(strip(withTies));
    const sig = (fams) => fams.map((f) => [f.title?.ar || f.key || '', itemsOf(f).map((it) => it.p?.id || it.text || '').join(',')].join(':')).join('|');
    for (const opts of [{}, ALL]) {
      const a = familyTrees(gT, opts);
      const b = familyTrees(g0, opts);
      assert.equal(sig(a), sig(b));
      assert.deepEqual(familyBridges(gT, a).map((x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && v.id && v.name ? v.id : v))),
        familyBridges(g0, b).map((x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && v.id && v.name ? v.id : v))));
    }
  });
});

describe('home page settings (config.json "home": hidden trees and «يلتقي» lines)', () => {
  const fams = familyTrees(G, {});
  const bridges = familyBridges(G, fams);
  const [alam, mahmoud] = mainOf(fams);
  const aliFaiza = bridges.find((b) => b.wife.id === 'p10p5jzy');
  const ids = (list) => list.map((f) => f.head.id);
  const keys = (list) => list.map(bridgeKey).sort();
  const touches = (b, f) => b.from === f.index || b.to === f.index;
  /** The invariants of homeView for any setting. */
  const check = (v, home) => {
    const hidden = homeHidden(home);
    const famOff = (f) => treeHiddenBy(f, hidden).length > 0;
    // every family exactly once: drawn, named, or hidden
    assert.deepEqual([...ids(v.illustrated), ...ids(v.others), ...ids(v.hiddenTrees)].sort(), ids(fams).sort());
    assert.deepEqual(ids(v.trees), ids(fams.filter((f) => !famOff(f))));
    assert.ok(v.illustrated.every(hasCrown) && v.others.every((f) => !hasCrown(f)));
    assert.ok(v.hiddenTrees.every(famOff));
    // every caption exactly once; shown ⇔ no explicit hide and (both families shown or shown explicitly)
    assert.deepEqual([...keys(v.bridges), ...keys(v.hiddenBridges)].sort(), keys(bridges));
    for (const b of bridges) {
      const byFamily = famOff(fams[b.from]) || famOff(fams[b.to]);
      const shown = !bridgeHiddenBy(b, hidden).length && (!byFamily || bridgeShownBy(b, hidden).length > 0);
      assert.equal(v.bridges.includes(b), shown, bridgeKey(b));
      assert.equal(v.withFamily.has(b), !shown && !bridgeHiddenBy(b, hidden).length, bridgeKey(b));
    }
    // preferred order: between two drawn families, then one, then none
    const drawn = new Set(v.illustrated.map((f) => f.index));
    const rank = v.bridges.map((b) => 2 - drawn.has(b.from) - drawn.has(b.to));
    assert.deepEqual(rank, rank.slice().sort((a, b) => a - b));
  };
  test('absent or malformed settings hide nothing; drawn = the families with a crown, the others are named', () => {
    for (const home of [undefined, null, {}, [], 'x', { hiddenTrees: 'p1', hiddenBridges: [3], shownBridges: {} }]) {
      const v = homeView(fams, bridges, home);
      check(v, home);
      assert.equal(v.trees.length, fams.length);
      assert.deepEqual(ids(v.illustrated), ids(fams.filter(hasCrown)));
      assert.deepEqual(ids(v.others), ids(fams.filter((f) => !hasCrown(f))));
      assert.equal(v.bridges.length, bridges.length);
      assert.deepEqual([v.hiddenTrees.length, v.hiddenBridges.length, v.withFamily.size], [0, 0, 0]);
    }
    assert.ok(homeView(fams, bridges, {}).illustrated.length >= 2);
    if (bridges.length) assert.equal(homeView(fams, bridges, {}).bridges[0], aliFaiza, 'between the two drawn families first');
  });
  test('a hidden family (by its founder) disappears, with the captions naming it; the others stay', () => {
    for (const f of fams) {
      const home = { hiddenTrees: [f.head.id] };
      const v = homeView(fams, bridges, home);
      check(v, home);
      assert.deepEqual(ids(v.hiddenTrees), [f.head.id]);
      assert.deepEqual(ids(v.trees), ids(fams.filter((x) => x !== f)));
      assert.deepEqual(keys(v.bridges), keys(bridges.filter((b) => !touches(b, f))));
      assert.deepEqual(keys([...v.withFamily]), keys(bridges.filter((b) => touches(b, f))));
      assert.deepEqual(treeHiddenBy(f, homeHidden(home)), [f.head.id]);
      for (const g of fams) if (g !== f) assert.deepEqual(treeHiddenBy(g, homeHidden(home)), []);
    }
    const v = homeView(fams, bridges, { hiddenTrees: [mahmoud.head.id] });
    assert.ok(v.trees.some((f) => f.family.ar === 'آل عالم') && !v.trees.some((f) => f.family.ar === 'آل محمود'));
    assert.ok(!v.bridges.includes(aliFaiza) && v.withFamily.has(aliFaiza));
  });
  test('a man of the trunk hides the tree too (an older ancestor added later keeps it hidden)', () => {
    assert.ok(alam.chain.length >= 2);
    const v = homeView(fams, bridges, { hiddenTrees: [alam.chain[1].id] });
    assert.deepEqual(ids(v.hiddenTrees), [alam.head.id]);
    assert.ok(!v.illustrated.includes(alam) && v.illustrated.includes(mahmoud));
    // a man outside the trunk hides nothing
    const son = alam.items[0].p; // a son of the top of the trunk: on the crown, not on the trunk
    assert.ok(!alam.chain.some((x) => x.id === son.id));
    assert.equal(homeView(fams, bridges, { hiddenTrees: [son.id, 'pnobody0'] }).trees.length, fams.length);
  });
  test('every family hidden → none shown, nor any caption', () => {
    const home = { hiddenTrees: ids(fams) };
    const v = homeView(fams, bridges, home);
    check(v, home);
    assert.deepEqual([v.trees.length, v.illustrated.length, v.others.length, v.hiddenTrees.length], [0, 0, 0, fams.length]);
    assert.deepEqual([v.bridges.length, v.withFamily.size], [0, bridges.length]);
  });
  test('every drawn family hidden → the named ones stay (the page then shows their names only)', () => {
    const home = { hiddenTrees: ids(fams.filter(hasCrown)) };
    const v = homeView(fams, bridges, home);
    check(v, home);
    assert.deepEqual([v.illustrated.length, ids(v.others)], [0, ids(fams.filter((f) => !hasCrown(f)))]);
  });
  test('a hidden «يلتقي» caption: key "<husbandId>|<wifeId>"', () => {
    const key = bridgeKey(aliFaiza);
    assert.equal(key, `${aliFaiza.husband.id}|p10p5jzy`);
    const v = homeView(fams, bridges, { hiddenBridges: [key] });
    check(v, { hiddenBridges: [key] });
    assert.deepEqual([v.bridges.length, v.hiddenBridges, v.trees.length, v.withFamily.size], [bridges.length - 1, [aliFaiza], fams.length, 0]);
    assert.deepEqual(bridgeHiddenBy(aliFaiza, homeHidden({ hiddenBridges: [key] })), [key]);
  });
  test('the same couple written the other way round ("<wifeId>|<husbandId>", config.json edited by hand) hides it too', () => {
    const rev = `p10p5jzy|${aliFaiza.husband.id}`;
    const v = homeView(fams, bridges, { hiddenBridges: [rev] });
    assert.deepEqual([v.bridges.length, v.hiddenBridges.length], [bridges.length - 1, 1]);
    // «إظهار» removes whichever spelling hides it
    assert.deepEqual(bridgeHiddenBy(aliFaiza, homeHidden({ hiddenBridges: [rev, bridgeKey(aliFaiza), 'pzzzz|pyyyy'] })), [bridgeKey(aliFaiza), rev]);
  });
  test('a caption naming a hidden family shows again only when the keeper shows it explicitly (home.shownBridges)', () => {
    let home = { hiddenTrees: [mahmoud.head.id] };
    assert.ok(homeView(fams, bridges, home).withFamily.has(aliFaiza));
    // «إظهار» → shownBridges; the family stays hidden, the caption is shown
    const show = bridgeToggle(aliFaiza, fams, home, true);
    assert.deepEqual(show, { keepBridges: [bridgeKey(aliFaiza)] });
    home = patchHome(home, show);
    assert.deepEqual(home, { hiddenTrees: [mahmoud.head.id], shownBridges: [bridgeKey(aliFaiza)] });
    let v = homeView(fams, bridges, home);
    check(v, home);
    assert.ok(v.bridges.includes(aliFaiza) && v.hiddenTrees.includes(mahmoud));
    // either spelling counts
    const rev = { hiddenTrees: [mahmoud.head.id], shownBridges: [`p10p5jzy|${aliFaiza.husband.id}`] };
    assert.ok(homeView(fams, bridges, rev).bridges.includes(aliFaiza));
    // «إخفاء» → it follows its family again (and comes back with it)
    const hide = bridgeToggle(aliFaiza, fams, home, false);
    assert.deepEqual(hide, { unkeepBridges: [bridgeKey(aliFaiza)] });
    home = patchHome(home, hide);
    assert.deepEqual(home, { hiddenTrees: [mahmoud.head.id] });
    assert.ok(homeView(fams, bridges, home).withFamily.has(aliFaiza));
    assert.ok(homeView(fams, bridges, patchHome(home, { showTrees: [mahmoud.head.id] })).bridges.includes(aliFaiza));
    // an explicit hide always wins (a hand edit naming it in both lists)
    v = homeView(fams, bridges, { hiddenBridges: [bridgeKey(aliFaiza)], shownBridges: [bridgeKey(aliFaiza)] });
    assert.ok(!v.bridges.includes(aliFaiza) && !v.withFamily.has(aliFaiza));
    // «إظهار» on a caption hidden explicitly AND with its family: both go
    home = { hiddenTrees: [mahmoud.head.id], hiddenBridges: [bridgeKey(aliFaiza)] };
    home = patchHome(home, bridgeToggle(aliFaiza, fams, home, true));
    assert.deepEqual(home, { hiddenTrees: [mahmoud.head.id], shownBridges: [bridgeKey(aliFaiza)] });
    assert.ok(homeView(fams, bridges, home).bridges.includes(aliFaiza));
  });
  test('the toggle of an ordinary caption: hide / show explicitly (a stale shownBridges entry is cleared)', () => {
    const key = bridgeKey(aliFaiza);
    assert.deepEqual(bridgeToggle(aliFaiza, fams, undefined, false), { hideBridges: [key] });
    assert.deepEqual(bridgeToggle(aliFaiza, fams, { hiddenBridges: [key] }, true), { showBridges: [key] });
    assert.deepEqual(bridgeToggle(aliFaiza, fams, { shownBridges: [key] }, false), { hideBridges: [key], unkeepBridges: [key] });
    assert.deepEqual(bridgeToggle(aliFaiza, fams, {}, true), {}, 'already shown: nothing to change');
    assert.equal(patchHome(patchHome(undefined, { hideBridges: [key] }), { showBridges: [key] }), undefined);
  });
  test('people not saved yet (temporary ids) cannot be named in the settings: no hide control for them', () => {
    assert.equal(canHideTree(alam), true);
    assert.equal(canHideBridge(aliFaiza), true);
    assert.equal(canHideTree({ ...alam, head: { ...alam.head, id: 'new3' } }), false);
    assert.equal(canHideBridge({ ...aliFaiza, wife: { ...aliFaiza.wife, id: 'new1' } }), false);
    assert.deepEqual(patchHome(undefined, { keepBridges: ['new1|p10p5jzy', 'pa111|pb222|pc333'] }), undefined, 'malformed keys are never written');
  });
});

describe('home page order (config.json "home".order) and the customise panel\'s settings', () => {
  const fams = familyTrees(G, {});
  const bridges = familyBridges(G, fams);
  const ids = (list) => list.map((f) => f.head.id);
  const drawn = fams.filter(hasCrown);
  const named = fams.filter((f) => !hasCrown(f));
  const [first, second] = mainOf(fams);
  const rest = (list) => list.filter((id) => id !== first.head.id && id !== second.head.id);
  test('absent or malformed → the natural order (branches()); homeOrder reads strings only', () => {
    for (const home of [undefined, null, {}, [], { order: 'p1' }, { order: [3, null, ''] }]) {
      assert.deepEqual(ids(orderFamilies(fams, home)), ids(fams));
      assert.deepEqual(ids(homeView(fams, bridges, home).ordered), ids(fams));
    }
    assert.deepEqual(homeOrder({ order: ['pa111', 7, '', 'tree:ahl-al-bayt'] }), ['pa111', 'tree:ahl-al-bayt']);
    assert.ok(fams.length >= 2 && drawn.length >= 2);
  });
  test('the listed families first, in that order; the others after them in their natural order; unknown ids ignored', () => {
    const last = fams[fams.length - 1];
    const home = { order: ['pnobody0', last.head.id, 'tree:ahl-al-bayt', second.head.id, last.head.id] };
    const out = ids(orderFamilies(fams, home));
    assert.deepEqual(out, [last.head.id, second.head.id, ...ids(fams).filter((id) => id !== last.head.id && id !== second.head.id)]);
    assert.deepEqual(ids(fams), ids(familyTrees(G, {})), 'fams itself is not reordered');
    // a man of the trunk keeps the place (an older ancestor added above the founder later)
    assert.ok(second.chain.length >= 1);
    const byTrunk = ids(orderFamilies(fams, { order: [second.chain[second.chain.length - 1].id] }));
    assert.equal(byTrunk[0], second.head.id);
  });
  test('homeView: drawn trees, «عائلات أخرى» and the hidden ones follow the order; every caption is shown (no cap)', () => {
    const rev = [...ids(fams)].reverse();
    const v = homeView(fams, bridges, { order: rev });
    assert.deepEqual(ids(v.ordered), rev);
    assert.deepEqual(ids(v.illustrated), [...ids(drawn)].reverse());
    assert.deepEqual(ids(v.others), [...ids(named)].reverse());
    assert.equal(v.bridges.length, bridges.length, 'no cap: the page shows every caption the keeper did not hide');
    // captions: rank first (two drawn families, one, none), then the families' order
    const at = new Map(v.ordered.map((f, i) => [f.index, i]));
    const drawnSet = new Set(v.illustrated.map((f) => f.index));
    const keyOf = (b) => [2 - drawnSet.has(b.from) - drawnSet.has(b.to), Math.min(at.get(b.from), at.get(b.to)), Math.max(at.get(b.from), at.get(b.to))];
    const k = v.bridges.map(keyOf);
    const sorted = k.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    assert.deepEqual(k, sorted);
    const h2 = { order: rev, hiddenTrees: [first.head.id, fams[fams.length - 1].head.id] };
    assert.deepEqual(ids(homeView(fams, bridges, h2).hiddenTrees), [fams[fams.length - 1].head.id, first.head.id], 'hidden ones in the order too');
  });
  test('homeOrderFor: the natural order needs no setting; a move stores every saved family, in the panel\'s order', () => {
    assert.deepEqual(homeOrderFor(fams, ids(fams)), []);
    // the page shows the order inside each group: interleaving the groups is still "natural"
    assert.deepEqual(homeOrderFor(fams, [...ids(named), ...ids(drawn)]), []);
    const moved = [second.head.id, first.head.id, ...rest(ids(fams))];
    assert.deepEqual(homeOrderFor(fams, moved), moved);
    assert.deepEqual(ids(orderFamilies(fams, { order: moved })).slice(0, 2), [second.head.id, first.head.id]);
    // a family not saved yet (temporary id) cannot be named: it follows the listed ones
    const temp = fams.map((f) => (f === first ? { ...f, head: { ...f.head, id: 'new3' } } : f));
    const tempIds = [second.head.id, 'new3', ...rest(ids(temp)).filter((id) => id !== 'new3')];
    assert.deepEqual(homeOrderFor(temp, tempIds), tempIds.filter((id) => id !== 'new3'));
  });
  test('homeOrderFor keeps the special entries ("<kind>:<name>") of the saved order in their place, on a move and on «الترتيب الأصلي»', () => {
    const nat = ids(fams);
    const moved = [second.head.id, first.head.id, ...rest(nat)];
    const swapNamed = [...ids(drawn), ...[...ids(named)].reverse()];
    assert.ok(isSpecialOrderItem('tree:ahl-al-bayt') && !isSpecialOrderItem(first.head.id) && !isSpecialOrderItem('Tree:x'));
    // first: stays first, whatever the keeper does with the families
    const prev = ['tree:ahl-al-bayt', second.head.id, first.head.id];
    assert.deepEqual(homeOrderFor(fams, moved, prev), ['tree:ahl-al-bayt', ...moved]);
    assert.deepEqual(homeOrderFor(fams, swapNamed, prev), ['tree:ahl-al-bayt', ...swapNamed]);
    // the natural order: no family needs naming, the special entry stays (and the families keep their natural order)
    assert.deepEqual(homeOrderFor(fams, nat, prev), ['tree:ahl-al-bayt']);
    assert.deepEqual(ids(orderFamilies(fams, { order: homeOrderFor(fams, nat, prev) })), nat);
    // after one family: after one family again; on reset, the first family of the natural order is named before it
    const mid = [second.head.id, 'tree:x', first.head.id, 'pstale123'];
    assert.deepEqual(homeOrderFor(fams, moved, mid), [moved[0], 'tree:x', ...moved.slice(1)]);
    const reset = homeOrderFor(fams, nat, mid);
    assert.deepEqual(reset, [nat[0], 'tree:x']);
    assert.deepEqual(ids(orderFamilies(fams, { order: reset })), nat);
    // after the two families named: after two families again (the place is a count, not a neighbour); duplicates once
    const end = [second.head.id, first.head.id, 'tree:x', 'tree:x', 'note:y'];
    assert.deepEqual(homeOrderFor(fams, moved, end), [...moved.slice(0, 2), 'tree:x', 'note:y', ...moved.slice(2)]);
    // the round trip through patchHome / homeDiff keeps them
    const from = { order: prev };
    const to = patchHome(from, { setOrder: homeOrderFor(fams, moved, homeOrder(from)) });
    assert.deepEqual(patchHome(from, homeDiff(from, to)).order, ['tree:ahl-al-bayt', ...moved]);
  });
  test('idleKeeps: a shownBridges entry is idle once both families of its line are shown (except the ones to keep)', () => {
    const b = bridges.find((x) => fams[x.from] && fams[x.to]);
    const famA = fams[b.from];
    let home = patchHome(undefined, { hideTrees: [famA.head.id] });
    home = patchHome(home, bridgeToggle(b, fams, home, true));
    assert.deepEqual(home.shownBridges, [bridgeKey(b)]);
    assert.deepEqual(idleKeeps(fams, bridges, home), [], 'its family is hidden: the entry is what shows the line');
    home = patchHome(home, { showTrees: [famA.head.id] });
    assert.deepEqual(idleKeeps(fams, bridges, home), [bridgeKey(b)]);
    assert.deepEqual(idleKeeps(fams, bridges, home, new Set([bridgeKey(b)])), []);
    // dropping it changes nothing on the page now — and hiding the family later hides the line with it
    const tidy = patchHome(home, { unkeepBridges: idleKeeps(fams, bridges, home) });
    assert.deepEqual(homeView(fams, bridges, tidy).bridges.map(bridgeKey), homeView(fams, bridges, home).bridges.map(bridgeKey));
    assert.equal(tidy, undefined);
    assert.ok(!homeView(fams, bridges, { hiddenTrees: [famA.head.id] }).bridges.includes(b));
  });
  test('phones: a family picked on the switch is shown again until the keeper re-arranges the trees', () => {
    const nat = treeOrderSig(fams);
    assert.equal(nat, ids(drawn).join(' '));
    // hiding a tree does not change the signature (hidden ones are in `ordered` too); re-arranging does
    assert.equal(treeOrderSig(homeView(fams, bridges, { hiddenTrees: [drawn[0].head.id] }).ordered), nat);
    const rearranged = treeOrderSig(homeView(fams, bridges, { order: [drawn[1].head.id] }).ordered);
    assert.notEqual(rearranged, nat);
    // re-arranging only «عائلات أخرى» does not reset the pick
    assert.equal(treeOrderSig(homeView(fams, bridges, { order: [...ids(named)].reverse() }).ordered), nat);
    assert.equal(rememberedFamily(drawn[1].head.id, nat, nat), drawn[1].head.id);
    assert.equal(rememberedFamily(drawn[1].head.id, nat, rearranged), null);
    assert.equal(rememberedFamily(null, nat, nat), null);
  });
  test('the panel edits a copy of "home" and saves the difference: patchHome(from, homeDiff(from, to)) has to\'s settings', () => {
    const eid = named[0] || fams[fams.length - 1];
    const from = { hiddenBridges: [bridgeKey(bridges[0])], extra: { keep: true } };
    let to = patchHome(from, { setOrder: [second.head.id, first.head.id] });
    to = patchHome(to, { hideTrees: [eid.head.id] });
    to = patchHome(to, bridgeToggle(bridges[0], fams, to, true));
    const patch = homeDiff(from, to);
    assert.deepEqual(patch, { hideTrees: [eid.head.id], showBridges: [bridgeKey(bridges[0])], setOrder: [second.head.id, first.head.id] });
    assert.deepEqual(patchHome(from, patch), { extra: { keep: true }, order: [second.head.id, first.head.id], hiddenTrees: [eid.head.id] });
    assert.deepEqual(homeDiff(to, to), {});
    assert.deepEqual(homeDiff(undefined, undefined), {});
    // a change made meanwhile on another device survives (the lists are patched entry by entry)
    const other = patchHome(from, { hideBridges: [bridgeKey(bridges[1] || bridges[0])], keepBridges: ['pa111|pb222'] });
    const merged = patchHome(other, patch);
    assert.ok(merged.hiddenTrees.includes(eid.head.id) && merged.shownBridges.includes('pa111|pb222'));
    // back to the natural order → "order" is dropped
    assert.deepEqual(homeDiff(to, patchHome(to, { setOrder: homeOrderFor(fams, ids(fams)) })), { setOrder: [] });
    assert.equal(patchHome({ order: [first.head.id] }, { setOrder: [] }), undefined);
  });
});
