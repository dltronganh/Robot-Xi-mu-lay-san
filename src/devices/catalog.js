// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Part catalogue: every model parameter of every part, with where the number comes from.
// Every number carries a source tag; each tag stands for a research note that lists the URLs and quotes:
//   [CB]   sensors, the environment and building the robot (datasheets, application notes)
//   [CODE] running Arduino code in the browser (virtual boards, pin-level simulation)
//   [PIN]  wheel slip and battery models (friction tables, battery discharge curves)
// "assumed" means no source yet: a placeholder to be replaced by measuring the real kit part.
// Adding a part = adding an entry here; the core is not edited.

export const CATALOG = {
  'tcrt5000-lm393': {
    kind: 'ir-eye',
    label: 'Mắt dò line TCRT5000 + LM393 (ra số)',
    output: 'digital',
    // Relative response vs mounting height (mm): peak at 2.5 mm, > 20 % over 0.2-15 mm (Vishay TCRT5000 datasheet fig. 9,
    // via [CB] §1.1). The shape between these points is assumed (linear) until the kit module is measured.
    heightCurve: [[0, 0], [0.2, 0.2], [2.5, 1], [15, 0.2], [25, 0]],
    spotDiameter: 6,        // mm, assumed: no datasheet gives the viewing spot ([CB] §1.1, risk 1)
    sensitivitySpread: 0.2, // +-20 % per eye, assumed; datasheet allows 0.5-2.1 mA around 1 mA typical ([CB] §1.1)
    noiseSigma: 0.02,       // in normalised signal units, assumed
    ambientGain: 1.0,       // unmodulated sensors add ambient IR directly ([CB] §1.3, Vishay VCNL4000 note)
    threshold: 0.45,        // comparator threshold in signal units: the trimmer pot on the module, assumed
    hysteresis: 0.03,       // assumed
    levelOnBlack: 1,        // DO level over a black line: differs between modules (not checked) - a parameter
    cost: 30,
    source: '[CB] §1.1, §1.3, §1.5',
  },
  'qtr-analog': {
    kind: 'ir-eye',
    label: 'Mắt dò line kiểu QTR-A (ra analog)',
    output: 'analog',
    // Pololu QTR-8A: pull-up per channel, 0 V..VIN, low voltage = strong reflection ([CB] §1.1).
    heightCurve: [[0, 0], [0.2, 0.2], [3, 1], [6, 0.5], [10, 0]], // optimum 3 mm, max 6 mm (Pololu); shape assumed
    spotDiameter: 6,
    sensitivitySpread: 0.2,
    noiseSigma: 0.01,
    ambientGain: 1.0,
    cost: 40,
    source: '[CB] §1.1',
  },
  'hc-sr04': {
    kind: 'ultrasonic',
    label: 'Siêu âm HC-SR04',
    fov: 15,               // degrees ([CB] §2.1, Elecfreaks datasheet)
    rays: 9,               // fan of rays in 2D ([CB] §2.4)
    minRange: 20,          // mm (2 cm)
    maxRange: 4000,        // mm (400 cm)
    incidenceLimit: 22.5,  // degrees: rays hitting a surface more obliquely are lost (Webots sonar rule, [CB] §2.3)
    minInterval: 60000,    // us between measurements ([CB] §2.1)
    noEchoWidth: 38000,    // us: echo pin falls after ~38 ms when nothing returns ([CB] §2.1, secondary source)
    echoDelay: 200,        // us before ECHO rises: 8 cycles at 40 kHz = 200 us burst; real delay not measured (assumed)
    noiseSigma: 3,         // mm: "accuracy can reach 3 mm" read as 1 sigma (assumed interpretation)
    cost: 50,
    source: '[CB] §2.1-§2.4',
  },
  'tt-1-48': {
    kind: 'motor',
    label: 'Motor TT vàng 1:48',
    rpmPerVolt: 41.7,      // Adafruit #3777 measured 250 rpm at 6 V ([CB] §4.1)
    tau: 0.08,             // s, first-order lag: no number found ([CB] §4.1), assumed
    deadband: 0.10,        // PWM duty below which the wheel does not turn: assumed
    mismatch: 0.10,        // +-10 % per motor; measured vs spec differ ~25 % ([CB] §4.1), assumed spread
    // Current drawn while running, scaled by |duty|: the no-load current, 160 mA at 6 V (Adafruit #3777 product page,
    // measured: 150 mA at 3 V, 155 mA at 4.5 V; stall 1.1-1.5 A) [PIN]. Real running current is higher with load:
    // using the no-load figure is an assumption (it under-estimates the drain and the sag).
    runCurrent_A: 0.16,
    cost: 40,
    source: '[CB] §4.1, §4.4',
  },
  'l298n-like': {
    kind: 'motor-driver',
    label: 'Mạch cầu kiểu L298N (IN1, IN2, ENA / IN3, IN4, ENB)',
    // Total bridge drop (source + sink transistor), used only when the power model is on. ST L298 datasheet at 1 A:
    // source 0.95/1.35/1.7 V, sink 0.85/1.2/1.6 V (min/typ/max), total 1.8 V min to 3.2 V max [PIN; column order read
    // from extracted PDF text, medium confidence]. TT motors draw well under 1 A, so the low end is taken (suy luận).
    voltageDrop: 1.8,
    cost: 60,
    source: '[CODE] §2.3',
  },
  'cam-small': {
    kind: 'camera',
    label: 'Camera nhỏ (khung, chưa nối vào bo)',
    width: 32, height: 24, fps: 30, // tiny image; OV7670 gives 640x480 at 30 fps ([CB] §3.1)
    viewLength: 120, viewWidth: 90, // mm of floor seen, top-down patch (stub; homography later, [CB] §3.4)
    noiseSigma: 0.02,
    cost: 500,
    source: '[CB] §3.1-§3.4',
  },
  'battery-divider': {
    kind: 'battery-monitor',
    label: 'Mạch chia áp đo pin (2 điện trở 10 kΩ, ra ½ điện áp pin)',
    // Vpin = Vbat * R2 / (R1 + R2); the sketch multiplies back by 2 (SparkFun voltage-divider tutorial) [PIN]. Half
    // keeps a 2S Li-ion pack (8.4 V full) under the Uno's default 5 V analog reference (Arduino analogReference) [PIN].
    dividerRatio: 0.5,
    cost: 5,
    source: '[PIN] A, Arduino reference + SparkFun',
  },
  'board:uno': {
    kind: 'board',
    supplyCurrent_A: 0.05, // board + sensors from the pack: assumed, no source found yet
  },
  // ---- battery packs (power model, level 2) ----
  // V_pack = cells * (OCV(depth) - I * R_cell)  (series-resistance model V_b = V_oc - R_eq * I, Ahmad et al., Energies
  // 2024, 17(16) 3914, Eq. 10) [PIN]. No datasheet gave readable curve points (curves are images): every cellCurve
  // below is an ASSUMED shape. Sourced: nominal and cutoff voltages, Li-ion full charge 4.2 V. Assumed: the AA
  // full-charge values (1.58 V alkaline, 1.4 V NiMH). Replace with measurements.
  '4xAA-alkaline': {
    kind: 'battery', label: '4 pin AA kiềm (6 V)',
    cells: 4, nominalCellV: 1.5,      // Energizer E91 sheet: nominal 1.5 V [PIN]
    cellResistance_ohm: 0.2,          // E91 sheet: 150-300 mOhm fresh [PIN]; lower half of the range (fresh cells)
    capacity_mAh: 2000,               // assumed: E91 capacity at ~250 mA is only shown as a bar chart (not read)
    cellCurve: [[0, 1.58], [0.1, 1.45], [0.5, 1.25], [0.9, 1.05], [1, 0.8]], // assumed shape; 0.8 V = E91 test cutoff [PIN]
    source: '[PIN] A (E91)',
  },
  '4xAA-nimh': {
    kind: 'battery', label: '4 pin AA sạc NiMH (4,8 V)',
    cells: 4, nominalCellV: 1.2,      // Eneloop BK-3MCC: nominal 1.2 V [PIN]
    cellResistance_ohm: 0.025,        // BK-3MCC: ~25 mOhm at 1 kHz [PIN, medium confidence: unit inferred; AC impedance
                                      // under-states the resistance under DC load]
    capacity_mAh: 2000,               // BK-3MCC: typ 2000 mAh at 400 mA to 1.0 V [PIN]
    cellCurve: [[0, 1.4], [0.1, 1.28], [0.5, 1.22], [0.9, 1.15], [1, 1.0]], // assumed flat NiMH shape; 1.0 V = rated end [PIN]
    source: '[PIN] A (Eneloop BK-3MCC)',
  },
  '2x18650-liion': {
    kind: 'battery', label: '2 pin 18650 Li-ion (7,2 V)',
    cells: 2, nominalCellV: 3.6,      // Panasonic NCR18650B: nominal 3.6 V, charge 4.20 V, cutoff 2.50 V [PIN]
    cellResistance_ohm: 0.07,         // NCR18650B fitted R_eq 64-73 mOhm (Ahmad et al. 2024, Table 1) [PIN]
    capacity_mAh: 3250,               // NCR18650B: min 3250 mAh [PIN]
    cellCurve: [[0, 4.2], [0.1, 4.0], [0.5, 3.65], [0.9, 3.3], [1, 2.5]], // assumed shape between 4.2 V and 2.5 V [PIN]
    source: '[PIN] A (NCR18650B)',
  },
  // ---- floor surfaces (slip model, level 2) ----
  // Static friction from tables; kinetic not listed for these pairs: mu_k = 0.75 * mu_s assumed (rubber/asphalt in
  // the same table is 0.9 static, 0.5-0.8 kinetic) (suy luận). Measure on the real mat (incline test) later.
  'surface:paper': { kind: 'surface', label: 'Giấy / bìa / bạt in (cao su–bìa 0,5–0,8)', mu_s: 0.65, mu_k: 0.49,
    source: 'Engineering ToolBox friction table, rubber/cardboard 0.5-0.8 static [PIN, medium confidence]; middle value' },
  'surface:concrete': { kind: 'surface', label: 'Sàn bê tông, gạch nhám (0,6–0,85)', mu_s: 0.7, mu_k: 0.53,
    source: 'Engineering ToolBox, rubber/dry concrete 0.6-0.85 static; physics.info gives 1.02 [PIN]' },
  'surface:rubber-mat': { kind: 'surface', label: 'Thảm cao su (1,16)', mu_s: 1.16, mu_k: 0.87,
    source: 'Engineering ToolBox and physics.info, rubber/rubber 1.16 static [PIN]' },
  'surface:glossy': { kind: 'surface', label: 'Sàn bóng có bụi (giả định 0,3)', mu_s: 0.3, mu_k: 0.22,
    source: 'assumed teaching value, no source' },
};

export function part(model) {
  const p = CATALOG[model];
  if (!p) throw new Error(`Unknown part model "${model}"`);
  return p;
}
