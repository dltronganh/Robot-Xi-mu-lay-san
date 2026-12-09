// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Scoring ([CB] §6): completed or not, and the time (simulated). Completed = any part of the robot body touches the
// finish line, after the body has once been clear of it (so a robot set down on the line, or on a closed loop that
// starts at the finish, does not finish at once). A track without a finish line runs as a trial: it never completes;
// the screen warns about it. Off-line rule: farther than offLineDist from the nearest part of the line for longer than
// offLineTime fails the run (RobotChallenge style).
// The % of the route covered is still worked out here (cheap, kept for later) but the screen does not show it: the
// result is only completed / not completed. Progress = largest arc length reached, projecting the robot onto the route
// inside a window around the current progress (stops "jumping" to a parallel branch), up to the finish line.

import { projectOnRoute, finishRect, rectsTouch } from './track.js';
import { sincos } from './dmath.js';

export const DEFAULT_SCORING = {
  timeLimit: 180,    // s (RobotChallenge: 3 minutes, [CB] §6)
  offLineDist: null, // mm; null = half body width + half line width ([CB] §6)
  offLineTime: 2,    // s, assumed
  window: 300,       // mm, projection window ([CB] §6: e.g. +-30 cm)
};

export class Scorer {
  /** @param body {back, front, width} mm of the robot body around the axle centre (needed for a finish line) */
  constructor(route, track, cfg, body = null) {
    this.route = route; this.track = track; this.cfg = cfg; this.body = body;
    this.finishBox = track.finish && body ? finishRect(track.finish) : null;
    this.armed = false; // the body has been clear of the finish line at least once
    // route length up to the finish line (where the line crosses the route); the whole route if it lies off the route
    this.goal = route.length;
    if (this.finishBox) {
      const p = projectOnRoute(route, track.finish.x, track.finish.y, 0, Infinity);
      if (p.dist <= this.finishBox.hv) this.goal = p.s;
    }
    this.s = 0; this.sMax = 0;
    this.offSince = null;
    this.finished = false; this.completed = false; this.time = null; this.reason = null;
    this.sumOffset = 0; this.samples = 0; this.lineLost = 0; this.wasOff = false; this.bumps = 0;
  }

  get hasFinish() { return !!this.finishBox; }

  /** @param {number} t simulated seconds  @param {{x,y,bump}} pose */
  update(t, pose) {
    if (this.finished) return;
    const { w, h } = this.track.size;
    if (pose.bump) this.bumps++;
    if (pose.x < 0 || pose.y < 0 || pose.x > w || pose.y > h) return this.finish(t, false, 'out-of-field');
    const p = projectOnRoute(this.route, pose.x, pose.y, this.s, this.cfg.window);
    const near = projectOnRoute(this.route, pose.x, pose.y, 0, Infinity).dist; // nearest part of the line, anywhere
    this.sumOffset += near; this.samples++;
    if (near > this.cfg.offLineDist) {
      if (!this.wasOff) { this.lineLost++; this.wasOff = true; }
      if (this.offSince === null) this.offSince = t;
      if (t - this.offSince > this.cfg.offLineTime) return this.finish(t, false, 'off-line');
    } else {
      this.wasOff = false; this.offSince = null;
      if (p.dist <= this.cfg.offLineDist) { this.s = p.s; if (p.s > this.sMax) this.sMax = p.s; }
    }
    if (this.finishBox) {
      if (this.touchesFinish(pose)) { if (this.armed) return this.finish(t, true, 'finished'); } else this.armed = true;
    }
    if (t >= this.cfg.timeLimit) return this.finish(t, false, 'timeout');
  }

  /** Robot body rectangle at this pose overlaps the finish band. */
  touchesFinish(pose) {
    const [sn, c] = pose.sc || sincos(pose.theta), B = this.body, mid = (B.front - B.back) / 2;
    const body = { cx: pose.x + c * mid, cy: pose.y + sn * mid, ux: c, uy: sn, hu: (B.front + B.back) / 2, hv: B.width / 2 };
    return rectsTouch(body, this.finishBox);
  }

  finish(t, completed, reason) {
    this.finished = true; this.completed = completed; this.reason = reason;
    this.time = completed ? t : null;
  }

  get completionPct() { if (this.completed) return 100; return this.goal ? Math.min(100, (100 * this.sMax) / this.goal) : 0; }
}
