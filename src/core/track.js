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

import { hypot, clamp, sqrt, sincos, PI } from './dmath.js';
const abs = Math.abs;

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
