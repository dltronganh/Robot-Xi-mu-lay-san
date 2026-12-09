// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Part 2 · Arena: draw the track (solid / dashed / gap), place start, obstacles and lamps, set the environment,
// run the robot and show the score. Reads robot and program documents; writes track and run documents.

import { state, set, clone, onChange, exportDoc, importDoc } from '../../app/state.js';
import { SimClient } from '../../app/sim-client.js';
import { View } from './render.js';
import { LEVELS, MODELS, resolveFidelity } from '../../core/fidelity.js';
import { CATALOG } from '../../devices/catalog.js';
import { rangeField, bindRange, ICONS, menuButton, linePic, rovingToolbar } from '../../app/ui.js';
import { History } from '../../app/history.js';
import { LAMP_KIND_LIST, newLamp } from '../../doc/track.js';
import { lampLevel, LAMP_KINDS, projectOnRoute, buildRoute } from '../../core/track.js';
import { luxText } from './render.js';
import { icon } from '../../ui/icons.js';

const MODEL_LABELS = {
  sensorNoise: 'Nhiễu tín hiệu cảm biến', partSpread: 'Linh kiện lệch nhau (mắt, motor)', ambientLight: 'Ánh sáng môi trường, đèn nhấp nháy',
  sonarCrosstalk: 'Siêu âm nghe nhầm tiếng vọng của nhau (khi có nhiều cái)',
  slip: 'Bánh trượt (ma sát sàn)', battery: 'Pin yếu dần, sụt áp khi tải',
};

// Test tracks for line followers: file name in examples/tracks/, menu text
const GRID_STEPS = [10, 20, 50, 100, 0]; // snap grid choices, mm (0 = off)
const TEST_TRACKS = [['goc-vuong', 'góc vuông'], ['goc-nhon', 'góc nhọn'], ['net-dut', 'nét đứt và khe'], ['san-anh-ve', 'góc gấp, xe đặt lệch 30°']];

const REASONS = {
  finished: 'Chạm đích', 'off-line': 'Rời vạch quá lâu', 'out-of-field': 'Ra khỏi sân', timeout: 'Hết giờ',
  'runtime-error': 'Lỗi khi chạy code', 'compile-error': 'Lỗi dịch code', running: 'Đang chạy',
};

export function mountArena(root) {
  root.innerHTML = `
  <div class="split arena-split">
    <div class="stage">
      <div class="toolbar main-tools" role="toolbar" aria-label="Công cụ làm sân">
        <div class="seg tools" role="group" aria-label="Công cụ">
          <button type="button" data-tool="draw" class="tool">${icon('pencil')}<span class="long">Vẽ đường</span><span class="short">Vẽ</span></button>
          <button type="button" data-tool="start" class="tool">${icon('car')}<span class="long">Xe xuất phát</span><span class="short">Xe</span></button>
          <button type="button" data-tool="finish" class="tool">${icon('flag')}<span>Đích</span></button>
          <button type="button" data-tool="obstacle" class="tool">${icon('box')}<span>Vật cản</span></button>
          <button type="button" data-tool="lamp" class="tool">${icon('lightbulb')}<span>Đèn</span></button>
        </div>
        <span class="tb-push"></span>
        <span class="tgroup tb-actions">
          <button type="button" data-act="undo" aria-label="Hoàn tác" title="Hoàn tác (Ctrl+Z)">${icon('undo-2')}<span class="long">Hoàn tác</span></button>
          <button type="button" data-act="redo" aria-label="Làm lại" title="Làm lại (Ctrl+Y)">${icon('redo-2')}<span class="long">Làm lại</span></button>
          <span data-slot="fieldmenu"></span>
        </span>
      </div>
      <input type="file" accept=".json" data-io="import" hidden>
      <div class="opts-wrap">
      <div class="toolbar small opts" data-ctx="draw">
        <span class="lbl" id="ar-style-l">Kiểu vạch</span><span data-slot="style"></span>
        <label>Màu vạch <select data-k="ink" title="Mực đen: mắt hồng ngoại thấy 5 % ánh sáng dội lại. Bút dạ: 76 %, gần như giấy trắng."><option value="black">Mực đen (mắt thấy rõ)</option><option value="stabilo">Bút dạ (mắt hồng ngoại gần như không thấy)</option></select></label>
        <label>Bề rộng <input data-k="width" type="number" min="10" max="40" step="1" value="20"> mm</label>
        <span class="opts-end">
          <button type="button" class="mini" data-act="poplast">${icon('undo-2')}Xoá nét vừa vẽ</button>
          <button type="button" class="mini" data-act="clear">${icon('trash-2')}Xoá hết đường</button>
        </span>
      </div>
      <div class="toolbar small opts" data-ctx="start" hidden>
        <label>Vị trí x <input data-k="sx" type="number" step="1"></label>
        <label>y <input data-k="sy" type="number" step="1"> mm</label>
        <label>Hướng <input data-k="sth" type="number" step="1" min="-180" max="360"> °</label>
        <button type="button" class="mini" data-rot="-15">${icon('rotate-ccw')}Xoay trái 15°</button>
        <button type="button" class="mini" data-rot="15">${icon('rotate-ccw', { flip: true })}Xoay phải 15°</button>
      </div>
      <div class="toolbar small opts" data-ctx="finish" hidden>
        <span data-o="finfo" aria-live="polite"></span>
        <label>Bề ngang vạch <input data-k="flen" type="number" min="60" max="1000" step="10"> mm</label>
        <button type="button" class="mini" data-frot="-15">${icon('rotate-ccw')}Xoay trái 15°</button>
        <button type="button" class="mini" data-frot="15">${icon('rotate-ccw', { flip: true })}Xoay phải 15°</button>
        <button type="button" class="mini danger" data-act="delfinish">${icon('trash-2')}Xoá đích</button>
      </div>
      <div class="toolbar small opts" data-ctx="item" hidden>
        <span data-o="selinfo" aria-live="polite"></span>
        <button type="button" class="mini danger" data-act="delsel" hidden>${icon('trash-2')}<span data-o="delname">Xoá vật cản này</span></button>
        <span class="tgroup lamp-opts" data-o="lampopts" hidden>
          <label>Loại đèn <select data-k="lkind">${LAMP_KIND_LIST.map(k => `<option value="${k.kind}">${k.label}</option>`).join('')}</select></label>
          <label title="Độ rọi trên sàn, đo bằng máy đo lux. Phòng học khoảng 300–500 lux; dưới đèn bàn 1.000–2.000 lux; nắng chiếu qua cửa sổ hàng chục nghìn lux.">Độ sáng trên sàn <input data-k="llux" type="number" min="0" max="120000" step="50"> lux</label>
          <span data-o="lampir"></span>
        </span>
        <button type="button" class="mini" data-act="additem">${icon('plus')}<span data-o="addname">Thêm vật cản giữa sân</span></button>
        <label class="opts-end"><span data-o="listname">Danh sách vật cản</span> <select data-k="pick"></select></label>
      </div>
      </div>
      <p class="hint field-hint" data-o="hint"></p>
      <p class="sr" data-o="measure" aria-live="off"></p>
      <div class="field-wrap">
        <canvas class="field" tabindex="0" aria-label="Sân mô phỏng nhìn từ trên xuống. Khi đang chọn đèn, vật cản hoặc xe: phím mũi tên để dời, Delete để xoá, Q và E để xoay xe. Ctrl+Z hoàn tác."></canvas>
        <div class="zoom-ctl" role="group" aria-label="Phóng to, thu nhỏ sân">
          <button type="button" class="mini" data-zoom="out" aria-label="Thu nhỏ" title="Thu nhỏ (Ctrl + lăn chuột, phím -)">${icon('zoom-out')}</button>
          <span class="zoom-pct" data-o="zoom" aria-live="polite">100 %</span>
          <button type="button" class="mini" data-zoom="in" aria-label="Phóng to" title="Phóng to (Ctrl + lăn chuột, phím +)">${icon('zoom-in')}</button>
          <button type="button" class="mini" data-zoom="fit" aria-label="Vừa màn hình: thấy cả sân" title="Thấy cả sân (phím 0)">${icon('scan')}<span class="long">Vừa màn hình</span><span class="short" aria-hidden="true">Vừa</span></button>
        </div>
        <div class="toast" role="status" aria-live="polite" hidden><span data-o="toast"></span><button type="button" class="mini" data-act="toast-undo">${icon('undo-2')}Hoàn tác</button><span class="toast-key" aria-hidden="true">Ctrl+Z</span></div>
      </div>
    </div>
    <aside class="panel">
      <div class="panel-fixed">
      <section>
        <h2>Chạy</h2>
        <div class="row run-buttons">
          <button data-run="toggle" class="primary"></button>
          <button data-run="stop" title="Dừng hẳn, đưa xe về vạch xuất phát (giữ kết quả lần vừa chạy)">${ICONS.stop}<span>Dừng</span></button>
          <button data-run="step" title="Chạy thêm 10 ms rồi tạm dừng">${ICONS.step}<span>+10 ms</span></button>
        </div>
        <p class="warn-note" data-o="nofinish" role="status" hidden>${icon('flag')}<span>Sân chưa có đích: xe vẫn chạy để thử code, nhưng không tính hoàn thành. Đặt đích bằng công cụ <b>Đích</b>.</span></p>
        <div class="row">
          <label>Tốc độ <select data-k="speed"><option value="1">×1</option><option value="4">×4</option><option value="max">nhanh nhất</option></select></label>
          <label>Số ngẫu nhiên (seed) <input data-k="seed" type="number" step="1" title="Cùng số = chạy lại y hệt (cùng nhiễu, cùng kết quả)"></label>
        </div>
      </section>
      <section class="result" aria-live="polite">
        <h2>Kết quả</h2>
        <div class="kpis two">
          <div><span class="k">Hoàn thành</span><span class="v" data-o="done">–</span></div>
          <div><span class="k">Thời gian</span><span class="v" data-o="time">–</span></div>
        </div>
        <p class="note" data-o="reason"></p>
        <details class="tech" data-o="techbox" hidden><summary>Chi tiết kỹ thuật</summary><p class="small" data-o="tech"></p></details>
      </section>
      </div>
      <div class="panel-scroll" role="region" tabindex="0" aria-label="Cài đặt mô phỏng, cảm biến, Serial Monitor">
      <section>
        <h2>Mô phỏng</h2>
        <div class="row">
          <label>Mức mô phỏng <select data-k="level">${LEVELS.map(l => `<option value="${l.level}">${l.label}</option>`).join('')}</select></label>
        </div>
        <p class="small" data-o="levelnote"></p>
        <details class="models"><summary>Chỉnh từng yếu tố thật</summary>
          ${MODELS.map(m => `<label class="check"><input type="checkbox" data-model="${m}"> ${MODEL_LABELS[m]}</label>`).join('')}
          ${rangeField({ id: 'arena-bstart', label: 'Pin lúc bắt đầu', unit: '%', min: 5, max: 100, step: 5, attrs: 'data-k="bstart"' })}
          <label class="field">Pin hết nhanh hơn <select data-k="bdrain" title="Để xem pin yếu mà không phải chờ lâu; ngoài đời pin không hết nhanh như vậy"><option value="1">×1 (thật)</option><option value="10">×10</option><option value="100">×100</option><option value="1000">×1000</option></select></label>
          <label class="field">Mặt sàn <select data-k="surface">${Object.entries(CATALOG).filter(([, v]) => v.kind === 'surface').map(([k, v]) => `<option value="${k.slice(8)}">${v.label}</option>`).join('')}</select></label>
        </details>
        <div class="row">
          <label>Nhiệt độ <input data-k="temp" type="number" min="0" max="50" step="1"> °C</label>
        </div>
        ${rangeField({ id: 'arena-amb', label: 'Ánh sáng phòng (0 = tối, 0,4 = nắng chiếu vào)', unit: '', min: 0, max: 0.4, step: 0.01, attrs: 'data-k="amb"' })}
      </section>
      <section>
        <h2>Cảm biến</h2>
        <div class="eyes" data-o="eyes"></div>
        <p class="small">Siêu âm: <span data-o="sonar">–</span> · Động cơ trái / phải: <span data-o="duty">–</span></p>
        <p class="small">Pin: <span data-o="battery">–</span> · <span data-o="slip"></span></p>
        <p class="small" data-o="camrow" hidden>Camera (bản thử): <canvas class="cam" width="32" height="24" aria-label="Ảnh camera nhỏ"></canvas></p>
      </section>
      <section>
        <h2>Serial Monitor</h2>
        <pre class="serial" data-o="serial"></pre>
      </section>
      </div>
    </aside>
  </div>`;

  const $ = s => root.querySelector(s);
  const canvas = $('canvas.field');
  const view = new View(canvas);
  let tool = 'draw';
  let toolbar = null; // roving-focus helper of the main toolbar (set once the toolbar is built)
  let frame = null, running = false, loaded = false, done = false, serial = '';
  let sel = null;    // selected lamp or obstacle: { kind: 'lamp' | 'obstacle', i }
  let hover = null;  // lamp under the pointer (its label shows)
  const out = k => $(`[data-o="${k}"]`);

  // ---------- simulation client ----------
  const sim = new SimClient({
    ready: (p) => { loaded = true; frame = p.frame; draw(); syncRun(); },
    frame: (p) => { frame = p.frame; addSerial(p.serial); draw(); showLive(); syncRun(); },
    state: (p) => { running = p.running; syncRun(); },
    finished: (p) => { running = false; done = true; frame = p.frame; addSerial(p.serial); draw(); showResult(p.result); syncRun(); },
    error: (p) => {
      running = false; loaded = false; syncRun();
      out('reason').textContent = p.kind === 'compile' ? `Lỗi dịch ở dòng ${p.line}: ${p.message} (sửa ở tab Code)` : `Lỗi: ${p.message}`;
    },
  });
  function addSerial(s) {
    if (!s) return;
    serial = (serial + s).slice(-4000);
    out('serial').textContent = serial;
    out('serial').scrollTop = 1e9;
  }
  /** Loads a fresh session (robot back on the start). keep = leave the last result and serial on screen. */
  function loadSession(keep = false) {
    if (!keep) {
      serial = ''; out('serial').textContent = '';
      ['done', 'time'].forEach(k => (out(k).textContent = '–')); out('reason').textContent = ''; out('techbox').hidden = true;
      out('done').className = 'v';
    }
    frame = null; done = false;
    sim.load({ track: state.track, robot: state.robot, program: state.program, run: state.run });
  }
  function showLive() {
    if (!frame) return;
    out('time').textContent = frame.t.toFixed(2) + ' s';
    out('eyes').innerHTML = frame.eyes.map((e, i) =>
      `<div class="eye" title="mắt ${i}"><div class="bar" style="height:${Math.min(100, e.signal * 100).toFixed(0)}%"></div><span>${e.value > 0.5 && e.value <= 1 ? 1 : e.value <= 0.5 ? 0 : e.value.toFixed(1) + 'V'}</span></div>`).join('');
    // one reading per ultrasonic sensor; "nghe nhầm" when it took another sensor's echo (crosstalk)
    const sonarParts = state.robot.parts.filter(c => c.type === 'ultrasonic');
    const SIDE = { sonar: 'trước', sonarL: 'trái', sonarR: 'phải' };
    out('sonar').textContent = frame.sonars.length ? frame.sonars.map((d, i) => {
      const id = sonarParts[i]?.id;
      const v = d == null ? 'không thấy vật' : (d / 10).toFixed(1) + ' cm' + (frame.sonarCross?.[i] ? ' (nghe nhầm)' : '');
      return frame.sonars.length > 1 ? `${SIDE[id] || id} ${v}` : v;
    }).join(' · ') : 'không gắn';
    out('duty').textContent = frame.duty.map(d => (d * 100).toFixed(0) + '%').join(' / ');
    const b = frame.battery;
    out('battery').textContent = b ? `${b.volts.toFixed(2)} V${b.on ? ` · còn ${b.pct.toFixed(b.pct > 99.9 ? 2 : 1)} % · ${(b.amps * 1000).toFixed(0)} mA` : ' (cố định: mô hình pin đang tắt)'}` : '–';
    out('slip').textContent = frame.slipping ? 'BÁNH ĐANG TRƯỢT' : '';
    const cam = frame.camera;
    out('camrow').hidden = !cam;
    if (cam) {
      const cc = $('canvas.cam').getContext('2d');
      const img = cc.createImageData(cam.w, cam.h);
      cam.data.forEach((v, i) => { img.data.set([v, v, v, 255], i * 4); });
      cc.putImageData(img, 0, 0);
    }
  }
  function showResult(r) {
    showLive();
    // only completed / not completed (the % of the route is not shown); no finish line: a trial run, neither
    out('done').textContent = !r.hasFinish ? 'Chạy thử' : r.completed ? 'Có' : 'Không';
    out('done').className = 'v ' + (!r.hasFinish ? '' : r.completed ? 'good' : 'bad');
    out('time').textContent = r.time_s != null ? r.time_s.toFixed(3) + ' s' : `– (chạy ${r.metrics.simTime_s.toFixed(1)} s)`;
    out('reason').textContent = (r.hasFinish ? '' : 'Sân chưa có đích, không tính hoàn thành. Dừng vì: ') + `${REASONS[r.reason] || r.reason}${r.error ? `: ${r.error.message} (dòng ${r.error.line})` : ''}. `
      + (r.models.battery ? `Pin ${r.battery.start_pct} % → ${r.battery.end_pct.toFixed(2)} % (${r.battery.end_volts} V) · ` : '')
      + `Lệch vạch trung bình ${r.metrics.meanOffset_mm} mm · mất vạch ${r.metrics.lineLost} lần`
      + (r.warnings.length ? ` · Cảnh báo: ${r.warnings.join('; ')}` : '');
    out('techbox').hidden = false;
    out('tech').textContent = `Mức mô phỏng ${r.level} · seed ${r.seed} · dấu vết ${r.traceHash}`;
  }

  // ---------- drawing ----------
  function draw() {
    view.drawTrack(state.track, { selected: sel, hover, finishOn: tool === 'finish' });
    // Before a run (or while placing it) the real-size robot stands on the start pose; during a run, the live pose.
    const placing = tool === 'start' && !running && !(frame && frame.t > 0);
    if (frame && !placing) view.drawRobot(state.robot, frame);
    else view.drawRobotAt(state.robot, startPose(), { handle: placing });
    if (drag?.kind === 'stroke' && drag.ptr) drawMeasure(drag);
  }
  const startPose = () => { const s = state.track.start || { x: 0, y: 0 }; return { x: s.x, y: s.y, theta: (s.theta || 0) * Math.PI / 180 }; };
  // ---------- size and zoom: the whole field always fits the window, true to scale ----------
  // On a wide screen the field is as tall as the window allows (no page scroll to see its lower half) and the side
  // panel scrolls on its own beside it; on a narrow screen (one column) the field fits the width and never takes
  // more than most of the window's height. Zoom and pan only change the view, never the documents.
  const split = root.querySelector('.arena-split');
  const wide = matchMedia('(min-width: 901px)');
  const BOTTOM_GAP = 16; // px kept free under the field and the panel
  function refit() {
    if (root.hidden || !canvas.clientWidth) return;
    let maxH;
    if (wide.matches) {
      const top = canvas.getBoundingClientRect().top + scrollY;
      const stagePad = 11; // stage padding + border under the canvas
      maxH = Math.max(240, innerHeight - top - stagePad - BOTTOM_GAP);
      split.style.setProperty('--arena-h', Math.max(320, innerHeight - (split.getBoundingClientRect().top + scrollY) - BOTTOM_GAP) + 'px');
    } else {
      maxH = Math.round(innerHeight * 0.75);
      split.style.removeProperty('--arena-h');
    }
    view.fit(state.track, maxH); syncZoom(); draw();
  }
  // also when the rows above the field change height (an options row with more fields, a two-line hint)
  const sizeWatch = new ResizeObserver(refit);
  // (every block above the field: the toolbar grows when the web font arrives, an options row when a lamp is picked)
  sizeWatch.observe($('.field-wrap'));
  for (const el of $('.field-wrap').parentElement.children) if (el !== $('.field-wrap')) sizeWatch.observe(el);
  document.fonts?.ready.then(refit);
  addEventListener('resize', refit);
  wide.addEventListener('change', refit);

  function syncZoom() {
    out('zoom').textContent = Math.round(view.zoom * 100) + ' %';
    $('[data-zoom="out"]').disabled = view.zoom <= 1.001;
    $('[data-zoom="in"]').disabled = view.zoom >= View.ZOOM_MAX - 0.001;
    $('[data-zoom="fit"]').disabled = view.zoom <= 1.001 && !view.panX && !view.panY;
    canvas.classList.toggle('zoomed', view.zoom > 1.001);
  }
  function zoomBy(f, cx, cy) { view.zoomAt(f, cx, cy); syncZoom(); draw(); }
  $('[data-zoom="in"]').onclick = () => zoomBy(1.25);
  $('[data-zoom="out"]').onclick = () => zoomBy(1 / 1.25);
  $('[data-zoom="fit"]').onclick = () => { view.fitAll(); syncZoom(); draw(); };
  // Ctrl + wheel (and the trackpad pinch, which browsers send as Ctrl + wheel) zooms at the pointer; a plain wheel
  // over a zoomed field pans it; a plain wheel over the whole field scrolls the page as usual.
  canvas.addEventListener('wheel', (e) => {
    const r = canvas.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoomBy(Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.002), e.clientX - r.left, e.clientY - r.top);
    } else if (view.zoom > 1.001) {
      e.preventDefault();
      view.panBy(-(e.shiftKey ? e.deltaY : e.deltaX), e.shiftKey ? 0 : -e.deltaY); draw();
    }
  }, { passive: false });
  // Pan: middle button drag, or hold Space and drag with the left button (works while drawing and while running).
  let spaceDown = false, panning = null;
  addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || root.hidden || view.zoom <= 1.001) return;
    if (e.target !== canvas && e.target !== document.body) return; // Space still presses buttons and types in boxes
    e.preventDefault(); if (!spaceDown) { spaceDown = true; canvas.classList.add('pan-ready'); }
  });
  addEventListener('keyup', (e) => { if (e.code === 'Space') { spaceDown = false; canvas.classList.remove('pan-ready'); } });
  addEventListener('blur', () => { spaceDown = false; canvas.classList.remove('pan-ready'); });
  function panStart(e) {
    if (view.zoom <= 1.001 || !(e.button === 1 || (e.button === 0 && spaceDown))) return false;
    e.preventDefault(); e.stopImmediatePropagation();
    panning = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId); canvas.classList.add('panning');
    return true;
  }
  canvas.addEventListener('pointerdown', panStart, true); // capture phase: runs before the edit tools
  // Touch: one finger edits as before; two fingers move and pinch the view. The second finger cancels whatever the
  // first one had started (a stroke, a drag), so a pinch never leaves a scrap of line behind.
  const touches = new Map();
  let pinch = null;
  const mid = () => { const [a, b] = [...touches.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size !== 2) return;
    e.stopImmediatePropagation();
    if (drag) { drag = null; state.track = JSON.parse(shownSnap); syncSel(); }
    pinch = mid(); canvas.setPointerCapture(e.pointerId); draw();
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pinch || touches.size !== 2) return;
    e.stopImmediatePropagation();
    const m = mid(), r = canvas.getBoundingClientRect();
    view.panBy(m.x - pinch.x, m.y - pinch.y);
    if (pinch.d > 20 && m.d > 20) view.zoomAt(m.d / pinch.d, m.x - r.left, m.y - r.top);
    pinch = m; syncZoom(); draw();
  }, true);
  const touchEnd = (e) => {
    if (!touches.delete(e.pointerId)) return;
    if (pinch) { e.stopImmediatePropagation(); if (touches.size < 2) pinch = touches.size ? { lifted: true } : null; }
    if (!touches.size) pinch = null;
  };
  canvas.addEventListener('pointerup', touchEnd, true);
  canvas.addEventListener('pointercancel', touchEnd, true);
  // the finger left over after a pinch must not start editing
  canvas.addEventListener('pointermove', (e) => { if (pinch?.lifted && touches.has(e.pointerId)) e.stopImmediatePropagation(); }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!panning || e.pointerId !== panning.id) return;
    e.stopImmediatePropagation();
    view.panBy(e.clientX - panning.x, e.clientY - panning.y); panning.x = e.clientX; panning.y = e.clientY; draw();
  }, true);
  const panEnd = (e) => { if (panning && e.pointerId === panning.id) { e.stopImmediatePropagation(); panning = null; canvas.classList.remove('panning'); } };
  canvas.addEventListener('pointerup', panEnd, true);
  canvas.addEventListener('pointercancel', panEnd, true);
  canvas.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); }); // no autoscroll / paste
  canvas.addEventListener('mousedown', (e) => { if (e.button === 1 && view.zoom > 1.001) e.preventDefault(); });
  // Keys on the field: + / - zoom, 0 fits the whole field (arrows stay for moving the selection).
  canvas.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.25); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(1 / 1.25); }
    else if (e.key === '0') { e.preventDefault(); view.fitAll(); syncZoom(); draw(); }
  });

  // ---------- tools ----------
  // Hints sit right above the field (where the eyes are), two ideas at most; the rest is in the title (pointer hover).
  const STYLE_HINT = {
    solid: '',
    dashed: ' Nét đứt: 40 mm vạch, 30 mm trống.',
    none: ' Đoạn bỏ trống không kẻ vạch: xe phải tự đi qua.',
  };
  const HINTS = {
    start: ['Kéo thân xe để dời, kéo chấm tròn ở mũi xe để xoay.', 'Xoay bắt góc mỗi 15°, giữ Shift để xoay tự do. Bấm chỗ khác trên sân để đưa xe tới đó. Bàn phím: mũi tên dời, Q / E xoay.'],
    obstacle: ['Kéo ở chỗ trống để thêm vật cản. Bấm vào vật cản để chọn, kéo để dời.', 'Xoá: bấm × cạnh vật đang chọn hoặc phím Delete.'],
    lamp: ['Bấm chỗ trống để thêm đèn. Bấm vào đèn để chọn, kéo để dời.', 'Xoá: bấm × cạnh đèn đang chọn hoặc phím Delete.'],
    finish: ['Bấm lên đường để đặt đích: vạch tự nằm cắt ngang đường. Kéo để dời.', 'Mỗi sân một đích; xe chạm vạch là về đích. Chưa đặt đích thì về đích khi đi hết đường. Bàn phím: mũi tên dời, Q / E xoay, Delete xoá.'],
  };
  function showHint() {
    const h = out('hint');
    if (tool === 'draw') {
      h.textContent = (state.track.route.strokes.length ? 'Kéo trên sân để vẽ, đường nối tiếp từ điểm cuối (ô đỏ).'
        : 'Sân chưa có đường. Kéo trên sân để vẽ.') + STYLE_HINT[lineStyle];
      h.title = 'Mỗi lần kéo là một nét; Hoàn tác (Ctrl+Z) bỏ thao tác vừa làm.';
    } else { h.textContent = HINTS[tool][0]; h.title = HINTS[tool][1]; }
  }
  function setTool(name) {
    tool = name; sel = null;
    root.querySelectorAll('[data-tool]').forEach(x => { x.classList.toggle('on', x.dataset.tool === name); x.setAttribute('aria-pressed', x.dataset.tool === name); });
    $('[data-ctx="draw"]').hidden = name !== 'draw';
    $('[data-ctx="start"]').hidden = name !== 'start';
    $('[data-ctx="item"]').hidden = !['lamp', 'obstacle'].includes(name);
    $('[data-ctx="finish"]').hidden = name !== 'finish';
    out('lampopts').hidden = name !== 'lamp';
    if (name === 'lamp' || name === 'obstacle') {
      const what = name === 'lamp' ? 'đèn' : 'vật cản';
      out('addname').textContent = `Thêm ${what} giữa sân`;
      out('listname').textContent = `Danh sách ${what}`;
    }
    canvas.style.cursor = ['lamp', 'obstacle', 'start', 'finish'].includes(name) ? 'pointer' : 'crosshair';
    showHint();
    syncSel(); draw();
  }
  root.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));

  // Line style: one picker that shows the line itself (like an office program's line-style menu).
  let lineStyle = 'solid';
  const STYLES = [{ value: 'solid', text: 'Liền' }, { value: 'dashed', text: 'Đứt' }, { value: 'none', text: 'Bỏ trống' }]
    .map(s => ({ ...s, pic: linePic(s.value) }));
  const styleMenu = menuButton({ items: STYLES, radio: true, value: lineStyle, label: 'Kiểu vạch', cls: 'style-btn', face: it => `${it.pic}<span class="face-text">${it.text}</span>` });
  $('[data-slot="style"]').replaceWith(styleMenu.el);
  styleMenu.button.setAttribute('aria-describedby', 'ar-style-l');
  styleMenu.on(v => { lineStyle = v; showHint(); });

  // "Sân" menu: big steps that change the whole field, kept apart from the tools (NN/g Modes).
  const fieldMenu = menuButton({
    items: [{ value: 'reset', text: 'Về sân mẫu', icon: 'refresh-ccw' },
      ...TEST_TRACKS.map(([k, text]) => ({ value: 'test:' + k, text: 'Sân thử: ' + text, icon: 'map' })),
      { value: 'export', text: 'Lưu sân vào máy', icon: 'download' }, { value: 'import', text: 'Mở sân từ máy…', icon: 'folder-open' },
      ...GRID_STEPS.map(g => ({ value: 'grid:' + g, text: g ? `Bắt điểm vào lưới ${g} mm` : 'Không bắt điểm vào lưới' }))],
    label: 'Sân: về sân mẫu, sân thử, lưu, mở', faceHtml: `${icon('map')}<span class="long">Sân</span>`,
  });
  $('[data-slot="fieldmenu"]').replaceWith(fieldMenu.el);
  // the snap grid choices are one radio group inside the action menu (APG: menuitemradio + aria-checked)
  function syncGridMenu() {
    GRID_STEPS.forEach((g, k) => {
      const li = fieldMenu.item('grid:' + g);
      li.setAttribute('role', 'menuitemradio'); li.setAttribute('aria-checked', String(g === gridStep));
      li.classList.toggle('menu-sep', k === 0);
    });
  }
  fieldMenu.button.title = 'Sân: về sân mẫu, sân thử, lưu, mở';
  const val = k => $(`[data-k="${k}"]`);
  function syncInputs() {
    val('seed').value = state.run.seed;
    val('temp').value = state.run.environment?.temperature ?? 30;
    amb.set(state.track.ambient?.dc ?? 0);
    const f = resolveFidelity(state.run.simulation);
    val('level').value = f.level;
    for (const m of MODELS) $(`[data-model="${m}"]`).checked = f.models[m];
    bstart.set(f.batteryStartPct);
    val('bdrain').value = String(f.batteryDrainX);
    val('surface').value = state.track.floor?.surface || 'paper';
    const custom = MODELS.some(m => f.models[m] !== LEVELS[f.level].models[m]);
    out('levelnote').textContent = [
      'Mức 0: robot lý tưởng, không nhiễu: code "cứng" chạy được ở đây chưa chắc chạy ngoài đời.',
      'Mức 1: cảm biến có nhiễu, mỗi mắt và mỗi motor lệch nhau một chút, ánh sáng phòng ảnh hưởng mắt hồng ngoại, nhiều siêu âm bắn gần nhau thì nghe nhầm nhau.',
      'Mức 2: thêm bánh trượt khi tăng tốc gấp hoặc cua gắt, và pin yếu dần làm motor chậm lại (đọc điện áp pin qua chân analog để bù).',
    ][f.level] + (custom ? ' (đã chỉnh riêng từng mô hình)' : '');
  }
  function setSim(patch) {
    const r = clone(state.run);
    r.simulation = { ...(r.simulation || {}), ...patch };
    for (const k of Object.keys(r.simulation)) if (r.simulation[k] === undefined) delete r.simulation[k];
    set('run', r);
  }

  // ---------- direct manipulation on the field (lamps, obstacles, start pose) ----------
  const listOf = (t, kind) => (kind === 'lamp' ? (t.lights ||= []) : (t.obstacles ||= []));
  const LAMP_GRAB_PX = 16, X_PX = 14;
  const pxDist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  function inPoly(x, y, pts) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  /** Lamp or obstacle under a point: a lamp by its centre (or anywhere in its zone if nothing closer), an obstacle by its shape. */
  function hitItem(t, kind, x, y, px, py) {
    if (kind === 'lamp') {
      let best = -1, bd = Infinity;
      (t.lights || []).forEach((L, i) => {
        const [cx, cy] = view.px(L.x, L.y), d = pxDist(px, py, cx, cy);
        const inside = d <= Math.max(LAMP_GRAB_PX, L.r * view.scale);
        if (inside && d < bd) { bd = d; best = i; }
      });
      return best;
    }
    const obs = t.obstacles || [];
    for (let i = obs.length - 1; i >= 0; i--) if (inPoly(x, y, obs[i].points)) return i;
    return -1;
  }
  function hitDelete(px, py) {
    if (!sel) return false;
    const item = listOf(state.track, sel.kind)[sel.i];
    if (!item) return false;
    const [hx, hy] = view.deleteHandle(sel.kind, item);
    return pxDist(px, py, hx, hy) <= X_PX;
  }
  /** A thing of another kind under the pointer (the car body, a lamp centre, a box): clicking it switches to its tool. */
  function otherHit(t, x, y, px, py) {
    if (tool !== 'lamp') {
      const i = (t.lights || []).findIndex(L => { const [cx, cy] = view.px(L.x, L.y); return pxDist(px, py, cx, cy) <= LAMP_GRAB_PX; });
      if (i >= 0) return { kind: 'lamp', i };
    }
    if (tool !== 'obstacle') { const i = hitItem(t, 'obstacle', x, y); if (i >= 0) return { kind: 'obstacle', i }; }
    if (tool !== 'start' && t.start && view.robotHit(state.robot, startPose(), x, y)) return { kind: 'start' };
    if (tool !== 'finish' && t.finish && view.finishHit(t.finish, x, y)) return { kind: 'finish' };
    return null;
  }
  function deleteSel() {
    if (!sel) return;
    const t = clone(state.track);
    listOf(t, sel.kind).splice(sel.i, 1);
    const what = sel.kind === 'lamp' ? 'đèn' : 'vật cản';
    sel = null; commit(t);
    toast(`Đã xoá ${what}.`);
  }
  function syncSel() {
    const item = sel && listOf(state.track, sel.kind)[sel.i];
    if (sel && !item) sel = null;
    const name = sel ? (sel.kind === 'lamp' ? `đèn ${item.id || sel.i + 1}` : `vật cản ${item.id || sel.i + 1}`) : '';
    out('selinfo').textContent = sel ? `Đang chọn: ${name}` : '';
    $('[data-act="delsel"]').hidden = !sel;
    if (sel) out('delname').textContent = sel.kind === 'lamp' ? 'Xoá đèn này' : 'Xoá vật cản này';
    if (tool === 'lamp' || tool === 'obstacle') {
      const items = tool === 'lamp' ? (state.track.lights || []) : (state.track.obstacles || []);
      val('pick').innerHTML = `<option value="">(chưa chọn)</option>` + items.map((it, i) =>
        `<option value="${i}"${sel && sel.i === i ? ' selected' : ''}>${tool === 'lamp' ? 'đèn' : 'vật cản'} ${it.id || i + 1}</option>`).join('');
    }
    syncLamp(sel && sel.kind === 'lamp' ? item : null);
    syncFinish();
    const s = state.track.start || { x: 0, y: 0, theta: 0 };
    val('sx').value = s.x; val('sy').value = s.y; val('sth').value = s.theta || 0;
  }
  const clampX = v => Math.max(0, Math.min(state.track.size.w, Math.round(v)));
  const clampY = v => Math.max(0, Math.min(state.track.size.h, Math.round(v)));
  /** Angles are stored as whole degrees in (-180, 180]. */
  const normDeg = d => { d = Math.round(d) % 360; if (d > 180) d -= 360; if (d <= -180) d += 360; return d; };
  function setStart(patch) {
    const t = clone(state.track);
    t.start = { ...t.start, ...patch };
    t.start.x = clampX(t.start.x); t.start.y = clampY(t.start.y); t.start.theta = normDeg(t.start.theta || 0);
    commit(t);
  }

  // ---------- lamp kind and light, finish line ----------
  let lampKind = 'incandescent'; // kind given to the next new lamp: the last kind picked
  function syncLamp(L) {
    const k = L ? L.kind : lampKind;
    val('lkind').value = k || 'incandescent';
    val('llux').value = L ? (L.lux ?? '') : (LAMP_KIND_LIST.find(e => e.kind === k)?.lux ?? '');
    val('llux').disabled = !L; val('lkind').title = L ? '' : 'Loại đèn cho đèn thêm tiếp theo';
    const ir = L ? lampLevel(L) : 0;
    out('lampir').textContent = !L ? 'Chọn một đèn để chỉnh.'
      : L.kind === 'led' ? 'Đèn LED gần như không có hồng ngoại: mắt dò không bị ảnh hưởng.'
      : `Mắt dò nhận thêm hồng ngoại ${ir.toLocaleString('vi-VN', { maximumFractionDigits: 3 })} (giả định, xem hướng dẫn).`;
  }
  function editLamp(patch) {
    if (!sel || sel.kind !== 'lamp') return;
    const t = clone(state.track), L = t.lights[sel.i];
    Object.assign(L, patch);
    commit(t);
  }
  val('lkind').onchange = () => {
    lampKind = val('lkind').value;
    if (!sel || sel.kind !== 'lamp') { syncLamp(null); return; }
    // a new kind brings that kind's typical light and flicker; the student then sets the lux they measured
    const k = LAMP_KIND_LIST.find(e => e.kind === lampKind);
    editLamp({ kind: lampKind, lux: k.lux, flicker: LAMP_KINDS[lampKind].flicker });
  };
  val('llux').onchange = () => {
    const v = Math.max(0, Math.min(120000, Math.round(Number(val('llux').value) || 0)));
    editLamp({ lux: v });
  };
  /**
   * Finish at (x, y): on the route when the point is near it (the line lies across the way, its centre on the route),
   * otherwise where clicked, keeping its turn. Shift keeps the point exactly where the pointer is.
   */
  function placeFinish(t, x, y, free = false) {
    const old = t.finish || { length: 240, depth: 40, theta: 0 };
    const f = { ...old, x: clampX(free ? x : snapE(x)), y: clampY(free ? y : snapE(y)) };
    if (!free && t.route.strokes.length) {
      const r = buildRoute(t);
      if (r.pts.length > 1) {
        const p = projectOnRoute(r, x, y, 0, Infinity);
        if (p.dist <= 60) {
          let i = 0; while (i < r.pts.length - 2 && r.s[i + 1] < p.s) i++;
          const a = r.pts[i], b = r.pts[i + 1], L = r.s[i + 1] - r.s[i], k = L ? (p.s - r.s[i]) / L : 0;
          f.x = Math.round(a[0] + (b[0] - a[0]) * k); f.y = Math.round(a[1] + (b[1] - a[1]) * k);
          f.theta = normDeg(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI);
        }
      }
    }
    return f;
  }
  function setFinish(patch) { const t = clone(state.track); if (!t.finish) return; Object.assign(t.finish, patch); commit(t); }
  function removeFinish() {
    if (!state.track.finish) return;
    const t = clone(state.track); delete t.finish; commit(t);
    toast('Đã xoá đích: xe về đích khi đi hết đường.');
  }
  function syncFinish() {
    const f = state.track.finish;
    out('nofinish').hidden = !!f; // a track without a finish line still runs, as a trial
    out('finfo').textContent = f ? `Đích ở x ${f.x}, y ${f.y} mm, hướng ${f.theta || 0}°.` : 'Chưa có đích: xe về đích khi đi hết đường. Bấm lên đường để đặt.';
    val('flen').value = f ? (f.length || 240) : '';
    val('flen').disabled = !f;
    root.querySelectorAll('[data-frot], [data-act="delfinish"]').forEach(b => { b.disabled = !f; });
  }
  val('flen').onchange = () => setFinish({ length: Math.max(60, Math.min(1000, Math.round(Number(val('flen').value) || 240))) });
  root.querySelectorAll('[data-frot]').forEach(b => b.onclick = () => setFinish({ theta: normDeg((state.track.finish?.theta || 0) - Number(b.dataset.frot)) }));
  $('[data-act="delfinish"]').onclick = removeFinish;

  // ---------- hidden snap grid: everything put on the field lands on a grid point (Shift: free) ----------
  // The grid is not drawn (on purpose: a clean field); a small mark shows the snapped point while drawing. The step is a
  // setting of this browser (not of the track), chosen in the field menu: 10 / 20 / 50 / 100 mm or off.
  const GRID_KEY = 'mo-phong-robot:grid-mm';
  let gridStep = (() => { const v = Number(localStorage.getItem(GRID_KEY) ?? 10); return [0, 10, 20, 50, 100].includes(v) ? v : 10; })();
  const gridOn = e => gridStep > 0 && !e?.shiftKey;
  function snapE(v, e) { return gridOn(e) ? Math.round(v / gridStep) * gridStep : Math.round(v); }

  /** Direction (radians) of the last segment of a stroke, or null. */
  function lastDir(st) {
    const pts = st?.points || [];
    for (let i = pts.length - 1; i > 0; i--) {
      const [a, b] = [pts[i - 1], pts[i]];
      if (a[0] !== b[0] || a[1] !== b[1]) return Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
    return null;
  }
  const coarse = matchMedia('(pointer: coarse)');
  /**
   * Measuring bubble while drawing: length of this stroke (mm), and how much it turns from the line before it
   * (degrees, + = to the left); the first line gives its heading instead. Next to the pointer; on a touch screen at the
   * top of the field, so the finger does not hide it. A small mark shows the grid point the stroke will end on.
   */
  function drawMeasure(d) {
    const pts = d.t.route.strokes.at(-1).points, p = d.ptr;
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const [x0, y0] = pts[0], lastP = pts.at(-1);
    len += Math.hypot(p.gx - lastP[0], p.gy - lastP[1]);
    const dir = Math.atan2(p.gy - y0, p.gx - x0);
    const deg = a => Math.round(((a * 180 / Math.PI) % 360 + 540) % 360 - 180);
    const turn = d.before === null ? `Hướng ${deg(dir)}°` : `Quay ${deg(dir - d.before) > 0 ? '+' : ''}${deg(dir - d.before)}°`;
    const text = `Dài ${Math.round(len)} mm · ${turn}` + (p.snap ? ` · lưới ${gridStep} mm` : ' · tự do');
    const [mx, my] = view.px(p.gx, p.gy);
    view.snapMark(mx, my, p.snap);
    if (coarse.matches) view.bubble(text, view.cssW / 2, 6, 'top');
    else view.bubble(text, p.px + 16, p.py + 18);
    out('measure').textContent = text;
  }

  let drag = null;
  canvas.style.touchAction = 'none';
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const [x, y] = view.world(px, py).map(v => Math.round(v));
    return { x, y, px, py, gx: snapE(x, e), gy: snapE(y, e) };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (running || e.button !== 0) return;
    const { x, y, px, py, gx, gy } = at(e);
    const t = clone(state.track);
    // Click straight on a thing to pick it, whatever tool is on (not while drawing: lines may cross lamps and boxes).
    if (tool !== 'draw' && !hitDelete(px, py)) {
      const other = otherHit(t, x, y, px, py);
      if (other) {
        setTool(other.kind);
        if (other.kind === 'start') { const s = t.start; drag = { kind: 'move-start', t, dx: s.x - x, dy: s.y - y }; }
        else if (other.kind === 'finish') drag = { kind: 'move-finish', t, dx: t.finish.x - x, dy: t.finish.y - y };
        else { sel = { kind: other.kind, i: other.i }; drag = { kind: 'move-item', t, x, y, orig: clone(listOf(t, other.kind)[other.i]), moved: false }; }
        canvas.setPointerCapture(e.pointerId);
        state.track = drag.t; syncSel(); draw();
        return;
      }
    }
    if (tool === 'draw') {
      const last = t.route.strokes.at(-1)?.points.at(-1);
      const st = { style: lineStyle, width: Number(val('width').value) || 20, ink: val('ink').value, points: last ? [last.slice(), [gx, gy]] : [[gx, gy]] };
      if (lineStyle === 'dashed') Object.assign(st, { dash: 40, gap: 30 });
      t.route.strokes.push(st);
      drag = { kind: 'stroke', t, ptr: { px, py, gx, gy, snap: gridOn(e) }, before: t.route.strokes.length > 1 ? lastDir(t.route.strokes.at(-2)) : null };
    } else if (tool === 'start') {
      const s = t.start || (t.start = { x, y, theta: 0 });
      const pose = startPose();
      const [hx, hy] = view.rotateHandle(state.robot, pose);
      if (pxDist(px, py, hx, hy) <= 16) drag = { kind: 'rotate', t };
      else if (view.robotHit(state.robot, pose, x, y)) drag = { kind: 'move-start', t, dx: s.x - x, dy: s.y - y };
      else { s.x = clampX(gx); s.y = clampY(gy); drag = { kind: 'move-start', t, dx: 0, dy: 0 }; }
    } else if (tool === 'finish') {
      if (t.finish && view.finishHit(t.finish, x, y)) drag = { kind: 'move-finish', t, dx: t.finish.x - x, dy: t.finish.y - y };
      else { t.finish = placeFinish(t, x, y); drag = { kind: 'move-finish', t, dx: 0, dy: 0 }; }
    } else if (tool === 'lamp' || tool === 'obstacle') {
      if (hitDelete(px, py)) { deleteSel(); return; }
      const i = hitItem(t, tool, x, y, px, py);
      if (i >= 0) {
        sel = { kind: tool, i };
        drag = { kind: 'move-item', t, x, y, orig: clone(listOf(t, tool)[i]), moved: false };
      } else if (tool === 'lamp') {
        const ids = new Set(t.lights?.map(L => L.id));
        let n = (t.lights?.length || 0) + 1; while (ids.has('lamp' + n)) n++;
        listOf(t, 'lamp').push(newLamp('lamp' + n, gx, gy, lampKind));
        sel = { kind: 'lamp', i: t.lights.length - 1 };
        drag = { kind: 'move-item', t, x, y, orig: clone(t.lights.at(-1)), moved: true };
      } else {
        const ids = new Set(t.obstacles?.map(o => o.id));
        let n = (t.obstacles?.length || 0) + 1; while (ids.has('box' + n)) n++;
        listOf(t, 'obstacle').push({ id: 'box' + n, points: [[gx, gy], [gx, gy], [gx, gy], [gx, gy]], height: 150, material: 'hard' });
        sel = null;
        drag = { kind: 'obstacle', t, x: gx, y: gy };
      }
    }
    canvas.setPointerCapture(e.pointerId);
    state.track = drag.t; syncSel(); draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    const { x, y, px, py, gx, gy } = at(e);
    if (!drag) {
      // hover: show a lamp's label only when pointed at, so overlapping lamps do not clutter the field
      if (tool === 'lamp' || tool === 'obstacle') {
        const i = tool === 'lamp' ? hitItem(state.track, 'lamp', x, y, px, py) : -1;
        const h = i >= 0 ? { kind: 'lamp', i } : null;
        const onObstacle = tool === 'obstacle' && hitItem(state.track, 'obstacle', x, y) >= 0;
        canvas.style.cursor = hitDelete(px, py) ? 'pointer' : (i >= 0 || onObstacle) ? 'move' : 'copy';
        if (JSON.stringify(h) !== JSON.stringify(hover)) { hover = h; draw(); }
      }
      return;
    }
    const t = drag.t;
    if (drag.kind === 'stroke') {
      const pts = t.route.strokes.at(-1).points;
      const p = pts.at(-1);
      // free hand: samples in between stay where the hand went (snapping them would make stairs on slanted lines);
      // the two ends land on the grid (the first at the press, the last at the release)
      if (Math.hypot(x - p[0], y - p[1]) >= 10) pts.push([x, y]); // one point per >= 10 mm
      drag.ptr = { px, py, gx, gy, snap: gridOn(e) };
    } else if (drag.kind === 'rotate') {
      let deg = Math.atan2(y - t.start.y, x - t.start.x) * 180 / Math.PI;
      deg = e.shiftKey ? Math.round(deg) : Math.round(deg / 15) * 15;
      t.start.theta = normDeg(deg);
    } else if (drag.kind === 'move-start') {
      t.start.x = clampX(snapE(x + drag.dx, e)); t.start.y = clampY(snapE(y + drag.dy, e));
    } else if (drag.kind === 'move-finish') {
      t.finish = placeFinish(t, x + drag.dx, y + drag.dy, e.shiftKey);
    } else if (drag.kind === 'move-item') {
      const item = listOf(t, sel.kind)[sel.i], o = drag.orig;
      // a lamp's centre lands on the grid; a box moves by whole grid steps (so a box on the grid stays on it)
      const dx = sel.kind === 'lamp' ? snapE(o.x + x - drag.x, e) - o.x : snapE(x - drag.x, e);
      const dy = sel.kind === 'lamp' ? snapE(o.y + y - drag.y, e) - o.y : snapE(y - drag.y, e);
      if (Math.abs(dx) + Math.abs(dy) > 0) drag.moved = true;
      if (sel.kind === 'lamp') { item.x = clampX(o.x + dx); item.y = clampY(o.y + dy); }
      else item.points = o.points.map(([px0, py0]) => [px0 + dx, py0 + dy]);
    } else if (drag.kind === 'obstacle') {
      const ob = t.obstacles.at(-1); const x0 = drag.x, y0 = drag.y;
      ob.points = [[x0, y0], [gx, y0], [gx, gy], [x0, gy]];
    }
    if (drag.kind === 'move-start' || drag.kind === 'rotate' || drag.kind === 'move-finish') syncSel();
    draw();
  });
  const end = (e) => {
    if (!drag) return;
    const t = drag.t;
    if (drag.kind === 'stroke' && e.type === 'pointerup') {
      // the last point lands on the grid point under the release
      const { gx, gy } = at(e), pts = t.route.strokes.at(-1).points, p = pts.at(-1);
      if (pts.length > 1 && Math.hypot(gx - p[0], gy - p[1]) < 10) pts[pts.length - 1] = [gx, gy];
      else if (gx !== p[0] || gy !== p[1]) pts.push([gx, gy]);
    }
    if (drag.kind === 'obstacle') {
      const ob = t.obstacles.at(-1);
      const [a, , c] = ob.points;
      if (Math.abs(c[0] - a[0]) < 10 || Math.abs(c[1] - a[1]) < 10) t.obstacles.pop();
      else sel = { kind: 'obstacle', i: t.obstacles.length - 1 };
    }
    const moved = drag.kind !== 'move-item' || drag.moved;
    drag = null;
    if (moved) commit(t); else { state.track = t; syncSel(); draw(); }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { if (hover) { hover = null; draw(); } });

  // keyboard on the field: arrows move the selection (or the robot), Delete removes, Q / E turn the robot
  canvas.addEventListener('keydown', (e) => {
    if (running) return;
    const step = e.shiftKey ? 50 : 10;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (tool === 'start') {
      const s = state.track.start || { x: 0, y: 0, theta: 0 };
      if (d) { e.preventDefault(); setStart({ x: s.x + d[0], y: s.y + d[1] }); }
      else if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); setStart({ theta: (s.theta || 0) + 15 }); }
      else if (e.key === 'e' || e.key === 'E') { e.preventDefault(); setStart({ theta: (s.theta || 0) - 15 }); }
      return;
    }
    if (tool === 'finish') {
      const f = state.track.finish;
      if (!f) return;
      if (d) { e.preventDefault(); setFinish({ x: clampX(f.x + d[0]), y: clampY(f.y + d[1]) }); }
      else if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); setFinish({ theta: normDeg((f.theta || 0) + 15) }); }
      else if (e.key === 'e' || e.key === 'E') { e.preventDefault(); setFinish({ theta: normDeg((f.theta || 0) - 15) }); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeFinish(); }
      return;
    }
    if (!sel) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSel(); }
    else if (e.key === 'Escape') { sel = null; syncSel(); draw(); }
    else if (d) {
      e.preventDefault();
      const t = clone(state.track), item = listOf(t, sel.kind)[sel.i];
      if (sel.kind === 'lamp') { item.x = clampX(item.x + d[0]); item.y = clampY(item.y + d[1]); }
      else item.points = item.points.map(([a, b]) => [a + d[0], b + d[1]]);
      commit(t);
    }
  });

  function commit(t) { set('track', t); }

  // ---------- undo / redo: every change of the track document is one step ----------
  // All edits of the field end in set('track', ...) (drawing, moving, deleting, menus, opening a file), so the
  // history listens to the document, not to each tool. Snapshots only: the simulation core is untouched.
  const hist = new History(100);
  let shownSnap = History.snap(state.track); // the track as last committed (drags change state.track before that)
  let replaying = false;
  function trackChanged() {
    const now = History.snap(state.track);
    if (!replaying) hist.record(shownSnap, now);
    hideToast(); // the note belongs to the step just made; the next step closes it
    shownSnap = now;
    syncUndo();
  }
  function syncUndo() {
    // aria-disabled (not disabled): the buttons stay in the toolbar's arrow-key order (APG toolbar); travel() checks.
    $('[data-act="undo"]').setAttribute('aria-disabled', String(!hist.canUndo || running));
    $('[data-act="redo"]').setAttribute('aria-disabled', String(!hist.canRedo || running));
    $('[data-act="poplast"]').disabled = !state.track.route.strokes.length;
    $('[data-act="clear"]').disabled = !state.track.route.strokes.length;
    toolbar?.refresh();
  }
  function travel(dir) {
    if (drag || running) return false;
    const doc = dir < 0 ? hist.undo(shownSnap) : hist.redo(shownSnap);
    if (!doc) return false;
    sel = null; replaying = true;
    try { set('track', doc); } finally { replaying = false; }
    hideToast();
    return true;
  }
  $('[data-act="undo"]').onclick = () => travel(-1);
  $('[data-act="redo"]').onclick = () => travel(1);
  // Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z while the field tab is shown; text boxes keep their own undo.
  document.addEventListener('keydown', (e) => {
    if (root.hidden || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const k = e.key.toLowerCase();
    const dir = k === 'z' ? (e.shiftKey ? 1 : -1) : k === 'y' ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    travel(dir);
  });

  // A short note at the bottom of the field after a big change, with its own undo button (Gmail-style).
  // Stays until the next edit, or 20 s; the timer waits while the pointer or the keyboard focus is on it.
  let toastTimer = 0;
  const toastEl = root.querySelector('.toast');
  const armToast = () => { clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 20000); };
  function toast(text) {
    out('toast').textContent = text;
    toastEl.hidden = false;
    armToast();
  }
  function hideToast() { clearTimeout(toastTimer); if (toastEl) toastEl.hidden = true; }
  toastEl.addEventListener('pointerenter', () => clearTimeout(toastTimer));
  toastEl.addEventListener('focusin', () => clearTimeout(toastTimer));
  toastEl.addEventListener('pointerleave', armToast);
  toastEl.addEventListener('focusout', armToast);
  $('[data-act="toast-undo"]').onclick = () => { travel(-1); canvas.focus(); };

  $('[data-act="delsel"]').onclick = deleteSel;
  val('pick').onchange = () => { const v = val('pick').value; sel = v === '' ? null : { kind: tool, i: Number(v) }; syncSel(); draw(); };
  // keyboard way to add: a new lamp or a 200 mm box in the middle of the field, then selected (arrows move it)
  $('[data-act="additem"]').onclick = () => {
    const t = clone(state.track), cx = Math.round(t.size.w / 2), cy = Math.round(t.size.h / 2);
    if (tool === 'lamp') {
      const ids = new Set(t.lights?.map(L => L.id)); let n = (t.lights?.length || 0) + 1; while (ids.has('lamp' + n)) n++;
      listOf(t, 'lamp').push(newLamp('lamp' + n, cx, cy, lampKind));
      sel = { kind: 'lamp', i: t.lights.length - 1 };
    } else {
      const ids = new Set(t.obstacles?.map(o => o.id)); let n = (t.obstacles?.length || 0) + 1; while (ids.has('box' + n)) n++;
      listOf(t, 'obstacle').push({ id: 'box' + n, points: [[cx - 100, cy - 100], [cx + 100, cy - 100], [cx + 100, cy + 100], [cx - 100, cy + 100]], height: 150, material: 'hard' });
      sel = { kind: 'obstacle', i: t.obstacles.length - 1 };
    }
    commit(t);
  };
  val('sx').onchange = () => setStart({ x: Number(val('sx').value) });
  val('sy').onchange = () => setStart({ y: Number(val('sy').value) });
  val('sth').onchange = () => setStart({ theta: Number(val('sth').value) });
  root.querySelectorAll('[data-rot]').forEach(b => b.onclick = () => setStart({ theta: (state.track.start?.theta || 0) - Number(b.dataset.rot) }));

  $('[data-act="poplast"]').onclick = () => { const t = clone(state.track); t.route.strokes.pop(); commit(t); };
  $('[data-act="clear"]').onclick = () => { const t = clone(state.track); t.route.strokes = []; commit(t); toast('Đã xoá hết đường.'); };
  // No "are you sure?" box here: these steps can be undone, so the note with an undo button is enough.
  fieldMenu.on(async (v) => {
    if (v === 'reset') {
      if (History.snap(state.track) === History.snap(state.defaults.track)) { toast('Sân đang là sân mẫu.'); return; }
      sel = null; commit(clone(state.defaults.track)); toast('Đã về sân mẫu.');
    } else if (v.startsWith('test:')) {
      // Test tracks (examples/tracks/); undo brings the old field back
      try {
        const t = await (await fetch(`examples/tracks/${v.slice(5)}.json`)).json();
        sel = null; commit(t); toast(`Đã mở ${t.name.replace(/^Sân thử: /, 'sân thử ')}.`);
      } catch { toast('Không mở được sân thử.'); }
    } else if (v.startsWith('grid:')) {
      gridStep = Number(v.slice(5));
      try { localStorage.setItem(GRID_KEY, String(gridStep)); } catch { /* storage may be blocked */ }
      syncGridMenu();
      toast(gridStep ? `Vẽ và đặt đồ vật sẽ bắt vào lưới ${gridStep} mm (giữ Shift để đặt tự do).` : 'Đã tắt bắt điểm vào lưới.');
    } else if (v === 'export') exportDoc('track');
    else if (v === 'import') $('[data-io="import"]').click();
  });

  // ---------- run controls ----------
  const speed = () => { const v = val('speed').value; return v === 'max' ? 'max' : Number(v); };
  // One button toggles run / pause; the square stops for good and puts the robot back on the start.
  // Rewrite the button only when its state changes. It used to be rebuilt on every frame (30 times a second);
  // when the label under the pointer is replaced between mouse press and release, the browser fires no click, so
  // "Tạm dừng" could not be pressed with a mouse (keyboard and scripted clicks still worked).
  let runFace = '';
  function syncRun() {
    const b = $('[data-run="toggle"]');
    const face = running ? 'pause' : (loaded && frame && frame.t > 0 && !done ? 'resume' : 'run');
    if (face !== runFace) {
      runFace = face;
      b.innerHTML = face === 'pause' ? `${ICONS.pause}<span>Tạm dừng</span>` : `${ICONS.play}<span>${face === 'resume' ? 'Chạy tiếp' : 'Chạy'}</span>`;
      b.title = face === 'pause' ? 'Tạm dừng (bấm lại để chạy tiếp)' : 'Chạy';
    }
    $('[data-run="step"]').disabled = running;
    syncUndo();
  }
  $('[data-run="toggle"]').onclick = () => {
    if (running) { sim.pause(); running = false; syncRun(); return; }
    if (!state.track.route.strokes.length) { out('reason').textContent = 'Sân chưa có đường. Bấm Vẽ đường rồi kéo trên sân.'; return; }
    if (!loaded || done) loadSession();
    sim.start(speed()); running = true; syncRun();
  };
  $('[data-run="stop"]').onclick = () => {
    sim.pause(); running = false;
    if (loaded || done) loadSession(true);
    syncRun(); draw();
  };
  $('[data-run="step"]').onclick = () => { if (!loaded || done) loadSession(); sim.step(10); };
  val('speed').onchange = () => { if (running) sim.start(speed()); };
  val('seed').onchange = () => { const r = clone(state.run); r.seed = Number(val('seed').value) | 0; set('run', r); };
  val('temp').onchange = () => { const r = clone(state.run); r.environment = { ...(r.environment || {}), temperature: Number(val('temp').value) }; set('run', r); };
  val('level').onchange = () => setSim({ level: Number(val('level').value), models: undefined });
  for (const m of MODELS) $(`[data-model="${m}"]`).onchange = (e) => {
    setSim({ models: { ...(state.run.simulation?.models || {}), [m]: e.target.checked } });
  };
  const bstart = bindRange(val('bstart'), { onCommit: v => setSim({ battery_start_pct: v }) });
  val('bdrain').onchange = () => setSim({ battery_drain_x: Number(val('bdrain').value) });
  val('surface').onchange = () => { const t = clone(state.track); t.floor = { ...t.floor, surface: val('surface').value }; commit(t); };
  const amb = bindRange(val('amb'), { onCommit: v => { const t = clone(state.track); t.ambient = { ...(t.ambient || {}), dc: v }; commit(t); } });

  $('[data-io="import"]').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    sel = null;
    const err = await importDoc('track', f);
    e.target.value = '';
    if (err) out('reason').textContent = err; else toast('Đã mở sân từ tệp.');
  };

  // Any document change invalidates the loaded session.
  onChange((kind) => {
    loaded = false; running = false; done = false; sim.pause(); frame = null;
    if (kind === 'track') { trackChanged(); if (state.track.size.w !== view.w || state.track.size.h !== view.h) { view.fitAll(); refit(); } }
    syncInputs(); syncSel(); syncRun(); if (tool === 'draw') showHint(); draw();
  });
  toolbar = rovingToolbar($('.main-tools'));
  syncInputs();
  setTool('draw');
  syncGridMenu();
  syncUndo();
  syncRun();
  refit();

  return {
    shown() { refit(); },
    /** For automated screenshots: load and run at max speed. */
    autoRun() { loadSession(); sim.start('max'); running = true; syncRun(); },
  };
}
