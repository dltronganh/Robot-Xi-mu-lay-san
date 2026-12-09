// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Track geometry (vector) and the infrared reflectance image the line sensors sample.
// Units: millimetres. World frame: x to the right, y up, angles counter-clockwise from +x, in radians.
//
// The route (where the robot is meant to go, used for scoring) is kept separate from the paint on the floor: a
// stroke with style "none" is part of the route but leaves no mark (a gap), "dashed" paints only the dash parts.

import { hypot, clamp, sqrt } from './dmath.js';

/**
 * Flattens TrackDoc.route.strokes into one polyline with cumulative arc length.
 * @returns {{pts:number[][], s:number[], seg:object[], length:number}}
 */
export function buildRoute(track) {
  const pts = [];
  const seg = []; // style of segment i (pts[i] -> pts[i+1])
  for (const st of track.route.strokes) {
    // Strokes are consecutive: the segment joining a stroke to the previous one takes the new stroke's style.
    for (const p of st.points) {
      const last = pts[pts.length - 1];
      if (last && last[0] === p[0] && last[1] === p[1]) continue; // skip zero-length segments
      if (last) seg.push(st);
      pts.push([p[0], p[1]]);
    }
  }
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, s, seg, length: s[s.length - 1] || 0 };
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
 * Projects point p onto the route, searching only segments whose arc range overlaps [sCenter - win, sCenter + win].
 * The window stops a robot from "jumping" to a parallel branch of a self-drawn track ([CB] §6).
 * @returns {{s:number, dist:number}}
 */
export function projectOnRoute(route, px, py, sCenter, win) {
  let best = { s: 0, dist: Infinity };
  const lo = sCenter - win, hi = sCenter + win;
  for (let i = 0; i < route.pts.length - 1; i++) {
    if (route.s[i + 1] < lo || route.s[i] > hi) continue;
    const a = route.pts[i], b = route.pts[i + 1];
    const [t, d2] = closestOnSegment(px, py, a[0], a[1], b[0], b[1]);
    if (d2 < best.dist) best = { s: route.s[i] + t * (route.s[i + 1] - route.s[i]), dist: d2 };
  }
  best.dist = best.dist === Infinity ? Infinity : sqrt(best.dist);
  return best;
}

/**
 * Infrared reflectance image of the floor, 1 cell per `res` mm, values 0..255 (= reflectance 0..1).
 * Rasterised here in plain JS (not with a canvas): canvas anti-aliasing differs between browsers and would break
 * determinism.
 */
export class FloorImage {
  constructor(track, res = 1) {
    this.res = res;
    this.w = Math.ceil(track.size.w / res);
    this.h = Math.ceil(track.size.h / res);
    this.data = new Uint8Array(this.w * this.h);
    this.data.fill(Math.round(clamp(track.floor.ir, 0, 1) * 255));
    const route = buildRoute(track);
    for (let i = 0; i < route.pts.length - 1; i++) {
      const st = route.seg[i];
      if (!st || st.style === 'none') continue;
      this.paintSegment(route.pts[i], route.pts[i + 1], route.s[i], st, track);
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

/** Ambient infrared light at (x, y), time t (s): DC from sun zones and lamps + 100 Hz lamp flicker. */
export function ambientAt(track, x, y, t, sin2pi100t) {
  const env = track.ambient || { dc: 0 };
  let a = env.dc || 0;
  for (const L of track.lights || []) {
    const dx = x - L.x, dy = y - L.y;
    if (dx * dx + dy * dy > L.r * L.r) continue;
    a += L.level * (1 + (L.flicker || 0) * sin2pi100t);
  }
  return a;
}
