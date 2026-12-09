// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Undo / redo for one document (application layer). Keeps snapshots of the whole document as JSON text,
// so an undo gives back exactly the document that was there before (same bytes, same simulation result). No DOM:
// runs in Node for the tests. The simulation core never sees this; it only ever gets plain documents.

export class History {
  /** limit = how many steps can be undone; the oldest step is dropped beyond it. */
  constructor(limit = 100) {
    this.limit = limit;
    this.past = [];   // snapshots before each change, oldest first
    this.future = []; // snapshots undone, most recent last
  }
  /** Snapshot text of a document (a string is taken as a snapshot already). */
  static snap(doc) { return typeof doc === 'string' ? doc : JSON.stringify(doc); }

  /** Call when the document changes from `before` to `after`. A change that changes nothing is not a step. */
  record(before, after) {
    const b = History.snap(before), a = History.snap(after);
    if (a === b) return false;
    this.past.push(b);
    if (this.past.length > this.limit) this.past.splice(0, this.past.length - this.limit);
    this.future = [];
    return true;
  }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  /** Returns the document to show after undoing, given the one shown now; null when there is nothing to undo. */
  undo(current) {
    if (!this.past.length) return null;
    this.future.push(History.snap(current));
    return JSON.parse(this.past.pop());
  }
  redo(current) {
    if (!this.future.length) return null;
    this.past.push(History.snap(current));
    return JSON.parse(this.future.pop());
  }
  clear() { this.past = []; this.future = []; }
}
