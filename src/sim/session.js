// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// SimSession (layer L4): one run = one session. Builds the world, the board, the devices and the runtime from the
// four documents, then advances them in lockstep with a fixed step. Pure: no DOM, no wall clock, no Math.random, so
// it runs the same in a Web Worker, in Node (headless grading) and in tests.
//
// Order inside one step (part of the contract; changing it changes CORE_VERSION):
//   1 sensors sample the world and drive board inputs   2 program runs until the end of the step
//   3 driver reads board outputs -> motors               4 kinematics integrate dt
//   5 scorer updates                                     6 trace sample (every TRACE_EVERY steps)

import { Rng } from '../core/rng.js';
import { Hasher, hashDoc } from '../core/hash.js';
import { sin, TAU } from '../core/dmath.js';
import { flattenTrack, LineIndex, FloorImage, ambientAt } from '../core/track.js';
import { Scorer, DEFAULT_SCORING } from '../core/scorer.js';
import { sincos, PI } from '../core/dmath.js';
import { VirtualBoard, PROFILES, pinNumber } from '../board/board.js';
import { part } from '../devices/catalog.js';
import { IrEye } from '../devices/ir.js';
import { Ultrasonic } from '../devices/ultrasonic.js';
import { Camera } from '../devices/camera.js';
import { MotorDriver, Motor, DiffDrive } from '../devices/drive.js';
import { Traction } from '../devices/traction.js';
import { Battery } from '../devices/battery.js';
import { createRuntime } from '../runtime/runtime-api.js';
import { resolveFidelity } from '../core/fidelity.js';
import { upgradeRobot, geometry, pinOf, checkRobot } from '../doc/robot.js';
import { upgradeTrack } from '../doc/track.js';

// 0.2.0: robot-v2 (geometry and wires), simulation levels, slip and battery modules, body-centred collision circle.
// 0.5.0: collision with the robot's real turned outline (body rectangle + wheels); a blocked step keeps its heading.
export const CORE_VERSION = '0.5.0';
const DEG = PI / 180;
const TRACE_EVERY = 20;

export class SimSession {
  /** @param {{track, robot, program, run}} docs */
  constructor(docs) {
    const { program, run } = docs;
    const robot = upgradeRobot(docs.robot);
    const track = upgradeTrack(docs.track);
    this.docs = docs;
    this.robot = robot;
    this.dt = (run.dt_ms ?? 1) / 1000;
    this.dtUs = Math.round(this.dt * 1e6);
    this.k = 0;
    this.seed = run.seed | 0;
    this.fidelity = resolveFidelity(run.simulation);
    const M = this.fidelity.models;
    // Every consumer gets its own stream derived from (seed, name), never from a shared sequence: adding a part
    // must not change the noise of any other part. A model that is switched off sets its parameter to zero but
    // still draws from its stream, so switching one model never shifts another model's noise.
    const rng = { child: name => new Rng(this.seed, name) };
    this.track = track;
    this.runs = flattenTrack(track);
    this.lines = new LineIndex(this.runs);
    this.floor = new FloorImage(track, 1, this.runs);
    this.temperature = run.environment?.temperature ?? 30;
    const s0 = track.start;
    const th = (s0.theta ?? 0) * DEG;
    this.pose = { x: s0.x, y: s0.y, theta: th, sc: sincos(th), v: 0, w: 0, bump: false };

    this.profile = PROFILES[robot.board] || PROFILES.uno;
    this.board = new VirtualBoard(this.profile);
    for (const c of checkRobot(robot, this.profile)) if (c.level === 'warn') this.board.warnOnce(c.text);
    this.eyes = []; this.sonars = []; this.cameras = []; this.monitors = []; this.driver = null;
    for (const c of robot.parts) this.addComponent(c, rng);
    if (!this.driver) throw new Error('Robot cần một mạch cầu động cơ');

    const g = geometry(robot);
    this.geom = g;
    const mspec = tune(part(robot.wheels.motor), { mismatch: M.partSpread });
    this.motorL = new Motor(mspec, rng.child('motor:left'));
    this.motorR = new Motor(mspec, rng.child('motor:right'));
    this.traction = new Traction(g, surfaceOf(track), M.slip);
    this.diff = new DiffDrive(g, this.traction);
    this.driverModel = new MotorDriver(part(this.driver.model), M.battery);
    const bt = robot.battery || { type: 'fixed', fixed_voltage_v: 6 }; // no battery given: a fixed 6 V supply
    if (bt.type === 'fixed' && !(bt.fixed_voltage_v > 0)) throw new Error('Pin kiểu "fixed" cần điện áp fixed_voltage_v (V) lớn hơn 0');
    if (bt.type !== 'fixed' && part(bt.type).kind !== 'battery') throw new Error(`"${bt.type}" không phải bộ pin trong danh mục`);
    this.battery = new Battery(bt.type === 'fixed' ? { fixed: bt.fixed_voltage_v } : part(bt.type),
      { on: M.battery, startPct: this.fidelity.batteryStartPct, drainX: this.fidelity.batteryDrainX });
    this.electronicsA = part(`board:${this.profile.id}`).supplyCurrent_A; // board + sensors, drawn from the pack

    const scoring = { ...DEFAULT_SCORING, ...(run.scoring || {}) };
    if (scoring.offLineDist === null) {
      const lw = this.runs.find(r => r.seg.length)?.seg.find(s => s.style !== 'none')?.width ?? 20;
      scoring.offLineDist = g.width / 2 + lw / 2;
    }
    this.scorer = new Scorer(this.lines, track, scoring, { back: g.back, front: g.front, width: g.width });

    this.runtime = createRuntime(program.language, this.board, rng.child('program'));
    const r = this.runtime.load(program.source);
    this.compileError = r.ok ? null : r.error;
    this.serialLog = '';
    this.trace = [];
    this.hasher = new Hasher();
    this.inputs = { track: hashDoc(track), robot: hashDoc(docs.robot), program: hashDoc(program), run: hashDoc(run) };
    this.done = !!this.compileError;
    this.endReason = this.compileError ? 'compile-error' : null;
  }

  pinNo(id, port) { const name = pinOf(this.robot, id, port); return name ? pinNumber(name, this.profile) : null; }

  addComponent(c, rng) {
    const M = this.fidelity.models;
    const spec = tune(part(c.model), { noiseSigma: M.sensorNoise, sensitivitySpread: M.partSpread, ambientGain: M.ambientLight });
    const fwd = c.forward_mm ?? 0, left = c.left_mm ?? 0;
    if (c.type === 'ir-array') {
      for (let i = 0; i < c.count; i++) {
        const ly = left + ((c.count - 1) / 2 - i) * c.spacing_mm; // eye 0 = leftmost
        const eye = new IrEye(spec, fwd, ly, c.height_mm, rng.child(`${c.id}:${i}`));
        eye.pin = this.pinNo(c.id, `OUT${i}`); eye.id = `${c.id}:${i}`;
        this.eyes.push(eye);
      }
    } else if (c.type === 'ultrasonic') {
      const u = new Ultrasonic(spec, fwd, left, (c.angle_deg ?? 0) * DEG, rng.child(c.id));
      // Narrow world view (I-5): the sensor sees the robot pose, the obstacles and the air temperature, nothing else.
      const session = this;
      // The sensors of one robot share the air (crosstalk) when that model is on.
      if (M.sonarCrosstalk && !this.air) this.air = { pings: [], listeners: [] };
      const world = { get pose() { return session.pose; }, obstacles: this.track.obstacles || [], temperature: this.temperature, air: M.sonarCrosstalk ? this.air : null };
      const trig = this.pinNo(c.id, 'TRIG'), echo = this.pinNo(c.id, 'ECHO');
      if (trig !== null && echo !== null) u.attach(this.board, trig, echo, world);
      this.sonars.push(u);
    } else if (c.type === 'camera') {
      this.cameras.push(new Camera(spec, fwd, left, rng.child(c.id)));
    } else if (c.type === 'battery-monitor') {
      this.monitors.push({ pin: this.pinNo(c.id, 'OUT'), ratio: spec.dividerRatio });
    } else if (c.type === 'motor-driver') {
      const p = port => this.pinNo(c.id, port);
      this.driver = { model: c.model, ena: p('ENA'), in1: p('IN1'), in2: p('IN2'), enb: p('ENB'), in3: p('IN3'), in4: p('IN4') };
    } else throw new Error(`Unknown component type "${c.type}"`);
  }

  get time() { return this.k * this.dt; }

  step() {
    if (this.done) return;
    const t = this.time;
    // 1 sensors
    const flick = sin(TAU * 100 * t); // 100 Hz lamp flicker (2 x 50 Hz mains, [CB] §1.3)
    const env = { floor: this.floor, ambient: (x, y) => ambientAt(this.track, x, y, t, flick) };
    for (const e of this.eyes) {
      const v = e.sample(this.pose, env);
      if (e.pin === null) continue; // unwired eye: it sees, but nobody reads it
      if (e.spec.output === 'digital') this.board.driveDigital(e.pin, v); else this.board.driveAnalog(e.pin, v);
    }
    // battery monitor: voltage divider on an analog pin (the student can read the battery and compensate)
    for (const m of this.monitors) if (m.pin !== null) this.board.driveAnalog(m.pin, this.battery.volts * m.ratio);
    for (const cam of this.cameras) cam.capture(this.pose, env, t);
    // 2 program
    this.runtime.runUntil((this.k + 1) * this.dtUs);
    const out = this.runtime.takeSerial();
    if (out) this.serialLog += out;
    // 3 motors
    const D = this.driver, b = this.board;
    const dutyL = this.driverModel.dutyOf(b, D.in1, D.in2, D.ena);
    const dutyR = this.driverModel.dutyOf(b, D.in3, D.in4, D.enb);
    const supply = this.battery.volts;
    const rpmL = this.motorL.step(dutyL, this.driverModel.voltage(dutyL, supply), this.dt);
    const rpmR = this.motorR.step(dutyR, this.driverModel.voltage(dutyR, supply), this.dt);
    // power: current drawn this step sets the voltage seen in the next one (no algebraic loop)
    this.battery.step(this.electronicsA + this.motorL.current(dutyL) + this.motorR.current(dutyR), this.dt);
    this.duty = [dutyL, dutyR];
    // 4 kinematics
    this.pose = this.diff.step(this.pose, rpmL, rpmR, this.dt, this.track.obstacles || []);
    this.k++;
    // 5 scoring
    this.scorer.update(this.time, this.pose);
    // standing still (wheels and turning near zero) since when: helps a student see "timed out" means "stuck"
    const still = Math.abs(this.pose.v) < 1 && Math.abs(this.pose.w) < 0.02; // mm/s, rad/s
    if (!still) this.stillSince = null; else if (this.stillSince == null) this.stillSince = this.time;
    // 6 trace
    if (this.k % TRACE_EVERY === 0) {
      const row = [this.time, this.pose.x, this.pose.y, this.pose.theta, dutyL, dutyR, ...this.eyes.map(e => e.signal)];
      this.trace.push(row);
      for (const x of row) this.hasher.num(x);
    }
    if (this.runtime.error) { this.done = true; this.endReason = 'runtime-error'; }
    else if (this.scorer.finished) { this.done = true; this.endReason = this.scorer.reason; }
  }

  /** Advances until simulated time tS or the end. Returns the number of steps taken. */
  runUntil(tS) { let n = 0; while (!this.done && this.time < tS - 1e-9) { this.step(); n++; } return n; }
  runToEnd(maxSeconds = 600) { return this.runUntil(maxSeconds); }

  /** Snapshot for drawing (structured-clone friendly). */
  frame() {
    return {
      t: this.time, pose: { x: this.pose.x, y: this.pose.y, theta: this.pose.theta },
      eyes: this.eyes.map(e => { const [x, y] = e.worldPos(this.pose); return { x, y, signal: e.signal, value: e.value }; }),
      sonars: this.sonars.map(u => u.lastDistance), sonarCross: this.sonars.map(u => !!u.crossed),
      v: this.pose.v, w: this.pose.w,
      duty: this.duty || [0, 0], line: this.runtime.line, slipping: this.diff.slipping, bump: this.pose.bump,
      battery: { volts: this.battery.volts, pct: this.battery.chargePct, amps: this.battery.current, on: this.battery.on },
      camera: this.cameras[0] ? { w: this.cameras[0].spec.width, h: this.cameras[0].spec.height, data: Array.from(this.cameras[0].frame) } : null,
    };
  }

  result() {
    const s = this.scorer;
    return {
      format: 'result-v1',
      completed: s.completed,
      hasFinish: s.hasFinish, // no finish line: a trial run, neither completed nor failed on the screen
      time_s: s.time === null ? null : Math.round(s.time * 1000) / 1000,
      reason: this.endReason ?? (this.done ? s.reason : 'running'),
      error: this.compileError || this.runtime.error || null,
      metrics: {
        simTime_s: Math.round(this.time * 1000) / 1000,
        meanOffset_mm: s.samples ? Math.round((s.sumOffset / s.samples) * 10) / 10 : 0,
        lineLost: s.lineLost, bumps: s.bumps,
        // simulated time since which the robot has not moved, when it stood still at the end (else null)
        stillSince_s: this.stillSince == null || this.time - this.stillSince < 1 ? null : Math.round(this.stillSince * 10) / 10,
      },
      level: this.fidelity.level, models: this.fidelity.models,
      battery: { start_pct: this.fidelity.batteryStartPct, end_pct: Math.round(this.battery.chargePct * 1000) / 1000,
        end_volts: Math.round(this.battery.volts * 1000) / 1000 },
      seed: this.seed, inputs: this.inputs, traceHash: this.hasher.hex(), coreVersion: CORE_VERSION,
      warnings: this.board.warnings.slice(),
    };
  }
}

/** Copy of a catalogue entry with the listed parameters set to zero when their model is off. */
function tune(spec, switches) {
  const out = { ...spec };
  for (const [k, on] of Object.entries(switches)) if (!on && k in out) out[k] = 0;
  return out;
}

/** Floor surface friction from the track (catalogue 'surface:<name>'), default paper. */
function surfaceOf(track) {
  return part(`surface:${track.floor?.surface || 'paper'}`);
}
