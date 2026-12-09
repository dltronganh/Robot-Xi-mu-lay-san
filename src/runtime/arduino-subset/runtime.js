// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Runtime for code produced by compiler.js. Implements the ProgramRuntime interface (see ../runtime-api.js).
// Time model ("cooperative virtual CPU"): the program has its own clock t (simulated microseconds). Each statement
// costs STMT_US, each I/O call IO_US, analogRead ADC_US (all ASSUMED placeholders; the avr8js path will count real
// CPU cycles instead). delay() and pulseIn() move t forward. runUntil(T) resumes the program until t >= T, so the
// program never runs ahead of the physics by more than one statement.

import { compileArduinoSubset } from './compiler.js';
import { sqrt as dsqrt, sin as dsin, cos as dcos } from '../../core/dmath.js';

const STMT_US = 1;    // assumed
const IO_US = 4;      // assumed
const ADC_US = 100;   // assumed (order of magnitude of one AVR ADC conversion; not checked)
const MAX_SERIAL = 64 * 1024;
const MAX_DEPTH = 64; // nested user-function calls; a fixed number so every engine fails at the same call

export class ArduinoSubsetRuntime {
  static language = 'arduino-subset';

  /** @param {import('../../board/board.js').VirtualBoard} board  @param {import('../../core/rng.js').Rng} rng */
  constructor(board, rng) {
    this.board = board; this.rng = rng;
    this.t = 0; this.until = 0;
    this.serial = ''; this.serialTotal = 0;
    this.error = null; this.line = 0; this.done = false;
    this.gen = null;
    this.depth = 0;
  }

  /** @returns {{ok:boolean, error?:{message,line}}} */
  load(source) {
    const r = compileArduinoSubset(source);
    if (!r.ok) return r;
    this.gen = r.factory(this.api())();
    return { ok: true };
  }

  /** Runs the program until its clock reaches tUs (or it fails). */
  runUntil(tUs) {
    if (!this.gen || this.error || this.done) { this.t = Math.max(this.t, tUs); return; }
    this.until = tUs;
    try {
      while (this.t < tUs) {
        const r = this.gen.next();
        if (r.done) { this.done = true; break; }
      }
    } catch (e) {
      this.error = { message: e instanceof RangeError ? 'Gọi hàm lồng quá sâu (đệ quy?)' : String(e.message || e), line: this.line };
    }
  }

  takeSerial() { const s = this.serial; this.serial = ''; return s; }

  api() {
    const self = this, b = this.board;
    const pin = p => { if (typeof p !== 'number' || p < 0 || p >= b.profile.pins) throw new Error(`Chân ${p} không có`); return p; };
    // Advances the program clock to `target`, yielding to the simulation each time the step budget ends.
    function* advanceTo(target) {
      while (self.t < target) {
        if (target <= self.until) { self.t = target; return; }
        self.t = self.until;
        yield 0;
      }
    }
    return {
      STMT_US,
      get t() { return self.t; }, set t(v) { self.t = v; },
      set line(v) { self.line = v; },
      tick() { self.t += STMT_US; return self.t >= self.until; },
      enter() { if (++self.depth > MAX_DEPTH) throw new Error(`Gọi hàm lồng quá ${MAX_DEPTH} tầng (đệ quy?)`); },
      leave() { self.depth--; },
      // wrapping (AVR widths)
      bool: x => (x ? 1 : 0),
      i8: x => ((x | 0) << 24) >> 24, u8: x => (x | 0) & 0xff,
      i16: x => ((Math.trunc(x) | 0) << 16) >> 16, u16: x => (Math.trunc(x) | 0) & 0xffff,
      i32: x => Math.trunc(x) | 0, u32: x => (Math.trunc(x) | 0) >>> 0,
      f32: x => Math.fround(x),
      idiv: (a, b2) => (b2 === 0 ? 0 : Math.trunc(a / b2)), // AVR returns garbage on /0; here 0
      imod: (a, b2) => (b2 === 0 ? 0 : a % b2),
      idx: (i, n) => { if (i < 0 || i >= n) throw new Error(`Chỉ mục mảng ${i} vượt ngoài 0..${n - 1}`); return i; },
      // Arduino API
      pinMode(p, m) { self.t += IO_US; b.pinMode(pin(p), m); },
      digitalWrite(p, v) { self.t += IO_US; b.digitalWrite(pin(p), v, self.t); },
      digitalRead(p) { self.t += IO_US; return b.digitalRead(pin(p), self.t); },
      analogRead(p) { self.t += ADC_US; return b.analogRead(pin(p)); },
      analogWrite(p, v) { self.t += IO_US; b.analogWrite(pin(p), v, self.t); },
      millis() { return Math.floor(self.t / 1000) >>> 0; },
      micros() { return Math.floor(self.t) >>> 0; },
      *delay(ms) { yield* advanceTo(self.t + Math.max(0, ms) * 1000); },
      *delayMicroseconds(us) { yield* advanceTo(self.t + Math.max(0, us)); },
      /** Arduino pulseIn: waits for any pulse in progress to end, then for the pulse, returns its width (us) or 0. */
      *pulseIn(p, level, timeout = 1000000) {
        pin(p);
        const deadline = self.t + timeout;
        function* waitFor(lvl) {
          for (;;) {
            if (b.digitalRead(p, self.t) === lvl) return true;
            if (self.t >= deadline) return false;
            yield* advanceTo(Math.min(b.nextInputEdge(p, self.t), deadline, self.until > self.t ? self.until : self.t + 1000));
          }
        }
        if (!(yield* waitFor(level ? 0 : 1))) return 0;
        if (!(yield* waitFor(level ? 1 : 0))) return 0;
        const start = self.t;
        if (!(yield* waitFor(level ? 0 : 1))) return 0;
        return Math.round(self.t - start) >>> 0;
      },
      abs: x => Math.abs(x), min: (x, y) => (x < y ? x : y), max: (x, y) => (x > y ? x : y),
      constrain: (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x), sq: x => x * x,
      map: (x, a, b2, c, d) => (b2 === a ? c : (Math.trunc(((x - a) * (d - c)) / (b2 - a)) + c) | 0),
      sqrt: x => Math.fround(dsqrt(x)), sin: x => Math.fround(dsin(x)), cos: x => Math.fround(dcos(x)),
      random(a, b2) {
        self.t += IO_US;
        const [lo, hi] = b2 === undefined ? [0, a] : [a, b2];
        return hi <= lo ? lo : lo + Math.floor(self.rng.uniform() * (hi - lo));
      },
      randomSeed() { /* the run seed decides; kept for source compatibility */ },
      serialBegin() { },
      serialPrint(v, kind, fmt, newline) {
        let s;
        if (kind === 'none') s = '';
        else if (kind === 'str') s = v;
        else if (kind === 'int') s = fmt === undefined || fmt === 10 ? String(v) : (v >>> 0).toString(fmt).toUpperCase();
        else s = Number(v).toFixed(fmt === undefined ? 2 : fmt); // Arduino prints floats with 2 decimals by default
        if (newline) s += '\r\n';
        if (self.serialTotal < MAX_SERIAL) { self.serial += s; self.serialTotal += s.length; }
        // No time cost: the real Serial is buffered (blocking when the buffer is full is not modelled).
        return s.length;
      },
    };
  }
}
