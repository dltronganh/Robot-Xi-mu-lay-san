// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Motor driver + DC motor + differential-drive kinematics ([CB] §4.4), three separate layers so the last two can
// later be replaced by a physics engine (Rapier, MuJoCo) without touching the motor layer.

import { sincos, wrapAngle, clamp, sqrt } from '../core/dmath.js';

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
 * Collision: the body circle (centred on the body, not the axle) may not enter an obstacle; the move is refused.
 */
export class DiffDrive {
  constructor(geom, traction) {
    this.r = geom.wheelDiameter / 2; this.L = geom.trackWidth; this.radius = geom.bodyRadius; this.cx = geom.bodyCenterX;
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
    const bx = nx + sc[1] * this.cx, by = ny + sc[0] * this.cx;
    let bump = false;
    for (const ob of obstacles) if (circleHitsPolygon(bx, by, this.radius, ob.points)) { bump = true; break; }
    if (bump) return { x: pose.x, y: pose.y, theta, sc, v: 0, w, bump };
    return { x: nx, y: ny, theta, sc, v, w, bump };
  }
}

function circleHitsPolygon(cx, cy, r, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[j];
    if ((ay > cy) !== (by > cy) && cx < ((bx - ax) * (cy - ay)) / (by - ay) + ax) inside = !inside;
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? clamp(((cx - ax) * dx + (cy - ay) * dy) / L2, 0, 1) : 0;
    const qx = ax + t * dx - cx, qy = ay + t * dy - cy;
    if (sqrt(qx * qx + qy * qy) < r) return true;
  }
  return inside;
}
