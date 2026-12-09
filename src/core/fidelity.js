// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Simulation levels: a menu from "ideal" to "close to real life", so a teacher can first show code that
// works on a perfect robot, then turn on the things that break hard-coded programs. Each model is a separate switch;
// a level is only a preset of switches. Every model stays deterministic for a given seed.
//
//   level 0  ideal: no random noise, identical parts, ambient light ignored, no slip, battery always full
//   level 1  sensor signals: sensor noise, part-to-part spread (eyes, motors), ambient light and lamp flicker,
//            ultrasonic sensors hearing each other's echoes (crosstalk)
//   level 2  real life: level 1 + wheel slip (traction limit) + power (battery drains, voltage sags, bridge drop)

export const MODELS = ['sensorNoise', 'partSpread', 'ambientLight', 'sonarCrosstalk', 'slip', 'battery'];

export const LEVELS = [
  { level: 0, label: 'Mức 0 · Lý tưởng', models: { sensorNoise: false, partSpread: false, ambientLight: false, sonarCrosstalk: false, slip: false, battery: false } },
  { level: 1, label: 'Mức 1 · Nhiễu tín hiệu', models: { sensorNoise: true, partSpread: true, ambientLight: true, sonarCrosstalk: true, slip: false, battery: false } },
  { level: 2, label: 'Mức 2 · Gần thật (trượt + pin)', models: { sensorNoise: true, partSpread: true, ambientLight: true, sonarCrosstalk: true, slip: true, battery: true } },
];

export const DEFAULT_LEVEL = 1;

/**
 * Resolves RunConfig.simulation into a full set of switches and battery settings.
 * simulation = {level, models?: {name: bool} (overrides), battery_start_pct?, battery_drain_x?}
 */
export function resolveFidelity(sim = {}) {
  const preset = LEVELS.find(l => l.level === (sim.level ?? DEFAULT_LEVEL)) || LEVELS[DEFAULT_LEVEL];
  const models = { ...preset.models };
  for (const k of MODELS) if (typeof sim.models?.[k] === 'boolean') models[k] = sim.models[k];
  return {
    level: preset.level, models,
    batteryStartPct: clampPct(sim.battery_start_pct ?? 100),
    // Teaching fast-forward of the drain only (time itself is not sped up). 1 = real drain.
    batteryDrainX: Math.max(1, Math.min(10000, sim.battery_drain_x ?? 1)),
  };
}

function clampPct(x) { return Math.max(0, Math.min(100, x)); }
