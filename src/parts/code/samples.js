// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Sample programs of the Code part that depend on the robot (pure: no DOM). The ultrasonic sample is written from the
// robot's wiring when it is inserted, so it reads every ultrasonic sensor on the pins they are really wired to.

import { pinOf } from '../../doc/robot.js';

const SIDE = { sonar: 'trước', sonarL: 'trái', sonarR: 'phải' };
/** "D2" -> "2", "A1" -> "A1" (how pins are written in Arduino code). */
const pinCode = name => (/^D\d+$/.test(name) ? name.slice(1) : name);

/** Reads each wired ultrasonic sensor in turn, 60 ms apart (firing them together makes them hear each other). */
export function sonarSample(robot) {
  const all = (robot.parts || []).filter(p => p.type === 'ultrasonic');
  const s = all.map(p => ({ id: p.id, name: SIDE[p.id] || p.id, trig: pinOf(robot, p.id, 'TRIG'), echo: pinOf(robot, p.id, 'ECHO') }))
    .filter(x => x.trig && x.echo);
  const head = `// Đo khoảng cách bằng siêu âm HC-SR04, in ra Serial.
// Đo LẦN LƯỢT từng cảm biến, mỗi lần cách nhau 60 ms: bắn cùng lúc thì chúng nghe nhầm tiếng vọng của nhau.
// Chân lấy theo bảng dây ở tab Xưởng lúc chèn mẫu`;
  if (!s.length) {
    return `${head}: robot chưa gắn siêu âm nào (thêm ở tab Xưởng › Cơ khí › Gắn thêm).
void setup() {
  Serial.begin(9600);
}

void loop() {
}
`;
  }
  const pins = s.map(x => `${x.name}: TRIG = ${x.trig}, ECHO = ${x.echo}`).join('; ');
  return `${head}: ${pins}.

// Đo một lần: trả về khoảng cách (cm), 0 nếu không thấy vật.
long doCm(int trig, int echo) {
  digitalWrite(trig, LOW);
  delayMicroseconds(2);
  digitalWrite(trig, HIGH);
  delayMicroseconds(10);
  digitalWrite(trig, LOW);
  long us = pulseIn(echo, HIGH, 30000);
  return us / 58;
}

void setup() {
${s.map(x => `  pinMode(${pinCode(x.trig)}, OUTPUT);\n  pinMode(${pinCode(x.echo)}, INPUT);`).join('\n')}
  Serial.begin(9600);
}

void loop() {
${s.map((x, i) => `  Serial.print("${i ? '  ' : ''}${x.name}: ");\n  Serial.print${i === s.length - 1 ? 'ln' : ''}(doCm(${pinCode(x.trig)}, ${pinCode(x.echo)}));\n  delay(60);`).join('\n')}
}
`;
}
