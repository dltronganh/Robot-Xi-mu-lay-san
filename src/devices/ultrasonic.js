// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// HC-SR04-style ultrasonic sensor at pin level ([CB] §2.4):
// a 2D fan of rays inside the beam angle, nearest valid hit, rays striking a surface too obliquely are lost
// (Webots sonar rule), soft (sound-absorbing) obstacles do not echo, speed of sound from air temperature, Gaussian
// noise, at most one measurement per 60 ms. The code under test sees a real TRIG/ECHO waveform, so pulseIn() works.
//
// Crosstalk (model "sonarCrosstalk"): several sensors on one robot share the air. While a sensor waits for its
// echo, the echoes of another sensor's burst also come back to the robot; if one arrives before its own echo, the
// sensor takes it for its own and reports a shorter distance. Sources: MaxBotix ("Using multiple ultrasonic sensors":
// sensors running at once pick up each other's pulses; fire them in turn) and the HC-SR04 datasheet (measure no more
// often than every 60 ms so old echoes do not mix in), [CB] §2.1. No published numbers for how often this happens, so
// the model is geometric and deterministic, not random (suy luận): the transducers of one robot are a few cm apart, so
// an echo of sensor A reaching the robot is heard by sensor B whatever way B faces; every ray of A's fan that hits a
// surface is one echo (so a far wall can still answer after the nearest echo was taken).

import { sincos, sqrt, PI } from '../core/dmath.js';

const DEG = PI / 180;

/** Ray (o + u*d) against segment ab. Returns [u, cosIncidence] or null. */
function raySegment(ox, oy, dx, dy, ax, ay, bx, by) {
  const ex = bx - ax, ey = by - ay;
  const den = dx * ey - dy * ex;
  if (den === 0) return null;
  const u = ((ax - ox) * ey - (ay - oy) * ex) / den;
  const v = ((ax - ox) * dy - (ay - oy) * dx) / den;
  if (u <= 0 || v < 0 || v > 1) return null;
  const len = sqrt(ex * ex + ey * ey);
  const cosInc = Math.abs(dx * -ey + dy * ex) / len; // |d . n|, n = unit normal of the edge
  return [u, cosInc];
}

export class Ultrasonic {
  constructor(spec, lx, ly, yaw, rng) {
    this.spec = spec; this.lx = lx; this.ly = ly; this.yaw = yaw; this.rng = rng;
    this.cosLimit = sincos(spec.incidenceLimit * DEG)[1];
    this.rayAngles = [];
    for (let i = 0; i < spec.rays; i++) {
      this.rayAngles.push((spec.rays === 1 ? 0 : -spec.fov / 2 + (spec.fov * i) / (spec.rays - 1)) * DEG);
    }
    this.lastTrigger = -Infinity;
    this.trigHighAt = null;
    this.lastDistance = null; // mm or null (nothing), for the UI
  }

  /** Echo distance (mm) of each ray of the fan that hits an echoing surface in range, nearest first. Pure geometry. */
  echoes(pose, obstacles) {
    const [s, c] = pose.sc;
    const ox = pose.x + c * this.lx - s * this.ly, oy = pose.y + s * this.lx + c * this.ly;
    const out = [];
    for (const a of this.rayAngles) {
      const [ds, dc] = sincos(pose.theta + this.yaw + a);
      let best = Infinity;
      for (const ob of obstacles) {
        if (ob.material === 'soft') continue;
        const p = ob.points;
        for (let i = 0; i < p.length; i++) {
          const q = p[(i + 1) % p.length];
          const hit = raySegment(ox, oy, dc, ds, p[i][0], p[i][1], q[0], q[1]);
          if (hit && hit[1] >= this.cosLimit && hit[0] < best) best = hit[0];
        }
      }
      if (best >= this.spec.minRange && best <= this.spec.maxRange) out.push(best);
    }
    return out.sort((x, y) => x - y);
  }

  /** Distance (mm) to the nearest echoing surface, or null. Pure geometry + noise. */
  measure(pose, obstacles) { return this.pick(this.echoes(pose, obstacles)); }
  pick(echoes) { return echoes.length ? echoes[0] + this.spec.noiseSigma * this.rng.gauss() : null; }

  /**
   * Attaches to the board: watches TRIG, drives ECHO. world = {pose, obstacles, temperature, air} (read-only view);
   * air = the bursts shared by the sensors of one robot ({pings, listeners}), or null when crosstalk is off.
   */
  attach(board, trigPin, echoPin, world) {
    this.board = board; this.echoPin = echoPin; this.world = world;
    this.listen = null;   // {rise, fall: the scheduled [t, 0] event} while ECHO is (or will be) high
    this.crossed = false; // the last reading was another sensor's echo
    if (world.air) world.air.listeners.push(this);
    board.driveDigital(echoPin, 0);
    board.onOutputChange(trigPin, (level, tUs) => {
      if (level === 1) { this.trigHighAt = tUs; return; }
      if (this.trigHighAt === null || tUs - this.trigHighAt < 10) return; // needs a >= 10 us pulse
      this.trigHighAt = null;
      if (tUs - this.lastTrigger < this.spec.minInterval) return;         // too soon: ignored
      this.lastTrigger = tUs;
      const echoes = this.echoes(world.pose, world.obstacles);
      const d = this.pick(echoes);
      this.lastDistance = d;
      const c = (331.3 + 0.606 * world.temperature) * 1e3; // mm/s ([CB] §2.2)
      const width = d === null ? this.spec.noEchoWidth : Math.round((2 * d / c) * 1e6);
      const rise = tUs + this.spec.echoDelay;
      const fall = [rise + width, 0];
      this.listen = { rise, fall, c };
      this.crossed = false;
      const air = world.air;
      if (air) {
        // forget bursts whose echoes are all back (40 ms covers the 4 m range and the 38 ms no-echo timeout)
        air.pings = air.pings.filter(p => p.emit > tUs - 40000);
        // 1) echoes of earlier bursts of the other sensors that come back while this one listens
        for (const p of air.pings) if (p.by !== this) this.hear(p, c);
        // 2) this burst's echoes reach the sensors already listening
        const ping = { by: this, emit: rise, dists: echoes };
        air.pings.push(ping);
        for (const o of air.listeners) if (o !== this && o.listen) o.hear(ping, c, true);
      }
      board.scheduleInput(echoPin, [[rise, 1], fall]);
    });
  }

  /** Takes another sensor's echo for its own if it arrives while ECHO is high and before the own echo. */
  hear(ping, c, scheduled = false) {
    const L = this.listen;
    for (const dist of ping.dists) {
      const at = ping.emit + Math.round((2 * dist / c) * 1e6);
      if (at > L.rise && at < L.fall[0]) {
        L.fall[0] = at;
        this.crossed = true;
        this.lastDistance = ((at - L.rise) / 1e6) * c / 2; // what the code will read
        if (scheduled) this.board.scheduleInput(this.echoPin, []); // re-sorts the pin's pending events
        break; // dists are sorted: the first arrival in the window is the earliest
      }
    }
  }
}
