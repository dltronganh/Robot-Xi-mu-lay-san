// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Main-thread side of the SimControl protocol: one worker, one session at a time.

import { msg } from '../sim/protocol.js';

export class SimClient {
  constructor(handlers) {
    this.handlers = handlers; // {ready, frame, state, finished, error}
    this.worker = null;
    this.nextId = 1;
  }
  ensure() {
    if (this.worker) return;
    this.worker = new Worker(new URL('../sim/worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev) => { const m = ev.data; this.handlers[m.type]?.(m.payload, m); };
    this.worker.onerror = (e) => this.handlers.error?.({ kind: 'internal', message: e.message || 'worker error' });
  }
  send(type, payload) { this.ensure(); this.worker.postMessage(msg(type, payload, this.nextId++)); }
  load(docs) { this.send('load', docs); }
  start(speed) { this.send('start', { speed }); }
  pause() { this.send('pause', {}); }
  step(steps) { this.send('step', { steps }); }
  /** Kills the worker: the only way to stop user code that never yields (should not happen; a safety net). */
  terminate() { if (this.worker) { this.worker.terminate(); this.worker = null; } }
}
