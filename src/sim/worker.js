// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Simulation worker: owns one SimSession and paces it against the wall clock (pacing lives here, not in the core;
// results never depend on it). Speaks the protocol in protocol.js.

import { SimSession } from './session.js';
import { msg, PROTOCOL_VERSION } from './protocol.js';

let session = null;
let running = false;
let speed = 1;
let lastWall = 0, lastFrameWall = 0;
let pendingSerial = '';
let timer = null;

const post = (type, payload, re) => self.postMessage({ ...msg(type, payload), re });

function takeSerial() {
  const all = session.serialLog;
  const out = all.slice(pendingSerial.length);
  pendingSerial = all;
  return out;
}

function finish() {
  running = false;
  post('finished', { result: session.result(), frame: session.frame(), serial: takeSerial() });
}

function tick() {
  timer = null;
  if (!running || !session) return;
  const now = performance.now();
  const wallDt = Math.min(0.1, (now - lastWall) / 1000); // a hidden tab must not cause a huge catch-up
  lastWall = now;
  const t0 = performance.now();
  if (speed === 'max') {
    while (!session.done && performance.now() - t0 < 30) session.runUntil(session.time + 0.05);
  } else {
    session.runUntil(session.time + wallDt * speed);
  }
  if (session.done) { finish(); return; }
  if (now - lastFrameWall >= 33) { lastFrameWall = now; post('frame', { frame: session.frame(), serial: takeSerial() }); }
  timer = setTimeout(tick, 4);
}

self.onmessage = (ev) => {
  const m = ev.data || {};
  if (m.v !== PROTOCOL_VERSION) { post('error', { kind: 'internal', message: `protocol v${m.v} != ${PROTOCOL_VERSION}` }, m.id); return; }
  try {
    switch (m.type) {
      case 'load': {
        running = false; pendingSerial = '';
        session = new SimSession(m.payload);
        if (session.compileError) { post('error', { kind: 'compile', ...session.compileError }, m.id); return; }
        post('ready', { route: { length: session.route.length }, frame: session.frame() }, m.id);
        break;
      }
      case 'start':
        if (!session) return;
        speed = m.payload?.speed ?? 1;
        if (session.done) { finish(); return; }
        running = true; lastWall = performance.now();
        post('state', { running: true });
        if (!timer) timer = setTimeout(tick, 0);
        break;
      case 'pause':
        running = false; post('state', { running: false });
        break;
      case 'step':
        if (!session || running) return;
        for (let i = 0; i < (m.payload?.steps ?? 1) && !session.done; i++) session.step();
        if (session.done) finish(); else post('frame', { frame: session.frame(), serial: takeSerial() });
        break;
      case 'stop':
        running = false; session = null;
        break;
    }
  } catch (e) {
    running = false;
    post('error', { kind: 'internal', message: String(e && e.message || e) }, m.id);
  }
};
