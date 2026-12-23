// Big families, and those that once broke the layout of the home page's trees (js/views/tree-layout.js): everybody stands on
// the tree, every rule is kept (./home-tree-rules.mjs), and in time.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { ALL, itemsOf, synthGraph, man, bigFamily, seededFamily, multiWifeFamily } from './home-tree-helpers.mjs';
import { treeProblems } from './home-tree-rules.mjs';
import { familyTrees, hasCrown } from '../js/views/home-tree.js';
import { layoutFamily } from '../js/views/tree-layout.js';

const AR = { rtl: true, lang: 'ar', fit: 'phone' };

describe('big families', () => {
  test('a big family — three hundred men, their wives and daughters; one man with eight sons of six sons each; seven generations of two sons each — keeps every rule, and in time', () => {
    const lopsided = synthGraph(['سالم', [man(0, Array.from({ length: 8 }, (_, i) => man(i, Array.from({ length: 6 }, (_x, j) => man(j))))), man(1)]]);
    const pairs = (d) => (d ? man(d, [pairs(d - 1), pairs(d - 1)]) : man(0));
    const deep = synthGraph(['سالم', [pairs(6), pairs(1)]]);
    for (const [label, g, sets] of [['300 men', bigFamily(300), [{}, ALL]], ['eight sons of six', lopsided, [{ wives: true }]], ['pairs', deep, [{}, { wives: true }]]]) {
      for (const show of sets) {
        const [fam] = familyTrees(g, show);
        const t0 = performance.now();
        const lay = layoutFamily(fam, AR);
        const ms = performance.now() - t0;
        assert.ok(ms < 15000, `${label}: ${Math.round(ms)} ms`); // (about 2 s here: the page must never freeze)
        assert.equal(lay.items.length, itemsOf(fam).length, label);
        assert.deepEqual(treeProblems(lay, AR), {}, label);
      }
    }
  });

  test('a tree is never empty: where the sons cannot keep their sides everybody still stands on it', () => {
    // (a childless wife on the top of the trunk's stem, the mother of all his children beside it: her sons had no room there to
    // keep their sides, and nobody at all was drawn)
    for (const [make, seeds] of [[multiWifeFamily, [20, 58, 86]], [seededFamily, [9, 16, 38, 56, 70]]]) {
      for (const seed of seeds) {
        const fam = familyTrees(make(seed), { wives: true }).find(hasCrown);
        const lay = layoutFamily(fam, AR);
        assert.equal(lay.items.length, itemsOf(fam).length, `family ${seed}`);
        assert.deepEqual(treeProblems(lay, AR), {}, `family ${seed}`);
      }
    }
  });

  test('children leave their stem in turn, each no lower than the one before, on whichever side', () => {
    // (above her eldest sons the stem is thinner: a sister's leaf found room beside it far below them, where it is still thick —
    // and the stem had to run back down to her)
    const fam = familyTrees(seededFamily(74), { wives: true, daughters: true }).find(hasCrown);
    const lay = layoutFamily(fam, { ...AR, fit: 'wide' });
    assert.deepEqual(treeProblems(lay, AR), {});
    const left = (b) => b.members.map((c) => lay.wood.find((w) => w.to === c)?.pts[0][1]).filter((y) => y !== undefined);
    for (const b of lay.bunches) assert.ok(left(b).every((y, i, all) => !i || y < all[i - 1] + 12), `${b.father?.text || 'the trunk'}: ${left(b).map(Math.round)}`);
  });
});
