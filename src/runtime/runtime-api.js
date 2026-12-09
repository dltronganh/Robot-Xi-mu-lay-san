// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// ProgramRuntime interface. Every way of running user code implements this, so the
// session, the board and the devices never change when a runtime is added ([CODE] §2.3 point 5, §4 point 4).
//
//   constructor(board: VirtualBoard, rng: Rng)
//   load(source: string): {ok: true} | {ok: false, error: {message, line}}
//   runUntil(tUs: number): void      run the program until its clock reaches tUs (simulated microseconds)
//   takeSerial(): string             serial output produced since the last call
//   error: null | {message, line}    runtime error (the session stops the run)
//   line: number                     source line being executed (for highlighting)
//
// Implementations:
//   arduino-subset  INTERIM: Arduino C subset -> JS generators (this repository)          [CODE] §3.2
//   avr8js          TARGET:  avr-gcc (wasm, in a worker) -> .hex -> avr8js ATmega328P     [CODE] §3.1  (not built yet)
//   micropython     LATER:   MicroPython wasm or rp2040js                                [CODE] §3.3

import { ArduinoSubsetRuntime } from './arduino-subset/runtime.js';

export const RUNTIMES = {
  'arduino-subset': ArduinoSubsetRuntime,
};

export function createRuntime(language, board, rng) {
  const R = RUNTIMES[language];
  if (!R) throw new Error(`No runtime for language "${language}"`);
  return new R(board, rng);
}
