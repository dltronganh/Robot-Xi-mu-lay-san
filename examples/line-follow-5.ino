// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Line follower, 5 digital eyes (left to right on A0..A4), L298N-style driver.
// Motor A (left): ENA=D5, IN1=D7, IN2=D8.  Motor B (right): ENB=D6, IN3=D9, IN4=D10.
#define LINE HIGH        // level the eye module gives over the black line (check your module!)
#define BASE 110         // base PWM (0..255)
#define KP 28            // turn per unit of error

const int eyes[5] = {A0, A1, A2, A3, A4};
int lastError = 0;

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

void setup() {
  for (int i = 0; i < 5; i++) pinMode(eyes[i], INPUT);
  pinMode(5, OUTPUT); pinMode(6, OUTPUT);
  pinMode(7, OUTPUT); pinMode(8, OUTPUT); pinMode(9, OUTPUT); pinMode(10, OUTPUT);
  Serial.begin(9600);
  Serial.println("Bat dau");
}

void loop() {
  // error: -4 (line far left) .. +4 (line far right); weights -2 -1 0 1 2 per eye
  int sum = 0, count = 0;
  for (int i = 0; i < 5; i++) {
    if (digitalRead(eyes[i]) == LINE) { sum += (i - 2) * 2; count++; }
  }
  int error;
  if (count > 0) {
    error = sum / count;
  } else if (abs(lastError) >= 3) {
    error = lastError > 0 ? 5 : -5;  // lost on a bend: turn hard toward the side it was last seen
  } else {
    error = 0;                         // lost on a straight (gap, dash): go straight
  }
  lastError = error;
  int turn = KP * error;
  drive(BASE + turn, BASE - turn);
  delay(2);
}
