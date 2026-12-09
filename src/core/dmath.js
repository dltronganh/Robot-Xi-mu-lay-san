// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Deterministic math for the simulation core.
// ECMAScript leaves the precision of Math.sin/cos/exp/log implementation-dependent (MDN, "Math"), so two browsers
// may disagree in the last bits and a replay would drift. The core therefore uses only + - * / (IEEE 754 double in
// every engine), Math.floor/round/abs/min/max (exact by nature) and the functions below.

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
export const HALF_PI = 1.5707963267948966;

// Cody-Waite split of 2*pi for accurate range reduction.
const TAU_HI = 6.28318530717958623;
const TAU_LO = 2.4492935982947064e-16;

/** Square root by Newton iteration from an exponent-based first guess. Exact enough (rel. error < 1e-15). */
export function sqrt(x) {
  if (!(x > 0)) return x === 0 ? 0 : NaN;
  if (x === Infinity) return Infinity;
  // Bring x into [0.25, 4) by powers of 4, remembering the factor of 2 per step.
  let scale = 1;
  let m = x;
  while (m >= 4) { m *= 0.25; scale *= 2; }
  while (m < 0.25) { m *= 4; scale *= 0.5; }
  let y = 0.5 * (m + 1); // first guess, within factor ~2
  for (let i = 0; i < 7; i++) y = 0.5 * (y + m / y);
  return y * scale;
}

export function hypot(x, y) { return sqrt(x * x + y * y); }

// Taylor kernels on [-pi/4, pi/4]; terms up to x^17 / x^16 keep the error below 1e-16.
function sinKernel(x) {
  const x2 = x * x;
  let t = x, s = x;
  for (let n = 1; n <= 8; n++) { t = -t * x2 / ((2 * n) * (2 * n + 1)); s += t; }
  return s;
}
function cosKernel(x) {
  const x2 = x * x;
  let t = 1, s = 1;
  for (let n = 1; n <= 8; n++) { t = -t * x2 / ((2 * n - 1) * (2 * n)); s += t; }
  return s;
}

function reduce(x) {
  // r in [-pi, pi]
  const k = Math.round(x / TAU);
  return (x - k * TAU_HI) - k * TAU_LO;
}

/** Returns [sin(x), cos(x)]. */
export function sincos(x) {
  const r = reduce(x);
  const q = Math.round(r / HALF_PI); // quadrant -2..2
  const y = r - q * HALF_PI;         // in [-pi/4, pi/4]
  const s = sinKernel(y), c = cosKernel(y);
  switch (((q % 4) + 4) % 4) {
    case 0: return [s, c];
    case 1: return [c, -s];
    case 2: return [-s, -c];
    default: return [-c, s];
  }
}
export function sin(x) { return sincos(x)[0]; }
export function cos(x) { return sincos(x)[1]; }

/**
 * atan2(y, x) in (-pi, pi], from + - * / and sqrt only (so every engine gives the same bits). The argument is halved
 * twice (atan t = 2 atan(t / (1 + sqrt(1 + t^2)))) to |t| <= tan(pi/16), then a Taylor series to t^25.
 */
export function atan2(y, x) {
  if (x === 0 && y === 0) return 0;
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y;
  const swap = ay > ax;
  let t = swap ? ax / ay : ay / ax; // 0..1
  for (let i = 0; i < 2; i++) t = t / (1 + sqrt(1 + t * t));
  const t2 = t * t;
  let term = t, sum = t;
  for (let n = 1; n <= 12; n++) { term = -term * t2; sum += term / (2 * n + 1); }
  let a = 4 * sum;                   // atan of the 0..1 ratio
  if (swap) a = HALF_PI - a;         // 0..pi/2
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}

/** Wraps an angle to (-pi, pi]. */
export function wrapAngle(a) { return reduce(a); }

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
