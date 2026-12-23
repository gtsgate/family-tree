// Every tree of the home page, with every set of options, in both languages, on ONE screen: everybody of the family is on it,
// it keeps every rule of ./home-tree-rules.mjs, أحمد's branch stands on the side read first (the right in Arabic) of his
// brother علي's, and «شجرة السادة آل البيت» is one trunk of two names and one crown. A test file for each screen
// (./home-tree-{phone,half,wide}.test.mjs): they run side by side.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { G, OPTION_SETS, itemsOf, realTrees } from './home-tree-helpers.mjs';
import { treeProblems } from './home-tree-rules.mjs';
import { layoutFamily } from '../js/views/tree-layout.js';

/** least: how big the screen must show each tree at the least — {lang: [for each tree: [for each option set]]} —, scaleOf: how big it does. */
export function realTreesKeepEveryRule(fit, { least = null, scaleOf = null } = {}) {
  describe(`every tree of the home page on a ${fit} screen: everybody on it, every rule kept`, () => {
    for (const [lang, rtl] of [['ar', true], ['en', false]]) {
      OPTION_SETS.forEach(([opt, show], k) => {
        test(`${lang}, ${opt}`, () => {
          const fams = realTrees(show);
          assert.ok(fams.length >= 3);
          fams.forEach((fam, i) => {
            const lay = layoutFamily(fam, { rtl, lang, fit });
            assert.equal(lay.items.length, itemsOf(fam).length, `${fam.family.ar}: everybody is drawn`);
            assert.deepEqual(treeProblems(lay, { rtl }), {}, fam.family.ar);
            // (however long the lines of الحسن and الحسين: everybody after فاطمة and علي is in the crown)
            if (fam.special) assert.deepEqual(lay.names.map((n) => (n.couple || [n]).map((c) => c.p.name.ar)), [['علي بن أبي طالب', 'فاطمة الزهراء'], ['محمد']]);
            if (i === 0) {
              const [ahmad, ali] = G.children(fam.top.id).filter((c) => c.gender === 'm').map((c) => lay.items.find((it) => it.p.id === c.id && it.cat === 'man'));
              assert.deepEqual([ahmad, ali].map((it) => it.p.name.ar), ['أحمد', 'علي']);
              const first = rtl ? 1 : -1;
              assert.ok(ahmad.x * first > 0 && (ahmad.x - ali.x) * first > 0, `أحمد at ${Math.round(ahmad.x)}, علي at ${Math.round(ali.x)}`);
            }
            if (least?.[lang][i]) { const s = scaleOf(lay.bbox.w); assert.ok(s >= least[lang][i][k], `${fam.family.ar}: shown at ${s.toFixed(2)}, at least ${least[lang][i][k]}`); }
          });
        });
      });
    }
  });
}
