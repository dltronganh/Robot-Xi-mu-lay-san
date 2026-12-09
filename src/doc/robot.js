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
    // collision circle: centred on the body, radius half the longest side (2D, simple)
    bodyCenterX: b.length_mm / 2 - b.axle_from_back_mm, bodyRadius: Math.max(b.length_mm, b.width_mm) / 2,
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
