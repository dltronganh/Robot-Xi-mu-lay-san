// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// ADVANCED line follower: PD control, slows down off centre, turns in place at sharp corners, finds the line again.
// 5 digital eyes on A0..A4 (left to right), L298N-style driver:
//   motor A (left): ENA=D5, IN1=D7, IN2=D8.   motor B (right): ENB=D6, IN3=D9, IN4=D10.
//   optional front ultrasonic sensor: TRIG=D2, ECHO=D3 (stops before an obstacle; works without it too).
//
// Method (written for this project from published descriptions, no code copied):
//  - line position = weighted average of the eyes on the line: eye i counts i*1000, so 0 = far left,
//    2000 = centre, 4000 = far right (Pololu QTR library, readLineBlack);
//  - PD control on error = position - 2000 (Pololu 3pi user's guide, "PID control"): P steers toward the
//    line, D (the change of the error) damps the wobble;
//  - the farther off centre, the slower; an outer eye on the line = a corner is coming: slow down;
//  - line lost from the centre (a dash, a gap): keep straight a short while; lost after an outer eye saw it
//    (a sharp corner): turn in place toward that side until the middle eye finds the line.
//
// Tuning: KD = 0 first, raise KP until it follows smoothly at MAX_SPEED, then add KD until the wobble stops;
// only then raise MAX_SPEED.

#define LINE HIGH        // level the eye module gives over the black line (check your module!)
#define MAX_SPEED 150    // PWM (0..255) when the line is under the middle eye
#define MIN_SPEED 60     // PWM when the line is under an outer eye
#define KP 70            // turn PWM per 1000 of error
#define KD 300           // turn PWM per 1000 of error change between two readings
#define PIVOT 100        // PWM of each wheel when turning in place
#define GAP_MS 300       // keep straight this long when the line vanishes from the centre (dash, gap)
#define CORNER_MS 250    // an outer eye saw the line less than this long ago = the line was lost at a corner
#define SWEEP_MS 600     // when searching, turn at most this long to each side (about 100 degrees at PIVOT)
#define CORNER_TURN_MS 1200  // at a corner, turn at most this long (well over the sharpest corner)
#define STOP_CM 12       // stop when the front ultrasonic sensor sees something closer (0 = never)

const int eyes[5] = {A0, A1, A2, A3, A4};
int lastError = 0;       // -2000 (line far left) .. 2000 (far right)
int corner = 0;          // -1 / 1: side (left / right) where an outer eye last saw the line
unsigned long cornerAt = 0;
int outerBefore = 0;     // outer eye seen at the previous reading (-1, 0, 1)
int outerCount = 0;      // readings in a row with that outer eye on
int errorBefore = 0;     // error just before the outer eye saw the line
unsigned long lostAt = 0;
bool wasLost = false;
unsigned long sonarAt = 0;
long frontCm = 0;

void drive(int left, int right) {
  left = constrain(left, -255, 255);
  right = constrain(right, -255, 255);
  digitalWrite(7, left >= 0 ? HIGH : LOW);
  digitalWrite(8, left >= 0 ? LOW : HIGH);
  analogWrite(5, abs(left));
  digitalWrite(9, right >= 0 ? HIGH : LOW);
  digitalWrite(10, right >= 0 ? LOW : HIGH);
  analogWrite(6, abs(right));
}

bool onLine(int i) {
  return digitalRead(eyes[i]) == LINE;
}

// Turns in place (side -1 = left, 1 = right) until the middle eye sees the line, or gives up after maxMs.
bool turnUntilLine(int side, unsigned long maxMs) {
  unsigned long t0 = millis();
  drive(side * PIVOT, -side * PIVOT);
  while (millis() - t0 < maxMs) {
    if (onLine(2) || (onLine(1) && side > 0) || (onLine(3) && side < 0)) return true;
    delay(1);
  }
  return false;
}

bool anyEye() {
  for (int i = 0; i < 5; i++) if (onLine(i)) return true;
  return false;
}

// Line not found: creep forward for creepMs (at the start, the robot may stand before the line), then look to both
// sides in place, at most about SWEEP_MS each way (not right round: that would find the line already driven),
// come back to the heading it had, creep forward a little and look again.
bool creep(unsigned long ms) {
  unsigned long t0 = millis();
  drive(MIN_SPEED, MIN_SPEED);
  while (millis() - t0 < ms) {
    if (anyEye()) return true;
    delay(1);
  }
  return false;
}

void search(unsigned long creepMs, int first) {
  if (creep(creepMs)) return;
  unsigned long span = SWEEP_MS / 2;
  while (true) {
    if (turnUntilLine(first, span)) return;        // one side
    if (turnUntilLine(-first, 2 * span)) return;   // the other side
    if (turnUntilLine(first, span)) return;        // back to the heading it had
    if (span < SWEEP_MS) span = SWEEP_MS;          // look wider next time
    if (creep(GAP_MS)) return;
  }
}

void setup() {
  for (int i = 0; i < 5; i++) pinMode(eyes[i], INPUT);
  pinMode(5, OUTPUT); pinMode(6, OUTPUT);
  pinMode(7, OUTPUT); pinMode(8, OUTPUT); pinMode(9, OUTPUT); pinMode(10, OUTPUT);
  pinMode(2, OUTPUT); pinMode(3, INPUT);
  Serial.begin(9600);
  Serial.println("Nang cao: PD + goc gap");
  if (!anyEye()) search(1500, 1);
}

void loop() {
  // front ultrasonic sensor, at most every 60 ms (HC-SR04 datasheet); short timeout so steering is not held up
  if (STOP_CM > 0 && millis() - sonarAt >= 60) {
    sonarAt = millis();
    digitalWrite(2, LOW); delayMicroseconds(2);
    digitalWrite(2, HIGH); delayMicroseconds(10); digitalWrite(2, LOW);
    frontCm = pulseIn(3, HIGH, 3000) / 58;   // 3000 us = about 50 cm; 0 = nothing (or no sensor)
  }
  if (frontCm > 0 && frontCm < STOP_CM) { drive(0, 0); return; }

  long sum = 0;
  int seen = 0;
  for (int i = 0; i < 5; i++) {
    if (onLine(i)) { sum += i * 1000L; seen++; }
  }

  if (seen == 0) {
    if (!wasLost) { wasLost = true; lostAt = millis(); }
    if (corner != 0 && millis() - cornerAt < CORNER_MS) {
      // sharp corner: the line went out under an outer eye just now; turn in place toward it
      if (!turnUntilLine(corner, CORNER_TURN_MS)) search(0, -corner);
      corner = 0; lastError = 0; wasLost = false;
      return;
    }
    if (millis() - lostAt < GAP_MS) { drive(MAX_SPEED, MAX_SPEED); return; }   // a dash or a gap: keep going
    // not a gap after all: back up to where the line was lost, then look on the side it drifted to first
    unsigned long t0 = millis();
    drive(-MAX_SPEED, -MAX_SPEED);
    while (millis() - t0 < GAP_MS && !anyEye()) delay(1);
    if (!anyEye()) search(0, lastError < 0 ? -1 : 1);
    lastError = 0; wasLost = false;
    return;
  }

  wasLost = false;
  int error = sum / seen - 2000;
  // a corner: an outer eye sees a branch while the line was under the middle just before (not while the robot is
  // still turning back onto the line, when an outer eye sees it too); two readings in a row, so one noisy
  // reading does not count
  int outer = (onLine(0) && !onLine(4)) ? -1 : (onLine(4) && !onLine(0)) ? 1 : 0;
  if (outer != 0 && outer == outerBefore) outerCount++;
  else { outerCount = outer != 0 ? 1 : 0; errorBefore = lastError; }
  if (outerCount == 2 && abs(errorBefore) <= 500) { corner = outer; cornerAt = millis(); }
  outerBefore = outer;

  int turn = (long)KP * error / 1000 + (long)KD * (error - lastError) / 1000;
  lastError = error;
  // slower the farther the line is from the middle eye
  int speed = MAX_SPEED - (long)(MAX_SPEED - MIN_SPEED) * abs(error) / 2000;
  drive(speed + turn, speed - turn);
  delay(2);
}
