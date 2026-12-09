// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Camera: STUB with the final interface. Returns a tiny grey image of the floor patch in front of the robot
// (top-down sampling of the reflectance image + Gaussian noise). The planned model ([CB] §3.4): perspective
// (homography) of the floor image, Poisson-Gaussian noise, exposure, motion blur, frame rate limit.
// Not wired to the Uno board: a camera needs a bigger board; it is used by the UI and future runtimes.

import { clamp } from '../core/dmath.js';

export class Camera {
  constructor(spec, lx, ly, rng) {
    this.spec = spec; this.lx = lx; this.ly = ly; this.rng = rng;
    this.lastFrameAt = -Infinity;
    this.frame = new Uint8Array(spec.width * spec.height);
  }

  /** Captures if the frame period has passed. Returns the current frame (row 0 = farthest row). */
  capture(pose, env, tS) {
    if (tS - this.lastFrameAt < 1 / this.spec.fps) return this.frame;
    this.lastFrameAt = tS;
    const { width: W, height: H, viewLength: VL, viewWidth: VW } = this.spec;
    const [s, c] = pose.sc;
    for (let j = 0; j < H; j++) {
      const fwd = this.lx + VL * (1 - (j + 0.5) / H);
      for (let i = 0; i < W; i++) {
        const left = this.ly + VW * (0.5 - (i + 0.5) / W);
        const x = pose.x + c * fwd - s * left, y = pose.y + s * fwd + c * left;
        const v = env.floor.at(x, y) + this.spec.noiseSigma * this.rng.gauss();
        this.frame[j * W + i] = Math.round(clamp(v, 0, 1) * 255);
      }
    }
    return this.frame;
  }
}
