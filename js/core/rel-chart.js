// Relationship chart: the path between two people laid out like the family tree — one row per generation, a step to
// a parent goes one row up, to a child one row down, to a spouse sideways on the same row. A blood path becomes an
// upside-down V under the common ancestor; an in-law path adds side steps; a milk or kafala step is a dashed line
// with a small label. Pure ES module (no DOM): the layout and its pixel geometry are tested in Node
// (tests/rel-chart.test.mjs); js/views/relationship.js draws the result.
//
//   chartSteps(rel, graph)            → [{id, move, link}]  the path of a findRelationship() result as chart steps
//   layoutPath(steps, opts)           → {cells, links, rows, cols, folds, hidden}   rows and columns (columns may be
//                                        x.5: a common ancestor is centred above the two lines it joins)
//   chartGeometry(layout, dims, opts) → {width, height, cards, lines, knots, labels, foldBands}   pixels, LTR space
//
// Step input: the first item is {id}; each next item says how it is reached from the one before:
//   {id, kind: 'parent' | 'child' | 'spouse' | 'tie', tieType?: 'milk-child-of' | 'foster-child-of', up?: boolean,
//    other?: boolean, half?: 'father' | 'mother'}
// ('tie': `up` = true when this person is the milk / foster parent of the previous one; `other`: this parent / child
// link sits next to a marriage whose other spouse is NOT the child's parent — a child "from another marriage", which
// the chart labels so the couple is not read as the child's two parents; `half`: this person is the common ancestor
// of half-siblings, the one parent they share — the chart labels the fork «إخوة لأب / لأم».)
//
// Columns: the walk keeps a column cursor. A straight run (up, up, … or down, down, …) stays in its column; a new
// column starts at every side step (marriage) and at every turn — up→down (a peak: the common ancestor, who is then
// centred above both columns and joined to them by the tree's bus connector) and down→up (a valley: the second parent
// sits in a new column beside the first, both above their child). Columns only grow along the path, so a column holds
// one monotone run and no two cards can meet.

export const FOLD_MIN_ROWS = 13; // a path of ≤ 12 rows is never folded
export const FOLD_KEEP = 2; // people kept visible next to every turn / end
const FOLD_MIN_HIDDEN = 3; // folding fewer rows than this saves nothing
const FOLD_BOX_MIN = 230; // px: the fold's label and button need about this much width

// ---------------------------------------------------------------------------------------------------------------
// From a Relationship to chart steps

/** Does person `from` carry a tie of type `type` (or any non-blood tie) pointing at `to`? */
function hasTie(graph, from, to, type) {
  const p = graph.person?.(from);
  return (Array.isArray(p?.ties) ? p.ties : []).some((t) => t?.person === to && (!type || t.type === type));
}

/**
 * The path of a findRelationship() result as layout steps. Ties are placed by who nursed / raised whom:
 * the milk or foster parent is the upper one (a row above the child), like a parent.
 */
export function chartSteps(rel, graph) {
  const path = rel?.path || [];
  if (!path.length) return [];
  const out = [{ id: path[0] }];
  for (const s of rel.steps || []) {
    const step = { id: s.to, kind: s.kind };
    if (s.kind === 'tie') {
      step.tieType = s.tieType || 'milk-child-of';
      // from → to is "up" when `from` is the milk / foster child of `to`
      step.up = hasTie(graph, s.from, s.to, s.tieType) ? true : hasTie(graph, s.to, s.from, s.tieType) ? false : true;
    }
    out.push(step);
  }
  // A child beside a marriage it was not born of: parent then spouse (C → P → P's spouse) or spouse then child
  // (P → S → S's child). Drawn plainly, the couple and the child read as one family («ابنته» for «ابنة زوجته»).
  const isParent = (parentId, childId) => {
    try { return (graph.parents?.(childId) || []).some((x) => x?.id === parentId); } catch { return false; }
  };
  for (let i = 1; i < out.length; i++) {
    if (out[i].kind !== 'spouse') continue;
    const prev = out[i - 1];
    const next = out[i + 1];
    if (prev.kind === 'parent' && i >= 2 && !isParent(out[i].id, out[i - 2].id)) prev.other = true;
    if (next?.kind === 'child' && !isParent(prev.id, next.id)) next.other = true;
  }
  // Half-siblings at the fork: the one parent they share is the common ancestor.
  if (rel.type === 'blood' && rel.half === true && (rel.via === 'father' || rel.via === 'mother') && rel.lca) {
    const apex = out.find((s, i) => i > 0 && i < out.length - 1 && s.id === rel.lca);
    if (apex) apex.half = rel.via;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Layout (rows and columns)

const moveOf = (s) => (s.kind === 'parent' ? 'up' : s.kind === 'child' ? 'down' : s.kind === 'spouse' ? 'side' : s.up === false ? 'down' : 'up');
const linkOf = (s) => (s.kind === 'spouse' ? 'spouse' : s.kind === 'tie' ? (s.tieType === 'foster-child-of' ? 'kafala' : 'milk') : 'blood');
const labelOf = (s, kind) => (kind === 'milk' || kind === 'kafala' ? kind : kind === 'blood' && s.other ? 'other' : null);

/**
 * Lay a path out in rows (generations) and columns.
 * opts: {expanded = false} — true shows every generation of a long path (no folds).
 * Returns {
 *   cells: [{id, index, row, col, move, first, last, peak, valley, side, half}]   (col may end in .5: a centred
 *            peak; half: 'father' | 'mother' on the shared parent of half-siblings)
 *   links: [{from, to, index, move, kind: 'blood'|'spouse'|'milk'|'kafala', dashed,
 *            label: 'milk'|'kafala'|'other'|null, upper, lower}]
 *            (upper / lower: ids of the parent-side and child-side person of a vertical link; 'other': a child from
 *            another marriage of the parent beside it)
 *   rows, cols: counts (cols = number of column slots, the last column index + 1),
 *   folds: [{from, to, count}]  inclusive row ranges drawn as one "… n generations …" row (empty when expanded),
 *   foldable: true when the path has folds when not expanded,
 *   hidden: Set of cell ids inside a fold,
 * }
 */
export function layoutPath(steps, { expanded = false } = {}) {
  const n = steps.length;
  if (!n) return { cells: [], links: [], rows: 0, cols: 0, folds: [], foldable: false, hidden: new Set() };
  const moves = steps.map((s, i) => (i ? moveOf(s) : null));

  // rows: generations relative to the first person, then shifted so the top row is 0
  const gen = [0];
  for (let i = 1; i < n; i++) gen[i] = gen[i - 1] + (moves[i] === 'up' ? -1 : moves[i] === 'down' ? 1 : 0);
  const top = Math.min(...gen);
  const row = gen.map((g) => g - top);
  const rows = Math.max(...row) + 1;

  // columns
  const col = [0];
  let c = 0;
  for (let i = 1; i < n; i++) {
    const m = moves[i];
    const pm = moves[i - 1];
    if (m === 'side') c += 1;
    else if (m === 'up' && pm === 'down') c += 1; // valley: the other parent beside the first
    else if (m === 'down' && pm === 'up') { // peak at i-1: the next line in a new column, the peak centred above both
      c += 1;
      col[i - 1] = (col[i - 2] + c) / 2;
    }
    col[i] = c;
  }

  const cells = steps.map((s, i) => ({
    id: s.id,
    index: i,
    row: row[i],
    col: col[i],
    move: moves[i],
    first: i === 0,
    last: i === n - 1,
    peak: i > 0 && i < n - 1 && moves[i] === 'up' && moves[i + 1] === 'down',
    valley: i > 0 && i < n - 1 && moves[i] === 'down' && moves[i + 1] === 'up',
    side: moves[i] === 'side' || moves[i + 1] === 'side',
    half: i > 0 && i < n - 1 && moves[i] === 'up' && moves[i + 1] === 'down' && (s.half === 'father' || s.half === 'mother') ? s.half : null,
  }));

  const links = [];
  for (let i = 1; i < n; i++) {
    const kind = linkOf(steps[i]);
    const m = moves[i];
    const a = steps[i - 1].id;
    const b = steps[i].id;
    links.push({
      from: a, to: b, index: i, move: m, kind,
      dashed: kind === 'milk' || kind === 'kafala',
      label: labelOf(steps[i], kind),
      upper: m === 'up' ? b : m === 'down' ? a : null,
      lower: m === 'up' ? a : m === 'down' ? b : null,
    });
  }

  const allFolds = foldsOf(cells, links, rows);
  const folds = expanded ? [] : allFolds;
  const hidden = new Set();
  for (const f of folds) for (const cell of cells) if (cell.row >= f.from && cell.row <= f.to) hidden.add(cell.id);
  const cols = Math.floor(Math.max(...col)) + 1;
  return { cells, links, rows, cols, folds, foldable: allFolds.length > 0, hidden };
}

/**
 * Rows to fold in a long path: every row further than FOLD_KEEP from an important person (either end, a turn, a
 * side step, either end of a milk / kafala link) — the same rows in every column, so generations stay aligned.
 */
function foldsOf(cells, links, rows) {
  if (rows < FOLD_MIN_ROWS) return [];
  const important = new Set();
  for (const c of cells) if (c.first || c.last || c.peak || c.valley || c.side) important.add(c.row);
  const byId = new Map(cells.map((c) => [c.id, c]));
  for (const l of links) if (l.label) { important.add(byId.get(l.from).row); important.add(byId.get(l.to).row); }
  const keep = new Set();
  for (const r of important) for (let d = -FOLD_KEEP; d <= FOLD_KEEP; d++) keep.add(r + d);
  const out = [];
  let start = null;
  for (let r = 0; r <= rows; r++) {
    const fold = r < rows && !keep.has(r);
    if (fold && start === null) start = r;
    if (!fold && start !== null) {
      if (r - start >= FOLD_MIN_HIDDEN) out.push({ from: start, to: r - 1, count: r - start });
      start = null;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Geometry (pixels)

/** Card size for a chart of `cols` columns in `avail` pixels: as wide as fits, between min and max. */
export function fitCardWidth(cols, avail, { min = 120, max = 184, gap = 18 } = {}) {
  const w = Math.floor((avail - gap * Math.max(0, cols - 1)) / Math.max(1, cols));
  return Math.max(min, Math.min(max, w));
}

/**
 * Pixel geometry of a layout, in an LTR coordinate space (rtl: true mirrors x so the first person is on the right).
 * dims: {cardW, cardH, gapX, gapY, labelGapY, foldH, padTop, padBottom}
 * Returns {
 *   width, height,
 *   cards: [{id, x, y, w, h, cell}],                     (w: cardW, wider for a peak alone in its row)
 *   lines: [{d, kind: 'link'|'couple'|'fold', dashed}],   SVG path data (orthogonal)
 *   knots: [{x, y}]                                       the ring on a marriage line
 *   labels: [{x, y, label}]                               centre of a label on its link: 'milk' / 'kafala' /
 *                                                         'other' (another marriage) / 'half-father' / 'half-mother'
 *                                                         (on the trunk under the shared parent of half-siblings)
 *   foldBands: [{y, h, count, from, to, x, w, cx}]        the "… n generations …" rows: x / w the box its label and
 *                                                         button are centred in (on the lines that cross the fold,
 *                                                         cx; kept inside the chart)
 * }
 */
export function chartGeometry(layout, dims = {}, { rtl = false } = {}) {
  const {
    cardW = 160, cardH = 72, gapX = 18, gapY = 44, labelGapY = 72, foldH = 84, padTop = 14, padBottom = 4,
  } = dims;
  const { cells, links, rows, folds } = layout;
  const hidden = layout.hidden || new Set();
  const pitch = cardW + gapX;
  const maxCol = cells.length ? Math.max(...cells.map((c) => c.col)) : 0;
  const width = Math.round(maxCol * pitch + cardW);
  const byId = new Map(cells.map((c) => [c.id, c]));

  // Gap below each row: wider where a label sits on a link between this row and the next.
  const labelled = new Set();
  for (const l of links) if (l.label && l.upper) labelled.add(byId.get(l.upper).row);
  for (const c of cells) if (c.half && !hidden.has(c.id)) labelled.add(c.row);
  const foldAt = new Map(folds.map((f) => [f.from, f]));

  // y of every row (hidden rows: the fold band's y)
  const rowY = [];
  const foldBands = [];
  let y = padTop;
  for (let r = 0; r < rows; r++) {
    const f = foldAt.get(r);
    if (f) {
      foldBands.push({ y, h: foldH, count: f.count, from: f.from, to: f.to });
      for (let k = f.from; k <= f.to; k++) rowY[k] = y;
      y += foldH + gapY;
      r = f.to;
      continue;
    }
    rowY[r] = y;
    y += cardH + (r < rows - 1 ? (labelled.has(r) ? labelGapY : gapY) : 0);
  }
  const height = Math.round(y + padBottom);

  const X = (lx, w = 0) => (rtl ? width - lx - w : lx);
  const r1 = (v) => Math.round(v) + 0.5;
  const left = (c) => c.col * pitch;
  const cx = (c) => X(left(c) + cardW / 2);

  // A peak alone in its row (no card within 1.5 columns) is drawn wider, centred on its trunk: the common ancestor's
  // name is the one most often long, and the room beside him is empty.
  const roomy = (c) => c.peak && !cells.some((d) => d !== c && d.row === c.row && !hidden.has(d.id) && Math.abs(d.col - c.col) < 1.5);
  const cards = [];
  for (const c of cells) {
    if (hidden.has(c.id)) continue;
    const w = roomy(c) ? Math.round(Math.min(cardW * 1.4, cardW + 44)) : cardW;
    cards.push({ id: c.id, x: Math.round(X(left(c) - (w - cardW) / 2, w)), y: rowY[c.row], w, h: cardH, cell: c });
  }

  const lines = [];
  const knots = [];
  const labels = [];
  // One bus per parent, as in the tree: every link leaving a card across columns uses the same bus height. It sits
  // high when a label hangs on one of its drops, low when the half-siblings' label sits on the trunk, a little low
  // for the second parent of a valley (so the two parents' lines stay apart), else half-way.
  const busKind = new Map();
  for (const l of links) {
    if (l.move === 'side' || hidden.has(l.from) || hidden.has(l.to)) continue;
    const up = byId.get(l.upper);
    const lo = byId.get(l.lower);
    if (up.col === lo.col) continue;
    const k = busKind.get(up.id) || { label: false, valley: false };
    if (l.label) k.label = true;
    if (lo.valley && l.lower === l.from) k.valley = true;
    busKind.set(up.id, k);
  }
  const busYOf = (up, top, gap) => {
    const k = busKind.get(up.id) || {};
    if (up.half) return r1(top + gap - Math.min(18, gap / 3));
    if (k.label) return r1(top + Math.min(18, gap / 3));
    return r1(top + gap * (k.valley ? 0.72 : 0.5));
  };
  // Trunks (parent → bus) are shared by the two links of a peak: solid unless every link using it is dashed.
  const trunks = new Map();
  for (const l of links) {
    const a = byId.get(l.from);
    const b = byId.get(l.to);
    if (hidden.has(a.id) || hidden.has(b.id)) continue;
    if (l.move === 'side') {
      const yMid = r1(rowY[a.row] + cardH / 2);
      const [lo, hi] = a.col < b.col ? [a, b] : [b, a];
      const x1 = X(left(lo) + cardW);
      const x2 = X(left(hi));
      lines.push({ d: `M${r1(x1)} ${yMid}H${r1(x2)}`, kind: 'couple', dashed: false });
      knots.push({ x: Math.round((x1 + x2) / 2), y: Math.round(rowY[a.row] + cardH / 2) });
      continue;
    }
    const up = byId.get(l.upper);
    const lo = byId.get(l.lower);
    const top = rowY[up.row] + cardH;
    const bottom = rowY[lo.row];
    if (up.col === lo.col) {
      lines.push({ d: `M${r1(cx(up))} ${r1(top)}V${r1(bottom)}`, kind: 'link', dashed: l.dashed });
      if (l.label) labels.push({ x: Math.round(cx(up)), y: Math.round((top + bottom) / 2), label: l.label });
      continue;
    }
    // Elbow: down from the parent to the bus, across, down to the child.
    const gap = bottom - top;
    const busY = busYOf(up, top, gap);
    const tr = trunks.get(up.id) || { x: cx(up), top, busY, dashed: true };
    tr.dashed = tr.dashed && l.dashed;
    trunks.set(up.id, tr);
    lines.push({ d: `M${r1(cx(up))} ${busY}H${r1(cx(lo))}V${r1(bottom)}`, kind: 'link', dashed: l.dashed });
    if (l.label) labels.push({ x: Math.round(cx(lo)), y: Math.round((busY + bottom) / 2), label: l.label });
  }
  for (const tr of trunks.values()) lines.unshift({ d: `M${r1(tr.x)} ${r1(tr.top)}V${tr.busY}`, kind: 'link', dashed: tr.dashed });
  for (const c of cells) {
    const tr = c.half && trunks.get(c.id);
    if (tr) labels.push({ x: Math.round(tr.x), y: Math.round((tr.top + tr.busY) / 2), label: `half-${c.half}` });
  }

  // Through every fold: the columns that run across it continue as a dotted line.
  for (const f of folds) {
    const above = cells.filter((c) => c.row === f.from - 1 && !hidden.has(c.id));
    for (const c of above) {
      const below = cells.find((d) => d.row === f.to + 1 && d.col === c.col);
      if (!below) continue;
      const x = r1(cx(c));
      const y1 = rowY[c.row] + cardH;
      const y2 = rowY[below.row];
      const band = foldBands.find((b) => b.from === f.from);
      lines.push({ d: `M${x} ${r1(y1)}V${r1(band.y)}M${x} ${r1(band.y + band.h)}V${r1(y2)}`, kind: 'link', dashed: false });
      lines.push({ d: `M${x} ${r1(band.y)}V${r1(band.y + band.h)}`, kind: 'fold', dashed: true });
    }
  }
  // Centre each fold's label and button on the lines that cross it (one line: on that line), inside the chart.
  for (const band of foldBands) {
    const xs = cells.filter((c) => c.row >= band.from && c.row <= band.to).map((c) => cx(c));
    const mid = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : width / 2;
    const w = Math.min(width, Math.max(2 * Math.min(mid, width - mid), FOLD_BOX_MIN));
    band.cx = Math.round(mid);
    band.x = Math.round(Math.max(0, Math.min(width - w, mid - w / 2)));
    band.w = Math.round(w);
  }

  return { width, height, cards, lines, knots, labels, foldBands };
}
