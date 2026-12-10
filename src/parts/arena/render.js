// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Canvas 2D renderer for the field (display only; the simulation never reads pixels from here).
// World: mm, y up. Canvas: px, y down.

import { flattenTrack, flattenPiece, arcGeometry, pieceEnd, finishRect } from '../../core/track.js';

/** Flattened lines of a track, kept per track object (a run redraws ~30 times a second; the track does not change). */
const lineCache = new WeakMap();
export function forgetLines(track) { lineCache.delete(track); }
export function linesOf(track) {
  let r = lineCache.get(track);
  if (!r) { r = flattenTrack(track); lineCache.set(track, r); }
  return r;
}

/** Smallest radius of curvature of a cubic Bezier (sampled), mm. */
export function cubicMinRadius(p0, c1, c2, p1) {
  let rmin = Infinity;
  for (let k = 0; k <= 64; k++) {
    const t = k / 64, u = 1 - t;
    const dx = 3 * (u * u * (c1[0] - p0[0]) + 2 * u * t * (c2[0] - c1[0]) + t * t * (p1[0] - c2[0]));
    const dy = 3 * (u * u * (c1[1] - p0[1]) + 2 * u * t * (c2[1] - c1[1]) + t * t * (p1[1] - c2[1]));
    const ddx = 6 * (u * (c2[0] - 2 * c1[0] + p0[0]) + t * (p1[0] - 2 * c2[0] + c1[0]));
    const ddy = 6 * (u * (c2[1] - 2 * c1[1] + p0[1]) + t * (p1[1] - 2 * c2[1] + c1[1]));
    const cross = Math.abs(dx * ddy - dy * ddx), sp = Math.hypot(dx, dy);
    if (cross > 1e-12 && sp > 1e-9) rmin = Math.min(rmin, sp ** 3 / cross);
  }
  return rmin;
}
/** Arcs, curves and circles with a radius under 100 mm: [{pts, r, width}] (pts flattened, mm). */
function tightTurns(track) {
  const out = [];
  for (const p of track.pieces || []) {
    if (p.circle) { if (p.circle.r_mm < 100) out.push({ pts: flattenPiece(p)[0].pts, r: p.circle.r_mm, width: p.width ?? 20 }); continue; }
    if (!p.from) continue;
    let pen = p.from;
    for (const sg of p.segs || []) {
      let r = Infinity;
      if (sg.arc) r = arcGeometry(pen, sg.arc, sg.bulge || 0)?.r ?? Infinity;
      else if (sg.cubic) r = cubicMinRadius(pen, sg.cubic[0], sg.cubic[1], sg.cubic[2]);
      if (r < 100 && sg.style !== 'none') out.push({ pts: flattenPiece({ from: pen, segs: [sg] })[0].pts, r, width: sg.width ?? p.width ?? 20 });
      const end = sg.line || sg.arc || sg.cubic?.[2] || sg.points?.at(-1);
      if (end) pen = end;
    }
  }
  return out;
}

const LAMP_SHORT = { led: 'LED', fluorescent: 'huỳnh quang', incandescent: 'sợi đốt', halogen: 'halogen', sun: 'nắng' };
/** Light on the floor as Vietnamese text: "2.000 lux" (old track-v1 lamps have no lux). */
export const luxText = L => (L.lux === undefined ? '? lux' : `${Math.round(L.lux).toLocaleString('vi-VN')} lux`);
const SEL = '#b35c00';
const SNAP = '#7b3fb8'; // snapped point mark (purple) // selection colour (matches --focus in style.css)
const END_MARK = '#ff8f00'; // line end the next point joins (amber, seen on white and black floors)
const MIN_GRID_PX = 8;      // grid lines closer than this on screen are not drawn
/** True for a dark floor colour (#rrggbb): the grid is drawn light on it. */
function isDark(c) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c || '');
  return !!m && (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) < 96;
}

export class View {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.scale = 0.4; this.pad = 8;
    // zoom 1 = the whole field fits the canvas; pan moves the zoomed field (CSS px). The view never changes the
    // documents: every pointer position goes through world(), every drawing through px(), so zoom cannot shift edits.
    this.zoom = 1; this.panX = 0; this.panY = 0; this.base = 0.4; this.w = 1; this.h = 1; this.cssW = 600; this.cssH = 400;
    this.ox = this.pad; this.oy = this.pad;
  }

  /**
   * Size the canvas to its CSS width and at most maxH CSS px high, and fit the whole field inside, true to scale
   * (the field never stretches; spare room on the sides stays empty). Keeps the current zoom and pan.
   * fill: the canvas takes all of maxH (the field centred in it), so a zoomed-in field has the whole height to show.
   */
  fit(track, maxH = Infinity, fill = false) {
    const c = this.canvas;
    const dpr = globalThis.devicePixelRatio || 1;
    const cssW = c.clientWidth || 600;
    const fullH = track.size.h * (cssW - 2 * this.pad) / track.size.w + 2 * this.pad;
    const cssH = Math.floor(Math.max(160, fill && isFinite(maxH) ? maxH : Math.min(fullH, maxH))); // down: half a pixel too much makes a page scrollbar
    c.style.height = cssH + 'px';
    c.width = Math.round(cssW * dpr); c.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = track.size.w; this.h = track.size.h; this.cssW = cssW; this.cssH = cssH;
    this.base = Math.min((cssW - 2 * this.pad) / this.w, (cssH - 2 * this.pad) / this.h);
    this.apply();
  }
  static ZOOM_MAX = 8;
  /** Recompute scale and origin from zoom and pan; the pan is held so the field cannot slide out of sight. */
  apply() {
    this.zoom = Math.max(1, Math.min(View.ZOOM_MAX, this.zoom));
    this.scale = this.base * this.zoom;
    const fw = this.w * this.scale, fh = this.h * this.scale;
    const mx = Math.max(0, (fw - this.cssW) / 2 + this.pad), my = Math.max(0, (fh - this.cssH) / 2 + this.pad);
    this.panX = Math.max(-mx, Math.min(mx, this.panX)); this.panY = Math.max(-my, Math.min(my, this.panY));
    this.ox = (this.cssW - fw) / 2 + this.panX; this.oy = (this.cssH - fh) / 2 + this.panY;
  }
  /** Zoom by a factor keeping the canvas point (cx, cy) over the same spot of the field (default: the centre). */
  zoomAt(factor, cx = this.cssW / 2, cy = this.cssH / 2) {
    const [wx, wy] = this.world(cx, cy);
    this.zoom *= factor; this.apply();
    const [nx, ny] = this.px(wx, wy);
    this.panX += cx - nx; this.panY += cy - ny; this.apply();
  }
  panBy(dx, dy) { this.panX += dx; this.panY += dy; this.apply(); }
  /** Back to the whole field. */
  fitAll() { this.zoom = 1; this.panX = 0; this.panY = 0; this.apply(); }
  px(x, y) { return [this.ox + x * this.scale, this.oy + (this.h - y) * this.scale]; }
  /** CSS pixel -> world mm */
  world(px, py) { return [(px - this.ox) / this.scale, this.h - (py - this.oy) / this.scale]; }

  drawTrack(track, { showGaps = true, selected = null, hover = null, finishOn = false, snapGrid = 0 } = {}) {
    const g = this.ctx, s = this.scale;
    g.save();
    g.fillStyle = this.bg || '#eef0ec'; g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const [x0, y0] = this.px(0, track.size.h);
    g.fillStyle = track.floor.color || '#fff';
    g.fillRect(x0, y0, track.size.w * s, track.size.h * s);
    if (snapGrid > 0) this.snapGrid(track, snapGrid);
    // light zones
    const isSel = (kind, i) => selected && selected.kind === kind && selected.i === i;
    (track.lights || []).forEach((L, i) => {
      const [cx, cy] = this.px(L.x, L.y);
      g.fillStyle = 'rgba(255, 196, 0, 0.18)'; g.strokeStyle = 'rgba(200, 140, 0, 0.6)'; g.setLineDash([4, 4]);
      g.beginPath(); g.arc(cx, cy, L.r * s, 0, Math.PI * 2); g.fill(); g.stroke();
      g.setLineDash([]);
      g.fillStyle = '#8a6200'; g.beginPath(); g.arc(cx, cy, 4.5, 0, Math.PI * 2); g.fill(); // centre: grab here
      // label only for the selected or pointed lamp, so overlapping lamps stay readable
      if (isSel('lamp', i) || (hover && hover.kind === 'lamp' && hover.i === i)) {
        this.label(`Đèn ${/(\d+)$/.exec(L.id || '')?.[1] ?? i + 1} · ${LAMP_SHORT[L.kind] || 'đèn'} · ${luxText(L)}`, cx + 8, cy + 20);
      }
    });
    // lines: every piece flattened by the core (the very same polylines the sensors see); consecutive segments of
    // one style are stroked as one path, the dash phase follows the length along the piece
    g.save(); g.beginPath(); g.rect(x0, y0, track.size.w * s, track.size.h * s); g.clip(); // lines stay on the field
    for (const run of linesOf(track)) {
      let i0 = 0;
      while (i0 < run.seg.length) {
        const st = run.seg[i0];
        let i1 = i0; while (i1 + 1 < run.seg.length && run.seg[i1 + 1] === st) i1++;
        const pts = run.pts.slice(i0, i1 + 2);
        g.lineCap = 'butt'; g.lineJoin = 'round';
        if (st.style === 'none') {
          if (showGaps) { g.strokeStyle = '#2f6aad'; g.lineWidth = 2; g.setLineDash([3, 5]); /* 5.6:1 on the white field (WCAG 1.4.11 needs 3:1) */ this.path(pts); g.stroke(); }
        } else {
          const ink = track.inks[st.ink] || { color: '#111' };
          g.strokeStyle = ink.color; g.lineWidth = Math.max(1, st.width * s);
          if (st.style === 'dashed') { g.setLineDash([st.dash * s, st.gap * s]); g.lineDashOffset = (run.s[i0] % (st.dash + st.gap)) * s; }
          else g.setLineDash([]);
          if (run.closed && i0 === 0 && i1 === run.seg.length - 1) { this.path(pts); g.closePath(); } else this.path(pts);
          g.stroke();
        }
        g.setLineDash([]);
        i0 = i1 + 1;
      }
    }
    g.restore();
    // tight turns (radius under 100 mm) are tinted orange, so the student sees them without running
    for (const t of tightTurns(track)) {
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = t.r < 75 ? 'rgba(214, 69, 0, 0.75)' : 'rgba(255, 140, 0, 0.6)'; g.lineWidth = Math.max(4, t.width * s + 6);
      this.path(t.pts); g.stroke(); g.restore();
    }
    if (track.finish) this.drawFinish(track.finish, finishOn);
    // obstacles
    for (const ob of track.obstacles || []) {
      g.fillStyle = ob.material === 'soft' ? '#c9b8a6' : '#7d8590'; g.strokeStyle = '#3d434b'; g.lineWidth = 1;
      this.path(ob.points); g.closePath(); g.fill(); g.stroke();
    }
    // selection: outline plus a small delete button (x) at the top right
    if (selected) {
      const item = (selected.kind === 'lamp' ? track.lights : track.obstacles)?.[selected.i];
      if (item) {
        g.strokeStyle = SEL; g.lineWidth = 2.5; g.setLineDash([6, 4]);
        if (selected.kind === 'lamp') { const [cx, cy] = this.px(item.x, item.y); g.beginPath(); g.arc(cx, cy, Math.max(10, item.r * s), 0, Math.PI * 2); g.stroke(); }
        else { this.path(item.points); g.closePath(); g.stroke(); }
        g.setLineDash([]);
        const [hx, hy] = this.deleteHandle(selected.kind, item);
        g.fillStyle = '#b3261e'; g.beginPath(); g.arc(hx, hy, 10, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath();
        g.moveTo(hx - 4, hy - 4); g.lineTo(hx + 4, hy + 4); g.moveTo(hx + 4, hy - 4); g.lineTo(hx - 4, hy + 4); g.stroke();
      }
    }
    // start
    if (track.start) {
      const [sx, sy] = this.px(track.start.x, track.start.y);
      const a = -(track.start.theta || 0) * Math.PI / 180;
      g.strokeStyle = '#1b7f3b'; g.fillStyle = '#1b7f3b'; g.lineWidth = 2;
      g.beginPath(); g.arc(sx, sy, 5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 18 * Math.cos(a), sy + 18 * Math.sin(a)); g.stroke();
    }
    // open ends of the pieces: drawing on from one of them continues that piece
    for (const p of track.pieces || []) {
      const e = pieceEnd(p);
      if (e) { const [ex, ey] = this.px(e.x, e.y); g.fillStyle = '#b3261e'; g.fillRect(ex - 5, ey - 5, 10, 10); }
    }
    g.restore();
  }

  /**
   * Finish line: a checkered band across the way, two rows of squares (like a race finish), drawn true to size.
   * Picture only: the line sensors do not see it (src/core/track.js FloorImage paints the line pieces only).
   */
  drawFinish(f, on = false) {
    const g = this.ctx, s = this.scale;
    const L = (f.length || 240) * s, D = (f.depth || 40) * s;
    const [cx, cy] = this.px(f.x, f.y);
    g.save();
    g.translate(cx, cy); g.rotate(-(f.theta || 0) * Math.PI / 180);
    // u (crossing direction) is the canvas x axis now; the band spans v = -L/2..L/2 across
    const n = Math.max(2, Math.round((f.length || 240) / ((f.depth || 40) / 2))), q = L / n;
    g.fillStyle = '#fff'; g.fillRect(-D / 2, -L / 2, D, L);
    g.fillStyle = '#111';
    for (let j = 0; j < n; j++) for (let k = 0; k < 2; k++) if ((j + k) % 2 === 0) g.fillRect(-D / 2 + k * D / 2, -L / 2 + j * q, D / 2, q);
    g.strokeStyle = on ? SEL : '#111'; g.lineWidth = on ? 2.5 : 1; g.setLineDash(on ? [6, 4] : []);
    g.strokeRect(-D / 2 - (on ? 3 : 0), -L / 2 - (on ? 3 : 0), D + (on ? 6 : 0), L + (on ? 6 : 0));
    g.setLineDash([]);
    g.restore();
    if (on) this.label('đích', cx + 10, cy - D);
  }

  /** Canvas point where the finish line is picked (true inside its band, with some slack for fingers). */
  finishHit(f, x, y) {
    const t = (f.theta || 0) * Math.PI / 180, dx = x - f.x, dy = y - f.y;
    const u = dx * Math.cos(t) + dy * Math.sin(t), v = -dx * Math.sin(t) + dy * Math.cos(t);
    const slack = 10 / this.scale;
    return Math.abs(u) <= (f.depth || 40) / 2 + slack && Math.abs(v) <= (f.length || 240) / 2 + slack;
  }

  /** Mark on the grid point a stroke will end on (purple ring; a plain dot when the grid is off: Shift held). */
  snapMark(x, y, snapped, kind = '') {
    const g = this.ctx;
    g.save();
    if (kind === 'end') { // "joins here": a bright square around the line end the point will land on
      g.lineWidth = 4; g.strokeStyle = 'rgba(255, 255, 255, 0.9)'; g.strokeRect(x - 9, y - 9, 18, 18);
      g.lineWidth = 2.5; g.strokeStyle = END_MARK; g.strokeRect(x - 9, y - 9, 18, 18);
    }
    g.strokeStyle = SNAP; g.fillStyle = SNAP; g.lineWidth = 2;
    g.beginPath();
    if (snapped) { g.arc(x, y, 6, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill(); }
    else { g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }

  /**
   * The snap grid, faint behind everything (like the visible grid of PCB tools: fine lines, and a stronger line every
   * 5 cells). Only lines at least MIN_GRID_PX apart are drawn: zoomed out, the fine lines go and the strong ones stay.
   */
  snapGrid(track, step) {
    const g = this.ctx, s = this.scale, W = track.size.w, H = track.size.h;
    const dark = isDark(track.floor?.color);
    const fine = dark ? 'rgba(170, 200, 255, 0.13)' : 'rgba(30, 70, 140, 0.10)';
    const strong = dark ? 'rgba(170, 200, 255, 0.28)' : 'rgba(30, 70, 140, 0.24)';
    const k = [1, 5, 25, 125].find(m => step * m * s >= MIN_GRID_PX);
    if (!k) return;
    const d = step * k, [x0, y0] = this.px(0, H), [x1, y1] = this.px(W, 0);
    // only what the window shows (a zoomed-in field is far larger than the canvas)
    const [wa, wb] = [this.world(0, this.cssH), this.world(this.cssW, 0)];
    const i0 = Math.max(0, Math.floor(wa[0] / d)), i1 = Math.min(Math.floor(W / d), Math.ceil(wb[0] / d));
    const j0 = Math.max(0, Math.floor(wa[1] / d)), j1 = Math.min(Math.floor(H / d), Math.ceil(wb[1] / d));
    g.save(); g.lineWidth = 1;
    const lines = (isStrong) => {
      g.beginPath();
      for (let i = i0; i <= i1; i++) { if ((k > 1 || i % 5 === 0) !== isStrong) continue; const x = Math.round(this.px(i * d, 0)[0]) + 0.5; g.moveTo(x, y0); g.lineTo(x, y1); }
      for (let j = j0; j <= j1; j++) { if ((k > 1 || j % 5 === 0) !== isStrong) continue; const y = Math.round(this.px(0, j * d)[1]) + 0.5; g.moveTo(x0, y); g.lineTo(x1, y); }
      g.strokeStyle = isStrong ? strong : fine; g.stroke();
    };
    if (k === 1) lines(false);
    lines(true);
    g.restore();
  }

  /** The heading the angle snap holds: a faint dashed ray from the pen through the point, out to the field's edge. */
  angleRay(ax, ay, bx, by) {
    const L = Math.hypot(bx - ax, by - ay);
    if (L < 1) return;
    const g = this.ctx, far = Math.hypot(this.cssW, this.cssH), ux = (bx - ax) / L, uy = (by - ay) / L;
    g.save(); this.clipField();
    g.setLineDash([6, 6]); g.lineWidth = 1.5; g.strokeStyle = 'rgba(124, 77, 255, 0.45)';
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + ux * far, ay + uy * far); g.stroke();
    g.restore();
  }

  /** Preview of the next straight segment: a translucent band as wide as the line, with a thin dashed centre. */
  previewLine(ax, ay, bx, by, w, style = 'solid') { this.previewPath([[ax, ay], [bx, by]], w, style); }

  /**
   * Preview of the next segment or shape (canvas points) in the chosen line style: a translucent purple band as wide
   * as the line (dashed for "Đứt"), or the thin blue gap guide for "Bỏ trống"; a thin dashed centre line on top.
   */
  previewPath(pts, w, style = 'solid') {
    if (pts.length < 2) return;
    const g = this.ctx, s = this.scale;
    const path = () => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); };
    g.save();
    g.lineJoin = 'round';
    if (style === 'none') { g.strokeStyle = '#2f6aad'; g.lineWidth = 2; g.setLineDash([3, 5]); path(); g.stroke(); g.restore(); return; }
    g.lineCap = style === 'dashed' ? 'butt' : 'round'; g.strokeStyle = 'rgba(123, 63, 184, 0.32)'; g.lineWidth = w;
    if (style === 'dashed') g.setLineDash([40 * s, 30 * s]);
    path(); g.stroke();
    g.strokeStyle = SNAP; g.lineWidth = 1.5; g.setLineDash([6, 4]);
    path(); g.stroke();
    g.restore();
  }

  /** What the eraser would take: lit up red. mark = {runs} | {finish} | {lamp} | {obstacle}. */
  eraseMark(m) {
    const g = this.ctx, s = this.scale;
    g.save();
    g.strokeStyle = 'rgba(214, 31, 31, 0.85)'; g.fillStyle = 'rgba(214, 31, 31, 0.25)'; g.lineCap = 'round'; g.lineJoin = 'round';
    if (m.runs) for (const r of m.runs) { g.lineWidth = Math.max(6, (r.seg[0]?.width ?? 20) * s + 6); this.path(r.pts); g.stroke(); }
    if (m.finish) { const f = finishRect(m.finish); const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [f.cx + f.ux * f.hu * a - f.uy * f.hv * b, f.cy + f.uy * f.hu * a + f.ux * f.hv * b]); g.lineWidth = 3; this.path(corners); g.closePath(); g.fill(); g.stroke(); }
    if (m.lamp) { const [cx, cy] = this.px(m.lamp.x, m.lamp.y); g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, Math.max(10, m.lamp.r * s), 0, Math.PI * 2); g.fill(); g.stroke(); }
    if (m.obstacle) { g.lineWidth = 3; this.path(m.obstacle.points); g.closePath(); g.fill(); g.stroke(); }
    g.restore();
  }

  /** The segment chosen in the edit tool: a blue outline around it. */
  selectMark(runs) {
    const g = this.ctx, s = this.scale;
    g.save(); g.strokeStyle = 'rgba(31, 102, 214, 0.55)'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const r of runs) { g.lineWidth = Math.max(8, (r.seg[0]?.width ?? 20) * s + 10); this.path(r.pts); g.stroke(); }
    g.restore();
  }

  /** Edit handles; the one under the pointer (or being dragged) larger. Curve handles show their arm. */
  /** scale: drawn larger on a touch screen (the pick distance is set by the caller). */
  handles(list, hover, active, scale = 1) {
    const g = this.ctx;
    const same = (a, b) => a && b && a.type === b.type && a.pi === b.pi && a.si === b.si && a.vi === b.vi;
    g.save();
    for (const h of list) {
      const [x, y] = this.px(h.x, h.y), big = same(h, hover) || same(h, active), r = (big ? 8 : 6) * scale;
      if (h.from) { const [fx, fy] = this.px(h.from[0], h.from[1]); g.strokeStyle = SNAP; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(fx, fy); g.lineTo(x, y); g.stroke(); g.setLineDash([]); }
      g.fillStyle = '#ffffff'; g.strokeStyle = SNAP; g.lineWidth = 2;
      g.beginPath();
      if (h.shape === 'round') g.arc(x, y, r, 0, Math.PI * 2);
      else if (h.shape === 'diamond') { g.moveTo(x, y - r - 1); g.lineTo(x + r + 1, y); g.lineTo(x, y + r + 1); g.lineTo(x - r - 1, y); g.closePath(); }
      else g.rect(x - r, y - r, 2 * r, 2 * r);
      g.fill(); g.stroke();
    }
    g.restore();
  }

  /** Measuring bubble: dark box, light text (readable on white and on black floors). at 'top': centred on x. */
  bubble(text, x, y, at = 'pointer') {
    // first line: the measurement (bold); further lines (after a line break): a quieter how-to, e.g. how to finish
    const g = this.ctx, lines = String(text).split('\n');
    g.save();
    const font = i => (i ? '12px system-ui' : '600 13px system-ui');
    const w = Math.max(...lines.map((t, i) => { g.font = font(i); return g.measureText(t).width; })) + 14, h = 24 + 17 * (lines.length - 1);
    let bx = at === 'top' ? x - w / 2 : x, by = y;
    // kept inside the field (not over the grey margin), or the canvas when the field is narrower than the bubble
    const fx0 = Math.max(0, this.ox), fy0 = Math.max(0, this.oy);
    const fx1 = Math.min(this.cssW, this.ox + this.w * this.scale), fy1 = Math.min(this.cssH, this.oy + this.h * this.scale);
    const [l, r] = fx1 - fx0 >= w + 8 ? [fx0, fx1] : [0, this.cssW], [t, b] = fy1 - fy0 >= h + 8 ? [fy0, fy1] : [0, this.cssH];
    bx = Math.max(l + 4, Math.min(r - w - 4, bx)); by = Math.max(t + 4, Math.min(b - h - 4, by));
    g.fillStyle = 'rgba(28, 32, 38, 0.92)';
    g.beginPath(); g.roundRect ? g.roundRect(bx, by, w, h, 6) : g.rect(bx, by, w, h); g.fill();
    g.textBaseline = 'middle';
    lines.forEach((t, i) => { g.font = font(i); g.fillStyle = i ? '#c9d3df' : '#fff'; g.fillText(t, bx + 7, by + 12.5 + 17 * i); });
    g.restore();
  }

  /** Small text with a light box behind it, readable on any floor. */
  label(text, x, y) {
    const g = this.ctx;
    g.font = '12px system-ui';
    const w = g.measureText(text).width;
    // inside the field: flip to the left of the point when it would run over the right edge
    const right = Math.min(this.cssW, this.ox + this.w * this.scale) - 4, left = Math.max(0, this.ox) + 4;
    if (x + w + 3 > right) x = Math.max(left, x - w - 16);
    y = Math.max(Math.max(0, this.oy) + 14, Math.min(Math.min(this.cssH, this.oy + this.h * this.scale) - 4, y));
    g.fillStyle = 'rgba(255, 255, 255, 0.9)'; g.fillRect(x - 3, y - 12, w + 6, 16);
    g.fillStyle = '#5c4300'; g.fillText(text, x, y);
  }

  /** Canvas position of the delete button of a selected lamp (near its centre) or obstacle (top right corner). */
  deleteHandle(kind, item) {
    if (kind === 'lamp') { const [cx, cy] = this.px(item.x, item.y); return [cx + 18, cy - 18]; }
    const xs = item.points.map(p => p[0]), ys = item.points.map(p => p[1]);
    const [x, y] = this.px(Math.max(...xs), Math.max(...ys));
    return [x + 4, y - 4];
  }

  /** Front of the robot body in mm from the axle centre. */
  static front(robot) { return robot.body.length_mm - robot.body.axle_from_back_mm; }

  /** Canvas position of the round handle in front of the robot's nose, used to turn it. */
  rotateHandle(robot, pose) {
    const [cx, cy] = this.px(pose.x, pose.y);
    const d = View.front(robot) * this.scale + 22;
    return [cx + d * Math.cos(-pose.theta), cy + d * Math.sin(-pose.theta)];
  }

  /** True when the world point (mm) lies on the robot body at this pose. */
  robotHit(robot, pose, x, y, padPx = 8) {
    const dx = x - pose.x, dy = y - pose.y, c = Math.cos(pose.theta), sn = Math.sin(pose.theta);
    const f = dx * c + dy * sn, l = -dx * sn + dy * c, B = robot.body;
    const pad = padPx / this.scale; // a few pixels of slack (none for a finger that might mean something next to the car)
    return f >= -B.axle_from_back_mm - pad && f <= View.front(robot) + pad && Math.abs(l) <= B.width_mm / 2 + pad;
  }

  /** Body and wheels at a pose (canvas transform), shared by the live robot and the placed robot. */
  body(robot, x, y, theta, fill, strokeW = 1.5) {
    const g = this.ctx, s = this.scale, B = robot.body, W0 = robot.wheels;
    const [cx, cy] = this.px(x, y);
    g.save();
    g.translate(cx, cy); g.rotate(-theta);
    const L = B.length_mm * s, W = B.width_mm * s, back = B.axle_from_back_mm * s;
    g.fillStyle = fill; g.strokeStyle = '#1d4f91'; g.lineWidth = strokeW;
    g.fillRect(-back, -W / 2, L, W); g.strokeRect(-back, -W / 2, L, W);
    const tw = W0.track_width_mm * s, wd = W0.diameter_mm * s;
    g.fillStyle = '#222';
    g.fillRect(-wd / 2, -tw / 2 - 4, wd, 6); g.fillRect(-wd / 2, tw / 2 - 2, wd, 6);
    g.fillStyle = '#e67800'; g.beginPath(); g.arc(0, 0, 2.5, 0, Math.PI * 2); g.fill(); // axle centre
    g.restore();
  }

  /** The robot at its start pose before a run (real size from the workshop), with a turn handle while placing. */
  /** Clip the next drawing to the field (robot, beams and labels never spill over the margin and the hint). */
  clipField() {
    const g = this.ctx;
    g.beginPath(); g.rect(this.ox, this.oy, this.w * this.scale, this.h * this.scale); g.clip();
  }

  drawRobotAt(robot, pose, opts = {}) { const g = this.ctx; g.save(); this.clipField(); try { this.drawRobotAt0(robot, pose, opts); } finally { g.restore(); } }
  drawRobotAt0(robot, pose, { handle = false } = {}) {
    const g = this.ctx, { x, y, theta } = pose, c = Math.cos(theta), sn = Math.sin(theta);
    this.body(robot, x, y, theta, handle ? 'rgba(40, 90, 160, 0.45)' : 'rgba(40, 90, 160, 0.3)', handle ? 2.5 : 1.5);
    for (const p of robot.parts) {
      if (p.type !== 'ir-array') continue;
      for (let i = 0; i < p.count; i++) {
        const f = p.forward_mm ?? 0, l = (p.left_mm ?? 0) + ((p.count - 1) / 2 - i) * p.spacing_mm;
        const [ex, ey] = this.px(x + f * c - l * sn, y + f * sn + l * c);
        g.fillStyle = '#e53935'; g.beginPath(); g.arc(ex, ey, 2.5, 0, Math.PI * 2); g.fill();
      }
    }
    // heading arrow
    const [cx, cy] = this.px(x, y);
    const nose = View.front(robot) * this.scale;
    const ax = cx + nose * Math.cos(-theta), ay = cy + nose * Math.sin(-theta);
    g.strokeStyle = '#1b7f3b'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(ax, ay); g.stroke();
    if (handle) {
      const [hx, hy] = this.rotateHandle(robot, pose);
      g.strokeStyle = SEL; g.lineWidth = 1.5; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(hx, hy); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#fff'; g.strokeStyle = SEL; g.lineWidth = 2.5;
      g.beginPath(); g.arc(hx, hy, 8, 0, Math.PI * 2); g.fill(); g.stroke();
      const deg = Math.round(theta * 180 / Math.PI);
      this.label(`${deg}°`, hx + 12, hy + 4);
    }
  }

  path(pts) {
    const g = this.ctx;
    g.beginPath();
    pts.forEach((p, i) => { const [x, y] = this.px(p[0], p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  }

  drawRobot(robot, frame) { const g = this.ctx; g.save(); this.clipField(); try { this.drawRobot0(robot, frame); } finally { g.restore(); } }
  drawRobot0(robot, frame) {
    if (!frame) return;
    const g = this.ctx, s = this.scale;
    const { x, y, theta } = frame.pose;
    const [cx, cy] = this.px(x, y);
    // turning centre (instantaneous centre of rotation): on the axle line, R = v / omega to the left
    if (frame.w && Math.abs(frame.w) > 0.05 && Math.abs(frame.v / frame.w) < 1500) {
      const R = frame.v / frame.w;
      const [ix, iy] = this.px(x - Math.sin(theta) * R, y + Math.cos(theta) * R);
      g.save(); g.strokeStyle = 'rgba(230, 120, 0, 0.55)'; g.setLineDash([3, 4]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(ix, iy); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#e67800'; g.beginPath(); g.arc(ix, iy, 3.5, 0, Math.PI * 2); g.fill();
      g.font = '11px system-ui'; g.fillText(`tâm quay R ${Math.abs(R).toFixed(0)} mm`, ix + 6, iy - 4); g.restore();
    }
    this.body(robot, x, y, theta, frame.slipping ? 'rgba(200, 60, 40, 0.35)' : 'rgba(40, 90, 160, 0.35)');
    // eyes (world positions from the frame)
    for (const e of frame.eyes) {
      const [ex, ey] = this.px(e.x, e.y);
      g.fillStyle = e.signal < 0.45 ? '#e53935' : '#43a047';
      g.beginPath(); g.arc(ex, ey, 3, 0, Math.PI * 2); g.fill();
    }
    // sonar beams: one 15° cone per ultrasonic sensor, at its place and heading; dashed when it heard
    // another sensor's echo
    robot.parts.filter(c => c.type === 'ultrasonic').forEach((sonar, k) => {
      const d = frame.sonars[k];
      const sf = sonar.forward_mm ?? 0, sl = sonar.left_mm ?? 0, yaw = (sonar.angle_deg ?? 0) * Math.PI / 180;
      const [sxw, syw] = [x + Math.cos(theta) * sf - Math.sin(theta) * sl, y + Math.sin(theta) * sf + Math.cos(theta) * sl];
      const reach = d ?? 400;
      const [ax, ay] = this.px(sxw, syw);
      g.strokeStyle = d ? 'rgba(156, 39, 176, 0.7)' : 'rgba(156, 39, 176, 0.25)'; g.lineWidth = 1;
      if (frame.sonarCross?.[k]) g.setLineDash([4, 3]);
      for (const da of [-7.5, 7.5]) {
        const a = theta + yaw + da * Math.PI / 180;
        const [bx, by] = this.px(sxw + Math.cos(a) * reach, syw + Math.sin(a) * reach);
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      }
      g.setLineDash([]);
    });
  }
}
