// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// TrackDoc helpers (document layer, pure: no DOM, no wall clock). See schemas/track-v3.schema.json.
//
// track-v2 added: lamps by kind and lux on the floor (the core turns lux into infrared per kind, LAMP_KINDS), and an
// optional finish line {x, y, theta, length, depth}, at most one per track.
// track-v3: the lines on the floor are PIECES placed anywhere, not one route: each piece is a chain of shaped
// segments from a start point (line, arc with bulge, cubic Bezier, free-hand points), or a circle, or a grid of lines.
// A run is completed by touching the finish line only.

import { LAMP_KINDS } from '../core/track.js';
import { hypot, atan2, PI } from '../core/dmath.js';

export const TRACK_FORMAT = 'track-v3';

/** The lamp kinds a student picks from, in menu order, with Vietnamese names and a typical floor light. */
export const LAMP_KIND_LIST = [
  { kind: 'led', label: 'Đèn LED', lux: 500 },
  { kind: 'fluorescent', label: 'Đèn huỳnh quang (đèn tuýp)', lux: 500 },
  { kind: 'incandescent', label: 'Bóng sợi đốt', lux: 2000 },
  { kind: 'halogen', label: 'Đèn halogen', lux: 2000 },
  { kind: 'sun', label: 'Nắng chiếu qua cửa sổ', lux: 50000 },
];
export const lampKindLabel = k => LAMP_KIND_LIST.find(x => x.kind === k)?.label || k;

/** A new lamp of a kind, with the typical light for that kind. */
export function newLamp(id, x, y, kind = 'incandescent') {
  const k = LAMP_KIND_LIST.find(e => e.kind === kind) || LAMP_KIND_LIST[2];
  return { id, x, y, r: 200, kind: k.kind, lux: k.lux, flicker: LAMP_KINDS[k.kind].flicker };
}

/**
 * A finish line across the last segment of the route, 50 mm before its end (so it lies on the line), or null when the
 * route is too short. Older tracks finished at the end of the route; they get this line when upgraded, so they still
 * have somewhere to finish (a run ends only on a finish line now). The line is a normal one: it can be moved or removed.
 */
export function finishAtRouteEnd(track) {
  const pts = track.route ? track.route.strokes.flatMap(s => s.points) : [];
  if (pts.length < 2) return null;
  const [x1, y1] = pts.at(-1);
  let k = pts.length - 2; while (k > 0 && pts[k][0] === x1 && pts[k][1] === y1) k--;
  const [x0, y0] = pts[k], L = hypot(x1 - x0, y1 - y0);
  if (!L) return null;
  const d = Math.min(50, L / 2), r1 = v => Math.round(v * 10) / 10;
  return { x: r1(x1 - (x1 - x0) / L * d), y: r1(y1 - (y1 - y0) / L * d), theta: Math.round(atan2(y1 - y0, x1 - x0) * 180 / PI), length: 240, depth: 40 };
}

/**
 * Upgrades older track documents to the current format. track-v1 lamps had an infrared level with no unit; they
 * become incandescent lamps (the kind that gives most infrared, as the old lamp was meant) with the lux giving the
 * same level. They finished at the end of the route: they get a finish line there. Unknown formats throw (with a
 * Vietnamese message).
 */
export function upgradeTrack(doc) {
  if (doc.format === TRACK_FORMAT) return doc;
  if (doc.format === 'track-v2') return v2toV3(doc);
  if (doc.format !== 'track-v1') throw new Error(`Không đọc được định dạng sân "${doc.format}"`);
  const out = { ...doc, format: 'track-v2' };
  if (doc.lights) {
    const k = LAMP_KINDS.incandescent.irPerLux;
    out.lights = doc.lights.map(({ level, ...L }) => ({ ...L, kind: 'incandescent', lux: Math.round((level || 0) / k), flicker: L.flicker ?? 0 }));
  }
  if (!out.finish) { const f = finishAtRouteEnd(out); if (f) out.finish = f; }
  return v2toV3(out);
}

/**
 * track-v2 -> v3: the one route (strokes joined end to end) becomes one piece starting at the first point; each stroke
 * becomes a segment of free-hand points with its own style (the joint between two strokes takes the later stroke's
 * style, exactly as the route did), so the floor image and every run stay the same.
 */
function v2toV3(doc) {
  const { route, ...rest } = doc;
  const strokes = route?.strokes || [];
  const out = { ...rest, format: TRACK_FORMAT, pieces: [] };
  const first = strokes.find(s => s.points.length);
  if (first) {
    const width = first.width ?? 20, ink = first.ink ?? 'black';
    out.pieces.push({
      id: 'p1', from: first.points[0].slice(), width, ink,
      segs: strokes.map(st => {
        const seg = { style: st.style || 'solid', points: st.points.map(p => p.slice()) };
        if ((st.width ?? 20) !== width) seg.width = st.width;
        if ((st.ink ?? 'black') !== ink) seg.ink = st.ink;
        if (st.style === 'dashed') { seg.dash = st.dash; seg.gap = st.gap; }
        return seg;
      }),
    });
  }
  return out;
}
