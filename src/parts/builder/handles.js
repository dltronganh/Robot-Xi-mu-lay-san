// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Workshop · direct editing of the robot on its top view (no DOM, so it runs in the Node tests).
// The picture keeps the tail of the body at a fixed place; every part is drawn from the axle centre (cx, cy), robot
// mm x forward and y to the left, canvas px X = cx + x s, Y = cy - y s. A handle is a part of the picture the pointer
// can take: it maps a pointer position (robot mm) to values of the same fields the sliders edit, so the robot document
// stays the only state and every value keeps the sliders' limits and steps.

import { geometry } from '../../doc/robot.js';

export const TAIL_X = 70; // canvas px of the tail of the body (fixed: dragging the axle or the front edge keeps it)

/** Scale and axle centre of the top view for a robot. s (px per mm) may be given to keep it while dragging. */
export function previewLayout(robot, height, s = null) {
  const G = geometry(robot);
  const scale = s ?? Math.min(2.4, 420 / (G.length + 60), 250 / (Math.max(G.trackWidth + 14, G.width) + 20));
  return { s: scale, cx: TAIL_X + G.back * scale, cy: height / 2 - 20 };
}

const dist = (px, py, x, y) => Math.hypot(px - x, py - y);
/** Distance from (px, py) to the segment (ax, ay)-(bx, by). */
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2)) : 0;
  return dist(px, py, ax + t * dx, ay + t * dy);
}

/**
 * Handles of the robot in the picture, most specific first (the first one under the pointer wins).
 * Each: { id, name, axis: 'x' | 'y' | 'xy' | 'type', keys: [field keys], at: [X, Y] (px, for the bubble and the focus ring),
 *         mark: { seg: [X0, Y0, X1, Y1] } | { ring: r } | { box: [x0, y0, x1, y1] } (what lights up), hit(X, Y, tol) -> px or null }.
 * dims: boxes of the dimension texts drawn last time, [{ id, key, name, box: [x0, y0, x1, y1] }].
 */
export function handlesOf(robot, L, dims = []) {
  const G = geometry(robot), { s, cx, cy } = L, out = [];
  const P = (x, y) => [cx + x * s, cy - y * s];
  for (const d of dims) {
    const [x0, y0, x1, y1] = d.box;
    out.push({ id: d.id, name: d.name, axis: 'type', keys: [d.key], at: [(x0 + x1) / 2, (y0 + y1) / 2], mark: { box: d.box },
      hit: (X, Y, tol) => (X >= x0 - tol / 2 && X <= x1 + tol / 2 && Y >= y0 - tol / 2 && Y <= y1 + tol / 2 ? 0 : null) });
  }
  for (const p of robot.parts || []) {
    if (p.type !== 'ultrasonic') continue;
    const a = -(p.angle_deg ?? 0) * Math.PI / 180, [X, Y] = P(p.forward_mm ?? 0, p.left_mm ?? 0);
    const ex = -Math.sin(a) * 22, ey = Math.cos(a) * 22; // the board is drawn 44 px long across its heading
    out.push({ id: `sonar:${p.id}`, part: p.id, name: { sonar: 'Siêu âm trước', sonarL: 'Siêu âm trái', sonarR: 'Siêu âm phải' }[p.id] || p.id,
      axis: 'xy', keys: [`${p.id}-fwd`, `${p.id}-left`], at: [X, Y], mark: { seg: [X - ex, Y - ey, X + ex, Y + ey] },
      hit: (x, y, tol) => { const d = segDist(x, y, X - ex, Y - ey, X + ex, Y + ey); return d <= 4 + tol ? d : null; } });
  }
  const bar = (robot.parts || []).find(p => p.type === 'ir-array');
  if (bar) {
    const f = bar.forward_mm ?? 0, l = bar.left_mm ?? 0, half = (bar.count - 1) / 2 * bar.spacing_mm;
    const [X, Y0] = P(f, l + half), [, Y1] = P(f, l - half);
    if (bar.count > 1) {
      for (const [k, Y] of [[0, Y0], [1, Y1]]) {
        out.push({ id: `barend${k}`, name: 'Đầu thanh dò line', axis: 'y', keys: ['spacing'], at: [X, Y], mark: { ring: 9 },
          hit: (x, y, tol) => { const d = dist(x, y, X, Y); return d <= 4 + tol ? d : null; } });
      }
    }
    out.push({ id: 'bar', name: 'Thanh dò line', axis: 'xy', keys: ['fwd', 'left'], at: [X, (Y0 + Y1) / 2], mark: { seg: [X, Y0, X, Y1] },
      hit: (x, y, tol) => { const d = segDist(x, y, X, Y0, X, Y1); return d <= 4 + tol ? d : null; } });
  }
  {
    const [X, Y] = P(G.casterX, 0);
    out.push({ id: 'caster', name: 'Bánh tự lựa', axis: 'x', keys: ['caster'], at: [X, Y], mark: { ring: 11 },
      hit: (x, y, tol) => { const d = dist(x, y, X, Y); return d <= 6 + tol ? d : null; } });
  }
  for (const side of [1, -1]) {
    const [X, Y] = P(0, side * G.trackWidth / 2), hw = G.wheelDiameter * s / 2;
    out.push({ id: side > 0 ? 'wheelL' : 'wheelR', name: side > 0 ? 'Bánh trái' : 'Bánh phải', axis: 'y', keys: ['track'], at: [X, Y], mark: { box: [X - hw, Y - 6, X + hw, Y + 6] },
      hit: (x, y, tol) => { const dx = Math.max(0, Math.abs(x - X) - hw), dy = Math.max(0, Math.abs(y - Y) - 6); const d = Math.hypot(dx, dy); return d <= tol ? d : null; } });
  }
  {
    const [X, Y0] = P(0, G.trackWidth / 2), [, Y1] = P(0, -G.trackWidth / 2);
    out.push({ id: 'axle', name: 'Trục bánh', axis: 'x', keys: ['axle'], at: [X, cy], mark: { seg: [X, Y0, X, Y1] },
      hit: (x, y, tol) => { const d = segDist(x, y, X, Y0, X, Y1); return d <= 2 + tol ? d : null; } });
  }
  {
    const [X, Y0] = P(G.front, G.width / 2), [, Y1] = P(G.front, -G.width / 2);
    out.push({ id: 'front', name: 'Mép trước (dài)', axis: 'x', keys: ['length'], at: [X, cy], mark: { seg: [X, Y0, X, Y1] },
      hit: (x, y, tol) => { const d = segDist(x, y, X, Y0, X, Y1); return d <= 2 + tol ? d : null; } });
  }
  for (const side of [1, -1]) {
    const [X0, Y] = P(-G.back, side * G.width / 2), [X1] = P(G.front, 0);
    out.push({ id: side > 0 ? 'sideL' : 'sideR', name: 'Mép bên (rộng)', axis: 'y', keys: ['width'], at: [(X0 + X1) / 2, Y], mark: { seg: [X0, Y, X1, Y] },
      hit: (x, y, tol) => { const d = segDist(x, y, X0, Y, X1, Y); return d <= 2 + tol ? d : null; } });
  }
  return out;
}

/** The handle under (X, Y) px, or null: the nearest among those hit, in list order on a tie. */
export function handleAt(list, X, Y, tol) {
  let best = null, bd = Infinity;
  for (const h of list) { const d = h.hit(X, Y, tol); if (d !== null && d < bd) { bd = d; best = h; } }
  return best;
}

/**
 * Raw values (mm, not yet stepped or clamped) a handle asks for when the pointer is at (X, Y) px.
 * grab = { dx, dy } robot mm between the pointer and the handle's own point at the press (a part keeps that offset).
 */
export function pointerValues(id, robot, L, X, Y, grab = { dx: 0, dy: 0 }) {
  const G = geometry(robot), { s, cx, cy } = L;
  const x = (X - cx) / s, y = (cy - Y) / s;
  if (id.startsWith('sonar:')) return { [`${id.slice(6)}-fwd`]: x - grab.dx, [`${id.slice(6)}-left`]: y - grab.dy };
  if (id === 'bar') return { fwd: x - grab.dx, left: y - grab.dy };
  if (id === 'barend0' || id === 'barend1') {
    const bar = robot.parts.find(p => p.type === 'ir-array');
    return { spacing: Math.abs(y - (bar.left_mm ?? 0)) * 2 / Math.max(1, bar.count - 1) };
  }
  if (id === 'caster') return { caster: x - grab.dx + G.back };
  if (id === 'wheelL' || id === 'wheelR') return { track: 2 * Math.abs(y) };
  // the tail stays at TAIL_X: the axle and the front edge are measured from it
  if (id === 'axle') return { axle: (X - TAIL_X) / s };
  if (id === 'front') return { length: (X - TAIL_X) / s };
  if (id === 'sideL' || id === 'sideR') return { width: 2 * Math.abs(y) };
  return {};
}

/** The handle's own point in robot mm (to keep the grab offset of a part taken off its centre). */
export function handlePoint(id, robot) {
  const G = geometry(robot);
  if (id.startsWith('sonar:')) { const p = robot.parts.find(q => q.id === id.slice(6)); return [p.forward_mm ?? 0, p.left_mm ?? 0]; }
  if (id === 'bar') { const p = robot.parts.find(q => q.type === 'ir-array'); return [p.forward_mm ?? 0, p.left_mm ?? 0]; }
  if (id === 'caster') return [G.casterX, 0];
  return null;
}

/** A value on the field's step (from its minimum, like the slider) and inside its limits. */
export function stepValue(v, min, max, step) {
  const q = Math.round((v - min) / step) * step + min;
  return Math.max(min, Math.min(max, Math.round(q * 1000) / 1000));
}

/**
 * Boxes [x0, y0, x1, y1] (px) of what a text on the picture must not cover: the line-sensor bar (as it is drawn lit,
 * 6 px wide), its eye dots and their pin names (eyeLabelW px wide each), the ultrasonic boards, the caster's circle.
 */
export function busyBoxes(robot, L, eyeLabelW = 22) {
  const G = geometry(robot), { s, cx, cy } = L, out = [];
  const P = (x, y) => [cx + x * s, cy - y * s];
  for (const p of robot.parts || []) {
    const [X, Y] = P(p.forward_mm ?? 0, p.left_mm ?? 0);
    if (p.type === 'ir-array') {
      const half = (p.count - 1) / 2 * p.spacing_mm, [, Y0] = P(0, (p.left_mm ?? 0) + half), [, Y1] = P(0, (p.left_mm ?? 0) - half);
      out.push([X - 5, Math.min(Y0, Y1) - 5, X + 5, Math.max(Y0, Y1) + 5]);
      for (let i = 0; i < p.count; i++) {
        const [, y] = P(0, (p.left_mm ?? 0) + ((p.count - 1) / 2 - i) * p.spacing_mm);
        out.push([X + 4, y - 9, X + 8 + eyeLabelW, y + 6]);
      }
    } else if (p.type === 'ultrasonic') {
      const a = -(p.angle_deg ?? 0) * Math.PI / 180, ex = Math.abs(Math.sin(a)) * 22 + Math.abs(Math.cos(a)) * 4, ey = Math.abs(Math.cos(a)) * 22 + Math.abs(Math.sin(a)) * 4;
      out.push([X - ex, Y - ey, X + ex, Y + ey]);
    } else if (p.type === 'camera') out.push([X - 7, Y - 7, X + 7, Y + 7]);
  }
  const [kx, ky] = P(G.casterX, 0);
  out.push([kx - 8, ky - 8, kx + 8, ky + 8]);
  return out;
}

/**
 * Where a label w x h px (baseline at the bottom) goes next to an anchor: the first of a ring of places around it, at
 * growing distances, that stays inside the picture and covers none of the boxes; else the place that covers least.
 * Returns [x, baseline y].
 */
export function labelSpot([ax, ay], w, h, boxes, [W, H]) {
  const cover = (x, y) => {
    let a = 0;
    for (const [x0, y0, x1, y1] of boxes) a += Math.max(0, Math.min(x + w, x1) - Math.max(x, x0)) * Math.max(0, Math.min(y, y1) - Math.max(y - h, y0));
    return a;
  };
  let best = null, bestA = Infinity;
  for (const d of [10, 24, 40, 60, 84]) {
    for (const [x, y] of [[ax - w - d, ay + h / 2 - 1], [ax + d, ay + h / 2 - 1], [ax - w / 2, ay - d], [ax - w / 2, ay + d + h],
      [ax - w - d, ay - d], [ax + d, ay - d], [ax - w - d, ay + d + h], [ax + d, ay + d + h]]) {
      if (x < 2 || x + w > W - 2 || y - h < 2 || y > H - 2) continue;
      const a = cover(x, y);
      if (a === 0) return [x, y];
      if (a < bestA) { bestA = a; best = [x, y]; }
    }
  }
  return best || [ax + 10, ay + h / 2];
}
