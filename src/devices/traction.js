// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Wheel slip (level 2), a separate module so it can be switched off or replaced by a physics engine.
// Coulomb friction ([CB] §4.4 and the sources in catalog.js): the floor can push a drive wheel with at most mu*N.
//   Longitudinal: the ground speed of each wheel follows the wheel surface speed only while the needed acceleration
//     stays under mu_s * g * f; beyond that the wheel spins (or locks) and the ground speed changes by mu_k * g * f.
//     f = share of the robot weight on the drive axle, from the axle, caster and centre-of-mass positions, so the
//     robot geometry changes the grip. Mass cancels out (a = mu*N/m), which is itself a lesson.
//   Lateral: a ball or swivel caster gives almost no sideways force, so the drive wheels alone hold the turn:
//     v*omega may not exceed mu_s * g * f; beyond that the robot skids and omega is limited by mu_k * g * f.
// Simplifications (suy luận): each wheel accelerates half the robot; no rolling resistance; the motor does not feel
// the load (a spinning wheel keeps the motor speed).

const G = 9810; // mm/s^2

export class Traction {
  /** @param {object} geom from geometry()  @param {{mu_s, mu_k}} surface  @param {boolean} on */
  constructor(geom, surface, on) {
    this.on = on; this.mu_s = surface.mu_s; this.mu_k = surface.mu_k;
    // Static balance on two supports (drive axle at 0, caster at casterX): share on the axle = (casterX - comX) / casterX.
    const cx = geom.casterX;
    const f = cx !== 0 ? (cx - geom.comX) / cx : 1;
    this.driveShare = Math.max(0.05, Math.min(1, f));
    this.ground = [0, 0];       // ground speed under each wheel (mm/s)
    this.wheelSlip = [false, false];
    this.skid = false;
  }
  get slipping() { return this.wheelSlip[0] || this.wheelSlip[1] || this.skid; }

  /** Wheel surface speeds (mm/s) -> ground speeds actually achieved (mm/s). */
  wheels(vL, vR, dt) {
    if (!this.on) { this.ground = [vL, vR]; this.wheelSlip = [false, false]; return this.ground; }
    const cmd = [vL, vR];
    for (let i = 0; i < 2; i++) {
      const dv = cmd[i] - this.ground[i];
      const stick = (this.wheelSlip[i] ? this.mu_k : this.mu_s) * G * this.driveShare * dt;
      if (Math.abs(dv) <= stick) { this.ground[i] = cmd[i]; this.wheelSlip[i] = false; }
      else { this.ground[i] += Math.sign(dv) * this.mu_k * G * this.driveShare * dt; this.wheelSlip[i] = true; }
    }
    return this.ground;
  }

  /** Limits the turn rate when the needed sideways acceleration exceeds the grip. */
  turn(v, w) {
    this.skid = false;
    if (!this.on) return w;
    const f = this.driveShare;
    if (Math.abs(v * w) > this.mu_s * G * f) { this.skid = true; return Math.sign(w) * this.mu_k * G * f / Math.abs(v); }
    return w;
  }
}
