// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Track geometry (vector) and the infrared reflectance image the line sensors sample.
// Units: millimetres. World frame: x to the right, y up, angles counter-clockwise from +x, in radians.
//
// track-v3: the floor carries line PIECES placed anywhere (apart, crossing, closed, a grid of lines). A piece is a
// chain of shaped segments from a start point (straight to a point, an arc with a "bulge", a cubic Bezier, free-hand
// points), or a circle, or a grid. The core flattens every piece into polylines ("runs") with deterministic maths
// (dmath) and paints them into the floor image; a segment with style "none" is a gap: no paint, but it still counts as
// "on the line" for the off-line rule. There is no route order any more: a run is completed by touching the finish.

import { hypot, clamp, sqrt, sincos, atan2, PI, TAU } from './dmath.js';
const abs = Math.abs;

/** Flattening tolerance: largest gap between a curve and its chords, mm. Step on a curve of radius R: sqrt(8 eps R). */
const EPS = 0.1;
const MAX_POINTS = 4000; // per shape, a guard against absurd input

/** Line style of one segment, with the piece's defaults filled in. */
function styleOf(seg, piece) {
  return {
    style: seg.style || piece.style || 'solid',
    width: seg.width ?? piece.width ?? 20,
    ink: seg.ink ?? piece.ink ?? 'black',
    dash: seg.dash ?? piece.dash ?? 40,
    gap: seg.gap ?? piece.gap ?? 30,
  };
}

/** Arc from p0 to p1 with bulge b = tan(theta / 4) (theta = angle at the centre, + = counter-clockwise, as DXF). */
export function arcGeometry(p0, p1, b) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], c = hypot(dx, dy);
  if (!c || !b) return null;
  const ux = dx / c, uy = dy / c;
  const h = c * (1 - b * b) / (4 * b);               // signed distance from the chord's middle to the centre (left +)
  const cx = (p0[0] + p1[0]) / 2 - uy * h, cy = (p0[1] + p1[1]) / 2 + ux * h;
  const r = c * (1 + b * b) / (4 * abs(b));
  const theta = 4 * atan2(b, 1);
  const a0 = atan2(p0[1] - cy, p0[0] - cx);
  return { cx, cy, r, theta, a0, length: r * abs(theta) };
}
/** Points along an arc (excluding p0, ending exactly on p1). */
function arcPoints(p0, p1, b) {
  const g = arcGeometry(p0, p1, b);
  if (!g) return [p1];
  const step = Math.max(0.5, sqrt(8 * EPS * g.r));
  const n = Math.min(MAX_POINTS, Math.max(1, Math.ceil(g.length / step)));
  const out = [];
  for (let k = 1; k < n; k++) {
    const [sn, cs] = sincos(g.a0 + g.theta * k / n);
    out.push([g.cx + g.r * cs, g.cy + g.r * sn]);
  }
  out.push([p1[0], p1[1]]);
  return out;
}
/** Points along a cubic Bezier p0, c1, c2, p1 (excluding p0, ending exactly on p1). */
function cubicPoints(p0, c1, c2, p1) {
  const poly = hypot(c1[0] - p0[0], c1[1] - p0[1]) + hypot(c2[0] - c1[0], c2[1] - c1[1]) + hypot(p1[0] - c2[0], p1[1] - c2[1]);
  const n = Math.min(MAX_POINTS, Math.max(1, Math.ceil(poly / 4)));
  const out = [];
  for (let k = 1; k < n; k++) {
    const t = k / n, u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    out.push([a * p0[0] + b * c1[0] + c * c2[0] + d * p1[0], a * p0[1] + b * c1[1] + c * c2[1] + d * p1[1]]);
  }
  out.push([p1[0], p1[1]]);
  return out;
}

/** One polyline with a style per segment and cumulative length (dash phase runs along it). */
// src[i]: which segment of the piece (index in piece.segs) drew polyline segment i; -1 for circles and grids
function newRun(piece, index) { return { pts: [], seg: [], src: [], s: [0], length: 0, piece: index }; }
function addPoint(run, p, st, k = -1) {
  const last = run.pts[run.pts.length - 1];
  if (last) {
    if (last[0] === p[0] && last[1] === p[1]) return; // skip zero-length segments
    run.seg.push(st); run.src.push(k);
    run.length += hypot(p[0] - last[0], p[1] - last[1]);
    run.s.push(run.length);
  }
  run.pts.push([p[0], p[1]]);
}

/** End point and heading (radians) at the end of a chain piece, or null (grids and circles have no end). */
export function pieceEnd(piece) {
  const r = flattenPiece(piece, 0)[0];
  if (!r || piece.grid || piece.circle || r.pts.length < 1) return null;
  const n = r.pts.length, p = r.pts[n - 1];
  if (n < 2) return { x: p[0], y: p[1], dir: null };
  const q = r.pts[n - 2];
  return { x: p[0], y: p[1], dir: atan2(p[1] - q[1], p[0] - q[0]) };
}

/** Cell size of a grid piece: [along its direction, across it] (mm). cell_w_mm absent = a square cell. */
export function gridCell(g) {
  const u = g.cell_mm || 300;
  return [u, g.cell_w_mm || u];
}

/** Flattens one piece into runs. */
export function flattenPiece(piece, index = 0) {
  if (piece.grid) {
    const g = piece.grid, [sn, cs] = sincos((g.angle_deg || 0) * PI / 180), st = styleOf({}, piece);
    const [cu, cv] = gridCell(g), cols = Math.max(1, g.cols | 0), rows = Math.max(1, g.rows | 0);
    const at = (i, j) => [g.origin[0] + cs * i * cu - sn * j * cv, g.origin[1] + sn * i * cu + cs * j * cv];
    const runs = [];
    for (let j = 0; j <= rows; j++) { const r = newRun(piece, index); addPoint(r, at(0, j), st); addPoint(r, at(cols, j), st); runs.push(r); }
    for (let i = 0; i <= cols; i++) { const r = newRun(piece, index); addPoint(r, at(i, 0), st); addPoint(r, at(i, rows), st); runs.push(r); }
    return runs;
  }
  if (piece.circle) {
    const { center, r_mm: R } = piece.circle, st = styleOf({}, piece), run = newRun(piece, index);
    const step = Math.max(0.5, sqrt(8 * EPS * R)), n = Math.min(MAX_POINTS, Math.max(8, Math.ceil(TAU * R / step)));
    for (let k = 0; k <= n; k++) {
      const [sn, cs] = sincos(TAU * (k % n) / n);
      addPoint(run, k === n ? run.pts[0] : [center[0] + R * cs, center[1] + R * sn], st);
    }
    run.closed = true;
    return [run];
  }
  const run = newRun(piece, index);
  let pen = piece.from;
  if (!pen) return [run];
  run.pts.push([pen[0], pen[1]]);
  (piece.segs || []).forEach((seg, k) => {
    const st = styleOf(seg, piece);
    let pts;
    if (seg.line) pts = [seg.line];
    else if (seg.arc) pts = arcPoints(pen, seg.arc, seg.bulge || 0);
    else if (seg.cubic) pts = cubicPoints(pen, seg.cubic[0], seg.cubic[1], seg.cubic[2]);
    else pts = seg.points || [];
    for (const p of pts) addPoint(run, p, st, k);
    if (pts.length) pen = pts[pts.length - 1];
  });
  return [run];
}

/** All runs of a track (every piece flattened). */
export function flattenTrack(track) {
  const runs = [];
  (track.pieces || []).forEach((p, i) => runs.push(...flattenPiece(p, i)));
  return runs;
}

/** Closest point on segment ab to p: returns [t in 0..1, distance squared]. */
function closestOnSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let t = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = clamp(t, 0, 1);
  const qx = ax + t * dx - px, qy = ay + t * dy - py;
  return [t, qx * qx + qy * qy];
}

/**
 * Spatial index of all segments of all runs (buckets of `cell` mm), so the nearest line is found without looking at
 * every segment of a big track.
 */
export class LineIndex {
  constructor(runs, cell = 100) {
    this.runs = runs; this.cell = cell; this.map = new Map();
    runs.forEach((r, ri) => {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i], b = r.pts[i + 1];
        const x0 = Math.floor(Math.min(a[0], b[0]) / cell), x1 = Math.floor(Math.max(a[0], b[0]) / cell);
        const y0 = Math.floor(Math.min(a[1], b[1]) / cell), y1 = Math.floor(Math.max(a[1], b[1]) / cell);
        for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
          const k = cx * 100003 + cy;
          let list = this.map.get(k); if (!list) this.map.set(k, list = []);
          list.push(ri, i);
        }
      }
    });
  }
  /**
   * Nearest point of any line within maxDist of (x, y): {dist, run, i, t, x, y, dir}; dist = Infinity if none.
   * Ties go to the first segment found (runs and segments are visited in a fixed order: deterministic).
   */
  nearest(x, y, maxDist) {
    const c = this.cell, k0 = Math.ceil(maxDist / c);
    const cx0 = Math.floor(x / c), cy0 = Math.floor(y / c);
    let best = { dist: Infinity }, bd2 = maxDist * maxDist;
    // a wide search walks every bucket (in insertion order: fixed) instead of every cell of a huge square
    const lists = (2 * k0 + 1) ** 2 > this.map.size ? this.map.values() : null;
    const cells = lists ? null : [];
    if (cells) for (let cx = cx0 - k0; cx <= cx0 + k0; cx++) for (let cy = cy0 - k0; cy <= cy0 + k0; cy++) cells.push(this.map.get(cx * 100003 + cy));
    for (const list of lists || cells) {
      if (!list) continue;
      for (let n = 0; n < list.length; n += 2) {
        const ri = list[n], i = list[n + 1]; // a segment in several buckets is just measured again
        const r = this.runs[ri], a = r.pts[i], b = r.pts[i + 1];
        const [t, d2] = closestOnSegment(x, y, a[0], a[1], b[0], b[1]);
        if (d2 < bd2 || (d2 === bd2 && best.dist === Infinity)) {
          bd2 = d2;
          best = { dist: d2, run: ri, i, t, x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dir: atan2(b[1] - a[1], b[0] - a[0]) };
        }
      }
    }
    if (best.dist !== Infinity) best.dist = sqrt(best.dist);
    return best;
  }
}

/**
 * Infrared reflectance image of the floor, 1 cell per `res` mm, values 0..255 (= reflectance 0..1).
 * Rasterised here in plain JS (not with a canvas): canvas anti-aliasing differs between browsers and would break
 * determinism.
 */
export class FloorImage {
  constructor(track, res = 1, runs = flattenTrack(track)) {
    this.res = res;
    this.w = Math.ceil(track.size.w / res);
    this.h = Math.ceil(track.size.h / res);
    this.data = new Uint8Array(this.w * this.h);
    this.data.fill(Math.round(clamp(track.floor.ir, 0, 1) * 255));
    for (const run of runs) {
      for (let i = 0; i < run.pts.length - 1; i++) {
        const st = run.seg[i];
        if (!st || st.style === 'none') continue;
        this.paintSegment(run.pts[i], run.pts[i + 1], run.s[i], st, track);
      }
    }
  }

  paintSegment(a, b, s0, st, track) {
    const ink = track.inks[st.ink] || { ir: 0.05 };
    const val = Math.round(clamp(ink.ir, 0, 1) * 255);
    const half = st.width / 2;
    const r = this.res;
    const x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - half) / r));
    const x1 = Math.min(this.w - 1, Math.ceil((Math.max(a[0], b[0]) + half) / r));
    const y0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - half) / r));
    const y1 = Math.min(this.h - 1, Math.ceil((Math.max(a[1], b[1]) + half) / r));
    const segLen = hypot(b[0] - a[0], b[1] - a[1]);
    const period = st.style === 'dashed' ? (st.dash + st.gap) : 0;
    for (let cy = y0; cy <= y1; cy++) {
      const py = (cy + 0.5) * r;
      for (let cx = x0; cx <= x1; cx++) {
        const px = (cx + 0.5) * r;
        const [t, d2] = closestOnSegment(px, py, a[0], a[1], b[0], b[1]);
        if (d2 > half * half) continue;
        if (period > 0) {
          const s = s0 + t * segLen;
          if (s - Math.floor(s / period) * period >= st.dash) continue;
        }
        this.data[cy * this.w + cx] = val;
      }
    }
  }

  /** Reflectance 0..1 at (x, y) mm; outside the field returns the value of the nearest edge cell. */
  at(x, y) {
    const cx = clamp(Math.floor(x / this.res), 0, this.w - 1);
    const cy = clamp(Math.floor(y / this.res), 0, this.h - 1);
    return this.data[cy * this.w + cx] / 255;
  }
}

/**
 * Lamp kinds: infrared seen by the line sensors per lux of visible light on the floor, in the normalised signal
 * units of the eyes (1 = a white floor right under the eye). Lux is weighted by the human eye; the sensors see near
 * infrared (~950 nm), so the same lux gives very different infrared by lamp kind:
 * - sun: anchor, ASSUMED: sun through a window, ~50 000 lux, = 0.4 (the top of the "room light" slider).
 * - incandescent / halogen: black body 2800 K / 3000 K vs the sun as a 5800 K black body, near infrared 800-1100 nm
 *   per lux: 6.25x / 4.9x the sun (Planck law weighted by the CIE V(lambda) curve; see the project notes).
 * - fluorescent: ~2 % of incandescent, ASSUMED (measured 400-1100 nm irradiance per lux is close to LED, npj
 *   Heritage Science 2022 table 1; its near-infrared share is not known).
 * - led: 0, white LEDs have no significant near infrared (TI app note SBAA615).
 * flicker: depth of the 100 Hz flicker given to a new lamp of this kind (mains 50 Hz x 2; magnetic ballast 20-45 %,
 * US DOE flicker review). The core keeps each lamp's own flicker value; the screen does not show it.
 */
export const LAMP_KINDS = {
  led: { irPerLux: 0, flicker: 0.3 },
  fluorescent: { irPerLux: 1e-6, flicker: 0.3 },
  halogen: { irPerLux: 4e-5, flicker: 0.3 },
  incandescent: { irPerLux: 5e-5, flicker: 0.3 },
  sun: { irPerLux: 8e-6, flicker: 0 },
};
/** Infrared level a lamp adds inside its circle (signal units). */
export function lampLevel(L) {
  if (L.lux === undefined) return L.level || 0; // track-v1 lamp not upgraded (the app upgrades on load)
  return L.lux * (LAMP_KINDS[L.kind]?.irPerLux ?? 0);
}

/** Ambient infrared light at (x, y), time t (s): DC from sun zones and lamps + 100 Hz lamp flicker. */
export function ambientAt(track, x, y, t, sin2pi100t) {
  const env = track.ambient || { dc: 0 };
  let a = env.dc || 0;
  for (const L of track.lights || []) {
    const dx = x - L.x, dy = y - L.y;
    if (dx * dx + dy * dy > L.r * L.r) continue;
    a += lampLevel(L) * (1 + (L.flicker || 0) * sin2pi100t);
  }
  return a;
}

/**
 * Finish line: a checkered band across the way, a shape of its own in world coordinates (not a point of the
 * route), so it keeps working when a track is made of several separate pieces.
 * finish = {x, y, theta (deg, the direction a robot crosses it), length (mm across), depth (mm along)}.
 * @returns rectangle {cx, cy, ux, uy, hu, hv}: centre, unit axis along theta, half sizes along u and across (v).
 */
export const FINISH_DEFAULTS = { length: 240, depth: 40 };
export function finishRect(f) {
  const [s, c] = sincos((f.theta || 0) * PI / 180);
  return { cx: f.x, cy: f.y, ux: c, uy: s, hu: (f.depth || FINISH_DEFAULTS.depth) / 2, hv: (f.length || FINISH_DEFAULTS.length) / 2 };
}
/** True when two rectangles {cx, cy, ux, uy, hu, hv} overlap (separating axis test, touching counts). */
export function rectsTouch(a, b) {
  const dx = b.cx - a.cx, dy = b.cy - a.cy;
  for (const [ax, ay] of [[a.ux, a.uy], [-a.uy, a.ux], [b.ux, b.uy], [-b.uy, b.ux]]) {
    const ra = a.hu * abs(a.ux * ax + a.uy * ay) + a.hv * abs(-a.uy * ax + a.ux * ay);
    const rb = b.hu * abs(b.ux * ax + b.uy * ay) + b.hv * abs(-b.uy * ax + b.ux * ay);
    if (abs(dx * ax + dy * ay) > ra + rb) return false;
  }
  return true;
}
