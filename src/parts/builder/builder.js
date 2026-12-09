// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Part 3 · Builder (workshop), two halves:
//   Mechanical: body, wheels, battery, where each part sits (editable robot dimensions), with live numbers
//     that follow from the geometry (top speed, spin rate, turning centre, weight on the drive wheels).
//   Electrical: click a part port, then a board pin (or drag from one to the other) to lay a wire; the wire table
//     doubles as the assembly sheet for the real robot ([CODE] §2.3 point 2). The board is drawn from its profile,
//     so another board (ESP32) is a new profile, not a new UI.
// Writes the robot document only (robot-v2); never runs the simulation.

import { state, set, clone, onChange, exportDoc, importDoc } from '../../app/state.js';
import { CATALOG } from '../../devices/catalog.js';
import { PROFILES } from '../../board/board.js';
import { rangeField, bindRange, menuButton, confirmBox, PART_NAMES, portName } from '../../app/ui.js';
import { icon } from '../../ui/icons.js';
import { partPorts, pinOf, autoWire, checkRobot, geometry, upgradeRobot, ROBOT_FORMAT, sonarShadows } from '../../doc/robot.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const profileOf = r => PROFILES[r.board] || PROFILES.uno;
const partOf = (r, type) => r.parts.find(p => p.type === type);
const ofKind = kind => Object.entries(CATALOG).filter(([, v]) => v.kind === kind);

// Mechanical fields: [key, label, unit, min, max, step, get(robot), put(robot, value)]
const MECH = [
  ['body', 'Thân xe', [
    ['length', 'Dài', 'mm', 80, 260, 5, r => r.body.length_mm, (r, v) => { r.body.length_mm = v; }],
    ['width', 'Rộng', 'mm', 60, 200, 5, r => r.body.width_mm, (r, v) => { r.body.width_mm = v; }],
    ['axle', 'Trục bánh cách đuôi xe', 'mm', 10, 250, 5, r => r.body.axle_from_back_mm, (r, v) => { r.body.axle_from_back_mm = v; }],
    ['caster', 'Bánh tự lựa cách đuôi xe', 'mm', 0, 260, 5, r => r.body.caster_from_back_mm, (r, v) => { r.body.caster_from_back_mm = v; }],
  ]],
  ['wheels', 'Bánh xe', [
    ['track', 'Khoảng cách hai bánh', 'mm', 60, 240, 2, r => r.wheels.track_width_mm, (r, v) => { r.wheels.track_width_mm = v; }],
    ['diam', 'Đường kính bánh', 'mm', 30, 100, 1, r => r.wheels.diameter_mm, (r, v) => { r.wheels.diameter_mm = v; }],
  ]],
  ['line', 'Thanh cảm biến dò line', [
    ['count', 'Số mắt', 'mắt', 1, 8, 1, r => partOf(r, 'ir-array').count, (r, v) => { partOf(r, 'ir-array').count = v; }],
    ['spacing', 'Khoảng cách mắt', 'mm', 6, 40, 1, r => partOf(r, 'ir-array').spacing_mm, (r, v) => { partOf(r, 'ir-array').spacing_mm = v; }],
    ['fwd', 'Cách trục bánh về phía trước', 'mm', -60, 200, 5, r => partOf(r, 'ir-array').forward_mm, (r, v) => { partOf(r, 'ir-array').forward_mm = v; }],
    ['left', 'Lệch sang trái (âm = sang phải)', 'mm', -40, 40, 1, r => partOf(r, 'ir-array').left_mm ?? 0, (r, v) => { partOf(r, 'ir-array').left_mm = v; }],
    ['height', 'Độ cao lắp so với sàn', 'mm', 1, 20, 1, r => partOf(r, 'ir-array').height_mm, (r, v) => { partOf(r, 'ir-array').height_mm = v; }],
  ]],
];

// Ultrasonic sensors: front, left, right, each ticked on its own; place and heading editable.
// Part ids are fixed so the ticks find them again: sonar (front, the id older robots already use), sonarL, sonarR.
const SONARS = [
  { id: 'sonar', name: 'trước', make: r => ({ forward_mm: Math.max(10, r.body.length_mm - r.body.axle_from_back_mm), left_mm: 0, angle_deg: 0 }) },
  { id: 'sonarL', name: 'bên trái', make: r => ({ forward_mm: Math.round((r.body.length_mm - r.body.axle_from_back_mm) / 2), left_mm: Math.round(r.body.width_mm / 2), angle_deg: 90 }) },
  { id: 'sonarR', name: 'bên phải', make: r => ({ forward_mm: Math.round((r.body.length_mm - r.body.axle_from_back_mm) / 2), left_mm: -Math.round(r.body.width_mm / 2), angle_deg: -90 }) },
];
const byId = (r, id) => r.parts.find(p => p.id === id);
const SONAR_FIELDS = SONARS.map(sn => [sn, [
  [`${sn.id}-fwd`, 'Cách trục bánh về phía trước', 'mm', -100, 260, 5, r => byId(r, sn.id)?.forward_mm ?? 0, (r, v) => { const p = byId(r, sn.id); if (p) p.forward_mm = v; }],
  [`${sn.id}-left`, 'Lệch sang trái (âm = sang phải)', 'mm', -120, 120, 5, r => byId(r, sn.id)?.left_mm ?? 0, (r, v) => { const p = byId(r, sn.id); if (p) p.left_mm = v; }],
  [`${sn.id}-ang`, 'Hướng nhìn (0 = thẳng trước, dương = quay sang trái)', '°', -180, 180, 5, r => byId(r, sn.id)?.angle_deg ?? 0, (r, v) => { const p = byId(r, sn.id); if (p) p.angle_deg = v; }],
]]);

function presetRobot(count) {
  const r = clone(state.defaults.robot);
  r.name = `Xe dò line ${count} mắt`;
  const line = partOf(r, 'ir-array');
  line.count = count; line.spacing_mm = count === 2 ? 30 : count === 3 ? 20 : 15;
  return autoWire(r, profileOf(r));
}

export function validateRobot(robot) {
  return checkRobot(robot, profileOf(robot)).filter(c => c.level === 'error').map(c => c.text);
}

export function mountBuilder(root) {
  root.innerHTML = `
  <div class="toolbar">
    <span class="seg" role="group" aria-label="Phần xưởng"><button type="button" data-sub="mech" class="tool on" aria-pressed="true">${icon('car')}Cơ khí</button><button type="button" data-sub="elec" class="tool" aria-pressed="false">${icon('zap')}Điện</button></span>
    <span data-slot="presets"></span>
  </div>
  <div class="split mech" data-pane="mech">
    <div class="stage">
      <div class="carview"><canvas class="preview" width="560" height="380" aria-label="Robot nhìn từ trên xuống, có kích thước"></canvas></div>
      <div class="sonar-warns" data-o="sonarwarn" role="status"></div>
      <div class="facts-wrap">
        <div class="facts" data-o="facts"></div>
        <p class="hint">Gốc toạ độ của robot là tâm trục bánh (chấm cam): xe quay tại chỗ quanh điểm này. Mọi vị trí tính bằng mm từ đó.</p>
      </div>
    </div>
    <aside class="panel">
      ${MECH.map(([g, title, fields]) => `<section><h2>${title}</h2>${fields.map(([k, label, unit, min, max, step]) =>
        rangeField({ id: `mech-${k}`, label, unit, min, max, step, attrs: `data-m="${k}"` })).join('')}
        ${g === 'wheels' ? `<label class="field">Động cơ <select data-s="motor">${ofKind('motor').map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}</select></label>
          <label class="field">Pin <select data-s="battery">${ofKind('battery').map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}</select></label>` : ''}
        ${g === 'line' ? `<label class="field">Loại mắt <select data-s="eye">${ofKind('ir-eye').map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}</select></label>` : ''}
      </section>`).join('')}
      <section><h2>Gắn thêm</h2>
        <fieldset class="checks"><legend>Siêu âm HC-SR04 (chọn bất kỳ)</legend>
          ${SONARS.map(sn => `<label class="check"><input data-sonar="${sn.id}" type="checkbox"> Siêu âm ${sn.name}</label>`).join('')}
        </fieldset>
        <label class="check"><input data-x="battery-monitor" type="checkbox"> Mạch đo pin (chia áp vào chân analog)</label>
        <label class="check"><input data-x="camera" type="checkbox"> Camera (chưa dùng được với Uno)</label>
      </section>
      <section data-o="sonarbox"><h2>Siêu âm: vị trí và hướng</h2>
        ${SONAR_FIELDS.map(([sn, fs]) => `<div data-sonarbox="${sn.id}"><h3 class="sub">Siêu âm ${sn.name}</h3>${fs.map(([k, label, unit, min, max, step]) =>
          rangeField({ id: `mech-${k}`, label, unit, min, max, step, attrs: `data-m="${k}"` })).join('')}</div>`).join('')}
        <p class="small">Nhiều siêu âm bắn gần cùng lúc sẽ nghe nhầm tiếng vọng của nhau: trong code, đo lần lượt, mỗi lần cách nhau 60 ms.</p>
      </section>
    </aside>
  </div>
  <div class="split" data-pane="elec" hidden>
    <div class="stage">
      <div class="wiring-scroll"><svg class="wiring" role="img" aria-label="Sơ đồ nối dây: linh kiện bên trái, bo mạch bên phải"></svg></div>
      <p class="small narrow-only">Màn hẹp: kéo ngang để xem cả bo, hoặc chọn chân trong bảng dây bên dưới.</p>
      <p class="hint" data-o="ehint">Bấm một cổng linh kiện (chấm bên trái), rồi bấm một chân bo để nối dây. Có thể kéo từ cổng sang chân, hoặc chọn chân trong bảng dây.</p>
      <p class="small">Nguồn (5V, GND, VIN) được nối sẵn, chưa cần vẽ.</p>
    </div>
    <aside class="panel">
      <section><h2>Bảng dây (dùng để lắp robot thật)</h2>
        <table class="pins"><thead><tr><th>Linh kiện · cổng</th><th>Chân bo</th><th></th></tr></thead><tbody data-o="wires"></tbody></table>
        <div class="row"><button type="button" data-a="autowire">${icon('cable')}Tự nối các cổng còn trống</button><button type="button" data-a="unwire">${icon('unplug')}Gỡ hết dây</button></div>
        <p class="small" data-o="cost"></p>
      </section>
    </aside>
  </div>
  <section class="stage diag-box"><h2 class="sr">Kiểm tra</h2><ul class="diaglist" data-o="errs"></ul>
    <details><summary>Nâng cao: tệp robot (JSON)</summary>
      <p class="small">Định dạng robot-v2: tên trường có đơn vị, ví dụ <code>_mm</code>.</p>
      <textarea class="json" spellcheck="false" aria-label="JSON robot"></textarea>
      <div class="row"><button data-a="apply">Áp dụng JSON</button><button data-a="export">Lưu (.json)</button>
      <label class="file">Mở… <input type="file" accept=".json" data-a="import"></label></div>
    </details>
  </section>`;
  const $ = s => root.querySelector(s);
  const $$ = s => [...root.querySelectorAll(s)];
  let selected = null;   // "partId.PORT" waiting for a board pin
  let note = '';

  const fields = MECH.flatMap(([, , f]) => f).concat(SONAR_FIELDS.flatMap(([, f]) => f));
  /** The robot after fn, kept consistent (axle and caster inside the body), not yet saved. */
  function derive(fn) {
    const r = clone(state.robot);
    fn(r);
    r.body.axle_from_back_mm = Math.min(r.body.axle_from_back_mm, r.body.length_mm - 5);
    r.body.caster_from_back_mm = Math.min(r.body.caster_from_back_mm ?? r.body.length_mm - 10, r.body.length_mm);
    return autoWire(r, profileOf(r));
  }
  function edit(fn) { set('robot', derive(fn)); }

  // ---------- render ----------
  function render() {
    const r = state.robot;
    for (const [k, , , , , , get] of fields) {
      const c = ctl[k];
      if (k === 'axle') c.setMax(r.body.length_mm - 5);
      if (k === 'caster') c.setMax(r.body.length_mm);
      c.set(get(r));
    }
    $('[data-s="motor"]').value = r.wheels.motor;
    $('[data-s="battery"]').value = r.battery?.type;
    $('[data-s="eye"]').value = partOf(r, 'ir-array').model;
    for (const el of $$('[data-x]')) el.checked = !!partOf(r, el.dataset.x);
    for (const el of $$('[data-sonar]')) el.checked = !!byId(r, el.dataset.sonar);
    for (const box of $$('[data-sonarbox]')) box.hidden = !byId(r, box.dataset.sonarbox);
    $('[data-o="sonarbox"]').hidden = !SONARS.some(sn => byId(r, sn.id));
    $('.json').value = JSON.stringify(r, null, 1);
    facts(r);
    drawPreview(r);
    drawWiring(r);
    wireTable(r);
    const sw = sonarWarnings(r);
    $('[data-o="sonarwarn"]').innerHTML = sw.map(w => `<p class="warn-note"><span>${esc(w.text)}</span></p>`).join('');
    const diags = checkRobot(r, profileOf(r)).concat(sw);
    $('[data-o="errs"]').innerHTML = (note ? `<li class="note">${esc(note)}</li>` : '')
      + (diags.length ? diags.map(d => `<li class="${d.level}">${d.level === 'error' ? 'Lỗi' : 'Lưu ý'}: ${esc(d.text)}</li>`).join('')
        : '<li class="good">Robot hợp lệ: mọi cổng đã nối, không trùng chân.</li>');
    const cost = r.parts.reduce((s, c) => s + (CATALOG[c.model]?.cost || 0) * (c.count || 1), 0) + 2 * (CATALOG[r.wheels.motor]?.cost || 0);
    $('[data-o="cost"]').textContent = `Điểm linh kiện: ${cost} (thang điểm kiểu Erebus; ngân sách chưa áp dụng)`;
  }

  /** "May be blocked" notes for ultrasonic sensors with a part of the robot inside their cone (never an error). */
  function sonarWarnings(r) {
    const NAME = { line: 'thanh dò line', camera: 'camera' };
    return sonarShadows(r).filter(x => x.blockers.length).map(x => {
      const who = x.blockers.map(b => b.kind === 'wheel' ? (b.side > 0 ? 'bánh trái' : 'bánh phải') : b.kind === 'sonar' ? (PART_NAMES[b.id] || b.id).toLowerCase() : NAME[b.kind]);
      return { level: 'warn', text: `${PART_NAMES[x.id] || x.id} có thể bị ${who.join(', ')} chắn sóng (nằm trong nón sóng 15°, nhìn từ trên). Nếu lắp cùng độ cao, nên đặt siêu âm sát mép xe hoặc lắp cao hơn.` };
    });
  }

  /** Numbers that follow from the geometry, so students see why the dimensions matter. */
  function facts(r) {
    const g = geometry(r), m = CATALOG[r.wheels.motor], bt = CATALOG[r.battery?.type];
    const volts = bt ? bt.cells * bt.nominalCellV : (r.battery?.fixed_voltage_v ?? 6);
    const rpm = m.rpmPerVolt * volts;
    const v = Math.PI * g.wheelDiameter * rpm / 60;           // mm/s at full PWM, ideal
    const spin = (2 * v / g.trackWidth) * 180 / Math.PI;      // deg/s, wheels opposite
    const share = g.casterX !== 0 ? Math.max(0, Math.min(1, (g.casterX - g.comX) / g.casterX)) : 1;
    $('[data-o="facts"]').innerHTML = `<table class="pins"><tbody>
      <tr><td>Tốc độ tối đa (PWM 255, pin đầy ${volts.toFixed(1)} V, mức 0)</td><td><b>${(v / 10).toFixed(0)} cm/s</b> = π × ${g.wheelDiameter} mm × ${rpm.toFixed(0)} vòng/phút</td></tr>
      <tr><td>Quay tại chỗ (hai bánh ngược chiều, hết tốc)</td><td><b>${spin.toFixed(0)} °/s</b> = 2v / ${g.trackWidth} mm, quanh tâm trục bánh</td></tr>
      <tr><td>Một bánh đứng yên, bánh kia chạy</td><td>quay quanh bánh đứng yên, bán kính <b>${(g.trackWidth / 2).toFixed(0)} mm</b> (tính tới tâm trục)</td></tr>
      <tr><td>Hai bánh lệch nhau 10 % tốc độ</td><td>xe đi cong, bán kính ≈ <b>${(g.trackWidth / 2 * (2 - 0.1) / 0.1 / 1000).toFixed(2)} m</b></td></tr>
      <tr><td>Phần trọng lượng đè lên bánh chủ động</td><td><b>${(share * 100).toFixed(0)} %</b> (càng nhiều càng bám; trọng tâm giả định ở giữa thân)</td></tr>
      <tr><td>Mắt dò line ở trước trục</td><td><b>${partOf(r, 'ir-array').forward_mm} mm</b> (xa thì thấy cua sớm nhưng lắc mạnh hơn)</td></tr>
    </tbody></table>`;
  }

  function drawPreview(r) {
    const c = $('canvas.preview'), g = c.getContext('2d'), G = geometry(r);
    const s = Math.min(2.4, 420 / (G.length + 60), 250 / (Math.max(G.trackWidth + 14, G.width) + 20));
    const cx = 70 + G.back * s, cy = c.height / 2 - 20;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#e4e4e4'; g.fillRect(0, cy - 10 * s, c.width, 20 * s); // a 20 mm line for scale
    g.font = '12px system-ui';
    // body
    g.fillStyle = 'rgba(40,90,160,0.18)'; g.strokeStyle = '#1d4f91'; g.lineWidth = 2;
    g.fillRect(cx - G.back * s, cy - G.width / 2 * s, G.length * s, G.width * s);
    g.strokeRect(cx - G.back * s, cy - G.width / 2 * s, G.length * s, G.width * s);
    // wheels
    const wd = G.wheelDiameter * s, tw = G.trackWidth * s;
    g.fillStyle = '#222'; g.fillRect(cx - wd / 2, cy - tw / 2 - 6, wd, 12); g.fillRect(cx - wd / 2, cy + tw / 2 - 6, wd, 12);
    // axle and caster
    g.strokeStyle = '#e67800'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(cx, cy - tw / 2); g.lineTo(cx, cy + tw / 2); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#e67800'; g.beginPath(); g.arc(cx, cy, 5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#555'; g.beginPath(); g.arc(cx + G.casterX * s, cy, 6, 0, Math.PI * 2); g.stroke();
    // cones of the ultrasonic sensors: the part over the robot turns light red when a part of the robot is in it
    for (const sh of sonarShadows(r)) {
      if (!sh.cone || !sh.blockers.length) continue;
      g.fillStyle = 'rgba(229, 57, 53, 0.22)'; g.strokeStyle = 'rgba(229, 57, 53, 0.7)'; g.lineWidth = 1.5;
      g.beginPath(); sh.cone.forEach(([x, y], i) => (i ? g.lineTo(cx + x * s, cy - y * s) : g.moveTo(cx + x * s, cy - y * s))); g.closePath(); g.fill(); g.stroke();
    }
    const eyeLabels = []; // boxes of the eye labels, kept clear by the caster's label
    // parts
    for (const p of r.parts) {
      const fx = cx + (p.forward_mm ?? 0) * s, ly = p.left_mm ?? 0;
      if (p.type === 'ir-array') {
        for (let i = 0; i < p.count; i++) {
          const y = cy - (ly + ((p.count - 1) / 2 - i) * p.spacing_mm) * s;
          g.fillStyle = '#e53935'; g.beginPath(); g.arc(fx, y, 4, 0, Math.PI * 2); g.fill();
          const t = pinOf(r, p.id, `OUT${i}`) || '?';
          g.fillStyle = '#333'; g.fillText(t, fx + 6, y + 4);
          eyeLabels.push([fx - 5, y - 9, fx + 8 + g.measureText(t).width, y + 6]);
        }
      } else if (p.type === 'ultrasonic') {
        // the sensor board turned to its heading, with the 15° measuring cone
        const a = -(p.angle_deg ?? 0) * Math.PI / 180, py = cy - ly * s;
        g.save(); g.translate(fx, py); g.rotate(a);
        g.fillStyle = 'rgba(123, 31, 162, 0.12)'; g.beginPath(); g.moveTo(0, 0);
        g.lineTo(70, -70 * Math.tan(7.5 * Math.PI / 180)); g.lineTo(70, 70 * Math.tan(7.5 * Math.PI / 180)); g.closePath(); g.fill();
        g.fillStyle = '#7b1fa2'; g.fillRect(-4, -22, 8, 44);
        g.restore();
      } else if (p.type === 'camera') {
        g.fillStyle = '#00838f'; g.fillRect(fx - 6, cy - ly * s - 6, 12, 12);
      }
    }
    // the caster's name: the first place next to it that covers no eye label (it used to sit on "D1")
    {
      const t = 'bánh tự lựa', w = g.measureText(t).width, kx = cx + G.casterX * s;
      const spots = [[kx - w - 10, cy + 4], [kx + 10, cy + 4], [kx - w / 2, cy - 12], [kx - w / 2, cy + 22], [kx - w - 10, cy + 22], [kx - w - 10, cy - 12]];
      const free = ([x, y]) => x >= 2 && x + w <= c.width - 2 && !eyeLabels.some(([a, b, c2, d]) => x < c2 && x + w > a && y - 10 < d && y + 3 > b);
      const [lx, ly] = spots.find(free) || spots[0];
      g.fillStyle = '#555'; g.fillText(t, lx, ly);
    }
    // dimensions
    g.fillStyle = '#1d4f91'; g.strokeStyle = '#1d4f91'; g.lineWidth = 1;
    const by = cy + G.width / 2 * s + 18;
    dim(g, cx - G.back * s, by, cx + G.front * s, by, `dài ${G.length} mm`);
    dim(g, cx - G.back * s, by + 18, cx, by + 18, `${G.back} mm`);
    const rx = cx - G.back * s - 22;
    dimV(g, rx, cy - tw / 2, cy + tw / 2, `${G.trackWidth} mm`);
    g.fillStyle = '#333'; g.fillText('→ phía trước', c.width - 96, 18);
    g.fillStyle = '#e67800'; g.fillText('tâm trục bánh', cx + 8, cy - 8);
  }
  function dim(g, x0, y, x1, _y, text) {
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.moveTo(x0, y - 4); g.lineTo(x0, y + 4); g.moveTo(x1, y - 4); g.lineTo(x1, y + 4); g.stroke();
    g.fillText(text, (x0 + x1) / 2 - g.measureText(text).width / 2, y - 3);
  }
  function dimV(g, x, y0, y1, text) {
    g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.moveTo(x - 4, y0); g.lineTo(x + 4, y0); g.moveTo(x - 4, y1); g.lineTo(x + 4, y1); g.stroke();
    g.save(); g.translate(x - 4, (y0 + y1) / 2); g.rotate(-Math.PI / 2); g.fillText(text, -g.measureText(text).width / 2, 0); g.restore();
  }

  // ---------- electrical ----------
  // Drawing rules: one colour family per part, so a wire's colour says which part it belongs to; wires run in
  // right-angled lanes (no crossing curves) and sit under the pin labels; labels are light on the dark board.
  const PIN_GAP = 22, BOARD_X = 380, LANE_X0 = 252, LANE_X1 = BOARD_X - 14, LEVEL = 6, TITLE_CH = 34;
  function wrapTitle(text) {
    if (text.length <= TITLE_CH) return [text];
    const cut = text.lastIndexOf(' ', TITLE_CH);
    const i = cut > 10 ? cut : TITLE_CH;
    const rest = text.slice(i).trim();
    return [text.slice(0, i), rest.length > TITLE_CH + 4 ? rest.slice(0, TITLE_CH + 3) + '…' : rest];
  }
  function layout(r) {
    const prof = profileOf(r);
    const parts = [], ports = {};
    let y = 16;
    for (const p of r.parts) {
      const ps = partPorts(p);
      const spec = CATALOG[p.model] || {};
      // two parts of the same model (up to three ultrasonic sensors) are told apart by their readable name
      const twin = r.parts.filter(x => x.model === p.model).length > 1;
      const title = wrapTitle(twin ? `${PART_NAMES[p.id] || p.id} · ${spec.label || p.model}` : (spec.label || PART_NAMES[p.id] || p.model));
      const extra = (title.length - 1) * 14;
      const h = 28 + extra + Math.max(1, ps.length) * 22;
      parts.push({ p, y, h, ps, title });
      ps.forEach((q, i) => { ports[`${p.id}.${q.port}`] = { x: 236, y: y + 34 + extra + i * 22, q, p }; });
      y += h + 10;
    }
    const top = prof.header.top, bottom = prof.header.bottom;
    const isTop = new Set(top);
    const nTop = r.wires.filter(w => isTop.has(w.to)).length, nBottom = r.wires.length - nTop;
    const BH = 218;
    const bw = Math.max(top.length, bottom.length) * PIN_GAP + 30;
    const by = Math.max(24 + (nTop + 1) * LEVEL, (y - BH) / 2);
    const pins = {};
    top.forEach((n, i) => { pins[`t${i}`] = { name: n, x: BOARD_X + 22 + i * PIN_GAP, y: by + 18, row: 'top' }; });
    bottom.forEach((n, i) => { pins[`b${i}`] = { name: n, x: BOARD_X + 22 + (top.length - bottom.length + i) * PIN_GAP, y: by + BH - 18, row: 'bottom' }; });
    return { prof, parts, ports, pins, board: { x: BOARD_X, y: by, w: bw, h: BH }, height: Math.max(y, by + BH + (nBottom + 2) * LEVEL + 8) };
  }

  /** Wire colour: hue from the part type, shade from the port's place in the part, so neighbours differ. */
  const FAMILY = { 'ir-array': [135, 20, 34], ultrasonic: [280, 26, 46], 'motor-driver': [25, 26, 44], 'battery-monitor': [0, 28, 44], camera: [185, 20, 34] };
  function wireColor(r, from) {
    const [id, port] = from.split('.');
    const p = r.parts.find(x => x.id === id);
    const [hue, l0, l1] = FAMILY[p?.type] || [215, 26, 46];
    const ps = p ? partPorts(p) : [];
    const n = Math.max(1, ps.length), i = Math.max(0, ps.findIndex(q => q.port === port));
    const order = [...Array(n).keys()].filter(k => k % 2 === 0).concat([...Array(n).keys()].filter(k => k % 2 === 1));
    const t = n > 1 ? order.indexOf(i) / (n - 1) : 0.5;
    return `hsl(${hue} 70% ${(l0 + (l1 - l0) * t).toFixed(0)}%)`;
  }
  const partColor = p => { const [hue, l0] = FAMILY[p.type] || [215, 26]; return `hsl(${hue} 70% ${l0 + 6}%)`; };

  /** Right-angled routes: each wire gets its own vertical lane and its own approach level above / below the header. */
  function routes(r, L) {
    const pinBy = Object.fromEntries(Object.values(L.pins).map(p => [p.name, p]));
    const ws = r.wires.map(w => ({ w, a: L.ports[w.from], b: pinBy[w.to] })).filter(x => x.a && x.b);
    // Nesting: the wire to the farthest pin runs outermost (highest level, leftmost lane), so the drops into the
    // header never cross another wire's approach. Bottom-row wires take the left lanes, top-row wires the right.
    const bottom = ws.filter(x => x.b.row === 'bottom').sort((m, n) => n.b.x - m.b.x);
    const top = ws.filter(x => x.b.row === 'top').sort((m, n) => n.b.x - m.b.x);
    const all = [...bottom, ...top];
    const gap = Math.min(8, (LANE_X1 - LANE_X0) / Math.max(1, all.length));
    all.forEach((x, i) => { x.lane = LANE_X0 + i * gap; });
    top.forEach((x, k) => { x.level = L.board.y - LEVEL * (top.length - k); });
    bottom.forEach((x, k) => { x.level = L.board.y + L.board.h + LEVEL * (bottom.length - k); });
    return ws.map(x => ({ from: x.w.from, d: `M${x.a.x} ${x.a.y}H${x.lane.toFixed(1)}V${x.level}H${x.b.x}V${x.b.y}` }));
  }

  function drawWiring(r) {
    const svg = $('svg.wiring');
    const L = layout(r);
    const W = L.board.x + L.board.w + 10;
    svg.setAttribute('viewBox', `0 0 ${W} ${L.height}`);
    const byName = Object.fromEntries(L.prof.pinList.map(p => [p.name, p]));
    const usedBy = Object.fromEntries(r.wires.map(w => [w.to, w.from]));
    const sel = selected && L.ports[selected];
    const colorOf = from => wireColor(r, from);
    const B = L.board;
    let h = '';
    // board
    h += `<rect class="w-board" x="${B.x}" y="${B.y}" width="${B.w}" height="${B.h}" rx="10"/>`;
    h += `<rect x="${B.x - 14}" y="${B.y + 92}" width="30" height="34" fill="#9aa4ad"/><text class="w-dim" x="${B.x + 22}" y="${B.y + 113}" font-size="10">USB</text>`;
    h += `<text class="w-ink" x="${B.x + B.w / 2}" y="${B.y + B.h / 2 + 6}" text-anchor="middle" font-size="16" font-weight="600">${esc(L.prof.label)}</text>`;
    h += `<text class="w-dim" x="${B.x + 12}" y="${B.y + 64}" font-size="11">chân số (~ = có PWM)</text>`;
    h += `<text class="w-dim" x="${B.x + B.w - 12}" y="${B.y + B.h - 52}" text-anchor="end" font-size="11">chân analog A0–A5 (cũng dùng làm chân số)</text>`;
    // wires: under the pins and labels
    for (const { from, d } of routes(r, L)) {
      const part = from.split('.')[0];
      h += `<path d="${d}" fill="none" stroke="${colorOf(from)}" stroke-width="${selected === from ? 4.5 : 2.5}" stroke-linejoin="round" stroke-linecap="round" data-wire="${esc(from)}" data-part="${esc(part)}"${selected === from ? ' class="on"' : ''}/>`;
    }
    // pins: labels inside the board, on the side away from the incoming wire
    for (const [key, pin] of Object.entries(L.pins)) {
      const info = byName[pin.name];
      const ok = info && sel && (sel.q.need === 'pwm' ? info.pwm : sel.q.need === 'analog' ? info.analog : info.digital) && !info.serial;
      const fill = !info ? '#5d6b73' : usedBy[pin.name] ? colorOf(usedBy[pin.name]) : '#f4f4f4';
      const ring = ok ? '#7CFC00' : '#0b3d4f';
      // power pin names are long (IOREF, RESET): every other one sits one line further in, so they never overlap
      const stagger = !info && Number(key.slice(1)) % 2 ? 9 : 0;
      const ty = pin.row === 'top' ? pin.y + 21 + stagger : pin.y - 12 - stagger;
      const from = usedBy[pin.name];
      h += `<g class="${info ? 'pin' : 'pin power'}" data-pin="${esc(pin.name)}" data-k="${key}"${from ? ` data-from="${esc(from)}"` : ''} tabindex="${info ? 0 : -1}" role="${info ? 'button' : 'img'}" aria-label="Chân ${esc(pin.name)}${info?.pwm ? ' (PWM)' : ''}${from ? ', đã nối ' + esc(portName(from)) : ''}">
        <circle cx="${pin.x}" cy="${pin.y}" r="7" fill="${fill}" stroke="${ring}" stroke-width="${ok ? 3 : 1.5}"/>
        <text class="${info ? 'w-pinlabel' : 'w-pinlabel power'}" x="${pin.x}" y="${ty}" text-anchor="middle" font-size="${info ? 10.5 : 8}">${esc(pin.name.replace(/^D/, ''))}${info?.pwm ? '~' : ''}</text></g>`;
    }
    // parts
    for (const { p, y, h: ph, ps, title } of L.parts) {
      const extra = (title.length - 1) * 14;
      h += `<g data-partbox="${esc(p.id)}"><rect x="10" y="${y}" width="226" height="${ph}" rx="8" fill="#fff" stroke="#c9ced4"/>`;
      h += `<rect x="10" y="${y + 6}" width="5" height="${ph - 12}" rx="2" fill="${partColor(p)}"/>`;
      title.forEach((line, i) => { h += `<text x="22" y="${y + 18 + i * 14}" font-size="12" font-weight="600" fill="#1d232a">${esc(line)}</text>`; });
      if (!ps.length) h += `<text x="22" y="${y + 40 + extra}" font-size="11" fill="#5b6570">không nối vào bo này</text>`;
      h += '</g>';
      ps.forEach((q) => {
        const key = `${p.id}.${q.port}`, pt = L.ports[key], wired = pinOf(r, p.id, q.port);
        h += `<g class="port" data-port="${esc(key)}" tabindex="0" role="button" aria-label="Cổng ${esc(portName(key))}${wired ? ' nối ' + wired : ' chưa nối'}">
          <text x="24" y="${pt.y + 4}" font-size="11" fill="#333">${esc(q.label)}${q.need === 'pwm' ? ' · cần PWM' : q.need === 'analog' ? ' · cần analog' : ''}</text>
          <text x="${pt.x - 14}" y="${pt.y + 4}" text-anchor="end" font-size="11" font-weight="600" fill="${wired ? '#1b7f3b' : '#b3261e'}">${wired || '—'}</text>
          <circle cx="${pt.x}" cy="${pt.y}" r="7" fill="${wired ? colorOf(key) : '#fff'}" stroke="${selected === key ? '#7CFC00' : '#555'}" stroke-width="${selected === key ? 4 : 1.5}"/></g>`;
      });
    }
    svg.innerHTML = h;
  }

  /** Hover or focus a part, a port or a pin: its wires stand out, the others fade. */
  function highlight(target) {
    const svg = $('svg.wiring');
    const box = target?.closest?.('[data-partbox]'), port = target?.closest?.('[data-port]'), pin = target?.closest?.('[data-from]');
    const wire = target?.closest?.('[data-wire]');
    let match = null;
    if (box) match = el => el.dataset.part === box.dataset.partbox;
    else if (port) match = el => el.dataset.wire === port.dataset.port;
    else if (pin) match = el => el.dataset.wire === pin.dataset.from;
    else if (wire) match = el => el === wire;
    svg.classList.toggle('hl', !!match);
    for (const el of svg.querySelectorAll('[data-wire]')) el.classList.toggle('lit', !!match && match(el));
  }

  function wireTable(r) {
    const prof = profileOf(r), rows = [];
    const usedBy = Object.fromEntries(r.wires.map(w => [w.to, w.from]));
    for (const p of r.parts) for (const q of partPorts(p)) {
      const key = `${p.id}.${q.port}`, to = pinOf(r, p.id, q.port);
      // A pin list per port: works on a phone (the drawing is small there) and with a keyboard.
      const ok = prof.pinList.filter(x => !x.serial && (q.need === 'pwm' ? x.pwm : q.need === 'analog' ? x.analog : x.digital));
      const opts = [`<option value="">— chưa nối —</option>`].concat(ok.map(x =>
        `<option value="${x.name}"${x.name === to ? ' selected' : ''}>${x.name}${usedBy[x.name] && usedBy[x.name] !== key ? ` (đang nối ${esc(portName(usedBy[x.name]))})` : ''}</option>`));
      if (to && !ok.some(x => x.name === to)) opts.push(`<option value="${esc(to)}" selected>${esc(to)} (không hợp)</option>`);
      rows.push(`<tr><td>${esc(PART_NAMES[p.id] || p.id)} · ${esc(q.label)}</td><td><select class="${to ? '' : 'bad'}" data-wireto="${esc(key)}" aria-label="Chân bo cho ${esc(portName(key))}">${opts.join('')}</select></td>
        <td>${to ? `<button type="button" class="mini icon-only" data-unwire="${esc(key)}" aria-label="Gỡ dây ${esc(portName(key))}" title="Gỡ dây ${esc(portName(key))}">${icon('unplug')}</button>` : ''}</td></tr>`);
    }
    $('[data-o="wires"]').innerHTML = rows.join('');
  }

  function connect(port, pinName) {
    const r = clone(state.robot);
    const other = r.wires.find(w => w.to === pinName && w.from !== port);
    r.wires = r.wires.filter(w => w.from !== port && w.to !== pinName);
    r.wires.push({ from: port, to: pinName });
    note = other ? `Chân ${pinName} trước đó nối ${portName(other.from)}: đã gỡ dây cũ, ${portName(other.from)} giờ chưa nối.` : `Đã nối ${portName(port)} → ${pinName}.`;
    set('robot', r);
    pick(null);
  }
  function pick(port) {
    selected = selected === port ? null : port;
    const q = selected && partPorts(state.robot.parts.find(p => selected.startsWith(p.id + '.'))).find(x => selected.endsWith('.' + x.port));
    $('[data-o="ehint"]').textContent = selected
      ? `Đang chọn ${portName(selected)}${q ? ` (cần chân ${q.need === 'pwm' ? 'có PWM' : q.need === 'analog' ? 'analog' : 'số'})` : ''}: bấm một chân có viền xanh lá trên bo. Bấm lại cổng để huỷ.`
      : 'Bấm một cổng linh kiện (chấm bên trái), rồi bấm một chân bo để nối dây. Có thể kéo từ cổng sang chân.';
    drawWiring(state.robot);
  }

  const svg = $('svg.wiring');
  svg.addEventListener('pointerdown', (e) => {
    const port = e.target.closest('[data-port]');
    if (port) { e.preventDefault(); pick(port.dataset.port); svg.dataset.drag = '1'; return; }
    const pin = e.target.closest('.pin:not(.power)');
    if (pin && selected) { connect(selected, pin.dataset.pin); return; }
    if (pin && !selected) { const w = state.robot.wires.find(x => x.to === pin.dataset.pin); if (w) pick(w.from); }
    const wire = e.target.closest('[data-wire]');
    if (wire) pick(wire.dataset.wire);
  });
  svg.addEventListener('pointerup', (e) => {
    if (!svg.dataset.drag) return;
    delete svg.dataset.drag;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const pin = el && el.closest && el.closest('.pin:not(.power)');
    if (pin && selected) connect(selected, pin.dataset.pin);
  });
  svg.addEventListener('pointerover', (e) => highlight(e.target));
  svg.addEventListener('pointerleave', () => highlight(null));
  svg.addEventListener('focusin', (e) => highlight(e.target));
  svg.addEventListener('focusout', () => highlight(null));
  svg.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const port = e.target.closest('[data-port]'), pin = e.target.closest('.pin:not(.power)');
    if (port) { e.preventDefault(); pick(port.dataset.port); } else if (pin && selected) { e.preventDefault(); connect(selected, pin.dataset.pin); }
  });
  $('[data-o="wires"]').addEventListener('change', (e) => {
    const sel = e.target.closest('[data-wireto]'); if (!sel) return;
    const key = sel.dataset.wireto;
    if (sel.value) connect(key, sel.value);
    else { const r = clone(state.robot); r.wires = r.wires.filter(w => w.from !== key); note = `Đã gỡ dây ${portName(key)}.`; set('robot', r); }
  });
  $('[data-o="wires"]').addEventListener('click', (e) => {
    const u = e.target.closest('[data-unwire]'), p = e.target.closest('[data-pick]');
    if (u) { const r = clone(state.robot); r.wires = r.wires.filter(w => w.from !== u.dataset.unwire); note = `Đã gỡ dây ${portName(u.dataset.unwire)}.`; set('robot', r); }
    if (p) pick(p.dataset.pick);
  });
  $('[data-a="autowire"]').onclick = () => { note = 'Đã tự nối các cổng còn trống.'; set('robot', autoWire(state.robot, profileOf(state.robot))); };
  $('[data-a="unwire"]').onclick = () => { const r = clone(state.robot); r.wires = []; note = 'Đã gỡ hết dây.'; selected = null; set('robot', r); };

  // ---------- mechanical inputs ----------
  // While dragging or typing, only the picture and the numbers follow (live, cheap); the document is saved on release.
  const ctl = {};
  for (const [k, , , , , , , put] of fields) {
    ctl[k] = bindRange($(`[data-m="${k}"]`), {
      onInput: v => { const r = derive(x => put(x, v)); drawPreview(r); facts(r); },
      onCommit: v => { note = ''; edit(r => put(r, v)); },
    });
  }
  $('[data-s="motor"]').onchange = (e) => edit(r => { r.wheels.motor = e.target.value; });
  $('[data-s="battery"]').onchange = (e) => edit(r => { r.battery = { type: e.target.value }; });
  $('[data-s="eye"]').onchange = (e) => edit(r => { partOf(r, 'ir-array').model = e.target.value; });
  for (const el of $$('[data-x]')) el.onchange = () => edit(r => {
    const type = el.dataset.x;
    if (!el.checked) { r.parts = r.parts.filter(p => p.type !== type); return; }
    const add = { ultrasonic: { id: 'sonar', type, model: 'hc-sr04', forward_mm: Math.max(10, r.body.length_mm - r.body.axle_from_back_mm), left_mm: 0, angle_deg: 0 },
      'battery-monitor': { id: 'vbat', type, model: 'battery-divider' },
      camera: { id: 'cam', type, model: 'cam-small', forward_mm: 60, left_mm: 0 } }[type];
    r.parts.push(add);
  });
  for (const el of $$('[data-sonar]')) el.onchange = () => edit(r => {
    const sn = SONARS.find(x => x.id === el.dataset.sonar);
    if (!el.checked) { r.parts = r.parts.filter(p => p.id !== sn.id); return; }
    if (!byId(r, sn.id)) r.parts.push({ id: sn.id, type: 'ultrasonic', model: 'hc-sr04', ...sn.make(r) });
  });

  $$('[data-sub]').forEach(b => b.onclick = () => {
    $$('[data-sub]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    $$('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== b.dataset.sub; });
  });
  // Start from a ready-made robot: asks first, because it replaces the robot being built (no undo here yet).
  const presets = menuButton({
    items: [2, 3, 5].map(n => ({ value: n, text: `Xe ${n} mắt` })),
    label: 'Bắt đầu từ mẫu: xe 2, 3 hoặc 5 mắt', faceHtml: `${icon('file-code')}<span>Bắt đầu từ mẫu</span>`,
  });
  $('[data-slot="presets"]').replaceWith(presets.el);
  presets.on(async (n) => {
    const next = presetRobot(Number(n));
    if (JSON.stringify(next) !== JSON.stringify(state.robot)) {
      const yes = await confirmBox({ title: `Thay robot bằng xe ${n} mắt?`, text: 'Robot đang chỉnh (kích thước, linh kiện, dây nối) sẽ được thay bằng xe mẫu. Không hoàn tác được.', ok: 'Thay bằng xe mẫu', cancel: 'Giữ robot đang chỉnh', danger: true });
      if (!yes) return;
    }
    note = `Đã thay bằng xe ${n} mắt.`; set('robot', next);
  });
  $('[data-a="apply"]').onclick = () => {
    try {
      let r = JSON.parse($('.json').value);
      r = upgradeRobot(r);
      if (r.format !== ROBOT_FORMAT) throw new Error('format phải là ' + ROBOT_FORMAT);
      note = 'Đã áp dụng JSON.'; set('robot', r);
    } catch (e) { note = 'JSON lỗi: ' + e.message; render(); }
  };
  $('[data-a="export"]').onclick = () => exportDoc('robot');
  $('[data-a="import"]').onchange = async (e) => { const f = e.target.files[0]; if (f) { const err = await importDoc('robot', f); if (err) { note = err; render(); } } };
  onChange(k => { if (k === 'robot') render(); });
  render();
  return { shown() { render(); }, select(port) { pick(port); }, sub(name) { $(`[data-sub="${name}"]`).click(); } };
}
