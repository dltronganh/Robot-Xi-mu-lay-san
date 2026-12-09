// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Infrared line-sensor eye model ([CB] §1.5):
//   reflectance averaged over a Gaussian-weighted round spot on the floor image
//   x height curve g(h) x per-eye sensitivity  + ambient IR (DC + 100 Hz flicker)  + Gaussian noise
//   -> output stage: comparator with hysteresis (digital module) or pull-up voltage (QTR-style analog).

import { sincos, clamp, TAU } from '../core/dmath.js';

/** Precomputed sample pattern: centre + two rings (1 + 6 + 12 points) with Gaussian-like weights. */
function spotPattern(diameter) {
  const r = diameter / 2;
  const pts = [[0, 0, 1]];
  for (const [ring, n, w] of [[0.5, 6, 0.6], [1, 12, 0.25]]) {
    for (let k = 0; k < n; k++) {
      const [s, c] = sincos((TAU * k) / n);
      pts.push([c * r * ring, s * r * ring, w]);
    }
  }
  const sum = pts.reduce((a, p) => a + p[2], 0);
  return pts.map(p => [p[0], p[1], p[2] / sum]);
}

function interp(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (x <= table[i][0]) {
      const [x0, y0] = table[i - 1], [x1, y1] = table[i];
      return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
    }
  }
  return table[table.length - 1][1];
}

export class IrEye {
  /**
   * @param {object} spec catalogue entry   @param {number} lx,ly position in the robot frame (mm, x forward, y left)
   * @param {number} height mounting height (mm)   @param {import('../core/rng.js').Rng} rng own stream
   */
  constructor(spec, lx, ly, height, rng) {
    this.spec = spec; this.lx = lx; this.ly = ly; this.height = height; this.rng = rng;
    this.pattern = spotPattern(spec.spotDiameter);
    // Fixed at "manufacture": each eye is a little more or less sensitive, so calibration matters as in real life.
    this.sensitivity = 1 + rng.range(-spec.sensitivitySpread, spec.sensitivitySpread);
    this.gain = interp(spec.heightCurve, height);
    this.isBlack = false;
    this.signal = 0;   // last normalised signal (for the UI and the trace)
    this.value = 0;    // last output: digital level 0/1 or voltage
  }

  /** World position of the eye for a robot pose. */
  worldPos(pose) {
    const [s, c] = pose.sc;
    return [pose.x + c * this.lx - s * this.ly, pose.y + s * this.lx + c * this.ly];
  }

  /** Samples the floor and updates signal/value. env = {floor, ambient(x,y)} */
  sample(pose, env) {
    const [x, y] = this.worldPos(pose);
    let refl = 0;
    for (const [dx, dy, w] of this.pattern) refl += w * env.floor.at(x + dx, y + dy);
    const amb = env.ambient(x, y);
    let sig = this.sensitivity * this.gain * refl + this.spec.ambientGain * amb + this.spec.noiseSigma * this.rng.gauss();
    sig = clamp(sig, 0, 1.5);
    this.signal = sig;
    if (this.spec.output === 'digital') {
      const thr = this.isBlack ? this.spec.threshold + this.spec.hysteresis : this.spec.threshold - this.spec.hysteresis;
      this.isBlack = sig < thr;
      this.value = this.isBlack ? this.spec.levelOnBlack : 1 - this.spec.levelOnBlack;
    } else {
      this.value = 5 * (1 - clamp(sig, 0, 1)); // volts; low = strong reflection (Pololu QTR-A)
    }
    return this.value;
  }
}
