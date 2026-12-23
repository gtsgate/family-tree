// The soft shapes behind a family tree of the home page (docs/SPEC.md §7.2). Pure geometry (no DOM), from a layout of
// tree-layout.js:
//   • the foliage of its crown (canopyOf): the one full shape the layout chose (crownFor), its edge in rows of lobes, small
//     leaves strewn over it where nobody stands;
//   • the ground behind each set of brothers (clumpsOf), in their generation's colour: the outline of a distance field on a
//     grid — so it is always ONE smooth outline round exactly these people, however they are placed.
import { r1, DOME, UNDER, LOBE, coverOfAll, genHue } from './tree-layout.js';

/** A distance field on a grid of `cell` units over a box: < 0 inside what was put in it (add). */
class Field {
  constructor([x0, x1, y0, y1], cell) {
    this.x0 = x0; this.y0 = y0; this.cell = cell;
    this.nx = Math.max(2, Math.ceil((x1 - x0) / cell) + 1);
    this.ny = Math.max(2, Math.ceil((y1 - y0) / cell) + 1);
    this.v = new Float32Array(this.nx * this.ny).fill(1e4);
  }

  /** A stroke from a to b, r thick on each side; reach: how far its field is worked out. */
  add([ax, ay], [bx, by], r, reach = 24) {
    const { x0, y0, cell, nx, ny, v } = this;
    const m = r + reach;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - m - x0) / cell)); const i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + m - x0) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(ay, by) - m - y0) / cell)); const j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by) + m - y0) / cell));
    const dx = bx - ax; const dy = by - ay; const l2 = dx * dx + dy * dy || 1;
    for (let j = j0; j <= j1; j++) {
      const y = y0 + j * cell;
      for (let i = i0; i <= i1; i++) {
        const x = x0 + i * cell;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
        const d = Math.hypot(x - ax - t * dx, y - ay - t * dy) - r;
        const k = j * nx + i;
        if (d < v[k]) v[k] = d;
      }
    }
  }

  /** The field closed over every gap narrower than 2 × big (big ≥ out), its outline `out` units beyond what is in it. */
  closed(big, out) {
    const { nx, ny, cell, v } = this;
    // (how far each cell inside the shape grown by `big` is from its outside: an exact distance transform, rows then columns)
    const f = new Float32Array(nx * ny);
    for (let k = 0; k < f.length; k++) f[k] = v[k] < big ? 1e9 : 0;
    const line = (n, at, stride) => {
      const g = new Float64Array(n); const vv = new Int32Array(n); const z = new Float64Array(n + 1);
      for (let q = 0; q < n; q++) g[q] = f[at + q * stride];
      let k = 0; vv[0] = 0; z[0] = -Infinity; z[1] = Infinity;
      for (let q = 1; q < n; q++) {
        let s;
        for (;;) { const p = vv[k]; s = ((g[q] + q * q) - (g[p] + p * p)) / (2 * q - 2 * p); if (s > z[k] || k === 0) break; k--; }
        if (s <= z[k]) { vv[k] = q; z[k + 1] = Infinity; continue; }
        k++; vv[k] = q; z[k] = s; z[k + 1] = Infinity;
      }
      k = 0;
      for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = vv[k]; f[at + q * stride] = (q - p) * (q - p) + g[p]; }
    };
    for (let j = 0; j < ny; j++) line(nx, j * nx, 1);
    for (let i = 0; i < nx; i++) line(ny, i, nx);
    const c = Object.create(Field.prototype);
    Object.assign(c, this, { v: new Float32Array(nx * ny) });
    for (let k = 0; k < f.length; k++) c.v[k] = (big - out) - Math.sqrt(f[k]) * cell;
    return c;
  }

  /** What it is at (x, y): between its nodes, evenly; off its grid, far outside. */
  at(x, y) {
    const { nx, ny, v } = this;
    const i = (x - this.x0) / this.cell; const j = (y - this.y0) / this.cell;
    if (i < 0 || j < 0 || i > nx - 1.001 || j > ny - 1.001) return 1e4;
    const [a, b] = [Math.floor(i), Math.floor(j)]; const [p, q] = [i - a, j - b]; const k = b * nx + a;
    return (v[k] * (1 - p) + v[k + 1] * p) * (1 - q) + (v[k + nx] * (1 - p) + v[k + nx + 1] * p) * q;
  }

  /** Cut back where another comes near: along the middle line between the two, `air` units clear. */
  clearOf(other, air) {
    const { nx, ny, x0, y0, cell, v } = this;
    const out = Object.assign(Object.create(Field.prototype), this, { v: v.slice() });
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (v[k] < air) out.v[k] = Math.max(v[k], (v[k] - other.at(x0 + i * cell, y0 + j * cell) + air) / 2); }
    return out;
  }

  /** Its outlines at `level`: closed loops of points, each clockwise on the screen (y down) round what is inside. */
  loops(level = 0) {
    const { nx, ny, x0, y0, cell, v } = this;
    const next = new Map();
    const at = (i, j) => v[j * nx + i] - level;
    const mid = (a, b) => { const t = a / (a - b); return t < 0.02 ? 0.02 : t > 0.98 ? 0.98 : t; };
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        const m = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (d < 0 ? 8 : 0);
        if (!m || m === 15) continue;
        // (the four edges of the cell: a key each, and where the outline cuts it)
        const T = () => [(j * nx + i) * 2, x0 + (i + mid(a, b)) * cell, y0 + j * cell];
        const B = () => [((j + 1) * nx + i) * 2, x0 + (i + mid(d, c)) * cell, y0 + (j + 1) * cell];
        const L = () => [(j * nx + i) * 2 + 1, x0 + i * cell, y0 + (j + mid(a, d)) * cell];
        const R = () => [(j * nx + i + 1) * 2 + 1, x0 + (i + 1) * cell, y0 + (j + mid(b, c)) * cell];
        const seg = (p, q) => next.set(p[0], [p[1], p[2], q[0]]);
        if (m === 1) seg(T(), L()); else if (m === 2) seg(R(), T()); else if (m === 4) seg(B(), R()); else if (m === 8) seg(L(), B());
        else if (m === 3) seg(R(), L()); else if (m === 6) seg(B(), T()); else if (m === 12) seg(L(), R()); else if (m === 9) seg(T(), B());
        else if (m === 7) seg(B(), L()); else if (m === 14) seg(L(), T()); else if (m === 13) seg(T(), R()); else if (m === 11) seg(R(), B());
        else if (m === 5) { seg(T(), L()); seg(B(), R()); } else { seg(R(), T()); seg(L(), B()); }
      }
    }
    const out = [];
    while (next.size) {
      const [k0] = next.keys();
      const loop = [];
      for (let k = k0; next.has(k);) { const [x, y, n] = next.get(k); next.delete(k); loop.push([x, y]); k = n; }
      if (loop.length > 5) out.push(loop);
    }
    return out;
  }
}

/** Is a point inside a closed loop? */
const within = (loop, { x, y }) => {
  let odd = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [[ax, ay], [bx, by]] = [loop[i], loop[j]];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};
/** What a closed loop encloses: > 0 clockwise (y down), < 0 the other way round — a hole. */
const areaOf = (loop) => loop.reduce((s, p, i) => { const q = loop[(i + 1) % loop.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** n points of a closed loop, evenly spaced along it — or, given steps, spaced by them (cycled). */
function walk(loop, steps) {
  const L = [0];
  for (let i = 0; i < loop.length; i++) { const p = loop[i]; const q = loop[(i + 1) % loop.length]; L.push(L[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const total = L[loop.length];
  const list = [];
  let sum = 0;
  for (let i = 0; sum < total - steps[0] * 0.5; i++) { list.push(sum); sum += steps[i % steps.length]; }
  const k = total / sum;
  let i = 0;
  return list.map((s) => {
    const x = s * k;
    while (i < loop.length - 1 && L[i + 1] < x) i++;
    const p = loop[i]; const q = loop[(i + 1) % loop.length]; const t = (x - L[i]) / ((L[i + 1] - L[i]) || 1);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  });
}
/** A closed loop as one smooth path. */
function smoothPath(loop, step = 9) {
  const p = walk(loop, [step]);
  if (p.length < 3) return '';
  const m = (a, b) => `${r1((a[0] + b[0]) / 2)} ${r1((a[1] + b[1]) / 2)}`;
  const n = p.length;
  return `M${m(p[n - 1], p[0])}${p.map((q, i) => `Q${r1(q[0])} ${r1(q[1])} ${m(q, p[(i + 1) % n])}`).join('')}Z`;
}
/** A closed loop (clockwise) as the edge of foliage: lobes side by side along it, all outward, of uneven sizes round `size`, none higher than `high`. */
function lobesPath(loop, size, high) {
  const p = walk(loop, [1, 1.36, 0.82, 1.2, 0.74, 1.28, 0.94].map((k) => k * size));
  const n = p.length;
  return `M${r1(p[0][0])} ${r1(p[0][1])}${p.map((q, i) => {
    const s = p[(i + 1) % n]; const c = Math.hypot(s[0] - q[0], s[1] - q[1]) || 1; const h = Math.min(high, c * (0.3 - 0.03 * (i % 3)));
    const r = r1((c * c / 4 + h * h) / (2 * h));
    return `A${r} ${r} 0 0 1 ${r1(s[0])} ${r1(s[1])}`;
  }).join('')}Z`;
}

/** The strokes a person's shape is made of: [a, b, r]. */
function strokesOf(it) {
  if (it.kind === 'leaf') {
    const [ax, ay] = it.axis; const [x, y] = it.base; const r = it.H * 0.42;
    return [[[x + ax * r * 0.8, y + ay * r * 0.8], [x + ax * (it.L - r * 1.1), y + ay * (it.L - r * 1.1)], r]];
  }
  const r = Math.min(it.h, it.w) / 2;
  return [[[it.x - it.w / 2 + r, it.y], [it.x + it.w / 2 - r, it.y], r]];
}
const boxOf = (strokes, m) => {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [a, b, r] of strokes) { x0 = Math.min(x0, a[0] - r, b[0] - r); x1 = Math.max(x1, a[0] + r, b[0] + r); y0 = Math.min(y0, a[1] - r, b[1] - r); y1 = Math.max(y1, a[1] + r, b[1] + r); }
  return [x0 - m, x1 + m, y0 - m, y1 + m];
};

/**
 * The clump of each set of brothers: ONE smooth outline round their leaves and tags (each with his wives' pills), joined
 * along the wood that carries them, the gaps between them filled — but for those somebody else stands in —, and clear of any
 * other of its colour: two sets of cousins side by side are two patches.
 * → [{b: the bunch's place in lay.bunches, depth, d}]
 */
export function clumpsOf(lay, { pad = 4.5, cell = 2.5, big = 13, air = 2.4 } = {}) {
  const sets = [];
  lay.bunches.forEach((bunch, b) => {
    const people = bunch.members.filter((m) => m.x !== undefined && !m.onTrunk);
    if (!people.length || bunch.depth < 2) return; // (the children of the man at the top of the trunk: his trunk groups them)
    const strokes = people.flatMap((m) => [m, ...(m.wives || [])].flatMap(strokesOf));
    const wood = [];
    const line = bunch.line;
    for (let i = 1; i < line.length; i++) wood.push([line[i - 1], line[i], 2.4]);
    for (const arm of bunch.arms) for (let i = 1; i < arm.length; i++) wood.push([arm[i - 1], arm[i], 2.4]);
    const f = new Field(boxOf([...strokes, ...wood], big + 6), cell);
    for (const [p, q, r] of [...strokes, ...wood]) f.add(p, q, r, big + 4);
    const own = new Set([bunch.father, ...people.flatMap((m) => [m, ...(m.wives || [])])]);
    const others = lay.items.filter((it) => it.x !== undefined && !own.has(it));
    // (a hole stays open only for somebody who stands in it)
    const loops = (g) => g.loops().filter((l) => (areaOf(l) < 0 ? others.some((it) => within(l, it)) : areaOf(l) > 60));
    let ground = null;
    for (const gaps of [big, big * 0.7, big * 0.5, pad]) {
      ground = f.closed(gaps, pad);
      const round = loops(ground);
      if (!others.some((it) => round.filter((l) => within(l, it)).length % 2)) break;
    }
    sets.push({ b, depth: people[0].depth, ground, loops, box: [ground.x0, ground.x0 + ground.nx * cell, ground.y0, ground.y0 + ground.ny * cell] });
  });
  const meet = (p, q) => p !== q && genHue(p.depth) === genHue(q.depth) && p.box[0] < q.box[1] && q.box[0] < p.box[1] && p.box[2] < q.box[3] && q.box[2] < p.box[3];
  return sets.map((p) => {
    const ground = sets.filter((q) => meet(p, q)).reduce((g, q) => g.clearOf(q.ground, air), p.ground);
    return { b: p.b, depth: p.depth, d: p.loops(ground).map((l) => smoothPath(l, 8)).join('') };
  }).filter((c) => c.d);
}

/** Half a crown's height at x, over (−1) or under (1) where its curve starts: `inset` units inside its edge (−1: outside). */
const reachOf = ({ x, a, up, down }, k, px, inset = 0) => {
  const [b, [p]] = k < 0 ? [up, DOME] : [down, UNDER];
  const u = Math.abs(px - x) / (a - inset);
  return u >= 1 ? -1 : (b - inset) * Math.pow(1 - Math.pow(u, p), 1 / p);
};
/** The outline of a crown (tree-layout.js crownFor) as a loop of points, clockwise: `inset` units inside its edge, moved by (dx, dy). */
function crownLoop(c, inset = 0, dx = 0, dy = 0) {
  const loop = [];
  const N = 48;
  for (const [y, b, k, [p]] of [[c.top, c.up, -1, DOME], [c.foot, c.down, 1, UNDER]]) {
    for (let i = 0; i <= N; i++) {
      const t = Math.PI * i / N; const [q, s] = [Math.cos(t), Math.sin(t)];
      loop.push([c.x + dx + k * (c.a - inset) * Math.sign(q) * Math.pow(Math.abs(q), 2 / p), y + dy + k * (b - inset) * Math.pow(s, 2 / p)]);
    }
  }
  return loop;
}

/**
 * The crown of a tree (tree-layout.js crownFor) as foliage: its edge a row of lobes, a second and a third inside it, nearer
 * to the light — and where nobody stands, small leaves strewn evenly: no bare ground.
 * → [{d, layer: 0 | 1 | 2 | 'leaves'}]
 */
export function canopyOf(lay) {
  const c = lay.crown;
  if (!c) return [];
  const around = 2 * (c.foot - c.top) + Math.PI * (c.a + (c.up + c.down) / 2);
  const size = Math.max(22, Math.min(50, around / 26));
  const deep = Math.min(1, c.a / 110); // (a small crown: thinner rims)
  const out = [[0, 0, 0], [9, -2, -3], [23, -5, -8]].map(([inset, dx, dy], layer) => ({
    layer, d: lobesPath(crownLoop(c, inset * deep, dx * deep, dy * deep), size * (1 - layer * 0.07), LOBE * (1 - layer * 0.12)),
  }));
  const taken = coverOfAll(lay, 7);
  const marks = [];
  const [sx, sy] = [46, 34];
  for (let j = 0, y = c.y0 + 34 * deep; y < c.y1 - 22 * deep; j++, y += sy) {
    for (let i = -Math.ceil(c.a / sx) - 1; i <= c.a / sx + 1; i++) {
      const n = Math.abs(i * 7 + j * 13) % 11; // (evenly strewn, not in rows)
      const px = c.x + (i + (j % 2) / 2) * sx + (n - 5) * 1.7; const py = y + ((n * 5) % 11 - 5) * 1.5;
      const k = 0.85 + ((n * 3) % 11) * 0.04;
      if (py < c.top - reachOf(c, -1, px, 30 * deep) || py > c.foot + reachOf(c, 1, px, 26 * deep) || reachOf(c, -1, px, 30 * deep) < 0) continue;
      if (taken.some(([x0, x1, y0, y1]) => px + 9 * k > x0 && px - 9 * k < x1 && py + 2 > y0 && py - 10 * k < y1)) continue;
      // (two or three of them out of one point, fanned round `turn`)
      const turn = -Math.PI / 2 + (n - 5) * 0.16;
      for (const [da, l] of n % 3 ? [[-0.72, 9.5], [0.62, 8.5]] : [[-0.95, 8], [0, 10], [0.95, 8]]) {
        const [cx, cy] = [Math.cos(turn + da) * l * k, Math.sin(turn + da) * l * k]; const [nx, ny] = [-cy * 0.36, cx * 0.36];
        marks.push(`M${r1(px)} ${r1(py)}q${r1(cx * 0.5 + nx)} ${r1(cy * 0.5 + ny)} ${r1(cx)} ${r1(cy)}q${r1(-cx * 0.5 - nx)} ${r1(-cy * 0.5 - ny)} ${r1(-cx)} ${r1(-cy)}Z`);
      }
    }
  }
  if (marks.length) out.push({ layer: 'leaves', d: marks.join('') });
  return out;
}
