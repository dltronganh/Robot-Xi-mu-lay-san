// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Scoring ([CB] §6): completed or not, time (simulated), % of the route covered.
// Progress = largest arc length reached, projecting the robot onto the route only inside a window around the
// current progress (stops "jumping" to a parallel branch). Off-line rule: farther than offLineDist from the route
// for longer than offLineTime fails the run (RobotChallenge style); the RCJ "restart at checkpoint" mode is later.

import { projectOnRoute } from './track.js';

export const DEFAULT_SCORING = {
  timeLimit: 180,    // s (RobotChallenge: 3 minutes, [CB] §6)
  offLineDist: null, // mm; null = half body width + half line width ([CB] §6)
  offLineTime: 2,    // s, assumed
  window: 300,       // mm, projection window ([CB] §6: e.g. +-30 cm)
  finishTol: 15,     // mm before the route end counts as finished, assumed
};

export class Scorer {
  constructor(route, track, cfg) {
    this.route = route; this.track = track; this.cfg = cfg;
    this.s = 0; this.sMax = 0;
    this.offSince = null;
    this.finished = false; this.completed = false; this.time = null; this.reason = null;
    this.sumOffset = 0; this.samples = 0; this.lineLost = 0; this.wasOff = false; this.bumps = 0;
  }

  /** @param {number} t simulated seconds  @param {{x,y,bump}} pose */
  update(t, pose) {
    if (this.finished) return;
    const { w, h } = this.track.size;
    if (pose.bump) this.bumps++;
    if (pose.x < 0 || pose.y < 0 || pose.x > w || pose.y > h) return this.finish(t, false, 'out-of-field');
    const p = projectOnRoute(this.route, pose.x, pose.y, this.s, this.cfg.window);
    this.sumOffset += p.dist; this.samples++;
    if (p.dist > this.cfg.offLineDist) {
      if (!this.wasOff) { this.lineLost++; this.wasOff = true; }
      if (this.offSince === null) this.offSince = t;
      if (t - this.offSince > this.cfg.offLineTime) return this.finish(t, false, 'off-line');
    } else {
      this.wasOff = false; this.offSince = null;
      this.s = p.s;
      if (p.s > this.sMax) this.sMax = p.s;
    }
    if (this.sMax >= this.route.length - this.cfg.finishTol) return this.finish(t, true, 'finished');
    if (t >= this.cfg.timeLimit) return this.finish(t, false, 'timeout');
  }

  finish(t, completed, reason) {
    this.finished = true; this.completed = completed; this.reason = reason;
    this.time = completed ? t : null;
  }

  get completionPct() { if (this.completed) return 100; return this.route.length ? Math.min(100, (100 * this.sMax) / this.route.length) : 0; }
}
