// Tests for js/views/home-tree.js — the home page family trees: who appears on each tree for each option, the
// trunk (founder + single line of ancestors), which families are drawn (a crown) and which are only named, marriages
// joining two families, the home-page settings, and the layout guarantee that leaves and name tags never overlap
// (real data with every option, and a synthetic family of 300 men).
//
// The keeper keeps adding families (those of people who married in), so nothing here depends on how many families
// the real data has: assertions about آل عالم / آل محمود use the first two families; the invariants hold for every one.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { normalizeData } from '../js/core/schema.js';
import { buildGraph } from '../js/core/graph.js';
import { personName } from '../js/core/names.js';
import { familyTrees, familyBridges, layoutFamily, homeView, homeHidden, bridgeKey, bridgeHiddenBy, bridgeShownBy, bridgeToggle, treeHiddenBy, canHideTree, canHideBridge, hasCrown, LEAF_CATS, homeOrder, orderFamilies, homeOrderFor, idleKeeps, treeOrderSig, rememberedFamily, isSpecialOrderItem } from '../js/views/home-tree.js';
import { patchHome, homeDiff } from '../js/owner.js';

const raw = JSON.parse(readFileSync(fileURLToPath(new URL('../data/family.json', import.meta.url)), 'utf8'));
const G = buildGraph(normalizeData(raw));
const ALL = { wives: true, daughters: true };

/** Every item of a tree (crown, depth-first) + the trunk's side shoots. */
function itemsOf(fam) {
  const out = [];
  const walk = (items) => { for (const it of items) { out.push(it); if (it.children) walk(it.children); } };
  walk(fam.items);
  for (const s of fam.side) out.push(...s.items);
  return out;
}
const names = (list) => list.map((x) => personName(x.p || x, 'ar'));

/** Oriented boxes exactly as the layout reserves them; true when two of them intersect. */
function overlaps(lay) {
  const box = (it) => {
    const leaf = it.kind === 'leaf';
    const w = leaf ? it.L * 0.94 + 3 : it.w + 6;
    const h = leaf ? it.H * 0.86 + 3 : it.h + 6;
    const a = leaf ? Math.atan2(it.axis[1], it.axis[0]) : 0;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [it.x + x * c - y * s, it.y + x * s + y * c]);
  };
  const axes = (P) => [0, 1].map((i) => { const dx = P[i + 1][0] - P[i][0]; const dy = P[i + 1][1] - P[i][1]; const l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
  const apart = (A, B) => [...axes(A), ...axes(B)].some((ax) => {
    const a = A.map((q) => q[0] * ax[0] + q[1] * ax[1]);
    const b = B.map((q) => q[0] * ax[0] + q[1] * ax[1]);
    return Math.max(...a) <= Math.min(...b) + 1e-6 || Math.max(...b) <= Math.min(...a) + 1e-6;
  });
  const boxes = lay.items.map(box);
  const bad = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (!apart(boxes[i], boxes[j])) bad.push([lay.items[i].text, lay.items[j].text]);
  return bad;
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
    assert.deepEqual(fams.slice(0, 2).map((f) => f.family.ar), ['آل عالم', 'آل محمود']);
    assert.deepEqual(fams.slice(0, 2).map((f) => f.family.en), ['The Alam family', 'The Mahmoud family']);
  });
  test('the trunk carries the founder and the single line above him: سالم ← حسن ← محمد', () => {
    const [alam, mahmoud] = fams;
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
    assert.ok(fams.slice(0, 2).every(hasCrown));
  });
  test('options add mothers & wives (one option) and daughters — and nothing else', () => {
    const [alam, mahmoud] = famsAll;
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
    // there is no "others" category: every leaf is a man, a mother, a wife or a daughter; a child whose gender is
    // not recorded yet is not drawn, and daughters' husbands are not added
    const cats = new Set(famsAll.flatMap(itemsOf).map((it) => it.cat));
    assert.ok([...cats].every((c) => ['man', 'wife', 'daughter'].includes(c)), [...cats].join());
    assert.ok(famsAll.flatMap(itemsOf).every((it) => it.p.gender === 'm' || it.p.gender === 'f'));
    assert.ok(!famsAll.flatMap(itemsOf).some((it) => it.husband));
    assert.deepEqual(LEAF_CATS, ['wives', 'daughters']);
    // with every option, the men are the same as with none (the options only add leaves); a man is a name tag
    // iff something hangs from him
    famsAll.forEach((f, i) => {
      const men = (fam) => itemsOf(fam).filter((it) => it.cat === 'man').map((it) => it.p.id).sort();
      assert.deepEqual(men(f), men(fams[i]), f.family.ar);
      assert.ok(itemsOf(f).every((it) => (it.kind === 'tag') === (it.cat === 'man' && (it.children || []).length > 0)), f.family.ar);
    });
    // only mothers & wives
    for (const f of familyTrees(G, { wives: true })) {
      assert.ok(itemsOf(f).every((it) => it.cat === 'man' || it.cat === 'wife'), f.family.ar);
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
    assert.deepEqual([aliFaiza.from, aliFaiza.to], [0, 1]);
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
  const [alam, mahmoud] = fams;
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
  const [first, second] = fams;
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
    const moved = [second.head.id, first.head.id, ...ids(fams).slice(2)];
    assert.deepEqual(homeOrderFor(fams, moved), moved);
    assert.deepEqual(ids(orderFamilies(fams, { order: moved })).slice(0, 2), [second.head.id, first.head.id]);
    // a family not saved yet (temporary id) cannot be named: it follows the listed ones
    const temp = fams.map((f, i) => (i === 0 ? { ...f, head: { ...f.head, id: 'new3' } } : f));
    const tempIds = [temp[1].head.id, 'new3', ...ids(temp).slice(2)];
    assert.deepEqual(homeOrderFor(temp, tempIds), tempIds.filter((id) => id !== 'new3'));
  });
  test('homeOrderFor keeps the special entries ("<kind>:<name>") of the saved order in their place, on a move and on «الترتيب الأصلي»', () => {
    const nat = ids(fams);
    const moved = [second.head.id, first.head.id, ...nat.slice(2)];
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

describe('layoutFamily', () => {
  test('real data, every family, every option, both languages and directions: no leaf or tag overlaps another', () => {
    for (const [lang, rtl] of [['ar', true], ['en', false]]) {
      for (const show of [ALL, {}]) {
        for (const fam of familyTrees(G, show)) {
          const lay = layoutFamily(fam, { rtl, lang });
          // every crown item and side shoot is placed (a family without a crown may have none with men only)
          assert.equal(lay.items.length, itemsOf(fam).length, fam.family.ar);
          assert.ok(show === ALL ? lay.items.length > 0 : hasCrown(fam) === lay.items.length > 0, fam.family.ar);
          assert.deepEqual(overlaps(lay), [], `${fam.family.ar} (${lang})`);
          assert.ok(lay.items.every((it) => Number.isFinite(it.x) && Number.isFinite(it.y)));
          assert.ok(lay.names.length === fam.chain.length && lay.names.every((n) => Number.isFinite(n.y)));
          assert.ok(lay.bbox.w > 0 && lay.bbox.h > 0 && Number.isFinite(lay.bbox.x) && Number.isFinite(lay.bbox.y));
        }
      }
    }
    // the big families are big trees
    assert.ok(layoutFamily(familyTrees(G, ALL)[0], { rtl: true, lang: 'ar' }).items.length > 20);
  });
  test('deterministic, and the first-born son is on the right in Arabic, on the left in English', () => {
    const fam = familyTrees(G, {})[1];
    const a = layoutFamily(fam, { rtl: true, lang: 'ar' });
    const b = layoutFamily(familyTrees(G, {})[1], { rtl: true, lang: 'ar' });
    assert.deepEqual(a.items.map((it) => [it.x, it.y]), b.items.map((it) => [it.x, it.y]));
    const first = fam.items.find((it) => it.p.gender === 'm');
    const last = [...fam.items].reverse().find((it) => it.p.gender === 'm');
    assert.notEqual(first, last);
    const x = (lay, p) => lay.items.find((it) => it.p.id === p.p.id).x;
    assert.ok(x(a, first) > x(a, last));
    const en = layoutFamily(familyTrees(G, {})[1], { rtl: false, lang: 'en' });
    assert.ok(x(en, first) < x(en, last));
  });
  test('a family of 300 men (and their wives and daughters) still lays out without overlaps, quickly', () => {
    const people = {};
    const unions = {};
    let n = 0;
    let seed = 11;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const MEN = ['أحمد', 'محمد', 'علي', 'حسن', 'عبدالرحمن', 'خالد', 'يوسف', 'إبراهيم', 'عمر', 'طارق', 'فيصل', 'عبدالله'];
    const WOMEN = ['فاطمة', 'مريم', 'زينب', 'نورة', 'سارة', 'هند', 'أمل'];
    const person = (ar, gender) => { const id = `p${String(++n).padStart(7, '0')}`; people[id] = { id, name: { ar }, gender }; return id; };
    let frontier = [person('سالم', 'm')];
    let men = 1;
    while (men < 300) {
      const next = [];
      for (const father of frontier) {
        if (men >= 300) break;
        const wife = person(WOMEN[Math.floor(rnd() * WOMEN.length)], 'f');
        const children = [];
        for (let i = 1 + Math.floor(rnd() * 4); i > 0 && men < 300; i--) { const c = person(MEN[Math.floor(rnd() * MEN.length)], 'm'); children.push(c); next.push(c); men++; }
        for (let i = Math.floor(rnd() * 3); i > 0; i--) children.push(person(WOMEN[Math.floor(rnd() * WOMEN.length)], 'f'));
        const uid = `u${String(++n).padStart(7, '0')}`;
        unions[uid] = { id: uid, partners: [father, wife], children, status: 'married' };
      }
      frontier = next;
    }
    const g = buildGraph(normalizeData({ schema: raw.schema, meta: { ...raw.meta, rootPersonId: 'p0000001' }, people, unions }));
    for (const show of [{}, ALL]) {
      const [fam] = familyTrees(g, show);
      assert.equal(fam.stats.men, 300);
      const t0 = Date.now();
      const lay = layoutFamily(fam, { rtl: true, lang: 'ar' });
      assert.ok(Date.now() - t0 < 5000, `layout took ${Date.now() - t0} ms`);
      assert.deepEqual(overlaps(lay), []);
      // a round crown, not a thin fan: roughly as tall as it is wide
      assert.ok(lay.bbox.h > lay.bbox.w * 0.45, `crown ${Math.round(lay.bbox.w)}×${Math.round(lay.bbox.h)}`);
    }
  });
});
