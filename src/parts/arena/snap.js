// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Snapping for the precise drawing tools (pure functions, no DOM: tested in tests/core.tests.js).
//
// Kinds of snap, each switched on or off by the student: End (the ends of the pieces already drawn, and the first point
// of the line being drawn, to close a loop), Angle (steps of 15 degrees, measured from the previous segment like polar
// tracking, or from the x axis for the first one), Length (steps the user sets, 100 mm unless changed) and Grid (the hidden grid points). Order
// when several apply: End first (joining lines is what matters most), then Angle with Length (or with the grid step as
// the length step, so straight lines along the axes still end on the grid), then Grid alone. Shift: no snapping.

export const ANGLE_STEP = 15;  // degrees
export const LENGTH_STEP = 100; // mm, the default of the length snap (the user may set another)

const rad = d => d * Math.PI / 180;
const deg = r => r * 180 / Math.PI;
/** Angle in degrees wrapped to (-180, 180]. */
export function wrapDeg(d) { d = ((d % 360) + 360) % 360; return d > 180 ? d - 360 : d; }

/**
 * Where the next point goes.
 * @param raw [x, y] pointer in mm      @param pen [x, y] the last point placed (null for the first point)
 * @param prevDir heading of the previous segment (radians) or null   @param ends [[x, y], ...] points to snap to
 * @param o {end, angle, length, grid (booleans), gridStep (mm), lengthStep (mm, default LENGTH_STEP), endTol (mm), free (Shift)}
 * @returns {x, y, kind: 'end' | 'angle' | 'grid' | 'length' | 'free', len, turn (deg, + = left), dir (deg)}
 */
export function snapPoint(raw, pen, prevDir, ends, o) {
  const out = (x, y, kind) => {
    const r = { x, y, kind };
    if (pen) {
      const dx = x - pen[0], dy = y - pen[1];
      r.len = Math.hypot(dx, dy);
      r.dir = deg(Math.atan2(dy, dx));
      r.turn = prevDir === null || prevDir === undefined ? null : wrapDeg(r.dir - deg(prevDir));
    }
    return r;
  };
  if (o.free) return out(Math.round(raw[0]), Math.round(raw[1]), 'free');
  if (o.end) {
    let best = null, bd = o.endTol;
    for (const e of ends) {
      const d = Math.hypot(e[0] - raw[0], e[1] - raw[1]);
      if (d <= bd && !(pen && e[0] === pen[0] && e[1] === pen[1])) { bd = d; best = e; }
    }
    if (best) return out(best[0], best[1], 'end');
  }
  const gridOn = o.grid && o.gridStep > 0, lenStep = o.lengthStep > 0 ? o.lengthStep : LENGTH_STEP;
  if (pen && o.angle) {
    const dx = raw[0] - pen[0], dy = raw[1] - pen[1];
    const base = prevDir === null || prevDir === undefined ? 0 : deg(prevDir);
    const turn = wrapDeg(Math.round(wrapDeg(deg(Math.atan2(dy, dx)) - base) / ANGLE_STEP) * ANGLE_STEP);
    const a = rad(base + turn);
    const ux = Math.cos(a), uy = Math.sin(a);
    let len = Math.max(0, dx * ux + dy * uy);
    const step = o.length ? lenStep : gridOn ? o.gridStep : 1;
    len = Math.round(len / step) * step;
    // tiny rounding noise of cos / sin is taken away so a line along an axis stays exact
    const x = Math.round((pen[0] + ux * len) * 1000) / 1000, y = Math.round((pen[1] + uy * len) * 1000) / 1000;
    return out(x, y, 'angle');
  }
  if (gridOn) return out(Math.round(raw[0] / o.gridStep) * o.gridStep, Math.round(raw[1] / o.gridStep) * o.gridStep, 'grid');
  if (pen && o.length) {
    const dx = raw[0] - pen[0], dy = raw[1] - pen[1], L = Math.hypot(dx, dy);
    if (L) {
      const k = Math.round(L / lenStep) * lenStep / L;
      return out(Math.round((pen[0] + dx * k) * 1000) / 1000, Math.round((pen[1] + dy * k) * 1000) / 1000, 'length');
    }
  }
  return out(Math.round(raw[0]), Math.round(raw[1]), 'free');
}

/**
 * A point typed in, like SketchUp's measurements box: length (mm) and turn (degrees, + = left, from the previous
 * segment; from the x axis for the first one). A missing turn keeps the direction the pointer shows.
 */
export function typedPoint(pen, prevDir, lengthMm, turnDeg, pointerDirRad) {
  const base = prevDir === null || prevDir === undefined ? 0 : prevDir;
  const a = turnDeg === null || turnDeg === undefined || Number.isNaN(turnDeg) ? pointerDirRad : base + rad(turnDeg);
  const x = Math.round((pen[0] + Math.cos(a) * lengthMm) * 1000) / 1000, y = Math.round((pen[1] + Math.sin(a) * lengthMm) * 1000) / 1000;
  return { x, y };
}

/**
 * Arc that leaves the pen along the heading `before` (no corner) and ends on p (tangent-chord angle theorem): with phi
 * the signed angle from the heading to the chord, the angle at the centre is 2 phi, R = L / (2 |sin phi|) and the DXF
 * bulge is tan(phi / 2). Returns {bulge, r, endDir, length}; null when it would be a straight line (or there is no
 * heading yet); {tooTight: true} when it would turn almost a full circle.
 */
export function tangentArc(pen, before, p) {
  const dx = p[0] - pen[0], dy = p[1] - pen[1], L = Math.hypot(dx, dy);
  if (!L || before === null || before === undefined) return null;
  const ux = Math.cos(before), uy = Math.sin(before);
  const phi = Math.atan2(ux * dy - uy * dx, ux * dx + uy * dy);
  if (Math.abs(phi) < rad(0.5)) return null;
  if (Math.abs(phi) > rad(170)) return { tooTight: true };
  const r = L / (2 * Math.abs(Math.sin(phi)));
  return { bulge: Math.tan(phi / 2), r, endDir: before + 2 * phi, length: r * Math.abs(2 * phi) };
}
