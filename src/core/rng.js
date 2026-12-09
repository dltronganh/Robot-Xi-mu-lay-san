// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Seeded pseudo-random numbers for the simulation core. Never use Math.random in the core.
// Each consumer (one sensor eye, one motor...) asks for its own named stream, derived from the run seed and the
// stream name, so adding a sensor does not change the noise any other sensor sees.

import { fnv1aString } from './hash.js';

function splitmix32(a) {
  return function () {
    a = (a + 0x9e3779b9) | 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t = t ^ (t >>> 15);
    t = Math.imul(t, 0x735a2d97);
    return (t ^ (t >>> 15)) >>> 0;
  };
}

export class Rng {
  /** @param {number} seed 32-bit integer  @param {string} name stream name */
  constructor(seed, name = '') {
    const s = splitmix32((seed ^ fnv1aString(name)) | 0);
    // sfc32 state from splitmix32 (a common seeding pattern for sfc32).
    this.a = s(); this.b = s(); this.c = s(); this.d = s();
    for (let i = 0; i < 12; i++) this.nextU32();
  }
  nextU32() {
    let { a, b, c, d } = this;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    this.a = a; this.b = b; this.c = c; this.d = d;
    return t >>> 0;
  }
  /** Uniform in [0, 1). */
  uniform() { return this.nextU32() / 4294967296; }
  /** Uniform in [lo, hi). */
  range(lo, hi) { return lo + (hi - lo) * this.uniform(); }
  /**
   * Approximately standard normal: sum of 12 uniforms minus 6 (Irwin-Hall). Uses only additions, so it is
   * bit-identical in every engine; tails are cut at +-6 sigma, which is fine for sensor noise.
   */
  gauss() {
    let s = 0;
    for (let i = 0; i < 12; i++) s += this.uniform();
    return s - 6;
  }
}
