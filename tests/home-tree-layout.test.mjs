// Tests for js/views/tree-layout.js, tree-shapes.js and tree-draw.js: how a family tree of the home page stands. The rules
// EVERY tree keeps are one list with no exceptions (./home-tree-rules.mjs), held on every real tree, option, language and
// screen by ./home-tree-{phone,half,wide}.test.mjs and on made-up families by ./home-tree-{seeded,wives,mixed}.test.mjs. Here: what that
// list does not say — the families by name, couples, the look of a generation, the green round a tree — and that the check of
// the rules is not blind: every rule, broken, is caught. Big families, and those that once broke it: ./home-tree-big.test.mjs.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { normalizeData } from '../js/core/schema.js';
import { buildGraph } from '../js/core/graph.js';
import { personName } from '../js/core/names.js';
import { raw, G, ALL, OPTION_SETS, names, realTrees, synthGraph, mixedFamily, ancestorsFamily } from './home-tree-helpers.mjs';
import { treeProblems, people, polysOf, inside } from './home-tree-rules.mjs';
import { familyTrees, hasCrown } from '../js/views/home-tree.js';
import { layoutFamily, genClass, genHue, tagSize, motherGroups, coverOf, trunkEdge } from '../js/views/tree-layout.js';
import { canopyOf, clumpsOf } from '../js/views/tree-shapes.js';
import { genOrdinal, treeGenerations } from '../js/views/tree-draw.js';

const AR = { rtl: true, lang: 'ar', fit: 'phone' };
const EN = { rtl: false, lang: 'en', fit: 'phone' };
const LANGS = [AR, EN];
const [ALAM, MAHMOUD, SADAH] = [0, 1, 2]; // (realTrees: آل عالم, آل محمود, «شجرة السادة آل البيت»)
const ar = (it) => personName(it.p, 'ar');
const named = (lay, name, depth) => lay.items.find((it) => ar(it) === name && (depth === undefined || it.depth === depth));
const places = (lay) => lay.items.map((it) => [it.p.id, it.x, it.y]);
/** A made-up family: people as [id, name, gender], marriages as [partners, children, how they are ('married')]. */
const made = (people_, unions_, root) => buildGraph(normalizeData({
  schema: raw.schema, meta: { ...raw.meta, rootPersonId: root },
  people: Object.fromEntries(people_.map(([id, name, gender]) => [id, { id, name: { ar: name }, gender }])),
  unions: Object.fromEntries(unions_.map(([partners, children, status = 'married'], i) => [`u${String(i + 1).padStart(7, '0')}`, { id: `u${String(i + 1).padStart(7, '0')}`, partners, children, status }])),
}));

describe('the family as it reads its tree', () => {
  test('آل عالم: محمد → أحمد, علي; علي → حسن, حسين, عصام, عادل, عماد الدين; generations from 1 up, the elder in bigger names', () => {
    const fam = realTrees({})[ALAM];
    const lay = layoutFamily(fam, AR);
    const childrenOf = (it) => names(fam.items.length && it ? it.children : fam.items);
    assert.deepEqual(childrenOf(null), ['أحمد', 'علي']);
    assert.deepEqual(childrenOf(named(lay, 'أحمد', 1)), ['محمد', 'ابراهيم']);
    assert.deepEqual(childrenOf(named(lay, 'علي', 1)), ['حسن', 'حسين', 'عصام', 'عادل', 'عماد الدين']);
    // (one family, one bunch: those children and nobody else)
    for (const b of lay.bunches) assert.deepEqual(names(b.members).sort(), childrenOf(b.father).sort(), b.father?.text);
    assert.deepEqual(treeGenerations(lay), [1, 2, 3, 4]);
    const [ali, essam] = [named(lay, 'علي', 1), named(lay, 'عصام', 2)];
    assert.ok(ali.fs > essam.fs && ali.h > essam.h);
    assert.ok(essam.y < ali.y, 'a son stands higher than his father');
  });

  test('أحمد\'s branch keeps its side — the right in Arabic — once his mother is recorded, too, with a second wife of his father\'s or without', () => {
    const top = realTrees({})[ALAM].top;
    const [ahmad, ali] = G.children(top.id).filter((c) => c.gender === 'm');
    assert.deepEqual([ahmad, ali].map((p) => personName(p, 'ar')), ['أحمد', 'علي']);
    for (const n of [1, 2]) {
      // (his parents' marriage has no wife recorded yet; the second one has no children)
      const data = JSON.parse(JSON.stringify(raw));
      const [mine] = G.unionsOf(top.id);
      ['pmumtest1', 'pmumtest2'].slice(0, n).forEach((id, i) => {
        data.people[id] = { id, name: { ar: ['أمينة', 'حليمة'][i] }, gender: 'f' };
        if (i) data.unions.umumtest = { id: 'umumtest', partners: [top.id, id], children: [], status: 'married' };
        else data.unions[mine.id].partners = [top.id, id];
      });
      const g = buildGraph(normalizeData(data));
      for (const show of [{ wives: true }, ALL]) {
        for (const o of LANGS) {
          const lay = layoutFamily(familyTrees(g, show).find((f) => f.top.id === top.id), o);
          const [a, b] = [ahmad, ali].map((p) => lay.items.find((it) => it.p.id === p.id && it.cat === 'man'));
          const first = o.rtl ? 1 : -1;
          assert.equal(lay.items.filter((it) => it.trunkPill).length, n, 'on the trunk\'s own stem');
          assert.ok(a.x * first > 0 && (a.x - b.x) * first > 0, `${n} wives, ${o.lang}: أحمد at ${Math.round(a.x)}, علي at ${Math.round(b.x)}`);
          assert.deepEqual(treeProblems(lay, o), {}, `${n} wives, ${o.lang}`);
        }
      }
    }
  });

  test('laid out again (the fonts arrived, the options back as they were): the very same places', () => {
    for (const show of [{}, ALL]) {
      realTrees(show).forEach((fam, i) => {
        const first = places(layoutFamily(fam, AR));
        layoutFamily(fam, EN);
        assert.deepEqual(places(layoutFamily(fam, AR)), first, 'the same family again: nothing of the last layout is read back');
        assert.deepEqual(places(layoutFamily(realTrees(show)[i], AR)), first);
      });
    }
  });
});

describe('couples: children grow from their mother — a daughter\'s from their father, when she had several husbands', () => {
  /** The box of a tag or a pill: [x0, x1, y0, y1]. */
  const box = (it) => [it.x - it.w / 2, it.x + it.w / 2, it.y - it.h / 2, it.y + it.h / 2];

  /** How far two stand from each other: beside each other, one over the other (below 0: they lie side by side that way). */
  const apart = (p, q) => { const [a, b] = [box(p), box(q)]; return [Math.max(a[0], b[0]) - Math.min(a[1], b[1]), Math.max(a[2], b[2]) - Math.min(a[3], b[3])]; };

  test('حسن / إلهام (آل عالم): one capsule in two halves, his read first, the ring of the marriage where they meet', () => {
    for (const o of LANGS) {
      const hasan = named(layoutFamily(realTrees({ wives: true })[ALAM], o), 'حسن', 2);
      const [ilham] = hasan.wives;
      assert.ok(ar(ilham) === 'إلهام' && ilham.kind === 'pill' && ilham.cat === 'wife' && ilham.fused === hasan && !ilham.divorced);
      const [side, over] = apart(hasan, ilham);
      assert.ok(Math.abs(Math.max(side, over)) < 0.01, 'they share an edge');
      for (const it of [hasan, ilham]) assert.equal(it.corners.filter((r) => r === 0).length, 2, 'the shared edge is straight, the others are round');
      if (over < 0) assert.ok((hasan.x - ilham.x) * (o.rtl ? 1 : -1) > 0); else assert.ok(hasan.y < ilham.y);
      assert.ok(ilham.ring);
    }
  });

  test('عصام / زلفى (آل عالم), whose marriage ended: a clear gap between the two and no ring; she stays on the tree with their children', () => {
    for (const show of [{ wives: true }, ALL]) {
      for (const o of LANGS) {
        const lay = layoutFamily(realTrees(show)[ALAM], o);
        const [essam, zulfa] = [named(lay, 'عصام', 2), named(lay, 'زلفى')];
        assert.ok(G.unionsOf(essam.p.id).some((u) => u.partners.includes(zulfa.p.id) && u.status === 'divorced'));
        assert.ok(zulfa.kind === 'pill' && zulfa.cat === 'wife' && zulfa.fused === essam && zulfa.divorced);
        assert.deepEqual(essam.wives, [zulfa]);
        assert.ok(Math.max(...apart(essam, zulfa)) >= 3.5, 'a gap');
        assert.equal(zulfa.ring, null);
        for (const it of [essam, zulfa]) assert.ok(it.corners.every((r) => r > 0), 'no straight edge, as if the two were one');
        assert.ok(lay.wood.some((w) => w.from === zulfa) && !lay.wood.some((w) => !w.to && w.from === essam), 'their children grow from her');
      }
    }
  });

  test('زلفى (آل البيت): a clear gap between her and each of the two men she was married to, and between the two; no ring', () => {
    for (const o of LANGS) {
      const lay = layoutFamily(realTrees(ALL)[SADAH], o);
      const zulfa = named(lay, 'زلفى');
      assert.deepEqual(zulfa.wives.map(ar), ['عصام', 'عبدالرحمن']);
      for (const him of zulfa.wives) assert.ok(him.divorced && !him.ring && Math.max(...apart(zulfa, him)) >= 3.5, ar(him));
      assert.ok(Math.max(...apart(...zulfa.wives)) >= 3.5);
    }
  });

  test('a marriage that ended, wherever the two stand — side by side, one over the other, among several, on the trunk or up its stem —: always a gap and no ring, and their father\'s wood reaches the family\'s own', () => {
    // (سالم, on the trunk, and his son فهد at its top: each woman they were married to; three sons and a daughter whose marriages ended)
    const men = ['سالم', 'فهد', 'زيد', 'عمر', 'بدر', 'خالد'].map((x, i) => [`pman${i}`, x, 'm']);
    const wives = ['هند', 'نورة', 'مريم', 'أمل', 'لينا', 'سارة', 'هدى', 'ريم', 'سلمى'].map((x, i) => [`pwoman${i}`, x, 'f']);
    const kids = Array.from({ length: 16 }, (_, i) => [`pkid${i}`, ['علي', 'حسن', 'سامي', 'طارق'][i % 4], 'm']);
    const k = (i, n = 2) => kids.slice(i, i + n).map(([id]) => id);
    const others = [['pexone', 'ماجد', 'm'], ['pextwo', 'ناصر', 'm'], ['pdaughter', 'عائشة', 'f'], ['psister', 'فاطمة', 'f']];
    const g = made([...men, ...wives, ...kids, ...others], [
      [['pman0', 'pwoman0'], ['pman1'], 'divorced'],
      [['pman1', 'pwoman1'], ['pman2', 'pman3', 'pdaughter'], 'divorced'], [['pman1', 'pwoman2'], ['pman4', 'pman5', 'psister'], 'divorced'],
      [['pman2', 'pwoman3'], k(0), 'divorced'], [['pman3', 'pwoman4'], k(2, 1), 'divorced'],
      [['pman4', 'pwoman5'], k(4), 'divorced'], [['pman4', 'pwoman6'], k(6, 1)], [['pman4', 'pwoman7'], k(8, 1), 'divorced'], [['pman5', 'pwoman8'], k(10), 'divorced'],
      [['pexone', 'pdaughter'], k(12, 1), 'divorced'], [['pextwo', 'pdaughter'], k(13, 1), 'divorced'], [['pexone', 'psister'], k(14), 'divorced'],
    ], 'pman0');
    const met = new Set();
    for (const show of [{ wives: true }, ALL]) {
      for (const lang of LANGS) {
        for (const fit of ['phone', 'half', 'wide']) {
          const lay = layoutFamily(familyTrees(g, show).find(hasCrown), { ...lang, fit });
          assert.deepEqual(treeProblems(lay, lang), {}, `${Object.keys(show)}/${lang.lang}/${fit}`);
          for (const { it } of people(lay).filter((x) => x.it.divorced)) {
            assert.equal(it.ring, null, ar(it));
            const { arr } = it.fused;
            met.add(it.side && it.onTrunk ? 'on the trunk' : it.onTrunk ? 'up its stem' : `${it.cat} ${arr.wives.length > 1 ? 'of several' : arr.upright ? 'below' : arr.turned ? 'beyond' : 'beside'}`);
          }
        }
      }
    }
    for (const how of ['on the trunk', 'up its stem', 'wife beside', 'wife beyond', 'wife of several', 'husband of several']) assert.ok(met.has(how), `${how}: ${[...met]}`);
  });

  test('real data: every child whose mother is on the tree hangs from HER pill, every other from the man — and a daughter\'s children from her, or from their own father of several', () => {
    let several = 0;
    for (const show of [{ wives: true }, ALL]) {
      for (const o of LANGS) {
        for (const fam of realTrees(show)) {
          const lay = layoutFamily(fam, o);
          const { bunches, wood } = lay;
          for (const [i, b] of bunches.entries()) {
            const stem = wood.find((w) => w.bunch === i && !w.to);
            assert.equal(stem.from ?? null, b.father ?? null);
            if (!b.father || b.members.some((c) => c.trunkPill)) continue;
            const from = b.father;
            for (const c of b.members) {
              const parents = G.parents(c.p.id).map((p) => p.id);
              assert.ok(parents.includes(from.p.id), `${c.text} grows from ${from.text}`);
              if (c.cat === 'grandson' || c.cat === 'granddaughter') {
                if (from.cat === 'husband') several++; else assert.ok((from.wives || []).length < 2, `${c.text}: which of her husbands is the father?`);
              } else if (from.cat !== 'wife') {
                // (from the man himself: only where no mother of theirs is on the tree)
                const his = from.wives || fam.trunk.find((t) => t.p.id === from.p.id)?.wives || [];
                assert.ok(!his.some((w) => parents.includes(w.p.id)), `${c.text}'s mother is on the tree`);
              }
            }
          }
        }
      }
    }
    assert.equal(several, 8, 'زلفى\'s four children, each from their own father, in both languages');
  });

  test('a man with several wives (آل محمود: عبداللطيف, عبدالعزيز, جميل): the marriages in order, the same whatever else is shown', () => {
    for (const o of LANGS) {
      for (const show of [{ wives: true }, ALL]) {
        const lay = layoutFamily(realTrees(show)[MAHMOUD], o);
        for (const [him, wives] of [['عبدالعزيز', ['سناء', 'سلوى', 'زينب']], ['عبداللطيف', ['شادية', 'زبيدة']], ['جميل', ['سَكِينة', 'نوال']]]) {
          const m = named(lay, him, 1);
          assert.deepEqual(names(m.wives), wives, him);
          assert.ok(m.h > tagSize(1).h && m.wives.every((w) => w.h < m.h), 'his own tag the bigger one');
          assert.deepEqual(motherGroups(m).map((g) => g.mother), m.wives.filter((w) => m.children.some((c) => c.mother === w)), 'one family for each marriage');
        }
      }
    }
  });

  test('آل محمود\'s founder and his five wives: up the trunk\'s stem in the order of the marriages, in turn on both sides, the last on its top; his name as big as without them', () => {
    const his = [['؟', ['حسين']], ['إحسان', ['فايزة']], ['علوية', ['جميل']], ['عائشة', ['عبدالعزيز', 'عبدالرحمن', 'عبداللطيف']], ['فاطمة', ['محمد علي', 'عاصم', 'بثينة']]];
    for (const o of LANGS) {
      const lay = layoutFamily(realTrees({ wives: true, daughters: true })[MAHMOUD], o);
      const first = o.rtl ? 1 : -1;
      const pills = lay.items.filter((it) => it.trunkPill);
      assert.deepEqual(names(pills).map((n) => n || '؟'), his.map(([w]) => w)); // (the first one's name is not recorded)
      for (const [i, w] of pills.entries()) {
        assert.deepEqual(names(lay.bunches.find((b) => b.father === w).members).sort(), [...his[i][1]].sort(), `${w.text}'s children`);
        if (i < 4) assert.equal(Math.sign(w.x), i % 2 ? -first : first, `${w.text}'s side`);
      }
      assert.ok(pills.slice(0, 4).every((w) => w.y > pills[4].y), 'the last of them on top');
    }
    // (every name on every trunk, whatever is shown)
    const bare = realTrees({}).map((fam) => layoutFamily(fam, AR).names.map((n) => [n.p.id, n.fs, n.lines]));
    for (const show of [{ wives: true }, ALL]) assert.deepEqual(realTrees(show).map((fam) => layoutFamily(fam, AR).names.map((n) => [n.p.id, n.fs, n.lines])), bare);
  });

  test('a man with one to six wives, each a mother; children whose mother is not recorded grow from the man himself', () => {
    const W = ['سناء', 'سلوى', 'زينب', 'نورة', 'أمل', 'هند'];
    for (let k = 1; k <= 6; k++) {
      const wives = W.slice(0, k).map((w, i) => [`pw00000${i}`, w, 'f']);
      const sons = W.slice(0, k).map((_, i) => [`ps00000${i}`, `ابن${i}`, 'm']);
      const g = made([['ptop0001', 'سالم', 'm'], ['paziz001', 'عبدالعزيز', 'm'], ['pali0001', 'علي', 'm'], ['psaeed01', 'سعيد', 'm'], ...wives, ...sons],
        [[['ptop0001'], ['paziz001', 'pali0001']], [['pali0001'], ['psaeed01']], ...wives.map((w, i) => [['paziz001', w[0]], [sons[i][0]]])], 'ptop0001');
      for (const o of [...LANGS, { ...AR, fit: 'wide' }]) {
        const lay = layoutFamily(familyTrees(g, { wives: true })[0], o);
        const him = lay.items.find((it) => it.p.id === 'paziz001');
        assert.deepEqual(names(him.wives), W.slice(0, k));
        assert.deepEqual(treeProblems(lay, o), {}, `${k} wives (${o.lang}, ${o.fit})`);
      }
    }
    const g = made([['ptop0001', 'سالم', 'm'], ['pahmad01', 'أحمد', 'm'], ['pali0001', 'علي', 'm'], ['psaeed01', 'سعيد', 'm'], ['pfatima1', 'فاطمة', 'f'], ['pmuham01', 'محمد', 'm'], ['phasan01', 'حسن', 'm']],
      [[['ptop0001'], ['pahmad01', 'pali0001']], [['pali0001'], ['psaeed01']], [['pahmad01', 'pfatima1'], ['pmuham01']], [['pahmad01'], ['phasan01']]], 'ptop0001');
    const lay = layoutFamily(familyTrees(g, { wives: true })[0], AR);
    assert.deepEqual(treeProblems(lay, AR), {});
    const from = (id) => lay.bunches.find((b) => b.members.some((c) => c.p.id === id)).father.p.id;
    assert.deepEqual([from('pmuham01'), from('phasan01')], ['pfatima1', 'pahmad01']);
  });
});

describe('the look', () => {
  test('a trunk is as wide as its table says (names and pills are laid beside its bark by it)', () => {
    for (const [w, h] of [[60, 96], [110, 320], [150, 700]]) {
      const edge = trunkEdge(w, h, 30);
      const [outline] = polysOf(edge.d());
      // (as drawn: the widest place where a line at this height cuts the outline)
      const half = (y) => Math.max(...outline.map((p, i) => [p, outline[(i + 1) % outline.length]]).filter(([p, q]) => (p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]).map(([p, q]) => Math.abs(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]))));
      for (let y = 2; y < h - 2; y += h / 23) assert.ok(Math.abs(edge.half(y) - half(y)) < 1.5, `${w} × ${h} at ${Math.round(y)}: ${edge.half(y).toFixed(1)}, drawn ${half(y).toFixed(1)}`);
    }
  });

  test('the look of a generation: six colours in turn, the elder generation in bigger names, its ordinal in both languages', () => {
    assert.deepEqual([1, 2, 3, 6, 7, 8, 13].map(genHue), [1, 2, 3, 6, 1, 2, 1]);
    assert.deepEqual([2, 7, 0].map(genClass), ['ht-gen-2 ht-hue-2', 'ht-gen-7 ht-hue-1', 'ht-gen-0']);
    for (let d = 1; d < 12; d++) {
      assert.notEqual(genHue(d), genHue(d + 1), 'a father and his son never look alike');
      assert.ok(tagSize(d).fs >= tagSize(d + 1).fs && tagSize(d).h >= tagSize(d + 1).h);
    }
    assert.ok(tagSize(1).fs > tagSize(2).fs && tagSize(2).fs > tagSize(3).fs);
    assert.deepEqual([1, 2, 3, 4, 10].map((d) => genOrdinal(d, 'ar')), ['الأول', 'الثاني', 'الثالث', 'الرابع', 'العاشر']);
    assert.match(genOrdinal(11, 'ar'), /^الجيل /);
    assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map((d) => genOrdinal(d, 'en')), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
  });

  test('a crown is one full shape — three edges one inside the other, the widest round everybody —, always the same for the same tree', () => {
    const span = (poly) => { const [xs, ys] = [0, 1].map((k) => poly.map((p) => p[k])); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; };
    for (const show of [{}, ALL]) {
      for (const fam of realTrees(show)) {
        const lay = layoutFamily(fam, AR);
        const layers = canopyOf(lay);
        assert.deepEqual(layers.map((x) => x.layer).slice(0, 3), [0, 1, 2]);
        const edges = layers.slice(0, 3).map((x) => polysOf(x.d));
        assert.ok(edges.every((e) => e.length === 1), 'each edge one closed line');
        const [A, B, C] = edges.map((e) => span(e[0]));
        for (const [P, Q] of [[A, B], [B, C]]) assert.ok(P[0] < Q[0] && P[1] > Q[1] && P[2] < Q[2] && P[3] > Q[3]);
        for (const { poly } of people(lay).filter((x) => !x.it.side)) assert.ok(poly.every((p) => inside(p, edges[0][0])));
        assert.deepEqual(canopyOf(lay), layers);
      }
    }
  });
  test('long lines beside each other: each of the last one\'s stands as low as it can — no long bare pole up to them, on any screen', () => {
    for (const { lang, rtl } of LANGS) {
      for (const fit of ['phone', 'half']) {
        for (const [opt, show] of OPTION_SETS) {
          const lay = layoutFamily(realTrees(show)[SADAH], { rtl, lang, fit });
          lay.bunches.forEach((b, i) => {
            const [stem] = lay.wood.filter((w) => w.bunch === i && !w.to);
            const at = [stem.pts[0][1], stem.pts.at(-1)[1], ...lay.wood.filter((w) => w.bunch === i && w.to).map((w) => w.pts[0][1])].sort((p, q) => p - q);
            for (const [k, y] of at.slice(1).entries()) assert.ok(y - at[k] < 200, `${lang}, ${fit}, ${opt}: the stem of ${b.father?.text || 'the trunk'} is bare for ${Math.round(y - at[k])}`);
          });
        }
      }
    }
  });
  test('a long name takes two lines, broken before an epithet, where names stand in columns — on a wide screen, and a short one, one line', () => {
    const lines = (fit, lang = 'en') => { const lay = layoutFamily(realTrees({})[SADAH], { rtl: lang === 'ar', lang, fit }); return (name) => { const it = named(lay, name); return [it.lines?.join(' | ') || it.text, it.w]; }; };
    for (const fit of ['phone', 'half']) {
      const of = lines(fit);
      assert.equal(of('محمد الفقيه المقدم')[0], 'Muhammad | Al-Faqih | Al-Muqaddam');
      assert.equal(of('عبدالرحمن السقاف')[0], 'Abdulrahman | Al-Saqqaf');
      assert.equal(of('عقيل')[0], 'Aqeel');
      assert.ok(of('محمد الفقيه المقدم')[1] < 120 && of('عبدالرحمن السقاف')[1] < 110);
    }
    assert.equal(lines('wide')('عبدالرحمن السقاف')[0], 'Abdulrahman Al-Saqqaf');
  });
  test('the small leaves strewn where nobody stands cover no name and no wood', () => {
    for (const show of [{}, ALL]) {
      for (const fam of realTrees(show).slice(0, 2)) {
        const lay = layoutFamily(fam, AR);
        const strewn = canopyOf(lay).find((x) => x.layer === 'leaves');
        assert.ok(strewn, 'some');
        // (each one a path of its own: M x y q…)
        const points = [...strewn.d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
        const taken = coverOf(lay);
        for (const [x, y] of points) assert.ok(!taken.some(([a, b, c, d]) => x > a && x < b && y > c && y < d), `${fam.family.ar}: a leaf at ${x}, ${y}`);
      }
    }
  });
  test('the ground behind brothers holds them and nobody else — a cousin who stands between them has clear ground of his own', () => {
    // (eight brothers round a clearing, their father's wood going round it with them; and somebody of another set in the clearing)
    const tag = (id, x, y, depth) => ({ p: { id }, kind: 'tag', text: id, x, y, w: 38, h: 16, depth });
    const ring = Array.from({ length: 9 }, (_, i) => [46 * Math.sin(i * Math.PI / 4), 40 * Math.cos(i * Math.PI / 4)]);
    const brothers = ring.slice(0, 8).map(([x, y], i) => tag(`brother${i}`, x, y, 3));
    const cousin = tag('cousin', 0, 0, 4);
    const ground = (items) => {
      const [clump] = clumpsOf({ items, bunches: [{ depth: 3, members: brothers, line: ring, arms: [] }] });
      const polys = polysOf(clump.d);
      return { polys, holds: (it) => polys.filter((poly) => inside([it.x, it.y], poly)).length % 2 === 1 };
    };
    const [alone, around] = [ground(brothers), ground([...brothers, cousin])];
    assert.ok(brothers.every(alone.holds) && brothers.every(around.holds));
    assert.equal(alone.polys.length, 1, 'nobody there: the clearing is filled');
    assert.ok(around.polys.length === 2 && !around.holds(cousin), 'a hole in it, for him');
  });
});

describe('the check of the rules is not blind: each of them, kept by the tree, is broken and caught', () => {
  /** Moves a person: dx, dy. */
  const move = (it, dx, dy) => { it.x += dx; it.y += dy; if (it.base) it.base = [it.base[0] + dx, it.base[1] + dy]; };
  const leaf = (it) => it.kind === 'leaf' && !it.side;
  const high = (it) => leaf(it) && it.depth > 1;
  const limbTo = (lay, it) => lay.wood.find((w) => w.to === it);
  const middle = (list) => list[list.length >> 1];
  /** Two people in each other's place, each on the other's wood. */
  const swap = (lay, a, b) => {
    const [p, q] = [limbTo(lay, a), limbTo(lay, b)];
    const at = ({ x, y, base, axis, ang }) => ({ x, y, base, axis, ang });
    const [A, B] = [at(a), at(b)];
    Object.assign(a, B); Object.assign(b, A);
    [p.to, q.to] = [b, a];
  };
  const wife = (lay) => lay.items.find((it) => it.cat === 'wife' && it.fused?.kind === 'tag');
  const former = (lay) => lay.items.find((it) => it.divorced);
  /** The stem of so many brothers, or more. */
  const stemOf = (lay, least) => lay.wood.find((w) => !w.to && lay.bunches[w.bunch].members.length >= least);
  const thickness = (w, t) => { for (const p of w.pts) p[2] = t; };
  // (a made-up family: beside its one ancestor's name his two wives with their children, and two sons of no recorded mother)
  const ANCESTOR = ancestorsFamily(1);
  const uncles = (lay) => lay.wood.filter((w) => w.to && w.bunch < 0);
  // (… and one of a long trunk: eleven names on it, son after son, before its two leaves)
  const LINE = synthGraph(['سالم', 'محمد علي', 'حسن', 'أحمد', 'علي', 'عبدالله الكامل', 'يوسف', 'محمد الثائر', 'عمر', 'خالد', 'فيصل'].reduceRight((kids, name) => [[name, kids]], [['طارق'], ['بدر']])[0]);
  // [the rule, how the tree breaks it, what is done to it — آل محمود with everything, unless another tree —, how it is read,
  // and what the check says of it]
  const broken = [
    ['apart', 'a leaf on another one', (lay) => { const [a, b] = lay.items.filter(leaf); move(a, b.x - a.x, b.y - a.y); }],
    ['apart', 'the two words of a name on a trunk as far from each other as the next name is', (lay) => {
      const list = lay.names;
      const k = list.findIndex((n, i) => i > 4 && / /.test(n.lines.join(' ')));
      const step = list[k + 1].y - list[k].y;
      Object.assign(list[k], { lines: list[k].lines.join(' ').split(' '), pitch: step });
      for (const n of list.slice(k + 1)) n.y += step;
    }, { tree: LINE, says: /reads as one/ }],
    ['apart', 'the two lines of a name on a trunk over each other', (lay) => { lay.names.find((n) => n.lines.length > 1).pitch = 4; }, { tree: LINE, says: /over each other/ }],
    ['apart', 'the two lines of a tag over each other', (lay) => { lay.items.find((it) => it.lines?.length > 1).pitch = 4; }, { tree: SADAH, says: /over each other/ }],
    ['couple', 'a wife a little off her husband', (lay) => move(wife(lay), 5, 5), { says: /does not touch/ }],
    ['couple', 'their ring beside the edge they share', (lay) => { const w = wife(lay); w.ring = w.ring.map((v) => v * 0.5 + 3); }, { tree: ANCESTOR, says: /the ring/ }],
    ['couple', 'round corners where the two halves meet', (lay) => { const w = wife(lay); w.corners = w.corners.map(() => 6); }, { tree: ANCESTOR, says: /corners/ }],
    ['couple', 'the ring of an ancestor\'s wife beside the trunk', (lay) => { const w = lay.items.find((it) => it.onTrunk); w.ring = [-w.ring[0], w.ring[1]]; }, { tree: ANCESTOR, says: /off the trunk/ }],
    ['couple', 'an Arabic tree read from the left: the wives before their husbands', () => {}, { read: EN }],
    ['couple', 'two whose marriage ended, joined as if it went on', (lay) => { const w = former(lay); move(w, Math.sign(w.fused.x - w.x) * 4, 0); }, { tree: ALAM, says: /stand 0.0 apart/ }],
    ['couple', 'a ring between two whose marriage ended', (lay) => { former(lay).ring = [0, 0]; }, { tree: ALAM, says: /ended, are joined by a ring/ }],
    ['couple', 'two men, each once her husband, joined to each other', (lay) => { const [a, b] = former(lay).fused.wives; move(b, Math.sign(a.x - b.x) * 3, 0); }, { tree: SADAH, says: /stands as one with/ }],
    ['fits', 'a name longer than its leaf', (lay) => { lay.items.find(leaf).text += ' بن عبدالرحمن بن عبدالله'; }],
    ['fits', 'a leaf lower than its letters', (lay) => { lay.items.find(leaf).H = 8; }, { says: /high in/ }],
    ['fits', 'a tag too low for its two lines', (lay) => { lay.items.find((it) => it.lines?.length > 1).h = 16; }, { tree: SADAH, says: /high in/ }],
    ['fits', 'a trunk drawn thinner than its names', (lay) => { lay.trunk = lay.trunk.replace(/(-?[\d.]+)( |,)(-?[\d.]+)/g, (v, x, by, y) => `${x / 3}${by}${y}`); }, { show: {}, says: /on the trunk/ }],
    ['fits', 'an honorific wider than the trunk', (lay) => { const n = lay.names.at(-1); n.sub = [n.sub.join(' ').repeat(3)]; }, { tree: SADAH, says: /on the trunk/ }],
    ['trunk', 'somebody on the trunk', (lay) => { const it = lay.items.find(leaf); move(it, -it.x, lay.trunkH / 2 - it.y); }],
    ['joined', 'a limb that ends short of its leaf', (lay) => { const w = limbTo(lay, lay.items.find(high)); w.pts = w.pts.slice(0, 5); }],
    ['joined', 'the wood of a man that ends in the woman he was married to', (lay) => { const w = former(lay); const him = w.fused; [w.x, him.x] = [him.x, w.x]; }, { show: { wives: true }, tree: ALAM, says: /does not reach them/ }],
    ['joined', 'a leaf with no wood', (lay) => { const at = lay.wood.indexOf(limbTo(lay, lay.items.find(high))); lay.wood.splice(at, 1); }],
    ['joined', 'a leaf in the air, one of no set of brothers', (lay) => {
      const it = lay.items.find(leaf);
      lay.wood.splice(lay.wood.indexOf(limbTo(lay, it)), 1);
      lay.bunches[it.bunch].members.splice(lay.bunches[it.bunch].members.indexOf(it), 1);
    }, { says: /hangs in the air/ }],
    ['clear', 'a limb by way of another family\'s leaf', (lay) => {
      const far = lay.items.find((it) => leaf(it) && it.depth > 2);
      const w = lay.wood.find((x) => x.kind === 'limb' && x.bunch !== far.bunch && x.to !== far.rel);
      w.pts = [w.pts[0], [far.x, far.y, 3], w.pts.at(-1)];
    }],
    ['cross', 'a twig through another family\'s stem', (lay) => {
      const other = lay.wood.find((x) => x.kind === 'stem' && x.from && x.pts.length > 4);
      const w = lay.wood.find((x) => x.kind === 'twig' && x.bunch !== other.bunch && x.depth === other.depth);
      const [x, y] = other.pts[2];
      w.pts = [w.pts[0], [x - 9, y, 2], [x + 9, y - 1, 2], w.pts.at(-1)];
    }],
    ['climbs', 'a son lower than his father', (lay) => move(lay.items.find(high), 0, 260)],
    ['bends', 'a kink in the thickest stem', (lay) => {
      const w = lay.wood.filter((x) => x.kind === 'stem' && x.pts.length > 8).reduce((a, b) => (b.pts[4][2] > a.pts[4][2] ? b : a));
      middle(w.pts)[0] += 12;
    }],
    ['drawn', 'a branch that is not drawn', (lay) => { lay.wood.find((w) => w.to).d = ''; }, { show: {} }],
    ['drawn', 'a branch drawn a little beside its line', (lay) => { const w = lay.wood.find((x) => x.to); w.d = w.d.replace(/-?[\d.]+/g, (v) => Number(v) + 1); }, { show: {} }],
    ['thick', 'wood of one thickness', (lay) => lay.wood.forEach((w) => thickness(w, 3)), { show: {}, says: /no thinner above/ }],
    ['thick', 'a stem that is thickest at its tip', (lay) => { const { pts } = stemOf(lay, 3); pts.at(-1)[2] = pts[0][2] + 1; }, { show: {}, says: /thicker upwards/ }],
    ['thick', 'a branch thicker than its stem', (lay) => { const w = limbTo(lay, lay.items.find(high)); thickness(w, w.pts[0][2] * 4); }, { show: {}, says: /thicker than the stem/ }],
    ['thick', 'the stem of the most people no thicker than a small family\'s', (lay) => { for (const w of lay.wood) if (!w.to && !w.from) for (const p of w.pts) p[2] /= 8; }, { show: {}, says: /people, is no thicker/ }],
    ['mother', 'children from the man, their mother beside him', (lay) => { const w = lay.wood.find((x) => !x.to && x.from === wife(lay)); const him = w.from.fused; w.pts[0] = [him.x, him.y, w.pts[0][2]]; }, { says: /not from/ }],
    ['mother', 'an ancestor\'s children from the trunk, their mother beside it', (lay) => { const { pts } = lay.wood.find((w) => !w.to && w.from?.onTrunk && w.from.side); pts[0][0] = 0; }, { tree: ANCESTOR, says: /from the trunk, not from/ }],
    ['mother', 'an ancestor\'s son from beside his heir\'s name', (lay) => { uncles(lay)[0].pts[0][1] = lay.names[0].y; }, { tree: ANCESTOR, says: /beside/ }],
    ['order', 'two brothers in each other\'s place', (lay) => swap(lay, ...lay.bunches.find((x) => x.members.filter(leaf).length > 1).members.filter(leaf)), { show: {} }],
    ['order', 'an ancestor\'s two other sons in each other\'s place', (lay) => swap(lay, ...uncles(lay).map((w) => w.to)), { tree: ANCESTOR, says: /beside the trunk/ }],
    ['order', 'an Arabic tree read from the left', () => {}, { read: EN }],
    ['sides', 'an Arabic tree read from the left: أحمد\'s branch on the other side', () => {}, { show: {}, tree: ALAM, read: EN }],
    ['once', 'somebody missing', (lay) => lay.items.splice(lay.items.findIndex(leaf), 1)],
    ['once', 'somebody drawn twice', (lay) => lay.items.push(lay.items.find(leaf))],
    ['once', 'a man missing on a trunk', (lay) => lay.names.splice(9, 1), { tree: LINE, says: /the trunk reads/ }],
    ['once', 'a father and his son in each other\'s place on a trunk', (lay) => { const [a, b] = lay.names; [a.y, b.y] = [b.y, a.y]; }, { tree: LINE, says: /the trunk reads/ }],
    ['named', 'a name that is not his', (lay) => { lay.items.find(leaf).text = '؟'; }, { show: {} }],
    ['named', 'a son in the look of his father\'s generation', (lay) => { lay.items.find(high).depth -= 1; }, { show: {}, says: /generation/ }],
    ['named', 'an Imam without his number', (lay) => { lay.items.find((it) => it.num).num = 0; }, { tree: SADAH }],
    ['named', 'the first of them, on the trunk beside فاطمة, without his', (lay) => { lay.names.flatMap((n) => n.couple || []).find((c) => c.num).num = 0; }, { tree: SADAH }],
    ['named', 'an honorific that is not written', (lay) => { lay.names.at(-1).sub = null; }, { tree: SADAH }],
    ['tall', 'a stretch of trunk with nobody on it', (lay) => { for (const n of lay.names.slice(9)) n.y += 100; }, { tree: LINE }],
    ['tall', 'a trunk far taller than its names', (lay) => { lay.trunk = lay.trunk.replace(/-?[\d.]+( |,)(-?[\d.]+)/g, (v, by, y) => v.replace(y, y > 9 ? Number(y) + 50 : y)); }, { show: {}, says: /its foot/ }],
    ['bounds', 'a drawing cut off by its frame', (lay) => { lay.bbox = { ...lay.bbox, w: lay.bbox.w - 30 }; }, { says: /cut off/ }],
    ['bounds', 'a frame far bigger than the drawing', (lay) => { lay.bbox = { ...lay.bbox, h: lay.bbox.h + 60 }; }, { show: {}, says: /stands off/ }],
    ['clump', 'a ground in the colour of the next generation', (lay) => { const b = lay.bunches[lay.items.find(high).bunch]; for (const x of [b, ...b.members]) x.depth += 1; }, { show: {}, says: /colour/ }],
    ['clump', 'brothers with no ground behind them', (lay) => { lay.bunches[lay.items.find(high).bunch].depth = 1; }, { show: {}, says: /no ground/ }],
    ['clump', 'somebody on the ground of another family', (lay) => {
      const mine = lay.items.find((it) => leaf(it) && lay.bunches[it.bunch].members.length > 2);
      const other = lay.items.find((it) => leaf(it) && it.bunch !== mine.bunch);
      move(other, mine.x - other.x, mine.y - other.y);
    }],
    ['crown', 'a crown that leans to one side', (lay) => { lay.crown = { ...lay.crown, x: lay.crown.x + 60 }; }],
    ['crown', 'a crown too narrow for its people', (lay) => { lay.crown = { ...lay.crown, a: lay.crown.a * 0.7 }; }],
    ['crown', 'a daughter\'s child out of the crown, as if it grew beside the trunk', (lay) => { const it = lay.items.find((x) => x.cat === 'grandson'); it.side = true; move(it, lay.crown.a * 3, 0); }, { says: /out of the crown/ }],
    ['crown', 'a deep dent in the crown', (lay) => { lay.crown = { ...lay.crown, down: -lay.crown.down }; }, { show: {}, says: /a dent/ }],
  ];
  for (const [rule, how, breakIt, { show = ALL, tree = MAHMOUD, read = AR, says = /./ } = {}] of broken) {
    test(`${rule}: ${how}`, () => {
      const lay = layoutFamily(typeof tree === 'number' ? realTrees(show)[tree] : familyTrees(tree, show).find(hasCrown), AR);
      assert.deepEqual(treeProblems(lay, { ...AR, only: [rule] }), {});
      breakIt(lay);
      assert.match((treeProblems(lay, { ...read, only: [rule] })[rule] || []).join('\n'), says);
    });
  }
  test('made-up families: a tree the check passes, its people moved a little off their wood, it does not', () => {
    for (const seed of [2, 5, 9]) {
      const lay = layoutFamily(familyTrees(mixedFamily(seed), ALL).find(hasCrown), AR);
      assert.deepEqual(treeProblems(lay, AR), {}, `family ${seed}`);
      for (const it of lay.items) move(it, 14, 0);
      assert.ok(treeProblems(lay, { ...AR, only: ['joined'] }).joined?.length, `family ${seed}`);
    }
  });
});
