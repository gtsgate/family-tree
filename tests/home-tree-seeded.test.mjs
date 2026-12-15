// The seeded synthetic families of the home trees (js/views/home-tree.js), apart from tests/home-tree.test.mjs so that
// the two run side by side: families of every size and shape, laid out with every option in both directions, and
// families whose men have SEVERAL wives (their children spread over their mothers) — every rule of the layout and of the
// wood (./home-tree-wood.mjs) holds but in the KNOWN layouts, listed with the rules each breaks: an open issue, kept in
// view (a layout that becomes clean fails the test too: take it off the list).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { familyTrees, layoutFamily, hasCrown } from '../js/views/home-tree.js';
import { ALL, overlaps, checkBunches, checkWood, woodBroken, seededFamily, multiWifeFamily, checkUnits } from './home-tree-helpers.mjs';
import { crownReport } from './home-tree-wood.mjs';

describe('seeded synthetic families', () => {
  test('14 (GFT_SLOW=1: 32) seeded synthetic families (1–8 children, 1–5 generations, daughters and wives), both directions: every rule, but for the KNOWN layouts', () => {
    // The first 32 seeds whose family has a crown; each with men only (Arabic) and with every option (English; Arabic
    // too when GFT_SLOW=1). Every layout keeps its leaves and tags apart; the bunches' rules (checkBunches) and the
    // wood's (r1–r9) hold but in KNOWN: the layouts where some bunch found no spot keeping every wood rule within its
    // search (the layout then takes a spot where the wood keeps clear of the other families, else the cheapest one; see
    // settle; on the real trees a few such bunches, whose wood still keeps every rule). An open issue, listed with the
    // rules each breaks: crowded crowns (52–217 leaves and tags), mostly with every option on (51 of the 96 layouts,
    // 199 broken rules in all — main, where the trunk's wives are leaves beside it: 42 and 159). Worse than main in r7
    // (31 layouts to 14), r4 (22 to 14), r5 (47 to 40), the bunches' rules (12 to 6), r1 (39 to 37), r3 (13 to 11) and
    // r9 (1 to none); better in r2 (24 to 25) and r6 (10 to 12). The wives of the trunk's men stand on its bark; a
    // mother there with several children has ONE knot beside the trunk, made before them (pillKnot), and each child —
    // her leaves a run at a time — is placed in its fan (knotRoom); where her room spreads wider round the crown than
    // the fan, a run (most often her daughters, with every option) finds no spot keeping every rule and takes a
    // fallback, far out or low, its twigs leaving her knot more than 78° off her branch (r7: 39 of the 75 r7 findings,
    // in 19 layouts — the rest are crown bunches pushed aside) and out of birth order (the bunches' rules). Men only,
    // every layout is main's own (6, 31, 44, 45 and 59 break the same rules as on main). r13 (where the wood meets its
    // shapes) is never waived: it is in no entry. A layout that becomes clean fails this test too: take it off the list.
    // (the first 14 by default; all 32, and with every option Arabic too, when GFT_SLOW=1 — the slow part)
    const SLOW = !!process.env.GFT_SLOW;
    const KNOWN = Object.fromEntries(Object.entries({
      '2 ar all': 'r5 r7 bunches', '2 en all': 'r5 r7 bunches', '4 ar all': 'r1 r2 r4 r5 r6 r7',
      '4 en all': 'r1 r2 r5 r7', '6 ar men': 'r1 r2 r3 r4 r5 r6', '6 ar all': 'r1 r2 r3 r4 r5 r7 bunches',
      '6 en all': 'r1 r2 r3 r4 r5 r7 r9', '7 ar all': 'r1 r2 r5 r7', '7 en all': 'r1 r5 r7 bunches',
      '8 ar all': 'r1 r4 r5 r7', '8 en all': 'r1 r4 r5 r7', '9 ar all': 'r1 r5 r7', '9 en all': 'r1 r5 r7',
      '13 ar all': 'r1 r2 r3 r4 r5 r6 r7', '13 en all': 'r1 r2 r5', '16 ar all': 'r4 r5 r7 bunches',
      '16 en all': 'r1 r4 r5 r6 r7 bunches', '20 ar all': 'r5 r7', '20 en all': 'r1 r2 r4 r5 r6', '22 ar all': 'r3',
      '22 en all': 'r3', '23 ar all': 'r1 r2 r4 r5 r6 r7', '23 en all': 'r1 r4 r5 r6 r7', '31 ar men': 'r1 r3 r5',
      '31 ar all': 'r5 bunches', '31 en all': 'r1 r2 r3 r5 r7 bunches', '34 ar all': 'r1 r3 r5',
      '34 en all': 'r1 r2 r3 r5', '35 ar all': 'r1 r2 r5', '35 en all': 'r1 r2 r5', '36 ar all': 'r1 r5',
      '36 en all': 'r1 r5', '38 ar all': 'r1 r2 r4 r5 r6 r7', '38 en all': 'r1 r2 r3 r4 r5 r7 r13', '42 ar all': 'r5',
      '42 en all': 'r5', '43 ar all': 'r4', '43 en all': 'r1 r4 r5 r7', '44 ar men': 'r5',
      '44 ar all': 'r1 r2 r4 r5 r7', '44 en all': 'r1 r2 r3 r5 r7', '45 ar men': 'r1 r2 r3 r4 r5 r6',
      '45 ar all': 'r1 r2 r4 r5 r6 r7', '45 en all': 'r1 r2 r4 r5 r7', '56 ar all': 'r7 bunches',
      '56 en all': 'r1 r4 r5 r7 bunches', '59 ar men': 'r1 r2 r5', '59 ar all': 'r1 r2 r5', '59 en all': 'r1 r5 r7',
      '62 ar all': 'r1 r5 r7 bunches', '62 en all': 'r1 r2 r4 r5 r7 bunches',
    }).filter(([k]) => SLOW || !k.endsWith('ar all')));
    const families = new Set();
    const broken = {};
    let laid = 0;
    // (rule 2 of the tall crown, measured — crownReport, r14: members of the crown below the top of the trunk, long flat
    // branches — summed over these layouts; an open issue, a ratchet: never more than this round's)
    const crown = { low: 0, flat: 0 };
    const CROWN = SLOW ? { low: 712, flat: 112 } : { low: 165, flat: 30 };
    for (let seed = 1; families.size < (SLOW ? 32 : 14); seed++) {
      const g = seededFamily(seed);
      for (const [opt, show, langs] of [['men', {}, [['ar', true]]], ['all', ALL, [...(SLOW ? [['ar', true]] : []), ['en', false]]]]) {
        const [fam] = familyTrees(g, show);
        if (!fam || !hasCrown(fam)) continue;
        families.add(seed);
        for (const [lang, rtl] of langs) {
          const where = `${seed} ${lang} ${opt}`;
          const lay = layoutFamily(fam, { rtl, lang });
          laid++;
          { const r = crownReport(lay); crown.low += r.low.length; crown.flat += r.flat.length; }
          assert.deepEqual(overlaps(lay), [], `synthetic ${where}`);
          const bad = woodBroken(lay);
          // (the bunches' rules — bands 8 apart, a wife nearest her husband… — are waived last, in the same layouts)
          try { checkBunches(fam, lay, rtl, `synthetic ${where}`); } catch { bad.push('bunches'); }
          if (bad.length) broken[where] = bad.join(' ');
          else checkWood(lay, `synthetic ${where}`);
        }
      }
    }
    assert.ok(laid >= (SLOW ? 64 : 28), `${laid} layouts`);
    if (process.env.GFT_PRINT) console.log('KNOWN1', JSON.stringify(broken), 'CROWN', JSON.stringify(crown));
    assert.ok(crown.low <= CROWN.low && crown.flat <= CROWN.flat, `rule 2 of the tall crown: ${JSON.stringify(crown)} (known ${JSON.stringify(CROWN)})`);
    assert.deepEqual(broken, Object.fromEntries(Object.entries(KNOWN).filter(([k]) => families.has(Number(k.split(' ')[0])))));
  });


  test('8 (GFT_SLOW=1: 16) seeded families whose men have several wives (1–4, their children spread over the mothers), with «الأمهات والزوجات» and with both options, both directions: every rule, but for the KNOWN layouts', () => {
    // (each man and his wives one unit — every pill touches him, no two parts overlap, the marriages in reading order —
    // in every layout; the wood's rules, r9 included: each mother's branch leaves her own pill, and r13 in every one.
    // 35 of the 64 layouts, 127 broken rules — main, where the wives of the trunk's men are leaves beside it: 43 and
    // 134. Better than main in r1 (26 layouts to 30), r5 (28 to 35), r3 (9 to 10) and r8 (none to 5); worse in r2 (20
    // to 15), r6 (9 to 7), r4 (11 to 10) and r7 (2 to none); r9 and the bunches' rules as main (18, 4). The top man of
    // these families has up to four wives on the bark, each with ONE knot beside the trunk her children fan out of (see
    // the test above); with three or four mothers on one side the crown crowds and more bunches find no spot keeping
    // every rule: pushed aside, a mother's bunch must pass the others' (r2), a bunch's knot lands on a wife's pill or a
    // tag (r4, r6: 8, 12, 16, 17, 18), a mother's branch leaves her pill under her husband or a man's own branch under
    // a wife's pill (r9), a twig leaves her knot on the trunk more than 78° off her branch (r7: 2, English); and the
    // bunches' rules (checkBunches) break in 4 (English, both views) and 7 (with both options), as main's do in four
    // layouts. With the leader — a top man with two or more wives with children: their families up a leader, each
    // one-sided on her side (layoutLeader), in 38 of these layouts —: 35 of the 64, 121 broken rules (127 before it);
    // fewer in r1 (26 to 23), r2 (20 to 19), r5 (28 to 25) and the bunches' rules (4 to none), more in r3 (9 to 12: in
    // a one-sided crown a bunch pushed aside passes a brother's), r4 (11 to 12) and r9 (18 to 19); 2, 6 en wives, 13 now
    // clean, 7 en wives, 9 en all, 11 newly broken — 19 of the 35 grow a leader, every rule between its parts kept (r10,
    // r11); its wives' sides by the heights of their families (the lower side next): 36 of the 64, 123 — 6 en all newly
    // broken, r1 and r5; GFT_SLOW: 13 ar all, 13 en wives and 13 en all newly broken, 6 ar all r9 more, 12 three rules
    // fewer — 9 more in all, against آل محمود narrower and its two sides about as high)
    const SLOW = !!process.env.GFT_SLOW;
    const KNOWN = {
      '4 ar wives': 'r2 r3', '4 en wives': 'r2', '4 ar all': 'r2 r3', '4 en all': 'r2', '6 ar all': 'r1 r5 r9', '6 en all': 'r1 r5',
      '7 en wives': 'r1 r2 r5 r9', '7 ar all': 'r1 r2 r4 r5 r9', '7 en all': 'r1 r4 r5',
      '8 ar wives': 'r1 r3 r4 r5 r9', '8 en wives': 'r1 r2 r4 r5 r6 r9', '8 ar all': 'r1 r2 r5 r9',
      '8 en all': 'r1 r2 r4 r5 r9', '9 en all': 'r3', '10 ar wives': 'r3', '10 en wives': 'r2', '10 ar all': 'r3',
      '10 en all': 'r1 r2 r3 r5 r9', '11 ar all': 'r3', '11 en all': 'r3', '12 ar wives': 'r1 r4 r5 r9',
      '12 en wives': 'r1 r4 r5 r6 r9', '12 ar all': 'r1 r3 r4 r5', '12 en all': 'r1 r5 r9', '13 ar all': 'r1 r2 r5',
      '13 en wives': 'r1 r2 r5 r9', '13 en all': 'r1 r2 r5 r9', '14 ar all': 'r5',
      '14 en all': 'r5', '16 ar wives': 'r1 r5', '16 en wives': 'r1 r2 r3 r5 r9', '16 ar all': 'r1 r2 r3 r5 r7 r9',
      '16 en all': 'r1 r2 r3 r4 r5 r6 r7 r9', '17 ar all': 'r1 r4 r5 r6 r9', '17 en all': 'r1 r2 r4 r5 r6 r9',
      '18 ar wives': 'r1 r2 r4 r5 r6 r9', '18 en wives': 'r1 r2 r5', '18 ar all': 'r1 r2 r5 r9',
      '18 en all': 'r1 r2 r5 r9',
    };
    const broken = {};
    let laid = 0;
    let most = 0;
    const seeds = [];
    for (let seed = 1; seeds.length < (SLOW ? 16 : 8); seed++) {
      const g = multiWifeFamily(seed);
      const [probe] = familyTrees(g, { wives: true });
      if (!probe || !hasCrown(probe)) continue;
      seeds.push(seed);
      for (const [opt, show] of [['wives', { wives: true }], ['all', ALL]]) {
        for (const [lang, rtl] of [['ar', true], ['en', false]]) {
          if (!SLOW && (opt === 'all') !== (lang === 'en')) continue; // (by default: wives in Arabic, both options in English)
          const [fam] = familyTrees(g, show);
          const where = `${seed} ${lang} ${opt}`;
          const lay = layoutFamily(fam, { rtl, lang });
          laid++;
          assert.deepEqual(overlaps(lay), [], `multi-wife ${where}`);
          checkUnits(lay, rtl, `multi-wife ${where}`);
          for (const it of lay.items) most = Math.max(most, (it.wives || []).length);
          const bad = woodBroken(lay);
          try { checkBunches(fam, lay, rtl, `multi-wife ${where}`); } catch { bad.push('bunches'); }
          if (bad.length) broken[where] = bad.join(' ');
          else checkWood(lay, `multi-wife ${where}`);
        }
      }
    }
    assert.ok(most >= 3 && laid >= (SLOW ? 64 : 16), `${laid} layouts, at most ${most} wives`);
    if (process.env.GFT_PRINT) console.log('KNOWN2', JSON.stringify(broken));
    assert.deepEqual(broken, Object.fromEntries(Object.entries(KNOWN).filter(([k]) => seeds.includes(Number(k.split(' ')[0])) && (SLOW || (k.endsWith('all') === k.includes(' en '))))));
  });
});
