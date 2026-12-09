// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// FNV-1a 32-bit hashes: used to name random streams and to fingerprint documents and traces, so a run result can
// say exactly which inputs produced it.

export function fnv1aString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h ^= c & 0xff; h = Math.imul(h, 0x01000193);
    h ^= c >>> 8; h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Incremental hash over numbers (their exact float64 bits). */
export class Hasher {
  constructor() { this.h = 0x811c9dc5; this.buf = new DataView(new ArrayBuffer(8)); }
  num(x) {
    // NaN bit patterns may differ between engines: hash every NaN as the same value.
    this.buf.setFloat64(0, Number.isNaN(x) ? 0x7ff8 : x);
    for (let i = 0; i < 8; i++) { this.h ^= this.buf.getUint8(i); this.h = Math.imul(this.h, 0x01000193); }
    return this;
  }
  str(s) { this.num(fnv1aString(s)); return this; }
  hex() { return (this.h >>> 0).toString(16).padStart(8, '0'); }
}

/** Stable JSON (sorted keys) so the same document always hashes the same. */
export function stableStringify(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
}

export function hashDoc(doc) { return fnv1aString(stableStringify(doc)).toString(16).padStart(8, '0'); }
