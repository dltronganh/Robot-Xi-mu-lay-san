// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Virtual board at pin level (HAL boundary = the real board's pins, [CODE] §2.3 and §4).
// Program runtimes talk to the board only through the runtime-facing methods; sensor and motor models only through
// the device-facing methods. Neither side knows about the other. Time is simulated microseconds.

// A board profile is plain data: pins, their names and what each pin can do. The workshop draws its pin headers from
// it and the session resolves wire ends through it, so adding a board (e.g. an ESP32 camera board) means
// adding a profile here (and a runtime that can drive it), not rewriting the UI or the core.
function unoProfile() {
  const pwm = [3, 5, 6, 9, 10, 11], analog = [14, 15, 16, 17, 18, 19];
  const pinNames = {};
  const pinList = [];
  for (let n = 0; n < 20; n++) {
    const name = n < 14 ? `D${n}` : `A${n - 14}`;
    pinNames[name] = n;
    pinList.push({ name, n, digital: true, pwm: pwm.includes(n), analog: analog.includes(n), serial: n === 0 || n === 1,
      row: n < 14 ? 'top' : 'bottom' });
  }
  return {
    id: 'uno', label: 'Arduino Uno (ATmega328P)',
    pins: 20, pwm, analog, serialPins: [0, 1], vref: 5, adcBits: 10,
    pinNames, pinList,
    powerPins: ['IOREF', 'RESET', '3.3V', '5V', 'GND', 'VIN', 'AREF'], // drawn, not wired in this version (power is implicit)
    // Header layout seen from above, USB on the left, for drawing only. Order written from the familiar Uno R3 board,
    // not yet checked against the official pinout PDF (SCL/SDA left out): check before printing assembly sheets.
    header: {
      top: ['AREF', 'GND', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0'],
      bottom: ['IOREF', 'RESET', '3.3V', '5V', 'GND', 'GND', 'VIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'],
    },
  };
}

export const PROFILES = {
  // Arduino Uno / Nano (ATmega328P). PWM pins from [CODE] §2.3. A0..A5 are pins 14..19.
  uno: unoProfile(),
};

/** Pin name of the board ("D5", "A0" on an Uno) -> pin number. Numbers pass through; unknown names throw. */
export function pinNumber(name, profile = PROFILES.uno) {
  if (typeof name === 'number') return name;
  const n = profile.pinNames[name];
  if (n === undefined) throw new Error(`Bad pin name "${name}" for ${profile.label}`);
  return n;
}
export function pinName(n, profile = PROFILES.uno) {
  return profile.pinList[n]?.name ?? String(n);
}

export class VirtualBoard {
  constructor(profile = PROFILES.uno) {
    this.profile = profile;
    this.pins = [];
    for (let i = 0; i < profile.pins; i++) {
      this.pins.push({ mode: 'INPUT', out: 0, duty: 0, inVolt: null, inLevel: null, schedule: [], listeners: [] });
    }
    this.warnings = [];
  }

  pin(n) {
    const p = this.pins[n];
    if (!p) throw new Error(`Pin ${n} does not exist on ${this.profile.label}`);
    return p;
  }
  warnOnce(msg) { if (!this.warnings.includes(msg)) this.warnings.push(msg); }

  // ---- runtime-facing (what the user's program can do) ----
  pinMode(n, mode) { this.pin(n).mode = mode; }

  digitalWrite(n, level, tUs) {
    const p = this.pin(n);
    const v = level ? 1 : 0;
    const changed = p.out !== v || p.duty !== v;
    p.out = v; p.duty = v;
    if (p.mode !== 'OUTPUT') { this.warnOnce(`digitalWrite(${pinName(n)}) khi chân chưa đặt OUTPUT`); return; }
    if (changed) for (const fn of p.listeners) fn(v, tUs);
  }

  /** analogWrite: PWM pins get a duty cycle; other pins behave as digital (< 128 LOW). Sets OUTPUT like Arduino. */
  analogWrite(n, value, tUs) {
    const p = this.pin(n);
    p.mode = 'OUTPUT';
    const v = Math.max(0, Math.min(255, Math.round(value)));
    if (!this.profile.pwm.includes(n)) {
      this.warnOnce(`analogWrite(${pinName(n)}): chân này không có PWM trên ${this.profile.label}`);
      this.digitalWrite(n, v >= 128 ? 1 : 0, tUs);
      return;
    }
    p.duty = v / 255;
    const lvl = v > 0 ? 1 : 0;
    if (p.out !== lvl) { p.out = lvl; for (const fn of p.listeners) fn(lvl, tUs); }
  }

  digitalRead(n, tUs) {
    const p = this.pin(n);
    this.applySchedule(p, tUs);
    if (p.inLevel !== null) return p.inLevel;
    if (p.inVolt !== null) return p.inVolt >= this.profile.vref / 2 ? 1 : 0; // single threshold: assumed
    if (p.mode === 'OUTPUT') return p.out;
    return p.mode === 'INPUT_PULLUP' ? 1 : 0; // floating input reads 0 here (real hardware: undefined)
  }

  /** 10-bit ADC, 0..1023 (ADC = floor(V * 1024 / Vref), clamped). */
  analogRead(n) {
    const p = this.pin(n);
    if (!this.profile.analog.includes(n)) { this.warnOnce(`analogRead(${pinName(n)}): không phải chân analog`); return 0; }
    let v = p.inVolt;
    if (v === null) v = p.inLevel !== null ? p.inLevel * this.profile.vref : 0;
    return Math.max(0, Math.min(1023, Math.floor((v * 1024) / this.profile.vref)));
  }

  /** Time of the next scheduled input change on pin n after tUs, or Infinity. */
  nextInputEdge(n, tUs) {
    const p = this.pin(n);
    for (const [t] of p.schedule) if (t > tUs) return t;
    return Infinity;
  }

  // ---- device-facing (sensor and actuator models) ----
  driveAnalog(n, volts) { const p = this.pin(n); p.inVolt = volts; p.inLevel = null; }
  driveDigital(n, level) { const p = this.pin(n); p.inLevel = level ? 1 : 0; p.inVolt = null; }
  /** Future input edges, [[tUs, level], ...] in time order (e.g. an ultrasonic ECHO pulse). */
  scheduleInput(n, events) { const p = this.pin(n); p.schedule.push(...events); p.schedule.sort((a, b) => a[0] - b[0]); }
  onOutputChange(n, fn) { this.pin(n).listeners.push(fn); }
  outputLevel(n) { if (n == null) return 0; const p = this.pin(n); return p.mode === 'OUTPUT' ? p.out : 0; }
  outputDuty(n) { if (n == null) return 0; const p = this.pin(n); return p.mode === 'OUTPUT' ? p.duty : 0; }

  applySchedule(p, tUs) {
    while (p.schedule.length && p.schedule[0][0] <= tUs) { p.inLevel = p.schedule.shift()[1]; p.inVolt = null; }
  }
}
