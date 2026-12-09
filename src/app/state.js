// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Application layer (L5/L6): holds the four documents, notifies the parts when one changes, saves them in this
// browser only (no server, no account), imports/exports them as files. Parts never import each other; they read and
// write documents here.

import { upgradeRobot } from '../doc/robot.js';
import { upgradeTrack } from '../doc/track.js';

const KEY = 'mo-phong-robot:v1:docs';
/** Older formats this app can still open, with their upgrade function. */
const UPGRADES = { robot: upgradeRobot, track: upgradeTrack };
function upgrade(kind, doc, want) {
  if (doc && doc.format !== want && UPGRADES[kind]) { try { return UPGRADES[kind](doc); } catch { return null; } }
  return doc;
}
const listeners = new Set();

export const state = { track: null, robot: null, program: null, run: null };

export async function loadDefaults() {
  const get = async (f, text = false) => { const r = await fetch(f); if (!r.ok) throw new Error(f); return text ? r.text() : r.json(); };
  const [track, robot, source, run] = await Promise.all([
    get('examples/track-default.json'), get('examples/robot-5eye.json'), get('examples/line-follow-5.ino', true),
    get('examples/run-default.json'),
  ]);
  return { track, robot, program: { format: 'program-v1', language: 'arduino-subset', source }, run };
}

export async function init() {
  const defaults = await loadDefaults();
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { saved = null; }
  for (const k of Object.keys(state)) {
    const doc = saved && saved[k] ? upgrade(k, saved[k], defaults[k].format) : null;
    state[k] = doc && doc.format === defaults[k].format ? doc : defaults[k];
  }
  state.defaults = defaults;
  // A saved field with no drawn lines (lines cleared, maybe only stray strokes left by scrolling on a phone) opens as
  // the sample field instead. The field tab keeps the saved one one undo step away (state.emptyTrackSaved).
  if (state.track !== defaults.track && !state.track.pieces?.some(p => (p.segs?.length || p.grid || p.circle) && !isStray(p))) {
    state.emptyTrackSaved = state.track;
    state.track = JSON.parse(JSON.stringify(defaults.track));
  }
}
/**
 * A piece that is one single free-hand stroke: what a finger scrolling over the field drew on a phone before the
 * field was locked for scrolling (version 0.4.1). A field made only of such strokes does not count as drawn.
 */
function isStray(p) {
  return !p.grid && !p.circle && (p.segs || []).length === 1 && !!p.segs[0].points;
}

export function set(kind, doc) {
  state[kind] = doc;
  try { localStorage.setItem(KEY, JSON.stringify({ track: state.track, robot: state.robot, program: state.program, run: state.run })); } catch { /* storage may be blocked */ }
  for (const fn of listeners) fn(kind);
}
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export const clone = o => JSON.parse(JSON.stringify(o));

/** Lets the user save a document as a file (no native dialog: a download link). */
export function exportDoc(kind, filename = `${kind}.json`) {
  const blob = new Blob([JSON.stringify(state[kind], null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Reads a document from a user-picked file. Returns an error string or null. */
export async function importDoc(kind, file) {
  try {
    const want = state.defaults[kind].format;
    let doc = JSON.parse(await file.text());
    try { doc = upgrade(kind, doc, want) || doc; } catch { /* reported below */ }
    const what = { track: 'tệp sân', robot: 'tệp robot' }[kind] || 'tệp đúng loại';
    if (doc.format !== want) return `Tệp này không phải ${what} (định dạng ${doc.format || 'không rõ'}, cần ${want} hoặc bản cũ hơn).`;
    set(kind, doc);
    return null;
  } catch (e) { return 'Không đọc được tệp: ' + e.message; }
}
