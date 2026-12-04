// Tests for js/core/rel-chart.js — the relationship path laid out like the family tree (rows by generation,
// a new column at every turn and marriage, the common ancestor centred above both lines, long paths folded).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { normalizeData } from '../js/core/schema.js';
import { buildGraph } from '../js/core/graph.js';
import { findRelationship } from '../js/core/kinship.js';
import { chartSteps, layoutPath, chartGeometry, fitCardWidth, FOLD_MIN_ROWS } from '../js/core/rel-chart.js';

// ---------------------------------------------------------------------------------------------------------
// Helpers

/** Synthetic steps from a compact spec: 'u' parent, 'd' child, 's' spouse, 'M'/'m' milk up/down, 'K'/'k' kafala up/down. */
function synth(spec) {
  const out = [{ id: 'n0' }];
  [...spec].forEach((ch, i) => {
    const id = `n${i + 1}`;
    if (ch === 'u') out.push({ id, kind: 'parent' });
    else if (ch === 'd') out.push({ id, kind: 'child' });
    else if (ch === 's') out.push({ id, kind: 'spouse' });
    else if (ch === 'M' || ch === 'm') out.push({ id, kind: 'tie', tieType: 'milk-child-of', up: ch === 'M' });
    else if (ch === 'K' || ch === 'k') out.push({ id, kind: 'tie', tieType: 'foster-child-of', up: ch === 'K' });
    else throw new Error(ch);
  });
  return out;
}
const cellOf = (L, id) => L.cells.find((c) => c.id === id);

/** Invariants every layout must keep. */
function checkLayout(L) {
  const seen = new Set();
  for (const c of L.cells) {
    const k = `${c.row}|${c.col}`;
    assert.ok(!seen.has(k), `two people share row ${c.row}, column ${c.col}`);
    seen.add(k);
  }
  // cards in the same row are at least one column apart (a centred peak never touches a neighbour)
  for (const a of L.cells) for (const b of L.cells) {
    if (a !== b && a.row === b.row) assert.ok(Math.abs(a.col - b.col) >= 1, `${a.id} and ${b.id} overlap in row ${a.row}`);
  }
  for (const l of L.links) {
    const a = cellOf(L, l.from);
    const b = cellOf(L, l.to);
    if (l.move === 'side') assert.equal(a.row, b.row, 'a marriage stays on its row');
    else assert.equal(Math.abs(a.row - b.row), 1, 'a parent / child link joins adjacent rows');
  }
}

const inside = (x, y, r) => x > r.x + 1 && x < r.x + r.w - 1 && y > r.y + 1 && y < r.y + r.h - 1;

/** Walk the orthogonal SVG path data (M/H/V only) as segments. */
function segments(d) {
  const out = [];
  let x = 0;
  let y = 0;
  for (const [, cmd, a, b] of d.matchAll(/([MHV])\s*([-\d.]+)(?:\s+([-\d.]+))?/g)) {
    if (cmd === 'M') { x = +a; y = +b; continue; }
    const nx = cmd === 'H' ? +a : x;
    const ny = cmd === 'V' ? +a : y;
    out.push([x, y, nx, ny]);
    x = nx;
    y = ny;
  }
  return out;
}

/** No two cards overlap; no connector passes through a card. */
function checkGeometry(G) {
  for (const a of G.cards) for (const b of G.cards) {
    if (a === b) continue;
    const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    assert.ok(apart, `cards ${a.id} and ${b.id} overlap`);
  }
  for (const ln of G.lines) {
    for (const [x1, y1, x2, y2] of segments(ln.d)) {
      const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 2));
      for (let i = 0; i <= n; i++) {
        const x = x1 + ((x2 - x1) * i) / n;
        const y = y1 + ((y2 - y1) * i) / n;
        for (const c of G.cards) assert.ok(!inside(x, y, c), `line ${ln.d} crosses the card of ${c.id}`);
      }
    }
  }
  assert.ok(G.cards.every((c) => c.x >= 0 && c.x + c.w <= G.width && c.y >= 0 && c.y + c.h <= G.height), 'a card outside the chart');
}

const DIMS = { cardW: 150, cardH: 66, gapX: 14, gapY: 40, labelGapY: 66, foldH: 92 };

// ---------------------------------------------------------------------------------------------------------
// Synthetic paths

describe('layoutPath — synthetic paths', () => {
  test('a straight line (father → son → grandson) is one column, one row per generation', () => {
    const L = layoutPath(synth('dd'));
    assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[0, 0], [1, 0], [2, 0]]);
    assert.equal(L.cols, 1);
    checkLayout(L);
  });

  test('going up: the ancestor on top, the first person at the bottom of the same column', () => {
    const L = layoutPath(synth('uu'));
    assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[2, 0], [1, 0], [0, 0]]);
  });

  test('brothers: the father alone in the top row, centred above two columns of one', () => {
    const L = layoutPath(synth('ud'));
    assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[1, 0], [0, 0.5], [1, 1]]);
    assert.ok(cellOf(L, 'n1').peak);
    assert.equal(L.cols, 2);
    checkLayout(L);
  });

  test('uncle: columns of different length; A and B in different rows', () => {
    const L = layoutPath(synth('uud'));
    assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[2, 0], [1, 0], [0, 0.5], [1, 1]]);
    checkLayout(L);
  });

  test('second cousins: an upside-down V, the apex alone at the top', () => {
    const L = layoutPath(synth('uuuddd'));
    const top = L.cells.filter((c) => c.row === 0);
    assert.deepEqual(top.map((c) => c.id), ['n3']);
    assert.equal(cellOf(L, 'n3').col, 0.5);
    assert.equal(cellOf(L, 'n0').row, 3);
    assert.equal(cellOf(L, 'n6').row, 3);
    assert.ok(L.cells.filter((c) => c.index < 3).every((c) => c.col === 0));
    assert.ok(L.cells.filter((c) => c.index > 3).every((c) => c.col === 1));
    checkLayout(L);
  });

  test('spouses: one row, two columns, a marriage link', () => {
    const L = layoutPath(synth('s'));
    assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[0, 0], [0, 1]]);
    assert.equal(L.links[0].kind, 'spouse');
    assert.equal(L.links[0].dashed, false);
  });

  test('wife\'s father: the side step, then up above the wife', () => {
    const L = layoutPath(synth('su'));
    assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[1, 0], [1, 1], [0, 1]]);
    checkLayout(L);
  });

  test('brother\'s wife: the father over the two brothers, the wife beside the brother', () => {
    const L = layoutPath(synth('uds'));
    assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[1, 0], [0, 0.5], [1, 1], [1, 2]]);
    checkLayout(L);
  });

  test('son\'s father-in-law: down, across, up — the two fathers on the same row', () => {
    const L = layoutPath(synth('dsu'));
    assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[0, 0], [1, 0], [1, 1], [0, 1]]);
    checkLayout(L);
  });

  test('half-sibling valley (A → father → half-brother → his mother): the mother in a new column above her son', () => {
    const L = layoutPath(synth('udu'));
    const [a, father, hb, mother] = L.cells;
    assert.deepEqual([a.row, father.row, hb.row, mother.row], [1, 0, 1, 0]);
    assert.ok(hb.valley);
    assert.equal(father.col, 0.5);
    assert.equal(hb.col, 1);
    assert.equal(mother.col, 2);
    checkLayout(L);
    const G = chartGeometry(L, DIMS);
    checkGeometry(G);
    // the two parents' lines come down to the half-brother on different buses
    const toHb = G.lines.filter((l) => l.kind === 'link' && /H/.test(l.d));
    const busYs = new Set(toHb.map((l) => l.d.match(/^M[\d.]+ ([\d.]+)/)[1]));
    assert.ok(busYs.size >= 2, 'one bus for both parents of the valley');
  });

  test('milk: the step is dashed with the «من الرضاع» label; a milk mother sits above like a mother', () => {
    const L = layoutPath(synth('um')); // A → his mother → her milk son
    assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[1, 0], [0, 0.5], [1, 1]]);
    assert.deepEqual(L.links.map((l) => [l.kind, l.dashed, l.label]), [['blood', false, null], ['milk', true, 'milk']]);
    const G = chartGeometry(L, DIMS);
    assert.equal(G.labels.length, 1);
    assert.equal(G.labels[0].label, 'milk');
    // the shared trunk stays solid (one of its two links is blood); the milk branch is dashed
    assert.ok(G.lines.some((l) => l.kind === 'link' && l.dashed));
    assert.ok(G.lines.filter((l) => l.kind === 'link' && !l.dashed).length >= 2);
    checkGeometry(G);
  });

  test('kafala up and down: dashed, labelled «كفالة», in the parent / child direction', () => {
    const up = layoutPath(synth('K'));
    assert.deepEqual(up.cells.map((c) => c.row), [1, 0]);
    assert.equal(up.links[0].label, 'kafala');
    const down = layoutPath(synth('k'));
    assert.deepEqual(down.cells.map((c) => c.row), [0, 1]);
    const G = chartGeometry(down, DIMS);
    assert.equal(G.labels.length, 1);
    checkGeometry(G);
  });

  test('deterministic', () => {
    const a = JSON.stringify(chartGeometry(layoutPath(synth('uudsdu')), DIMS, { rtl: true }));
    const b = JSON.stringify(chartGeometry(layoutPath(synth('uudsdu')), DIMS, { rtl: true }));
    assert.equal(a, b);
  });

  test('every shape keeps the invariants (no shared cell, adjacent rows, no overlap, no line through a card)', () => {
    for (const spec of ['', 'u', 'd', 's', 'ud', 'du', 'uds', 'sud', 'udu', 'dud', 'uudsdd', 'dsuudd', 'usdsu', 'udsdu', 'uMd', 'uudmd', 'sdsud', 'uuuuddsuudd']) {
      const L = layoutPath(synth(spec));
      checkLayout(L);
      for (const rtl of [false, true]) checkGeometry(chartGeometry(L, DIMS, { rtl }));
    }
  });

  test('RTL mirrors: the first person on the right in Arabic, on the left in English', () => {
    const L = layoutPath(synth('ud'));
    const ltr = chartGeometry(L, DIMS);
    const rtl = chartGeometry(L, DIMS, { rtl: true });
    const x = (G, id) => G.cards.find((c) => c.id === id).x;
    assert.ok(x(ltr, 'n0') < x(ltr, 'n2'));
    assert.ok(x(rtl, 'n0') > x(rtl, 'n2'));
    assert.equal(x(rtl, 'n0') + DIMS.cardW, rtl.width);
  });

  test('a marriage is a short horizontal line with a ring', () => {
    const G = chartGeometry(layoutPath(synth('s')), DIMS);
    assert.equal(G.lines.filter((l) => l.kind === 'couple').length, 1);
    assert.equal(G.knots.length, 1);
  });
});

describe('layoutPath — folding long paths', () => {
  test('a path of 12 rows is never folded', () => {
    const L = layoutPath(synth('u'.repeat(11) + 'd'.repeat(11)));
    assert.equal(L.rows, FOLD_MIN_ROWS - 1);
    assert.deepEqual(L.folds, []);
  });

  test('a long V folds the same rows on both sides; 2 kept under the apex and 2 above each end; expand shows all', () => {
    const L = layoutPath(synth('u'.repeat(20) + 'd'.repeat(20)));
    assert.equal(L.rows, 21);
    assert.deepEqual(L.folds, [{ from: 3, to: 17, count: 15 }]);
    const visibleRows = new Set(L.cells.filter((c) => !L.hidden.has(c.id)).map((c) => c.row));
    assert.deepEqual([...visibleRows].sort((a, b) => a - b), [0, 1, 2, 18, 19, 20]);
    const G = chartGeometry(L, DIMS);
    assert.equal(G.foldBands.length, 1);
    assert.equal(G.cards.length, 11);
    // aligned: each visible row's two cards at the same y
    for (const r of [1, 2, 18, 19, 20]) assert.equal(new Set(G.cards.filter((c) => c.cell.row === r).map((c) => c.y)).size, 1);
    assert.equal(G.lines.filter((l) => l.kind === 'fold').length, 2, 'a dotted line through the fold in each column');
    checkGeometry(G);
    const E = layoutPath(synth('u'.repeat(20) + 'd'.repeat(20)), { expanded: true });
    assert.deepEqual(E.folds, []);
    assert.ok(E.foldable);
    assert.equal(chartGeometry(E, DIMS).cards.length, 41);
  });

  test('uneven sides: the fold covers only the long column where the short one has ended', () => {
    const L = layoutPath(synth('u'.repeat(20) + 'ddd'));
    assert.equal(L.folds.length, 1);
    const f = L.folds[0];
    assert.ok(f.from > 5, 'the short side stays fully visible');
    assert.ok(L.cells.filter((c) => c.index > 20).every((c) => !L.hidden.has(c.id)));
    checkGeometry(chartGeometry(L, DIMS, { rtl: true }));
  });
});

test('fitCardWidth: as wide as fits, clamped', () => {
  assert.equal(fitCardWidth(2, 324, { min: 96, max: 184, gap: 14 }), 155);
  assert.equal(fitCardWidth(1, 900, { max: 184 }), 184);
  assert.equal(fitCardWidth(5, 324, { min: 96, gap: 14 }), 96);
});

// ---------------------------------------------------------------------------------------------------------
// Real data

const SITE = fileURLToPath(new URL('..', import.meta.url));
const G = buildGraph(normalizeData(JSON.parse(readFileSync(`${SITE}tests/fixtures/family.json`, 'utf8'))));
const ME = 'pgrp61y2'; // علي عصام عالم (the keeper)
const lay = (a, b, opts) => {
  const rel = findRelationship(G, a, b);
  return { rel, L: layoutPath(chartSteps(rel, G), opts) };
};
const has = (...ids) => ids.every((id) => G.person(id));

describe('layoutPath — the family data', () => {
  test('علي → هيام: two columns, the apex محمد alone in row 0, both at row 3, علي first (right in Arabic)', { skip: !has(ME, 'paullo7y') }, () => {
    const { rel, L } = lay(ME, 'paullo7y');
    assert.equal(rel.type, 'blood');
    assert.equal(L.cols, 2);
    const top = L.cells.filter((c) => c.row === 0);
    assert.equal(top.length, 1);
    assert.equal(top[0].id, rel.lca);
    assert.equal(top[0].col, 0.5);
    assert.equal(cellOf(L, ME).row, 3);
    assert.equal(cellOf(L, 'paullo7y').row, 3);
    assert.equal(cellOf(L, ME).col, 0);
    assert.equal(cellOf(L, 'paullo7y').col, 1);
    assert.deepEqual(L.folds, []);
    checkLayout(L);
    const geo = chartGeometry(L, DIMS, { rtl: true });
    const x = (id) => geo.cards.find((c) => c.id === id).x;
    assert.ok(x(ME) > x('paullo7y'), 'A on the right in Arabic');
    checkGeometry(geo);
  });

  test('father / son: one column', { skip: !has(ME, 'pmos5c5h') }, () => {
    const { L } = lay('pmos5c5h', ME);
    assert.equal(L.cols, 1);
    assert.deepEqual(L.cells.map((c) => c.row), [0, 1]);
  });

  test('the keeper and his wife ريما: one row, two columns', { skip: !has(ME, 'psy6unmh') }, () => {
    const { rel, L } = lay(ME, 'psy6unmh');
    assert.equal(rel.type, 'spouse');
    assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[0, 0], [0, 1]]);
  });

  test('every relative of the keeper lays out cleanly (blood, in-law, half-sibling, milk)', () => {
    const kinds = new Set();
    let n = 0;
    for (const p of G.people()) {
      if (p.id === ME) continue;
      const rel = findRelationship(G, ME, p.id);
      if (rel.type === 'none' || rel.type === 'self') continue;
      const L = layoutPath(chartSteps(rel, G));
      checkLayout(L);
      if (L.rows < 30) checkGeometry(chartGeometry(L, DIMS, { rtl: true }));
      kinds.add(rel.type === 'blood' && rel.half ? 'half' : rel.type);
      n++;
    }
    assert.ok(n > 50);
    for (const k of ['blood', 'affinal', 'spouse', 'half']) assert.ok(kinds.has(k), `no ${k} relative of the keeper in the data`);
  });

  test('in-laws: the wife\'s father above the wife; a brother\'s wife beside him', () => {
    const fil = G.people().find((p) => { const r = findRelationship(G, ME, p.id); return r.type === 'affinal' && r.steps.map((s) => s.kind).join() === 'spouse,parent'; });
    const bw = G.people().find((p) => { const r = findRelationship(G, ME, p.id); return r.type === 'affinal' && r.steps.map((s) => s.kind).join() === 'parent,child,spouse'; });
    if (fil) {
      const { L } = lay(ME, fil.id);
      assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[1, 0], [1, 1], [0, 1]]);
    }
    if (bw) {
      const { L } = lay(ME, bw.id);
      assert.deepEqual(L.cells.map((c) => [c.row, c.col]), [[1, 0], [0, 0.5], [1, 1], [1, 2]]);
    }
    assert.ok(fil || bw, 'no in-law of the keeper in the data');
  });

  test('half-sibling: the shared parent alone above the two', () => {
    const hs = G.people().find((p) => { const r = findRelationship(G, ME, p.id); return r.type === 'blood' && r.up === 1 && r.down === 1 && r.half; });
    if (!hs) return;
    const { rel, L } = lay(ME, hs.id);
    assert.equal(L.cells.find((c) => c.row === 0).id, rel.lca);
    assert.equal(L.cols, 2);
  });

  test('milk: الريان → خالد — dashed, labelled milk', { skip: !has('pje7dray', 'pwz3ejta') }, () => {
    const { rel, L } = lay('pje7dray', 'pwz3ejta');
    assert.equal(rel.type, 'milk');
    const milk = L.links.filter((l) => l.dashed);
    assert.equal(milk.length, 1);
    assert.equal(milk[0].label, 'milk');
    assert.equal(milk[0].lower, 'pwz3ejta', 'خالد is the milk child: below');
    assert.equal(cellOf(L, 'pje7dray').row, cellOf(L, 'pwz3ejta').row, 'milk brothers on the same row');
    const geo = chartGeometry(L, DIMS, { rtl: true });
    assert.equal(geo.labels.length, 1);
    checkGeometry(geo);
  });

  test('the long Al-Aqeel path (عبدالله طلال العقيل ↔ علي): folded, aligned; expanding shows every row', () => {
    const abd = G.people().find((p) => p.name?.ar === 'عبدالله' && /طلال/.test(G.father(p.id)?.name?.ar || ''));
    if (!abd) return;
    const { rel, L } = lay(ME, abd.id);
    assert.equal(rel.type, 'blood');
    assert.ok(L.rows > 30);
    assert.equal(L.folds.length, 1);
    const f = L.folds[0];
    assert.equal(f.from, 3, 'two people kept under the common ancestor');
    assert.equal(f.to, L.rows - 4, 'two people kept above each end');
    const geo = chartGeometry(L, DIMS, { rtl: true });
    assert.equal(geo.cards.length, 11);
    for (const r of [1, 2, L.rows - 3, L.rows - 2, L.rows - 1]) {
      const ys = geo.cards.filter((c) => c.cell.row === r).map((c) => c.y);
      assert.equal(ys.length, 2);
      assert.equal(ys[0], ys[1], `row ${r} not aligned`);
    }
    checkGeometry(geo);
    const E = layoutPath(chartSteps(rel, G), { expanded: true });
    const full = chartGeometry(E, DIMS, { rtl: true });
    assert.equal(full.cards.length, rel.path.length);
    assert.equal(new Set(full.cards.map((c) => c.y)).size, E.rows);
    checkGeometry(full);
  });
});

// ---------------------------------------------------------------------------------------------------------
// Review fixes: step-relations, one bus per parent, half-siblings, the fold's place, the lone common ancestor

/** A tiny graph for chartSteps: parents by child id. */
const fakeGraph = (parents) => ({ person: (id) => ({ id }), parents: (id) => (parents[id] || []).map((p) => ({ id: p })) });

describe('review fixes', () => {
  test('parent then spouse (C → P → P\'s wife who is not C\'s mother): the C–P link is labelled «من زواج آخر»', () => {
    const rel = { type: 'affinal', path: ['c', 'p', 'w'], steps: [{ from: 'c', to: 'p', kind: 'parent' }, { from: 'p', to: 'w', kind: 'spouse' }] };
    const steps = chartSteps(rel, fakeGraph({ c: ['p', 'm'] }));
    assert.equal(steps[1].other, true);
    const L = layoutPath(steps);
    assert.deepEqual(L.links.map((l) => l.label), ['other', null]);
    const G1 = chartGeometry(L, DIMS);
    assert.deepEqual(G1.labels.map((l) => l.label), ['other']);
    checkGeometry(G1);
  });

  test('spouse then child (P → S → S\'s child who is not P\'s): the S–child link is labelled', () => {
    const rel = { type: 'affinal', path: ['p', 's', 'k'], steps: [{ from: 'p', to: 's', kind: 'spouse' }, { from: 's', to: 'k', kind: 'child' }] };
    const steps = chartSteps(rel, fakeGraph({ k: ['s', 'x'] }));
    assert.equal(steps[2].other, true);
    // …but not when the child is the couple's own
    const own = chartSteps(rel, fakeGraph({ k: ['s', 'p'] }));
    assert.ok(!own[2].other);
  });

  test('real data: عصام → نوف (his wife\'s daughter) carries the label; every such link of the keeper does too', { skip: !has('pmos5c5h', 'ptiafno2') }, () => {
    const { L } = lay('pmos5c5h', 'ptiafno2');
    assert.ok(L.links.some((l) => l.label === 'other'));
    for (const p of G.people()) {
      const rel = findRelationship(G, ME, p.id);
      if (rel.type === 'none' || rel.type === 'self') continue;
      const st = chartSteps(rel, G);
      for (let i = 1; i < st.length; i++) {
        if (st[i].kind !== 'spouse') continue;
        if (st[i - 1].kind === 'parent' && i >= 2) assert.ok(st[i - 1].other, `${p.id}: parent before a marriage not marked`);
        if (st[i + 1]?.kind === 'child') assert.ok(st[i + 1].other, `${p.id}: child after a marriage not marked`);
      }
    }
  });

  test('a peak with a milk branch: one bus and one trunk for the parent', () => {
    const G1 = chartGeometry(layoutPath(synth('um')), DIMS);
    const trunks = G1.lines.filter((l) => l.kind === 'link' && /^M[\d.]+ [\d.]+V[\d.]+$/.test(l.d));
    assert.equal(trunks.length, 1, 'one trunk under the mother');
    const buses = new Set(G1.lines.filter((l) => /H/.test(l.d)).map((l) => l.d.match(/^M[\d.]+ ([\d.]+)/)[1]));
    assert.equal(buses.size, 1, 'both branches leave on the same bus');
    assert.equal(trunks[0].dashed, false, 'the shared trunk stays solid');
  });

  test('real milk path الريان → خالد: one trunk under ريما', { skip: !has('pje7dray', 'pwz3ejta') }, () => {
    const { L } = lay('pje7dray', 'pwz3ejta');
    const G1 = chartGeometry(L, DIMS, { rtl: true });
    assert.equal(G1.lines.filter((l) => l.kind === 'link' && /^M[\d.]+ [\d.]+V[\d.]+$/.test(l.d)).length, 1);
    assert.equal(new Set(G1.lines.filter((l) => /H/.test(l.d)).map((l) => l.d.match(/^M[\d.]+ ([\d.]+)/)[1])).size, 1);
  });

  test('half-siblings: the shared parent\'s trunk is labelled «إخوة لأب / لأم»', () => {
    const rel = { type: 'blood', half: true, via: 'mother', lca: 'm', path: ['a', 'm', 'b'], steps: [{ from: 'a', to: 'm', kind: 'parent' }, { from: 'm', to: 'b', kind: 'child' }] };
    const L = layoutPath(chartSteps(rel, fakeGraph({})));
    assert.equal(cellOf(L, 'm').half, 'mother');
    const G1 = chartGeometry(L, DIMS);
    assert.deepEqual(G1.labels.map((l) => l.label), ['half-mother']);
    checkGeometry(G1);
    const full = layoutPath(chartSteps({ ...rel, half: false }, fakeGraph({})));
    assert.equal(cellOf(full, 'm').half, null);
  });

  test('the keeper and نوف (maternal half-sister): labelled half-mother', { skip: !has(ME, 'ptiafno2') }, () => {
    const { rel, L } = lay(ME, 'ptiafno2');
    assert.equal(rel.half, true);
    assert.equal(cellOf(L, rel.lca).half, 'mother');
  });

  test('a fold crossed by one line is centred on that line, inside the chart', () => {
    const L = layoutPath(synth('s' + 'u'.repeat(20)));
    const G1 = chartGeometry(L, DIMS);
    const band = G1.foldBands[0];
    const col1 = DIMS.cardW + DIMS.gapX + DIMS.cardW / 2;
    assert.ok(Math.abs(band.cx - col1) <= 1, 'not on the line');
    assert.ok(band.x >= 0 && band.x + band.w <= G1.width, 'outside the chart');
    const V = chartGeometry(layoutPath(synth('u'.repeat(20) + 'd'.repeat(20))), DIMS);
    assert.ok(Math.abs(V.foldBands[0].cx - V.width / 2) <= 1, 'a V\'s fold is centred between its two lines');
  });

  test('a peak alone in its row is drawn wider, centred on its trunk, without touching anyone', () => {
    const G1 = chartGeometry(layoutPath(synth('uudd')), DIMS);
    const apex = G1.cards.find((c) => c.id === 'n2');
    assert.ok(apex.w > DIMS.cardW);
    const trunk = G1.lines.find((l) => /^M[\d.]+ [\d.]+V[\d.]+$/.test(l.d));
    const tx = Number(trunk.d.match(/^M([\d.]+)/)[1]);
    assert.ok(Math.abs(apex.x + apex.w / 2 - tx) <= 1);
    checkGeometry(G1);
    for (const spec of ['udu', 'udud', 'uudsdd', 'dsuudd', 'uuuuddsuudd']) {
      for (const rtl of [false, true]) checkGeometry(chartGeometry(layoutPath(synth(spec)), DIMS, { rtl }));
    }
  });
});
