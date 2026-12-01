// Tests for js/views/home-tree.js — the home page family trees: who appears on each tree for each option, the
// trunk (founder + single line of ancestors), which families are drawn (a crown) and which are only named, marriages
// joining two families, the home-page settings, and the layout guarantees: leaves and name tags never overlap (real
// data with every option, and a synthetic family of 300 men); each generation has its own look; the children of one
// father grow together as one bunch, in birth order, further out than him, with nobody else inside their band; a wife
// sits beside her husband, not among his children; no branch or twig of one father passes over another family (the
// wood check of ./home-tree-wood.mjs, on the real data and on 32 seeded synthetic families).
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
import { familyTrees, familyBridges, layoutFamily, genClass, genHue, genOrdinal, tagSize, treeGenerations, homeView, homeHidden, bridgeKey, bridgeHiddenBy, bridgeShownBy, bridgeToggle, treeHiddenBy, canHideTree, canHideBridge, hasCrown, LEAF_CATS, homeOrder, orderFamilies, homeOrderFor, idleKeeps, treeOrderSig, rememberedFamily, isSpecialOrderItem } from '../js/views/home-tree.js';
import { patchHome, homeDiff } from '../js/owner.js';
import { woodReport, strictReport, foldReport, piecesOf, shapeOf, pipOf } from './home-tree-wood.mjs';

const raw = JSON.parse(readFileSync(fileURLToPath(new URL('../data/family.json', import.meta.url)), 'utf8'));
const G = buildGraph(normalizeData(raw));
const ALL = { wives: true, daughters: true };

/** Every item of a tree (crown, depth-first, each man's wives after him) + the trunk's side shoots. */
function itemsOf(fam) {
  const out = [];
  const walk = (items) => { for (const it of items) { out.push(it, ...(it.wives || [])); if (it.children) walk(it.children); } };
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

// ---------------------------------------------------------------------------------------------------------------
// Generations and bunches

/** A synthetic family: spec = [name, [child specs…], {wives: n, daughters: n}] (men; the first is the founder). */
function synthGraph(spec) {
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
const man = (i, kids = [], extra) => [MEN[i % MEN.length], kids, extra];

/** Polar position of an item on the crown's ellipse (radius, angle; 0 = straight up, positive = right). */
const crownPolar = (lay, it) => {
  const [cx, cy] = lay.crown.center;
  const u = (it.x - cx) / lay.crown.kx;
  return [Math.hypot(u, it.y - cy), Math.atan2(u, -(it.y - cy))];
};
/** The item's reserved box (as in overlaps()) as a polygon. */
function boxOf(it) {
  const leaf = it.kind === 'leaf';
  const w = leaf ? it.L * 0.94 + 3 : it.w + 6;
  const h = leaf ? it.H * 0.86 + 3 : it.h + 6;
  const a = leaf ? Math.atan2(it.axis[1], it.axis[0]) : 0;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [it.x + x * c - y * s, it.y + x * s + y * c]);
}
function polysMeet(A, B) {
  const axes = (P) => P.map((p, i) => { const q = P[(i + 1) % P.length]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; });
  return ![...axes(A), ...axes(B)].some((ax) => {
    const a = A.map((q) => q[0] * ax[0] + q[1] * ax[1]);
    const b = B.map((q) => q[0] * ax[0] + q[1] * ax[1]);
    return Math.max(...a) <= Math.min(...b) + 1e-6 || Math.max(...b) <= Math.min(...a) + 1e-6;
  });
}
/** The distance between two convex polygons (0 when they meet). */
function gapBetween(A, B) {
  if (polysMeet(A, B)) return 0;
  const toSeg = (p, a, b) => {
    const dx = b[0] - a[0]; const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  let best = Infinity;
  for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) Q.forEach((q, i) => { best = Math.min(best, toSeg(p, q, Q[(i + 1) % Q.length])); });
  return best;
}
/** Does the item's box reach into the core of the bunch's band (its centre line ± 80% of its half-width)? */
function inBand(it, b) {
  const box = boxOf(it);
  const R = b.bandR * 0.8;
  const segs = b.pts.length === 1 ? [[b.pts[0], b.pts[0]]] : b.pts.slice(1).map((q, i) => [b.pts[i], q]);
  return segs.some(([p, q]) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const d = len ? [(q[0] - p[0]) / len, (q[1] - p[1]) / len] : [1, 0];
    const nrm = [-d[1], d[0]];
    const a = [p[0] - d[0] * R, p[1] - d[1] * R];
    const e = [q[0] + d[0] * R, q[1] + d[1] * R];
    const rect = [[a[0] + nrm[0] * R, a[1] + nrm[1] * R], [e[0] + nrm[0] * R, e[1] + nrm[1] * R], [e[0] - nrm[0] * R, e[1] - nrm[1] * R], [a[0] - nrm[0] * R, a[1] - nrm[1] * R]];
    return polysMeet(box, rect);
  });
}

/** The distance between two polylines (their segments do not cross: the bands never overlap). */
function lineDist(P, Q) {
  const toSeg = (p, a, b) => {
    const dx = b[0] - a[0]; const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  const segs = (L) => (L.length === 1 ? [[L[0], L[0]]] : L.slice(1).map((q, i) => [L[i], q]));
  let best = Infinity;
  for (const [a, b] of segs(P)) for (const [c, d] of segs(Q)) best = Math.min(best, toSeg(a, c, d), toSeg(b, c, d), toSeg(c, a, b), toSeg(d, a, b));
  return best;
}
/** The rim of a drawn band: its half-width plus half the rim's stroke (see treeSvg). */
const RIM = 1.6;

/** Every generation / bunch invariant of a laid-out tree; `where` names it in the messages. */
function checkBunches(fam, lay, rtl, where) {
  const crown = lay.items.filter((it) => !it.side);
  const wivesOf = new Map();
  for (const it of crown) for (const w of it.wives || []) wivesOf.set(w, it);
  // generations: the sons of the top man are generation 1, each child one more than his father, a wife her husband's
  for (const it of fam.items) assert.equal(it.depth, 1, where);
  for (const it of crown) {
    assert.ok(Number.isInteger(it.depth) && it.depth >= 1, `${where}: ${it.text} has no generation`);
    for (const c of it.children || []) assert.equal(c.depth, it.depth + 1, `${where}: ${c.text}`);
    if (wivesOf.has(it)) assert.equal(it.depth, wivesOf.get(it).depth, `${where}: the wife ${it.text}`);
    assert.ok(genClass(it.depth).split(' ').includes(`ht-gen-${it.depth}`));
  }
  for (const it of lay.items.filter((x) => x.side)) assert.equal(it.depth, 0, `${where}: a side shoot of the trunk`);
  // every child is further from the crown centre than his father
  for (const it of crown) {
    for (const c of it.children || []) {
      assert.ok(crownPolar(lay, c)[0] > crownPolar(lay, it)[0], `${where}: ${c.text} is not further out than his father ${it.text}`);
    }
  }
  // one bunch per father (the top man included): his children in birth order, each followed by his wives
  const fathers = [{ children: fam.items, depth: 0 }, ...crown.filter((it) => it.children && it.children.length)];
  assert.equal(lay.bunches.length, fathers.length, where);
  for (const b of lay.bunches) {
    const f = b.father || fathers[0];
    assert.equal(b.kids, f.children, `${where}: a bunch is not exactly one father's children`);
    // (each man's wives right beside him, on one side: before him for a son with a family of his own in the first half
    // of a bunch with a knot — away from its middle, so the limb from the knot passes none of them — else after him)
    const n = b.kids.length;
    assert.deepEqual(b.members, b.kids.flatMap((k, i) => (b.father && k.kind === 'tag' && i < (n - 1) / 2 ? [...(k.wives || []).slice().reverse(), k] : [k, ...(k.wives || [])])), where);
    assert.equal(b.depth, (b.father ? b.father.depth : 0) + 1, where);
    for (const m of b.members) assert.equal(m.bunch, lay.bunches.indexOf(b), where);
    if (b.father) assert.notEqual(b.father.bunch, lay.bunches.indexOf(b), `${where}: a father sits in his sons' bunch`);
    // the sons of the man at the top of the trunk have no band (the fork groups them); every other bunch has one
    assert.equal(!!b.bare, !b.father, `${where}: the bunch of ${b.father?.text || 'the top man'}`);
    // contiguous, side by side in birth order along the arc (the first-born on the right in Arabic, on the left in English)
    const ang = b.members.map((m) => crownPolar(lay, m)[1]);
    for (let i = 1; i < ang.length; i++) {
      assert.ok(rtl ? ang[i] < ang[i - 1] : ang[i] > ang[i - 1], `${where}: ${b.members[i].text} is out of birth order in the bunch of ${b.father?.text || 'the top man'}`);
    }
    // nobody else sits inside (or between) the brothers: no other item reaches into their band
    for (const it of b.bare ? [] : lay.items) {
      if (b.members.includes(it)) continue;
      assert.ok(!inBand(it, b), `${where}: ${it.text} sits inside the band of the bunch of ${b.father?.text || 'the top man'}`);
    }
  }
  // two bunches of different fathers never touch: their bands' rims keep at least 8 units apart (cousins never read
  // as one bunch of brothers)
  const banded = lay.bunches.filter((b) => !b.bare);
  for (let i = 0; i < banded.length; i++) {
    for (let j = i + 1; j < banded.length; j++) {
      const [A, B] = [banded[i], banded[j]];
      const rim = lineDist(A.pts, B.pts) - (A.bandR + RIM) - (B.bandR + RIM);
      assert.ok(rim >= 7.9, `${where}: the bands of ${A.father.text}'s and ${B.father.text}'s children are ${rim.toFixed(1)} apart`);
    }
  }
  // a wife sits beside her husband: in his bunch; her nearest man is her husband (the gap between their shapes: a
  // name tag is much wider than a leaf) — never a brother-in-law, a son or a neighbour; among the men of his
  // generation he is the nearest by their centres too; and she is closer to him than to any of his children
  const men = crown.filter((it) => it.cat === 'man');
  const d = (a, c) => gapBetween(boxOf(a), boxOf(c));
  const dc = (a, c) => Math.hypot(a.x - c.x, a.y - c.y);
  for (const [w, hb] of wivesOf) {
    assert.equal(w.bunch, hb.bunch, `${where}: ${w.text} is not in her husband's bunch`);
    for (const m of men) {
      if (m === hb) continue;
      assert.ok(d(w, hb) < d(w, m), `${where}: ${w.text} is nearer ${m.text} than her husband ${hb.text}`);
      if (m.depth === hb.depth) assert.ok(dc(w, hb) < dc(w, m), `${where}: ${w.text}'s centre is nearer ${m.text} than her husband ${hb.text}`);
    }
    for (const c of hb.children || []) assert.ok(d(w, hb) < d(w, c), `${where}: ${w.text} is closer to her husband's child ${c.text} than to him`);
  }
}

describe('generations and bunches of brothers', () => {
  test('the generation look: 6 hues cycled, the elder generation bigger, ordinals in both languages', () => {
    assert.deepEqual([1, 2, 3, 6, 7, 8, 13].map(genHue), [1, 2, 3, 6, 1, 2, 1]);
    assert.equal(genClass(2), 'ht-gen-2 ht-hue-2');
    assert.equal(genClass(7), 'ht-gen-7 ht-hue-1');
    assert.equal(genClass(0), 'ht-gen-0');
    // a father and his son never look alike: a different class, a different colour, and a pill no bigger
    for (let d = 1; d < 12; d++) {
      assert.notEqual(genClass(d), genClass(d + 1));
      assert.notEqual(genHue(d), genHue(d + 1));
      assert.ok(tagSize(d).fs >= tagSize(d + 1).fs && tagSize(d).h >= tagSize(d + 1).h);
    }
    assert.ok(tagSize(1).fs > tagSize(2).fs && tagSize(2).fs > tagSize(3).fs);
    assert.deepEqual([1, 2, 3, 4, 10].map((d) => genOrdinal(d, 'ar')), ['الأول', 'الثاني', 'الثالث', 'الرابع', 'العاشر']);
    assert.match(genOrdinal(11, 'ar'), /^الجيل /);
    assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map((d) => genOrdinal(d, 'en')), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
  });
  test('real data, every family and option, both directions: generations, bunches in birth order, bands, wives', () => {
    for (const [lang, rtl] of [['ar', true], ['en', false]]) {
      for (const [opt, show] of [['men', {}], ['wives', { wives: true }], ['all', ALL]]) {
        for (const fam of familyTrees(G, show)) {
          if (!hasCrown(fam)) continue;
          checkBunches(fam, layoutFamily(fam, { rtl, lang }), rtl, `${fam.family.ar} (${lang}, ${opt})`);
        }
      }
    }
  });
  test('laid out again (the fonts arrived): the same layout, with every rule kept — nothing of the first one is read back', () => {
    for (const [lang, rtl] of [['ar', true], ['en', false]]) {
      for (const show of [{}, ALL]) {
        for (const fam of familyTrees(G, show).filter(hasCrown)) {
          const first = layoutFamily(fam, { rtl, lang }).items.map((it) => [it.x, it.y]);
          const again = layoutFamily(fam, { rtl, lang });
          assert.deepEqual(again.items.map((it) => [it.x, it.y]), first, `${fam.family.ar} (${lang})`);
          checkBunches(fam, again, rtl, `${fam.family.ar} (${lang}, again)`);
        }
      }
    }
  });
  test('the trees stay legible on a phone: no bigger than now, and the cost of the wood rules bounded', () => {
    // A phone fits a tree to its width — or, a tree much taller than wide, to the height its card allows (412-px
    // screen: 394 × 666 px): the scale a tree is shown at, min(394 / w, 666 / h), is what a reader sees. The sizes of
    // آل عالم / آل محمود (this file's text widths) while the families are as they are now (their counts):
    //  • now — with every wood rule: a guard against any further loss, 3%;
    //  • before — when wood could pass over another family and twigs under their brothers: the wood rules cost up to
    //    22% of the scale here (they cost room: a knot further in, so that every twig is free) — a known cost, measured
    //    in the browser too (docs/SPEC.md §7.2).
    const now = {
      'آل عالم 21/33': { ar: [[325, 640], [618, 1060]], en: [[411, 734], [711, 1097]] },
      'آل محمود 28/45': { ar: [[556, 531], [943, 857]], en: [[611, 617], [1011, 980]] },
    };
    const before = {
      'آل عالم 21/33': { ar: [[360, 467], [554, 598]], en: [[418, 515], [664, 661]] },
      'آل محمود 28/45': { ar: [[486, 422], [771, 666]], en: [[545, 469], [842, 748]] },
    };
    const scale = (w, h) => Math.min(394 / w, 666 / h);
    for (const [k, show] of [[0, {}], [1, ALL]]) {
      for (const fam of familyTrees(G, show).slice(0, 2)) {
        const key = `${fam.family.ar} ${fam.stats.men}/${fam.stats.women}`;
        if (!now[key]) continue; // the family has changed since: nothing to compare with
        for (const [lang, rtl] of [['ar', true], ['en', false]]) {
          const { w, h } = layoutFamily(fam, { rtl, lang }).bbox;
          const where = `${fam.family.ar} (${lang}, ${k ? 'all' : 'men'}): ${Math.round(w)}×${Math.round(h)}`;
          assert.ok(scale(w, h) >= scale(...now[key][lang][k]) * 0.97, `${where}, now ${now[key][lang][k].join('×')}`);
          assert.ok(scale(w, h) >= scale(...before[key][lang][k]) * 0.78, `${where}, before the wood rules ${before[key][lang][k].join('×')}`);
        }
      }
    }
  });
  test('آل عالم as the family reads it: محمد → أحمد, علي; علي → حسن … عماد الدين (one bunch, in order); generations 1–4', () => {
    const fam = familyTrees(G, {})[0];
    const lay = layoutFamily(fam, { rtl: true, lang: 'ar' });
    const sons = (b) => names(b.kids);
    const of = (name, depth) => lay.bunches.find((b) => (b.father ? personName(b.father.p, 'ar') === name && b.father.depth === depth : name === null));
    assert.deepEqual(sons(of(null)), ['أحمد', 'علي']);
    assert.deepEqual(sons(of('أحمد', 1)), ['محمد', 'ابراهيم']);
    assert.deepEqual(sons(of('علي', 1)).slice(0, 5), ['حسن', 'حسين', 'عصام', 'عادل', 'عماد الدين']);
    assert.ok(treeGenerations(lay).length >= 4);
    assert.deepEqual(treeGenerations(lay), [...treeGenerations(lay)].sort((a, b) => a - b));
    // the elder generation's pill is bigger than his son's
    const ali = lay.items.find((it) => it.depth === 1 && personName(it.p, 'ar') === 'علي');
    const essam = lay.items.find((it) => it.depth === 2 && personName(it.p, 'ar') === 'عصام');
    assert.ok(ali.fs > essam.fs && ali.h > essam.h);
  });
  test('synthetic families: a big first generation, a father of many sons (two rows), married men with no children', () => {
    const families = {
      'seven sons, three each': ['سالم', [0, 1, 2, 3, 4, 5, 6].map((i) => man(i, [man(i + 1), man(i + 2), man(i + 3)]))],
      'one son with ten sons': ['سالم', [man(0, [man(1), man(2)]), man(3, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => man(i, i % 4 ? [] : [man(i + 1)]))), man(5)]],
      'wives and daughters': ['سالم', [man(0, [man(1, [], { wives: 2 }), man(2, [man(4)], { wives: 1, daughters: 2 })], { wives: 2, daughters: 1 }), man(3, [], { wives: 1 }), man(6, [man(7)], { daughters: 3 })], { wives: 2 }],
      'a deep line': ['سالم', [man(0, [man(1, [man(2, [man(3, [man(4, [man(5, [man(6), man(7)])])])]), man(8)])]), man(9)]],
    };
    for (const [label, spec] of Object.entries(families)) {
      const g = synthGraph(spec);
      for (const show of [{}, { wives: true }, ALL]) {
        for (const [lang, rtl] of [['ar', true], ['en', false]]) {
          const [fam] = familyTrees(g, show);
          const lay = layoutFamily(fam, { rtl, lang });
          assert.deepEqual(overlaps(lay), [], `${label} (${lang})`);
          checkBunches(fam, lay, rtl, `${label} (${lang}, ${JSON.stringify(show)})`);
        }
      }
    }
    // a married man with no children is a leaf, his wife beside him (not a tag of his own)
    const [fam] = familyTrees(synthGraph(families['wives and daughters']), { wives: true });
    const lonely = fam.items.find((it) => it.wives && !it.children);
    assert.equal(lonely?.kind, 'leaf');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The wood: no branch or twig of one father passes over another family

/** A seeded synthetic family: random sizes, 1–8 children, 1–5 generations, some daughters, some second wives. */
function seededFamily(seed) {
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
const OPTION_SETS = [['men', {}], ['daughters', { daughters: true }], ['wives', { wives: true }], ['both', ALL]];

/** The wood rules of a laid-out tree (and the shape of its wood); `where` names it in the messages. */
function checkWood(lay, where) {
  const pieces = piecesOf(lay);
  // every piece of wood carries its centre line, width, kind, bunch and ends; one branch per father, one piece to each child
  for (const p of pieces) {
    assert.ok(p.c.length === 4 && p.c.every((q) => q.every(Number.isFinite)) && p.w0 > 0 && p.w1 > 0, `${where}: a piece without its centre line`);
    assert.ok(['branch', 'limb', 'twig', 'stalk', 'side'].includes(p.kind), where);
  }
  lay.bunches.forEach((b, i) => {
    if (b.father) assert.equal(pieces.filter((p) => p.kind === 'branch' && p.bunch === i).length, 1, `${where}: ${b.father.text} has not one branch`);
    for (const k of b.kids) {
      const to = pieces.filter((p) => p.to === k && (p.kind === 'twig' || p.kind === 'limb'));
      assert.equal(to.length, 1, `${where}: ${k.text} has not one twig`);
      // a child's twig starts at his father's knot (the sons of the top man: at the fork)
      if (b.father) assert.deepEqual(to[0].c[0].map(Math.round), b.knot.map(Math.round), `${where}: ${k.text}'s twig does not start at his father's knot`);
    }
  });
  const r = { ...woodReport(lay), ...strictReport(lay) };
  for (const k of WOOD_RULES) assert.deepEqual(r[k], [], `${where}: ${k}`);
}
/** Every rule of the wood (see ./home-tree-wood.mjs): r1–r4 between families, r5–r8 as a reader reads a twig. */
const WOOD_RULES = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'];
/** The names of the rules a layout breaks. */
const woodBroken = (lay) => { const r = { ...woodReport(lay), ...strictReport(lay) }; return WOOD_RULES.filter((k) => r[k].length); };

describe('the wood: no branch or twig of one father passes over another family', () => {
  test('real data, every family × men / «البنات» / «الأمهات والزوجات» / both × Arabic and English: every rule (r1–r8)', () => {
    for (const [lang, rtl] of [['ar', true], ['en', false]]) {
      for (const [opt, show] of OPTION_SETS) {
        for (const fam of familyTrees(G, show).filter(hasCrown)) {
          const lay = layoutFamily(fam, { rtl, lang });
          checkWood(lay, `${fam.family.ar} (${lang}, ${opt})`);
          // (and the wood is drawn whole: no piece folds back on itself, a notch at a knot)
          assert.deepEqual(foldReport(lay), [], `${fam.family.ar} (${lang}, ${opt}): folds`);
        }
      }
    }
  });
  test('the keeper\'s case: آل عالم with «البنات», Arabic — هيام hangs from محمد, and ابراهيم\'s branch passes over none of his family', () => {
    const fam = familyTrees(G, { daughters: true })[0];
    const lay = layoutFamily(fam, { rtl: true, lang: 'ar' });
    const of = (name, depth) => lay.bunches.find((b) => b.father && personName(b.father.p, 'ar') === name && b.father.depth === depth);
    const ibrahim = of('ابراهيم', 2);
    const muhammad = of('محمد', 2);
    assert.ok(ibrahim && muhammad, 'the bunches of ابراهيم and محمد (sons of أحمد)');
    assert.ok(names(muhammad.kids).includes('هيام'));
    const hiyam = muhammad.kids.find((k) => personName(k.p, 'ar') === 'هيام');
    const pieces = piecesOf(lay);
    // her twig comes from محمد's knot
    const twig = pieces.find((p) => p.to === hiyam);
    assert.equal(twig.from, muhammad.father);
    assert.deepEqual(twig.c[0].map(Math.round), muhammad.knot.map(Math.round));
    // nothing of ابراهيم's wood passes over her, or over any of محمد's children or their band
    const r = woodReport(lay);
    assert.deepEqual(r.r1.filter((m) => m.includes('ابراهيم')), []);
    assert.deepEqual(r.r2.filter((m) => m.includes('ابراهيم')), []);
    // the two brothers' bunches side by side round the crown, in their fathers' order, not one behind the other
    const ang = (x, y) => Math.atan2((x - lay.crown.center[0]) / lay.crown.kx, -(y - lay.crown.center[1]));
    const iv = (b) => { const a = [...b.pts, ...b.members.map((m) => [m.x, m.y])].map(([x, y]) => ang(x, y)); return [Math.min(...a), Math.max(...a)]; };
    const [I, M] = [iv(ibrahim), iv(muhammad)];
    assert.ok(I[1] < M[0] || M[1] < I[0], `nested: ${I} / ${M}`);
    assert.equal(ang(ibrahim.father.x, ibrahim.father.y) > ang(muhammad.father.x, muhammad.father.y), I[0] > M[0]);
    checkWood(lay, 'آل عالم (ar, daughters)');
  });
  test('the check is not blind: a branch moved over another family is caught', () => {
    const fam = familyTrees(G, { daughters: true })[0];
    const lay = layoutFamily(fam, { rtl: true, lang: 'ar' });
    const muhammad = lay.bunches.find((b) => b.father && personName(b.father.p, 'ar') === 'محمد' && b.father.depth === 2);
    const other = lay.bunches.find((b) => b.father && b !== muhammad && b.depth === muhammad.depth);
    const branch = lay.wood.find((p) => p.kind === 'branch' && p.from === other.father);
    // the branch of another father, bent to end on محمد's first child
    const k = muhammad.kids[0];
    const end = k.kind === 'tag' ? [k.x, k.y] : k.base;
    branch.c = [branch.c[0], branch.c[1], end, end];
    const r = woodReport(lay);
    assert.ok(r.r1.some((m) => m.includes(k.text)), JSON.stringify(r.r1));
    // and a leaf's drawn outline is where the leaf is
    const leaf = lay.items.find((it) => it.kind === 'leaf');
    const xs = shapeOf(leaf).map((q) => q[0]);
    assert.ok(Math.min(...xs) <= leaf.x && leaf.x <= Math.max(...xs));
  });
  test('the stricter reading rules are not blind either: a twig under a brother, a knot on a pip, twigs leaving a knot back to back', () => {
    const fam = familyTrees(G, {})[1];
    const lay = layoutFamily(fam, { rtl: true, lang: 'ar' });
    const jamil = lay.bunches.find((b) => b.father && personName(b.father.p, 'ar') === 'جميل');
    const leaves = jamil.kids.filter((k) => k.kind === 'leaf');
    const [a, b] = [leaves[0], leaves[leaves.length - 1]];
    const twig = lay.twigs.find((p) => p.to === a);
    // a twig bent to run through a brother's leaf
    twig.c = [twig.c[0], [b.x, b.y], [b.x, b.y], [b.x, b.y]];
    assert.ok(strictReport(lay).r5.some((m) => m.includes(b.text)));
    // a knot moved onto a child's pip
    const lay2 = layoutFamily(fam, { rtl: true, lang: 'ar' });
    const j2 = lay2.bunches.find((x) => x.father && personName(x.father.p, 'ar') === 'جميل');
    const pip = pipOf(j2.kids.find((k) => k.kind === 'leaf'));
    j2.knot = [pip.x + 1, pip.y];
    assert.ok(strictReport(lay2).r6.length > 0);
    // a twig leaving the knot straight back the way the branch came
    const lay3 = layoutFamily(fam, { rtl: true, lang: 'ar' });
    const j3 = lay3.bunches.find((x) => x.father && personName(x.father.p, 'ar') === 'جميل');
    const br = lay3.wood.find((p) => p.kind === 'branch' && p.from === j3.father);
    const t3 = lay3.twigs.find((p) => p.from === j3.father);
    t3.c = [t3.c[0], [t3.c[0][0] + (br.c[2][0] - t3.c[0][0]) * 0.5, t3.c[0][1] + (br.c[2][1] - t3.c[0][1]) * 0.5], t3.c[2], t3.c[3]];
    assert.ok(strictReport(lay3).r7.length > 0);
  });
  test('the cases the readers misread: every child hangs from his own father\'s knot, under none of his brothers and sisters', () => {
    // (آل محمود: جميل's sons ثامر, حازم, محمد, مازن read as hanging from a brother; حسين, رجاء and رزان from their brother
    // عبدالعزيز's pip, which sat on عبداللطيف's knot; فايزة from فوزية, her brother إبراهيم's wife; the wives of
    // عبدالعزيز and of جميل from one another. آل عالم: لجين from her brother محمد, her twig and his leaving حسن's knot
    // back to back.) Every one of the 16 layouts, by name.
    const named = (lay, ar) => lay.items.filter((it) => personName(it.p, 'ar') === ar);
    for (const [lang, rtl] of [['ar', true], ['en', false]]) {
      for (const [opt, show] of OPTION_SETS) {
        const [alam, mahmoud] = familyTrees(G, show);
        for (const [fam, fathers] of [[mahmoud, ['جميل', 'عبداللطيف', 'محمد علي']], [alam, ['حسن', 'أحمد', 'علي']]]) {
          const lay = layoutFamily(fam, { rtl, lang });
          const where = `${fam.family.ar} (${lang}, ${opt})`;
          const r = strictReport(lay);
          for (const F of fathers) {
            const bs = lay.bunches.filter((b) => (b.father ? personName(b.father.p, 'ar') === F : personName(fam.top, 'ar') === F));
            for (const b of bs) {
              for (const k of b.kids) {
                const t = lay.wood.concat(lay.twigs).find((p) => p.to === k && (p.kind === 'twig' || p.kind === 'limb'));
                assert.deepEqual(r.r5.filter((m) => m.startsWith(`${t.kind} ${b.father ? b.father.text : 'fork'}→${k.text} `)), [], `${where}: ${k.text}`);
              }
              if (b.father) assert.deepEqual(r.r6.filter((m) => m.includes(`${b.father.text}'s`)), [], where);
            }
          }
          // a wife's stalk passes under no other wife, and no one else's wood under her
          for (const w of lay.items.filter((it) => it.cat === 'wife' && !it.side)) assert.deepEqual(r.r5.filter((m) => m.endsWith(` ${w.text}`)), [], `${where}: ${w.text}`);
          for (const x of [...named(lay, 'فوزية'), ...named(lay, 'عبدالعزيز')]) assert.deepEqual(r.r5.filter((m) => m.endsWith(` ${x.text}`)), [], `${where}: ${x.text}`);
          assert.deepEqual(r.r7, [], where);
        }
      }
    }
  });
  test('a family that needs a long search stays bounded: the wood is tested a bounded number of times (layout time)', () => {
    // (a lopsided family — one son with 8 sons of 6 sons each — and a binary tree 6 deep: crowded crowns whose bunches
    // do not all find a spot keeping every rule; the search gives up within its budget, so the page never freezes)
    const lopsided = ['سالم', [man(0, Array.from({ length: 8 }, (_, i) => man(i, Array.from({ length: 6 }, (_, j) => man(j))))), man(1)]];
    const bin = (d) => (d === 0 ? man(0) : man(d, [bin(d - 1), bin(d - 1)]));
    for (const [label, spec, cap] of [['lopsided', lopsided, 75000], ['binary 6', ['سالم', [bin(6), bin(1)]], 50000]]) {
      for (const show of [{}, ALL]) {
        const [fam] = familyTrees(synthGraph(spec), show);
        const t0 = Date.now();
        const lay = layoutFamily(fam, { rtl: true, lang: 'ar' });
        assert.ok(lay.tests <= cap, `${label}: ${lay.tests} pieces of wood tested`);
        assert.ok(Date.now() - t0 < 6000, `${label}: ${Date.now() - t0} ms`);
        assert.deepEqual(overlaps(lay), [], label);
      }
    }
  });
  test('32 seeded synthetic families (1–8 children, 1–5 generations, daughters and wives), both directions: every rule, but for the KNOWN layouts', () => {
    // The first 32 seeds whose family has a crown; each with men only (Arabic) and with every option (both directions).
    // Every layout keeps its leaves and tags apart; the bunches' rules (checkBunches) and the wood's (r1–r8) hold but in
    // KNOWN: the layouts where some bunch found no spot keeping every wood rule within its search (the layout then takes
    // a spot where the wood keeps clear of the other families, else the cheapest one; see settle) — none on the real
    // trees. An open issue, listed with the rules each breaks: crowded crowns (52–217 leaves and tags), mostly with
    // every option on. A layout that becomes clean fails this test too: take it off the list.
    // (with every option, Arabic too when GFT_SLOW=1 — the slowest third)
    const SLOW = !!process.env.GFT_SLOW;
    const KNOWN = Object.fromEntries(Object.entries({
      '2 ar all': 'r5', '2 en all': 'r1 r2 r4 r5', '4 ar all': 'r1 r2 r4 r5', '4 en all': 'r1 r2 r4 r5',
      '6 ar men': 'r1 r2 r4 r5 r7', '6 ar all': 'r1 r2 r5 r7 bunches', '6 en all': 'r1 r5 r7', '8 en all': 'r5',
      '13 ar men': 'r5', '13 en all': 'r1 r2 r5 r7', '16 en all': 'r1 r5 r7', '23 ar all': 'r5',
      '28 en all': 'r1 r4 r5 r6', '31 ar all': 'r1 r3 r5 r7', '31 en all': 'r1 r3 r4 r5 r6 r7',
      '34 ar men': 'r1 r2 r4 r5 r6', '34 ar all': 'r1 r2 r3 r5', '34 en all': 'r1 r2 r5', '35 ar all': 'r5',
      '38 ar all': 'r1 r5 r7', '38 en all': 'r1 r4 r5 r6 r7', '42 ar all': 'r5', '44 ar all': 'r3 r5',
      '44 en all': 'r1 r2 r5', '45 ar men': 'r1 r2 r4 r5 r6 r7', '45 en all': 'r1 r2 r5 r7', '59 ar men': 'r1 r2 r5',
      '59 ar all': 'r1 r2 r3 r4 r5 r6 r7', '59 en all': 'r1 r5 r7', '62 ar men': 'r1 r2 r4 r5',
      '62 ar all': 'r1 r2 r4 r5 r7', '62 en all': 'r1 r2 r4 r5',
    }).filter(([k]) => SLOW || !k.endsWith('ar all')));
    const families = new Set();
    const broken = {};
    let laid = 0;
    for (let seed = 1; families.size < 32; seed++) {
      const g = seededFamily(seed);
      for (const [opt, show, langs] of [['men', {}, [['ar', true]]], ['all', ALL, [...(SLOW ? [['ar', true]] : []), ['en', false]]]]) {
        const [fam] = familyTrees(g, show);
        if (!fam || !hasCrown(fam)) continue;
        families.add(seed);
        for (const [lang, rtl] of langs) {
          const where = `${seed} ${lang} ${opt}`;
          const lay = layoutFamily(fam, { rtl, lang });
          laid++;
          assert.deepEqual(overlaps(lay), [], `synthetic ${where}`);
          const bad = woodBroken(lay);
          // (the bunches' rules — bands 8 apart, a wife nearest her husband… — are waived last, in the same layouts)
          try { checkBunches(fam, lay, rtl, `synthetic ${where}`); } catch { bad.push('bunches'); }
          if (bad.length) broken[where] = bad.join(' ');
          else checkWood(lay, `synthetic ${where}`);
        }
      }
    }
    assert.ok(laid >= 64, `${laid} layouts`);
    assert.deepEqual(broken, KNOWN);
  });
});
