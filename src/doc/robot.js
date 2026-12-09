// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// RobotDoc helpers (document layer, pure: no DOM, no wall clock). Used by the core (to resolve wires), by the
// workshop UI (ports, auto-wiring, checks) and by the app (upgrading saved files). See schemas/robot-v2.schema.json.
//
// robot-v2 ("easy for students to read"): field names carry their unit (_mm, _deg, _g), the mechanical
// description (body, wheels, battery, parts with positions) is separate from the electrical one (wires: part port ->
// board pin), so the two halves of the workshop each edit their own half.

import { CATALOG } from '../devices/catalog.js';
import { PI, sincos } from '../core/dmath.js';

export const ROBOT_FORMAT = 'robot-v2';

/**
 * Ports of one part, in a fixed order. need: what the board pin must be able to do.
 * dir: 'in' = the board reads it (sensor output), 'out' = the board drives it.
 */
export function partPorts(p) {
  const spec = CATALOG[p.model] || {};
  switch (p.type) {
    case 'ir-array': {
      const need = spec.output === 'analog' ? 'analog' : 'digital';
      return Array.from({ length: p.count }, (_, i) => ({ port: `OUT${i}`, need, dir: 'in',
        label: `mắt ${i}${i === 0 ? ' (trái)' : i === p.count - 1 ? ' (phải)' : ''}` }));
    }
    case 'ultrasonic': return [{ port: 'TRIG', need: 'digital', dir: 'out', label: 'TRIG' }, { port: 'ECHO', need: 'digital', dir: 'in', label: 'ECHO' }];
    case 'motor-driver': return [
      { port: 'ENA', need: 'pwm', dir: 'out', label: 'ENA (tốc độ trái)' }, { port: 'IN1', need: 'digital', dir: 'out', label: 'IN1' },
      { port: 'IN2', need: 'digital', dir: 'out', label: 'IN2' }, { port: 'ENB', need: 'pwm', dir: 'out', label: 'ENB (tốc độ phải)' },
      { port: 'IN3', need: 'digital', dir: 'out', label: 'IN3' }, { port: 'IN4', need: 'digital', dir: 'out', label: 'IN4' }];
    case 'battery-monitor': return [{ port: 'OUT', need: 'analog', dir: 'in', label: 'OUT (½ điện áp pin)' }];
    default: return []; // camera: not wired to an Uno (needs a bigger board)
  }
}

/** Board pin name wired to part port "id.PORT", or null. */
export function pinOf(robot, id, port) {
  const w = robot.wires.find(x => x.from === `${id}.${port}`);
  return w ? w.to : null;
}

function canDo(pin, need) {
  if (!pin) return false;
  if (need === 'pwm') return pin.pwm;
  if (need === 'analog') return pin.analog;
  return pin.digital;
}

/**
 * Preferred pins for auto-wiring, per need (serial pins D0/D1 are never picked). Scarce pins are kept for the ports
 * that need them: a plain digital port takes a plain pin first, then a PWM pin, and an analog pin last (with
 * five eyes, a motor bridge, three ultrasonic sensors and the battery monitor an Uno has exactly enough pins).
 */
function preference(profile, need, isEye) {
  const all = profile.pinList.filter(p => !p.serial);
  const score = p => (isEye && p.analog ? 0 : 1) * 1000 + (need !== 'pwm' && p.pwm ? 50 : 0)
    + (!isEye && need === 'digital' && p.analog ? 200 : 0) + all.indexOf(p);
  return all.filter(p => canDo(p, need)).sort((a, b) => score(a) - score(b));
}
/** Order in which auto-wiring serves the ports: the scarcest need first (analog, then PWM, then the rest). */
const NEED_RANK = { analog: 0, pwm: 1, digital: 2 };

/**
 * Keeps every wire whose part port still exists, then wires each unwired port to the first free suitable pin.
 * Returns a new robot doc; deterministic: the same document always gives the same wiring.
 */
export function autoWire(robot, profile) {
  const r = JSON.parse(JSON.stringify(robot));
  const ports = new Set();
  for (const p of r.parts) for (const q of partPorts(p)) ports.add(`${p.id}.${q.port}`);
  r.wires = r.wires.filter(w => ports.has(w.from));
  const used = new Set(r.wires.map(w => w.to));
  const todo = [];
  for (const p of r.parts) for (const q of partPorts(p)) todo.push({ p, q, from: `${p.id}.${q.port}`, n: todo.length });
  // stable: same rank keeps document order, so the result only depends on the document
  todo.sort((a, b) => (NEED_RANK[a.q.need] - NEED_RANK[b.q.need]) || (a.n - b.n));
  for (const { p, q, from } of todo) {
    if (r.wires.some(w => w.from === from)) continue;
    const pin = preference(profile, q.need, p.type === 'ir-array').find(x => !used.has(x.name));
    if (!pin) continue;
    used.add(pin.name);
    r.wires.push({ from, to: pin.name });
  }
  return r;
}

/**
 * Checks a robot against the board: unwired ports, pins used twice, serial pins, pins that cannot do what the port
 * needs. Returns [{level: 'error'|'warn', text}] in Vietnamese, for the workshop and for RunResult.warnings.
 */
export function checkRobot(robot, profile) {
  const out = [];
  const byName = Object.fromEntries(profile.pinList.map(p => [p.name, p]));
  const used = new Map();
  for (const w of robot.wires || []) {
    const pin = byName[w.to];
    if (!pin) { out.push({ level: 'error', text: `Dây ${w.from} nối tới chân "${w.to}" không có trên ${profile.label}` }); continue; }
    if (used.has(w.to)) out.push({ level: 'error', text: `Chân ${w.to} nối hai dây (${used.get(w.to)} và ${w.from})` });
    used.set(w.to, w.from);
    if (pin.serial) out.push({ level: 'warn', text: `Chân ${w.to} là Serial (RX/TX): Serial Monitor sẽ hỏng` });
  }
  for (const p of robot.parts || []) {
    if (!CATALOG[p.model]) out.push({ level: 'error', text: `Linh kiện "${p.model}" không có trong danh mục` });
    for (const q of partPorts(p)) {
      const to = pinOf(robot, p.id, q.port);
      if (!to) { out.push({ level: 'warn', text: `${p.id}.${q.port} chưa nối dây` }); continue; }
      const pin = byName[to];
      if (pin && !canDo(pin, q.need)) {
        out.push({ level: q.need === 'pwm' ? 'warn' : 'error',
          text: q.need === 'pwm' ? `${p.id}.${q.port} nối ${to}: chân này không có PWM, chỉ chạy hết tốc hoặc dừng`
            : `${p.id}.${q.port} cần chân analog, ${to} không đọc được điện áp` });
      }
    }
  }
  // Out of pins: more ports than free pins that can serve them.
  const ports = (robot.parts || []).flatMap(p => partPorts(p));
  const usable = profile.pinList.filter(p => !p.serial).length;
  if (ports.length > usable) {
    out.push({ level: 'error', text: `Hết chân: robot cần ${ports.length} chân nhưng ${profile.label} chỉ có ${usable} chân dùng được (chừa D0, D1 cho Serial). Bỏ bớt linh kiện (ví dụ một siêu âm hoặc vài mắt) hoặc dùng bo nhiều chân hơn.` });
  }
  if (!(robot.parts || []).some(p => p.type === 'motor-driver')) out.push({ level: 'error', text: 'Robot chưa có mạch cầu động cơ' });
  const bt = robot.battery;
  if (bt && bt.type === 'fixed' && !(bt.fixed_voltage_v > 0)) out.push({ level: 'error', text: 'Pin kiểu "fixed" cần điện áp fixed_voltage_v lớn hơn 0' });
  if (bt && bt.type !== 'fixed' && CATALOG[bt.type]?.kind !== 'battery') out.push({ level: 'error', text: `Bộ pin "${bt.type}" không có trong danh mục` });
  if (robot.body && robot.wheels) {
    // Static balance on the drive axle and the caster: the centre of mass must lie between them, or the robot tips.
    const g = geometry(robot);
    const between = g.casterX > 0 ? g.comX >= 0 && g.comX <= g.casterX : g.comX <= 0 && g.comX >= g.casterX;
    if (g.casterX === 0) out.push({ level: 'warn', text: 'Bánh tự lựa nằm ngay trên trục bánh: xe sẽ chúi về một phía' });
    else if (!between) out.push({ level: 'warn', text: 'Trọng tâm nằm ngoài khoảng giữa trục bánh và bánh tự lựa: xe thật sẽ bị lật (mô phỏng 2D vẫn chạy)' });
  }
  return out;
}

/** Robot geometry derived from the document (mm), used by the core and the UI. */
export function geometry(robot) {
  const b = robot.body, w = robot.wheels;
  const front = b.length_mm - b.axle_from_back_mm; // axle -> front edge
  return {
    length: b.length_mm, width: b.width_mm, back: b.axle_from_back_mm, front,
    trackWidth: w.track_width_mm, wheelDiameter: w.diameter_mm,
    // caster position relative to the axle (+ = in front of the axle)
    casterX: (b.caster_from_back_mm ?? b.length_mm - 10) - b.axle_from_back_mm,
    // centre of mass relative to the axle; assumed at the middle of the body unless given (suy luận)
    comX: (b.center_of_mass_from_back_mm ?? b.length_mm / 2) - b.axle_from_back_mm,
  };
}

/** Upgrades older robot documents to the current format. Unknown formats throw (with a Vietnamese message). */
export function upgradeRobot(doc) {
  if (doc.format === ROBOT_FORMAT) return doc;
  if (doc.format !== 'robot-v1') throw new Error(`Không đọc được định dạng robot "${doc.format}"`);
  const parts = [], wires = [];
  for (const c of doc.components) {
    const p = { id: c.id, type: c.type, model: c.model };
    if (c.count !== undefined) p.count = c.count;
    if (c.pitch !== undefined) p.spacing_mm = c.pitch;
    if (c.x !== undefined) p.forward_mm = c.x;
    if (c.y !== undefined) p.left_mm = c.y;
    if (c.height !== undefined) p.height_mm = c.height;
    if (c.angle !== undefined) p.angle_deg = c.angle;
    parts.push(p);
    if (c.type === 'ir-array') c.pins.forEach((pin, i) => wires.push({ from: `${c.id}.OUT${i}`, to: pin }));
    else if (c.pins) for (const [k, pin] of Object.entries(c.pins)) wires.push({ from: `${c.id}.${k.toUpperCase()}`, to: pin });
  }
  const L = doc.chassis.length;
  return {
    format: ROBOT_FORMAT,
    name: doc.name,
    board: doc.board,
    // v1 drew the body from 30 % behind the axle; keep that so old robots look and collide the same
    body: { length_mm: L, width_mm: doc.chassis.width, axle_from_back_mm: Math.round(L * 0.3), caster_from_back_mm: L - 10,
      ...(doc.chassis.mass !== undefined ? { mass_g: doc.chassis.mass } : {}) },
    wheels: { track_width_mm: doc.drive.trackWidth, diameter_mm: doc.drive.wheelDiameter, motor: doc.drive.motor },
    // v1 stored a fixed voltage; pick the pack whose nominal voltage matches, else keep it as a fixed supply
    battery: doc.drive.battery === 6 ? { type: '4xAA-alkaline' } : { type: 'fixed', fixed_voltage_v: doc.drive.battery },
    parts, wires,
  };
}

// ---------- ultrasonic sensors the robot's own parts may block ----------
// Seen from above, each HC-SR04 sends a cone of about 15 degrees (datasheet "measuring angle 15°"). The part of that
// cone that is still over the robot (from the sensor to where its axis leaves the robot's outline) must be clear:
// a line-sensor bar, a wheel, the camera or another ultrasonic in it may block the sound. Heights are not in the
// robot document, so this can only say "may": a sensor mounted higher than the part clears it.

const SONAR_HALF_CONE = 7.5 * PI / 180;
const HALF_BAR = 4;            // mm: half depth of the line-sensor bar around its eyes (drawn eye size)
const HALF_TYRE = 3;           // mm: a wheel is taken as a thin band at its centre plane (tyre width is not in the document)
const SONAR_BOARD = [5, 22.5]; // mm: half depth and half width of an HC-SR04 board (45 x 20 mm board, drawn thin)
const HALF_CAMERA = 6;         // mm: half size of the camera board as drawn

/** Rectangle (corners in order) centred at (x, y), half sizes hx (along a) and hy, turned by a (radians). */
function box(x, y, hx, hy, a = 0) {
  const [s, c] = sincos(a);
  return [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
}
/** Convex polygons a and b overlap with some area (separating axis test; touching does not count). */
function convexOverlap(a, b) {
  for (const P of [a, b]) {
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const nx = P[j][1] - P[i][1], ny = P[i][0] - P[j][0];
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, y] of a) { const d = x * nx + y * ny; if (d < a0) a0 = d; if (d > a1) a1 = d; }
      for (const [x, y] of b) { const d = x * nx + y * ny; if (d < b0) b0 = d; if (d > b1) b1 = d; }
      if (a1 <= b0 || b1 <= a0) return false;
    }
  }
  return true;
}

/**
 * For each ultrasonic sensor: the cone over the robot (a triangle in robot mm, x forward from the axle, y to the left)
 * and the parts inside it. Returns [{ id, cone: [[x, y] x 3] | null, blockers: [{ id, kind, side? }] }].
 */
export function sonarShadows(robot) {
  const g = geometry(robot), out = [];
  const ymax = Math.max(g.width / 2, g.trackWidth / 2 + HALF_TYRE);
  // the parts that may stand in a cone, as convex outlines in robot mm
  const things = [];
  for (const side of [1, -1]) things.push({ id: side > 0 ? 'wheelL' : 'wheelR', kind: 'wheel', side, poly: box(0, side * g.trackWidth / 2, g.wheelDiameter / 2, HALF_TYRE) });
  for (const p of robot.parts || []) {
    const x = p.forward_mm ?? 0, y = p.left_mm ?? 0;
    if (p.type === 'ir-array') things.push({ id: p.id, kind: 'line', poly: box(x, y, HALF_BAR, (p.count - 1) / 2 * p.spacing_mm + HALF_BAR) });
    else if (p.type === 'camera') things.push({ id: p.id, kind: 'camera', poly: box(x, y, HALF_CAMERA, HALF_CAMERA) });
    else if (p.type === 'ultrasonic') things.push({ id: p.id, kind: 'sonar', poly: box(x, y, SONAR_BOARD[0], SONAR_BOARD[1], (p.angle_deg ?? 0) * PI / 180) });
  }
  for (const p of robot.parts || []) {
    if (p.type !== 'ultrasonic') continue;
    const x = p.forward_mm ?? 0, y = p.left_mm ?? 0, a = (p.angle_deg ?? 0) * PI / 180, [s, c] = sincos(a);
    // how far the axis runs over the robot: to where it leaves the outline (body, wheels included)
    let L = Infinity;
    if (c > 1e-9) L = Math.min(L, (g.front - x) / c); else if (c < -1e-9) L = Math.min(L, (-g.back - x) / c);
    if (s > 1e-9) L = Math.min(L, (ymax - y) / s); else if (s < -1e-9) L = Math.min(L, (-ymax - y) / s);
    const inside = x > -g.back && x < g.front && y > -ymax && y < ymax;
    if (!inside || !(L > 1)) { out.push({ id: p.id, cone: null, blockers: [] }); continue; }
    const [hs, hc] = sincos(SONAR_HALF_CONE), side = L * hs / hc; // half width of the cone at distance L
    const cone = [[x, y], [x + L * c - side * s, y + L * s + side * c], [x + L * c + side * s, y + L * s - side * c]];
    const blockers = things.filter(t => t.id !== p.id && convexOverlap(cone, t.poly)).map(({ id, kind, side: sd }) => (sd ? { id, kind, side: sd } : { id, kind }));
    out.push({ id: p.id, cone, blockers });
  }
  return out;
}
