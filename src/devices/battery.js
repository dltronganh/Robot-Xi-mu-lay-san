// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Power model (level 2): the battery pack drains while the robot runs, its voltage falls along the cell's
// discharge curve and sags under load (internal resistance), and the motor bridge loses a little more. Slower motors
// on a tired battery are what breaks programs tuned with fixed PWM values. Parameters and sources: catalog.js.
//
//   V_pack = cells * (OCV(depth of discharge) - I * R_cell)        I = electronics + motors (A)
//   used_mAh += I * 1000 * dt / 3600 * drainX                       drainX: teaching fast-forward, 1 = real
// When the model is off the pack gives its nominal voltage, always.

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

export class Battery {
  /**
   * @param {object} pack catalogue entry (kind 'battery') or {fixed: volts}
   * @param {{on: boolean, startPct: number, drainX: number}} opts
   */
  constructor(pack, opts) {
    this.pack = pack;
    this.fixedV = pack.fixed !== undefined;
    this.on = !!opts.on && !this.fixedV;
    this.drainX = opts.drainX ?? 1;
    this.usedmAh = this.fixedV ? 0 : pack.capacity_mAh * (1 - (opts.startPct ?? 100) / 100);
    this.current = 0;
    this.volts = this.openVoltage(); // no load yet
  }
  nominal() { return this.fixedV ? this.pack.fixed : this.pack.cells * this.pack.nominalCellV; }
  /** Depth of discharge 0 (full) .. 1 (empty). */
  get depth() { return this.fixedV ? 0 : Math.min(1, this.usedmAh / this.pack.capacity_mAh); }
  get chargePct() { return 100 * (1 - this.depth); }
  /** Open-circuit pack voltage at the present charge. */
  openVoltage() { return this.on ? this.pack.cells * interp(this.pack.cellCurve, this.depth) : this.nominal(); }
  /** Advances by dt with current amps drawn; returns the terminal voltage during this step. */
  step(amps, dt) {
    this.current = amps;
    if (!this.on) { this.volts = this.nominal(); return this.volts; }
    this.volts = Math.max(0, this.openVoltage() - amps * this.pack.cells * this.pack.cellResistance_ohm);
    this.usedmAh = Math.min(this.pack.capacity_mAh, this.usedmAh + (amps * 1000 * dt / 3600) * this.drainX);
    return this.volts;
  }
}
