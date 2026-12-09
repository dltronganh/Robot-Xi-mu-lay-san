// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// SimControl protocol (I-2): messages between the main thread (UI) and the simulation worker.
// Envelope: { v: PROTOCOL_VERSION, type, id?, payload? }. Replies carry `re: id`.
//
// UI -> worker
//   load     {track, robot, program, run}    build a new session (replies ready | error)
//   start    {speed: number | 'max'}         run; speed = simulated seconds per wall second
//   pause    {}
//   step     {steps: number}                 advance N fixed steps while paused
//   stop     {}                              drop the session
// worker -> UI
//   ready    {route, frame}                  session built
//   frame    {frame, serial}                 ~30 per second while running; serial = new Serial text
//   state    {running: boolean}
//   finished {result, frame, serial}
//   error    {message, line?, kind: 'compile' | 'runtime' | 'internal'}
//
// No SharedArrayBuffer: the program, the board and the physics run in ONE worker in lockstep, so nothing needs to
// block across threads. GitHub Pages cannot send COOP/COEP headers anyway.

export const PROTOCOL_VERSION = 1;
export const msg = (type, payload, id) => ({ v: PROTOCOL_VERSION, type, id, payload });
