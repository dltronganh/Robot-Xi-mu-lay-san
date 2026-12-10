// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Finger and pen input shared by the field and the workshop: constants and pure functions (no DOM, so the parts can
// both import it without importing each other, and Node can test it). Samples are [time ms, x px, y px].
//
// A touch is a tap or a drag. A tap places its point where the finger came down (the finger often rolls a little as
// it lifts); a drag places it where the finger was a moment before the lift, for the same reason (Vogel & Baudisch,
// "Shift", CHI 2007, advise dropping the last movement). The numbers are first guesses, to be tuned on real phones.

export const TAP_SLOP_PX = 8;     // a finger that travelled at most this far is a tap (Android's touch slop is 8 dp)
export const LIFT_MS = 60;        // movement in this last stretch before the lift is the finger rolling off
export const LIFT_JUMP_PX = 12;   // ...unless it went further than this: then it was a quick drag, meant
export const FINISH_TAP_PX = 24;  // a tap this close to the last point of an open stroke finishes the stroke (WCAG 2.5.8: 24 px)
export const END_SNAP_TOUCH_PX = 22; // snapping to a line end reaches this far under a finger (a 44 px target)

/** Distance travelled along the samples (px). */
export function pathLength(samples) {
  let d = 0;
  for (let i = 1; i < samples.length; i++) d += Math.hypot(samples[i][1] - samples[i - 1][1], samples[i][2] - samples[i - 1][2]);
  return d;
}

/** A touch that travelled at most `slop` px is a tap. */
export const isTap = (path, slop = TAP_SLOP_PX) => path <= slop;

/**
 * Where a drag meant to end, as [x, y]: the last sample at least `liftMs` before the lift at `tUp`, when the finger moved
 * at most `jumpPx` after it (a roll off the screen); otherwise the last sample (a quick drag to that place).
 */
export function stablePoint(samples, tUp, liftMs = LIFT_MS, jumpPx = LIFT_JUMP_PX) {
  const last = samples.at(-1);
  let k = -1;
  for (let i = samples.length - 1; i >= 0; i--) if (samples[i][0] <= tUp - liftMs) { k = i; break; }
  if (k < 0 || k === samples.length - 1) return [last[1], last[2]];
  return pathLength(samples.slice(k)) <= jumpPx ? [samples[k][1], samples[k][2]] : [last[1], last[2]];
}
