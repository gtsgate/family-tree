// Made-up families of every size and shape (./home-tree-helpers.mjs), each the same on every run, keep every rule the real
// ones do (./home-tree-rules.mjs). No list of known exceptions: a family that breaks a rule is a fault of the layout. The
// kinds in three test files (./home-tree-{seeded,wives,mixed}.test.mjs): they run side by side.
// GFT_SLOW=1: eight times as many, each with every set of options, turn by turn in the two languages and on the three screens.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { OPTION_SETS, itemsOf } from './home-tree-helpers.mjs';
import { treeProblems } from './home-tree-rules.mjs';
import { familyTrees, hasCrown } from '../js/views/home-tree.js';
import { layoutFamily } from '../js/views/tree-layout.js';

const SLOW = !!process.env.GFT_SLOW;
const VIEWS = ['ar', 'en'].flatMap((lang) => ['phone', 'half', 'wide'].map((fit) => [lang, fit]));

/** what they are, how one is made from a number, how many of them, and the ways each is laid out: [options, language, screen]. */
export function madeUpFamiliesKeepEveryRule(what, make, many, ways) {
  const count = SLOW ? many * 8 : many;
  // (a test for each way, or for each set of options: how the i-th family is laid out there)
  const runs = SLOW ? OPTION_SETS.map(([, show], k) => (i) => [show, ...VIEWS[(i + k) % VIEWS.length]]) : ways.map((way) => () => way);
  const seeds = [];
  for (let seed = 1; seeds.length < count; seed++) if (familyTrees(make(seed), {}).some(hasCrown)) seeds.push(seed);
  describe(`${count} ${what} keep every rule`, () => {
    for (const way of runs) {
      test(`${Object.keys(way(0)[0]).join('+') || 'men'}, ${SLOW ? 'each in one language on one screen' : way(0).slice(1).join(', ')}`, () => {
        const bad = {}; // (all of them, not the first alone)
        seeds.forEach((seed, i) => {
          const [show, lang, fit] = way(i);
          for (const fam of familyTrees(make(seed), show).filter(hasCrown)) {
            const lay = layoutFamily(fam, { rtl: lang === 'ar', lang, fit });
            const broken = treeProblems(lay, { rtl: lang === 'ar' });
            if (lay.items.length !== itemsOf(fam).length) broken.people = `${lay.items.length} of ${itemsOf(fam).length} are drawn`;
            if (Object.keys(broken).length) bad[`family ${seed}, ${lang}, ${fit}`] = broken;
          }
        });
        assert.deepEqual(bad, {});
      });
    }
  });
}
