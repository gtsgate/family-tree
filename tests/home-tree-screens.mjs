// Every tree of the home page, with every set of options, in both languages, on ONE screen: everybody of the family is on it,
// it keeps every rule of ./home-tree-rules.mjs, أحمد's branch stands on the side read first (the right in Arabic) of his
// brother علي's, and the crowns of a trunk that forks («شجرة السادة آل البيت») stand clear of each other. A test file for each screen (./home-tree-{phone,half,wide}.test.mjs): they run side by side.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { G, OPTION_SETS, itemsOf, realTrees } from './home-tree-helpers.mjs';
import { treeProblems, polysOf, inside } from './home-tree-rules.mjs';
import { layoutFamily } from '../js/views/tree-layout.js';
import { canopyOf } from '../js/views/tree-shapes.js';

/** The crowns of a tree that forks, as they are drawn: how many there are, and which of them meet another. */
export function crownsThatMeet(lay) {
  const crowns = (lay.parts || []).filter((pt) => pt.lay.crown)
    .map((pt) => ({ who: pt.lay.fam.head.name.ar, edge: polysOf(canopyOf(pt.lay)[0].d)[0].map(([x, y]) => [x + pt.dx, y + pt.dy]) }));
  return { crowns: crowns.length, meet: crowns.filter((a) => crowns.some((b) => a !== b && a.edge.some((p) => inside(p, b.edge)))).map((c) => c.who) };
}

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
            if (fam.special) {
              assert.deepEqual(crownsThatMeet(lay), { crowns: 3, meet: [] }, fam.family.ar);
              // (the check sees two crowns that meet: one trunk moved half its way to the next)
              const [a, b] = lay.parts.filter((pt) => pt.lay.crown);
              assert.ok(crownsThatMeet({ ...lay, parts: lay.parts.map((pt) => (pt === a ? { ...a, dx: (a.dx + b.dx) / 2, dy: b.dy } : pt)) }).meet.length > 1);
            }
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
