// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Motor driver + DC motor + differential-drive kinematics ([CB] §4.4), three separate layers so the last two can
// later be replaced by a physics engine (Rapier, MuJoCo) without touching the motor layer.

import { sincos, wrapAngle, sqrt } from '../core/dmath.js';

/** L298N-style bridge: IN1/IN2 set direction, EN (PWM duty 0..1) sets the voltage. */
export class MotorDriver {
  /** @param {object} spec catalogue entry  @param {boolean} withDrop model the bridge voltage drop (power model on) */
  constructor(spec, withDrop) { this.spec = spec; this.drop = withDrop ? spec.voltageDrop : 0; }
  /** @returns {number} signed duty -1..1 for one channel (unwired pins read as LOW) */
  dutyOf(board, inA, inB, en) {
    const a = board.outputLevel(inA), b = board.outputLevel(inB);
    const dir = a && !b ? 1 : !a && b ? -1 : 0;
    return dir * board.outputDuty(en);
  }
  voltage(duty, supply) { return duty * Math.max(0, supply - this.drop); }
}

/** DC motor: deadband on duty, speed proportional to voltage, first-order lag, per-motor mismatch. */
export class Motor {
  constructor(spec, rng) {
    this.spec = spec;
    this.k = spec.rpmPerVolt * (1 + rng.range(-spec.mismatch, spec.mismatch));
    this.rpm = 0;
  }
  step(duty, volts, dt) {
    const target = Math.abs(duty) < this.spec.deadband ? 0 : this.k * volts;
    // Backward-Euler form of the first-order lag: no exp(), so it is bit-identical in every engine.
    this.rpm += ((target - this.rpm) * dt) / (this.spec.tau + dt);
    return this.rpm;
  }
  /** Current drawn (A) at this duty: a fixed running current scaled by |duty| (simple, see catalog). */
  current(duty) { return Math.abs(duty) < this.spec.deadband ? 0 : Math.abs(duty) * this.spec.runCurrent_A; }
}

/**
 * Differential drive on the plane. pose = {x, y, theta, sc:[sin, cos]} with (x, y) the axle centre (mm).
 *   v = (vR + vL) / 2,  omega = (vR - vL) / trackWidth   ([CB] §4.1); turning radius R = v / omega about a point on
 *   the axle line, so a wider track turns slower for the same wheel speeds.
 * Wheel slip is a separate module (traction.js) that turns wheel speeds into ground speeds and may limit omega.
 * Collision: the robot's real outline (the body rectangle, turned with the robot, plus the wheels where they stick
 * out at the sides) may not overlap an obstacle polygon. A step whose new pose would overlap is refused: first the
 * step without its move (turning on the spot about the axle), and if that overlaps too, the whole step (same place,
 * same heading). So a corner can never sweep into a block while the robot turns against it.
 */
export class DiffDrive {
  constructor(geom, traction) {
    this.r = geom.wheelDiameter / 2; this.L = geom.trackWidth;
    this.shapes = outline(geom);
    // radius around the axle that holds the whole outline: obstacles farther away are skipped quickly
    this.reach = 0;
    for (const s of this.shapes) for (const f of [s.f0, s.f1]) for (const l of [-s.hw, s.hw]) this.reach = Math.max(this.reach, sqrt(f * f + l * l));
    this.traction = traction;
  }
  get slipping() { return this.traction.slipping; }
  /** Wheel rim speed (mm/s) for a motor speed (rpm). */
  rim(rpm) { return (rpm * 2 * Math.PI / 60) * this.r; }
  step(pose, rpmL, rpmR, dt, obstacles) {
    const [vL, vR] = this.traction.wheels(this.rim(rpmL), this.rim(rpmR), dt);
    const v = (vR + vL) / 2;
    const w = this.traction.turn(v, (vR - vL) / this.L);
    const theta = wrapAngle(pose.theta + w * dt);
    const sc = sincos(theta);
    const nx = pose.x + v * sc[1] * dt, ny = pose.y + v * sc[0] * dt;
    if (!this.hits(nx, ny, sc, obstacles)) return { x: nx, y: ny, theta, sc, v, w, bump: false };
    if (!this.hits(pose.x, pose.y, sc, obstacles)) return { x: pose.x, y: pose.y, theta, sc, v: 0, w, bump: true };
    return { x: pose.x, y: pose.y, theta: pose.theta, sc: pose.sc || sincos(pose.theta), v: 0, w: 0, bump: true };
  }
  /** True when the robot outline at (x, y) with heading sc = [sin, cos] overlaps any obstacle. */
  hits(x, y, sc, obstacles) {
    for (const ob of obstacles) {
      const pts = ob.points;
      if (!pts || pts.length < 3 || farFrom(pts, x, y, this.reach)) continue;
      for (const s of this.shapes) if (rectHitsPolygon(corners(s, x, y, sc), pts)) return true;
    }
    return false;
  }
}

/**
 * Robot outline in its own frame (f = forward from the axle, l = to the left): the body rectangle, and a band at the
 * axle as wide as the wheel track when the wheels stand out of the body. Tyre width is not in the robot document, so
 * the band reaches the wheel centre planes.
 */
export function outline(geom) {
  const shapes = [{ f0: -geom.back, f1: geom.front, hw: geom.width / 2 }];
  if (geom.trackWidth / 2 > geom.width / 2) shapes.push({ f0: -geom.wheelDiameter / 2, f1: geom.wheelDiameter / 2, hw: geom.trackWidth / 2 });
  return shapes;
}

/** World corners of an outline rectangle at pose (x, y, sc), in order around it. */
export function corners(s, x, y, sc) {
  const [sn, cs] = sc;
  return [[s.f0, -s.hw], [s.f1, -s.hw], [s.f1, s.hw], [s.f0, s.hw]].map(([f, l]) => [x + f * cs - l * sn, y + f * sn + l * cs]);
}

function farFrom(pts, x, y, r) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [px, py] of pts) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
  return x < x0 - r || x > x1 + r || y < y0 - r || y > y1 + r;
}

/**
 * True when a convex quadrilateral (corners in order) and an obstacle polygon overlap with some area. A convex
 * polygon (every box the arena makes) uses the separating axis test; a concave one, which only a hand-written file can
 * hold, falls back to edge crossings and containment (Ericson, Real-Time Collision Detection, 2005, ch. 4-5).
 * Touching along an edge or at a point does not count, so a robot can still drive away from a wall it rests against.
 */
export function rectHitsPolygon(quad, pts) {
  if (isConvex(pts)) return !separated(quad, pts) && !separated(pts, quad);
  for (let i = 0; i < 4; i++) {
    const a = quad[i], b = quad[(i + 1) % 4];
    for (let j = 0, k = pts.length - 1; j < pts.length; k = j++) if (segmentsCross(a, b, pts[k], pts[j])) return true;
  }
  if (insidePolygon(mid(quad[0], quad[2]), pts)) return true;
  for (const p of pts) if (insideConvex(p, quad)) return true;
  return false;
}
/** An edge normal of polygon A along which A and B do not overlap (touching = apart). */
function separated(A, B) {
  for (let i = 0, j = A.length - 1; i < A.length; j = i++) {
    const nx = A[j][1] - A[i][1], ny = A[i][0] - A[j][0];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of A) { const d = x * nx + y * ny; if (d < a0) a0 = d; if (d > a1) a1 = d; }
    for (const [x, y] of B) { const d = x * nx + y * ny; if (d < b0) b0 = d; if (d > b1) b1 = d; }
    if (a1 <= b0 || b1 <= a0) return true;
  }
  return false;
}
function isConvex(pts) {
  let pos = 0, neg = 0;
  for (let i = 0; i < pts.length; i++) {
    const c = cross(pts[i], pts[(i + 1) % pts.length], pts[(i + 2) % pts.length]);
    if (c > 0) pos++; else if (c < 0) neg++;
  }
  return pos === 0 || neg === 0;
}

const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
/** Proper crossing: each segment has the other's ends strictly on opposite sides. */
function segmentsCross(a, b, c, d) {
  const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
function insidePolygon([x, y], pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
/** Strictly inside a convex polygon (either winding). */
function insideConvex(p, quad) {
  let pos = 0, neg = 0;
  for (let i = 0; i < quad.length; i++) { const c = cross(quad[i], quad[(i + 1) % quad.length], p); if (c > 0) pos++; else if (c < 0) neg++; else return false; }
  return pos === 0 || neg === 0;
}
