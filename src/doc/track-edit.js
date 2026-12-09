// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Edits of a track-v3 document (pure: no DOM; each function returns a new document and leaves its input alone).
// Used by the eraser and the edit handles of the field; tested in tests/core.tests.js.
//
// A "segment" is what one press (or one free-hand drag) drew: one entry of piece.segs (a straight edge, an arc, a
// curve, a free-hand stroke). Erasing a segment in the middle of a piece splits the piece in two; circles and grids
// are erased whole.

import { hypot } from '../core/dmath.js';

const copy = o => JSON.parse(JSON.stringify(o));

/** Last point of a segment. */
export function segEnd(seg) {
  if (seg.line) return seg.line;
  if (seg.arc) return seg.arc;
  if (seg.cubic) return seg.cubic[2];
  return seg.points?.length ? seg.points[seg.points.length - 1] : null;
}
/** Start point of each segment (the pen before it). */
export function segStarts(piece) {
  const out = [];
  let pen = piece.from;
  for (const sg of piece.segs || []) { out.push(pen); pen = segEnd(sg) || pen; }
  return out;
}
/** A piece id not used yet: prefix + number. */
export function freshId(track, prefix = 'p') {
  const ids = new Set((track.pieces || []).map(p => p.id));
  let n = (track.pieces || []).length + 1; while (ids.has(prefix + n)) n++;
  return prefix + n;
}

/** Erase a whole piece (a line, a circle, a grid). */
export function erasePiece(track, pi) {
  const t = copy(track);
  t.pieces.splice(pi, 1);
  return t;
}

/**
 * Erase one segment of a chain piece. The part before it stays as the piece; the part after it becomes a new piece
 * starting where the erased segment ended (same style, same shapes: an arc keeps its bulge because it still starts on
 * the same point). An empty part is dropped.
 */
export function eraseSegment(track, pi, si) {
  const t = copy(track), p = t.pieces[pi];
  if (!p.segs || p.grid || p.circle) return erasePiece(track, pi);
  const before = p.segs.slice(0, si), after = p.segs.slice(si + 1);
  const end = segEnd(p.segs[si]);
  const out = [];
  if (before.length) out.push({ ...p, segs: before });
  if (after.length && end) {
    const { id, ...rest } = p;
    const q = { ...rest, id: before.length ? freshId(t, 'p') : id, from: [end[0], end[1]], segs: after };
    // a free-hand stroke right after starts with the old pen point: drop that duplicate
    const f = after[0];
    if (f.points?.length > 1 && f.points[0][0] === end[0] && f.points[0][1] === end[1]) f.points = f.points.slice(1);
    out.push(q);
  }
  t.pieces.splice(pi, 1, ...out);
  return t;
}

/** Handles of a chain piece: the start (vi = -1) and the end of every segment (vi = segment index). */
export function vertices(piece) {
  if (!piece.from || piece.grid || piece.circle) return [];
  const out = [{ vi: -1, x: piece.from[0], y: piece.from[1] }];
  (piece.segs || []).forEach((sg, k) => { const e = segEnd(sg); if (e) out.push({ vi: k, x: e[0], y: e[1] }); });
  return out;
}

/**
 * Move one vertex of a chain piece to p. The shapes on both sides follow: a straight edge just ends elsewhere; an arc
 * keeps its bulge (so its radius scales with its chord); a curve's handle next to the moved point moves with it; a
 * free-hand stroke ending there moves its last point (and the next stroke's first point when it repeated it).
 */
export function moveVertex(track, pi, vi, p) {
  const t = copy(track), piece = t.pieces[pi];
  const old = vi < 0 ? piece.from : segEnd(piece.segs[vi]);
  if (!old) return t;
  const dx = p[0] - old[0], dy = p[1] - old[1];
  const set = (arr, i) => { arr[i] = [p[0], p[1]]; };
  if (vi < 0) piece.from = [p[0], p[1]];
  else {
    const sg = piece.segs[vi];
    if (sg.line) sg.line = [p[0], p[1]];
    else if (sg.arc) sg.arc = [p[0], p[1]];
    else if (sg.cubic) { sg.cubic[1] = [sg.cubic[1][0] + dx, sg.cubic[1][1] + dy]; set(sg.cubic, 2); }
    else if (sg.points?.length) set(sg.points, sg.points.length - 1);
  }
  const next = piece.segs[vi + 1];
  if (next?.cubic) next.cubic[0] = [next.cubic[0][0] + dx, next.cubic[0][1] + dy];
  if (next?.points?.length && next.points[0][0] === old[0] && next.points[0][1] === old[1]) next.points[0] = [p[0], p[1]];
  return t;
}

/**
 * Bulge for an arc from a to b whose middle passes as near as it can to m (the sagitta is the distance from m to the
 * chord, measured to the right of a -> b, which is the side a positive bulge bows to). |bulge| is capped at 3
 * (about three quarters of a circle).
 */
export function bulgeThrough(a, b, m) {
  const dx = b[0] - a[0], dy = b[1] - a[1], c = hypot(dx, dy);
  if (!c) return 0;
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const right = ((m[0] - mx) * dy - (m[1] - my) * dx) / c; // signed distance to the right of the chord
  const bulge = 2 * right / c;
  return Math.max(-3, Math.min(3, Math.round(bulge * 1e6) / 1e6));
}
/** Middle point of an arc from a to b with this bulge (where its handle is drawn). */
export function arcMiddle(a, b, bulge) {
  const dx = b[0] - a[0], dy = b[1] - a[1], c = hypot(dx, dy);
  const s = bulge * c / 2; // sagitta, to the right of a -> b
  return [(a[0] + b[0]) / 2 + s * dy / c, (a[1] + b[1]) / 2 - s * dx / c];
}
/** Change the bulge of segment si (an arc) of piece pi. */
export function setBulge(track, pi, si, bulge) {
  const t = copy(track);
  t.pieces[pi].segs[si].bulge = bulge;
  return t;
}
/** Change any part of a circle or a grid (patch merged into piece.circle or piece.grid). */
export function patchShape(track, pi, patch) {
  const t = copy(track), p = t.pieces[pi];
  if (p.circle) Object.assign(p.circle, patch);
  if (p.grid) Object.assign(p.grid, patch);
  return t;
}
