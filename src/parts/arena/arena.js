// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Part 3 · Arena: draw the track (solid / dashed / gap), place start, obstacles and lamps, set the environment,
// run the robot and show the score. Reads robot and program documents; writes track and run documents.

import { state, set, clone, onChange, exportDoc, importDoc } from '../../app/state.js';
import { SimClient } from '../../app/sim-client.js';
import { View } from './render.js';
import { LEVELS, MODELS, resolveFidelity } from '../../core/fidelity.js';
import { DEFAULT_SCORING } from '../../core/scorer.js';
import { CATALOG } from '../../devices/catalog.js';
import { rangeField, bindRange, ICONS, menuButton, linePic, weightPic, rovingToolbar } from '../../app/ui.js';
import { History } from '../../app/history.js';
import { LAMP_KIND_LIST, newLamp } from '../../doc/track.js';
import { eraseSegment, erasePiece, segStarts, segEnd, vertices, moveVertex, bulgeThrough, arcMiddle, setBulge, patchShape, boxHandles, dragBox } from '../../doc/track-edit.js';
import { lampLevel, LAMP_KINDS, flattenTrack, flattenPiece, LineIndex, pieceEnd, arcGeometry, gridCell } from '../../core/track.js';
import { luxText, forgetLines, cubicMinRadius } from './render.js';
import { snapPoint, typedPoint, tangentArc, LENGTH_STEP } from './snap.js';
import { icon } from '../../ui/icons.js';
import { isTap, stablePoint, FINISH_TAP_PX, END_SNAP_TOUCH_PX } from '../../app/touch.js';

const MODEL_LABELS = {
  sensorNoise: 'Nhiễu tín hiệu cảm biến', partSpread: 'Linh kiện lệch nhau (mắt, motor)', ambientLight: 'Ánh sáng môi trường, đèn nhấp nháy',
  sonarCrosstalk: 'Siêu âm nghe nhầm tiếng vọng của nhau (khi có nhiều cái)',
  slip: 'Bánh trượt (ma sát sàn)', battery: 'Pin yếu dần, sụt áp khi tải',
};

// Test tracks for line followers: file name in examples/tracks/, menu text
// Ways of drawing a line (the options row of "Vẽ đường"); more come with the next steps of the drawing tools.
const DRAW_MODES = [
  { mode: 'hand', icon: 'pencil-line', text: 'Tay', title: 'Vẽ tay: kéo trên sân' },
  { mode: 'line', icon: 'slash', text: 'Thẳng', title: 'Đoạn thẳng: bấm từng điểm; gõ số để nhập độ dài, Tab để nhập góc; Enter hoặc Esc để xong' },
  { mode: 'arc', icon: 'route', text: 'Nối cong', title: 'Cung tròn nối tiếp: mỗi lần bấm là một cung tiếp tuyến với đoạn trước (không gãy góc)' },
  { mode: 'curve', icon: 'spline', text: 'Cong', title: 'Đường cong: bấm điểm uốn, rồi bấm điểm cuối' },
  { mode: 'circle', icon: 'circle', text: 'Tròn', title: 'Vòng tròn: bấm tâm, rồi bấm để chốt bán kính' },
  { mode: 'grid', icon: 'grid-3x3', text: 'Lưới', title: 'Lưới vạch (bàn cờ): bấm góc, bấm để chốt chiều dài và hướng, bấm để chốt chiều rộng' },
];
// Snap kinds, each one on or off (kept in this browser)
const SNAPS = [
  { key: 'end', text: 'Đầu mút', title: 'Bắt vào đầu và cuối các vạch đã vẽ (để nối liền, khép vòng)' },
  { key: 'angle', text: 'Góc 15°', title: 'Góc quay mỗi 15°, đo từ đoạn trước' },
  { key: 'length', text: 'Độ dài', title: 'Độ dài đoạn thẳng tròn theo bước ở ô bên cạnh (mm)' },
  { key: 'grid', text: 'Ô', title: 'Bắt vào lưới (cỡ ô chọn ngay bên cạnh); khi bật, lưới hiện mờ trên sân lúc làm sân' },
];
const SNAP_KEY = 'mo-phong-robot:snaps';
// Line thickness choices (mm), shown as drawn lines like an office program's line weight list. 19 mm = 3/4 inch tape.
const WEIGHTS = [10, 15, 19, 20, 25, 30, 40].map(w => ({ value: w, text: `${w} mm`, pic: weightPic(w) }));
const weightItem = w => ({ value: w, text: `${w} mm`, pic: weightPic(w) });
// Inks a track may need (copied into the track when first used). White on a black floor is the Robotrace style.
const INK_LIBRARY = {
  black: { ir: 0.05, color: '#111111', note: 'mực vẽ đen 4-6 % ([CB] §1.2)' },
  stabilo: { ir: 0.76, color: '#1a1a1a', note: 'bút dạ đen Stabilo: mắt người thấy đen, hồng ngoại thấy 76 % ([CB] §1.2)' },
  white: { ir: 0.9, color: '#f4f4f4', note: 'vạch trắng trên nền đen (Robotrace); độ phản xạ hồng ngoại: giả định' },
};
// Floor colours: white floor with black lines, or black floor with white lines (Robotrace)
const FLOORS = {
  white: { ir: 0.95, color: '#ffffff' },
  black: { ir: 0.05, color: '#111111' }, // black mat: infrared reflectance assumed like black ink
};
const KIND_TEXT = { end: 'đầu mút', angle: 'góc 15°', grid: 'ô ẩn', length: 'bắt độ dài', free: 'tự do', typed: 'số gõ vào' }; // snap grid choices, mm (0 = off)
const TEST_TRACKS = [['goc-vuong', 'góc vuông'], ['goc-nhon', 'góc nhọn'], ['net-dut', 'nét đứt và khe'], ['san-anh-ve', 'góc gấp, xe đặt lệch 30°']];

/** "Đèn 2", "Vật cản 3": the number at the end of the id (the id itself, e.g. "lamp2", stays in the file). */
export function niceName(kind, item, i) {
  const n = /(\d+)$/.exec(item?.id || '')?.[1] ?? String(i + 1);
  return `${kind === 'lamp' ? 'Đèn' : 'Vật cản'} ${n}`;
}

const REASONS = {
  finished: 'Chạm đích', 'off-line': 'Rời vạch quá lâu', 'out-of-field': 'Ra khỏi sân', timeout: 'Hết giờ',
  'runtime-error': 'Lỗi khi chạy code', 'compile-error': 'Lỗi dịch code', running: 'Đang chạy',
};

/** Simulated time like a stopwatch: "12.34 s" under a minute, "2:05.34" from one minute on. */
export function clock(t, dec = 2) {
  if (t < 60) return t.toFixed(dec) + ' s';
  const m = Math.floor(t / 60), s = (t - m * 60).toFixed(dec);
  return `${m}:${s.padStart(dec ? dec + 3 : 2, '0')}`;
}
/** A time limit in words: "3 phút", "1 phút 30 giây", "45 giây", or "Không giới hạn" (null). */
export function limitText(v) {
  if (v == null || !(v > 0)) return 'Không giới hạn';
  const m = Math.floor(v / 60), s = Math.round(v - m * 60);
  return m && s ? `${m} phút ${s} giây` : m ? `${m} phút` : `${s} giây`;
}

export function mountArena(root) {
  root.innerHTML = `
  <div class="split arena-split">
    <div class="stage">
      <div class="df-top" hidden>
        <button type="button" data-act="dfclose" aria-label="Thoát vẽ trên sân" title="Thoát (nút Quay lại cũng thoát)">${icon('x')}</button>
        <button type="button" class="df-tool" data-act="dfsheet" aria-expanded="false" aria-controls="ar-dfsheet"><span data-o="dftool"></span>${icon('chevron-down')}</button>
        <button type="button" data-act="dfundo" aria-label="Hoàn tác">${icon('undo-2')}</button>
        <button type="button" data-act="dfredo" aria-label="Làm lại">${icon('redo-2')}</button>
      </div>
      <div class="toolbar main-tools" role="toolbar" aria-label="Công cụ làm sân">
        <div class="ts-wrap">
        <button type="button" class="ts-btn ts-prev" data-act="tsprev" data-skip-roving tabindex="-1" aria-hidden="true">‹</button>
        <div class="tool-scroll">
        <div class="seg tools tools-line" role="group" aria-label="Vạch">
          <button type="button" data-tool="draw" class="tool">${icon('pencil')}<span class="long">Vẽ đường</span><span class="short">Vẽ</span></button>
          <button type="button" data-tool="edit" class="tool">${icon('move')}<span>Sửa</span></button>
          <button type="button" data-tool="erase" class="tool">${icon('eraser')}<span>Tẩy</span></button>
        </div>
        <span class="tgroup place"><span class="lbl" id="ar-place-l">Đặt:</span>
        <div class="seg tools tools-place" role="group" aria-labelledby="ar-place-l">
          <button type="button" data-tool="start" class="tool">${icon('car')}<span class="long">Xe xuất phát</span><span class="short">Xe</span></button>
          <button type="button" data-tool="finish" class="tool">${icon('flag')}<span>Đích</span></button>
          <button type="button" data-tool="obstacle" class="tool">${icon('box')}<span>Vật cản</span></button>
          <button type="button" data-tool="lamp" class="tool">${icon('lightbulb')}<span>Đèn</span></button>
        </div></span>
        </div>
        <button type="button" class="ts-btn ts-next" data-act="tsnext" data-skip-roving tabindex="-1" aria-hidden="true">›</button>
        </div>
        <span class="tb-push"></span>
        <span class="tgroup tb-actions">
          <button type="button" class="opts-toggle" data-act="optstoggle" aria-expanded="false" aria-controls="ar-opts">${icon('chevron-down')}<span>Tuỳ chọn</span></button>
          <button type="button" data-act="undo" aria-label="Hoàn tác" title="Hoàn tác (Ctrl+Z)">${icon('undo-2')}<span class="long">Hoàn tác</span></button>
          <button type="button" data-act="redo" aria-label="Làm lại" title="Làm lại (Ctrl+Y)">${icon('redo-2')}<span class="long">Làm lại</span></button>
          <span data-slot="fieldmenu"></span>
        </span>
      </div>
      <input type="file" accept=".json" data-io="import" hidden>
      <div class="opts-wrap" id="ar-opts">
      <div class="toolbar small opts" data-ctx="draw">
        <span class="tgroup"><span class="lbl" id="ar-mode-l">Cách vẽ</span>
          <span class="seg modes" role="group" aria-labelledby="ar-mode-l">
            ${DRAW_MODES.map(m => `<button type="button" class="mini" data-mode="${m.mode}" aria-pressed="false" title="${m.title}">${icon(m.icon)}<span>${m.text}</span></button>`).join('')}
          </span></span>
        <span class="tgroup cell-size" data-o="cellrow" role="group" aria-labelledby="ar-cell-l" hidden><span class="lbl" id="ar-cell-l">Ô lưới</span>
          <label>Dài <input data-k="cellu" type="number" min="50" max="1000" step="1" value="200" inputmode="numeric"></label>
          <button type="button" class="mini cell-lock" data-act="celllock" aria-pressed="true"></button>
          <label>Rộng <input data-k="cellv" type="number" min="50" max="1000" step="1" value="200" inputmode="numeric"> mm</label>
        </span>
        <!-- the line's own look always starts a row of its own (it never wraps half-way) -->
        <span class="row-break" aria-hidden="true"></span>
        <span class="tgroup"><span class="lbl" id="ar-style-l">Kiểu vạch</span><span data-slot="style"></span></span>
        <label>Màu vạch <select data-k="ink" title="Mực đen: mắt hồng ngoại thấy rõ (dội lại 5 %). Bút dạ: mắt người thấy đen nhưng mắt hồng ngoại gần như không thấy (76 %). Mực trắng: cho nền đen."><option value="black">Mực đen</option><option value="stabilo">Bút dạ</option><option value="white">Mực trắng</option></select></label>
        <span class="ink-warn" data-o="inkwarn" role="status" hidden></span>
        <span class="tgroup"><span class="lbl" id="ar-weight-l">Độ dày vạch kẻ</span><span data-slot="weight"></span></span>
        <span class="tgroup chain-acts" data-o="chainacts" hidden>
          <button type="button" class="mini" data-act="backpt" title="Bỏ điểm vừa đặt (chuột phải, Backspace)">${icon('undo-dot')}Lùi điểm</button>
          <button type="button" class="mini primary" data-act="donechain" title="Kết thúc nét (Enter, Esc, bấm đúp, bấm lại điểm cuối)">${icon('check')}Xong nét</button>
        </span>
      </div>
      <div class="toolbar small opts" data-ctx="edit" hidden>
        <span data-o="esinfo">Kéo tay nắm để sửa. Bấm lên một đoạn để đổi kiểu, màu, độ dày vạch kẻ của đoạn đó.</span>
        <span class="tgroup es-props" data-o="esprops" hidden>
          <label>Kiểu <select data-k="es-style"><option value="solid">Liền</option><option value="dashed">Đứt</option><option value="none">Bỏ trống (khe)</option></select></label>
          <label>Màu <select data-k="es-ink"><option value="black">Mực đen</option><option value="stabilo">Bút dạ</option><option value="white">Mực trắng</option></select></label>
          <span class="tgroup"><span class="lbl" id="ar-esweight-l">Độ dày vạch kẻ</span><span data-slot="es-weight"></span></span>
          <button type="button" class="mini danger" data-act="es-del">${icon('trash-2')}Xoá đoạn này</button>
        </span>
      </div>
      <div class="toolbar small opts" data-ctx="start" hidden>
        <label>Vị trí x <input data-k="sx" type="number" step="1"></label>
        <label>y <input data-k="sy" type="number" step="1"> mm</label>
        <label>Hướng <input data-k="sth" type="number" step="1" min="-180" max="360"> °</label>
        <button type="button" class="mini" data-rot="-15">${icon('rotate-ccw')}Xoay trái 15°</button>
        <button type="button" class="mini" data-rot="15">${icon('rotate-ccw', { flip: true })}Xoay phải 15°</button>
      </div>
      <div class="toolbar small opts" data-ctx="erase" hidden>
        <span class="seg erase-modes" role="group" aria-label="Tẩy xoá">
          <button type="button" class="mini" data-erase="seg" aria-pressed="true">Xoá một đoạn</button>
          <button type="button" class="mini" data-erase="piece" aria-pressed="false" title="Bấm lên vạch là xoá cả vạch (cả mảnh)">Xoá cả vạch</button>
        </span>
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
        <span class="tgroup lamp-opts" data-o="lampopts" hidden>
          <label>Loại đèn <select data-k="lkind">${LAMP_KIND_LIST.map(k => `<option value="${k.kind}">${k.label}</option>`).join('')}</select></label>
          <label title="Độ rọi trên sàn, đo bằng máy đo lux. Phòng học khoảng 300–500 lux; dưới đèn bàn 1.000–2.000 lux; nắng chiếu qua cửa sổ hàng chục nghìn lux.">Độ sáng trên sàn <input data-k="llux" type="number" min="0" max="120000" step="50"> lux</label>
          <span data-o="lampir"></span>
        </span>
        <button type="button" class="mini" data-act="additem">${icon('plus')}<span data-o="addname">Thêm vật cản giữa sân</span></button>
        <button type="button" class="mini danger" data-act="delsel" hidden>${icon('trash-2')}<span data-o="delname">Xoá vật cản này</span></button>
        <label class="opts-end"><span data-o="listname">Danh sách vật cản</span> <select data-k="pick"></select></label>
      </div>
      </div>
      <div class="toolbar small snaprow" data-o="snaprow">
        <span class="tgroup snaps" role="group" aria-labelledby="ar-snap-l"><span class="lbl" id="ar-snap-l">${icon('magnet')}Bắt điểm</span>
          ${SNAPS.map(k => {
            const b = `<button type="button" class="mini snap" data-snap="${k.key}" aria-pressed="false" title="${k.title}">${k.text}</button>`;
            // the length button and its step box stay together (they never wrap apart on a phone)
            return k.key !== 'length' ? b : `<span class="len-pair">${b}<label class="len-step" title="Bước độ dài khi bật Độ dài (mm, số nguyên)"><span class="sr">Bước độ dài</span><input data-k="lenstep" type="number" min="1" max="5000" step="1" inputmode="numeric"> mm</label></span>`;
          }).join('')}
          <label class="grid-step" title="Cỡ ô của lưới bắt điểm"><span class="sr">Cỡ ô lưới</span><select data-k="gridstep">${[10, 20, 50, 100].map(g => `<option value="${g}">${g} mm</option>`).join('')}</select></label>
        </span>
        <button type="button" class="mini hint-more" data-act="snaphelp" aria-expanded="false" aria-controls="ar-snaphelp" title="Bắt điểm là gì?">${icon('circle-help')}<span class="sr">Bắt điểm là gì?</span></button>
        <p class="snap-help" id="ar-snaphelp" hidden>Bắt điểm làm điểm bạn đặt tự dính vào chỗ gần nhất cho thẳng, khít, số tròn.
          <b>Đầu mút</b>: dính vào đầu một vạch có sẵn (hiện ô vuông cam). <b>Góc 15°</b>: hướng tròn từng 15° so với đoạn trước
          (hiện tia nét đứt). <b>Độ dài</b>: độ dài tròn theo bước ở ô bên cạnh (mặc định 100 mm). <b>Ô</b>: dính vào lưới, lưới hiện mờ trên sân khi nút bật.
          <span class="no-touch">Giữ Shift: tự do, không bắt.</span></p>
      </div>
      <div class="hint-row"><p class="hint field-hint" data-o="hint"></p><p class="measure-strip" data-o="strip" aria-hidden="true"></p><button type="button" class="mini hint-more" data-act="hintmore" aria-expanded="false" aria-controls="ar-hint2" title="Thêm hướng dẫn cho công cụ này">${icon('circle-help')}<span class="sr">Thêm hướng dẫn</span></button></div>
      <p class="hint hint2" id="ar-hint2" data-o="hint2" hidden></p>
      <p class="sr" data-o="measure" aria-live="off"></p>
      <div class="field-wrap">
        <canvas class="field" tabindex="0" aria-label="Sân mô phỏng nhìn từ trên xuống. Khi đang chọn đèn, vật cản hoặc xe: phím mũi tên để dời, Delete để xoá, Q và E để xoay xe. Ctrl+Z hoàn tác."></canvas>
        <canvas class="loupe" aria-hidden="true" hidden></canvas>
        <div class="chain-slot" data-o="chainslot"><button type="button" class="pen-off" data-act="penoff" hidden title="Đã thấy bút: ngón tay chỉ dời sân, không vẽ (tránh lòng bàn tay vẽ bậy). Chạm để cho ngón vẽ lại.">${icon('pencil')}<span class="long">Ngón tay vẽ: tắt</span><span class="short">Ngón: tắt</span></button></div>
        <div class="zoom-ctl" role="group" aria-label="Phóng to, thu nhỏ sân">
          <button type="button" class="mini touch-only" data-act="touchlock" aria-pressed="false"></button>
          <button type="button" class="mini" data-zoom="out" aria-label="Thu nhỏ" title="Thu nhỏ (Ctrl + lăn chuột, phím -)">${icon('zoom-out')}</button>
          <span class="zoom-pct" data-o="zoom" aria-live="polite">100 %</span>
          <button type="button" class="mini" data-zoom="in" aria-label="Phóng to" title="Phóng to (Ctrl + lăn chuột, phím +)">${icon('zoom-in')}</button>
          <button type="button" class="mini" data-zoom="fit" aria-label="Vừa màn hình: thấy cả sân" title="Thấy cả sân (phím 0)">${icon('scan')}<span class="long">Vừa màn hình</span><span class="short" aria-hidden="true">Vừa</span></button>
        </div>
        <div class="toast" role="status" aria-live="polite" hidden><span data-o="toast"></span><button type="button" class="mini" data-act="toast-undo">${icon('undo-2')}Hoàn tác</button><span class="toast-key" aria-hidden="true">Ctrl+Z</span></div>
      </div>
      <div class="df-bottom" data-o="dfbottom" hidden>
        <button type="button" class="snap-all" data-act="snapall" aria-pressed="true">${icon('magnet')}<span data-o="snapall">Bắt: bật</span></button>
        <button type="button" class="df-opts" data-act="dfopts">${icon('chevron-down')}<span>Công cụ, tuỳ chọn</span></button>
        <div class="df-ctx" data-o="dfctx" role="group" aria-label="Việc của công cụ này"></div>
      </div>
      <div class="df-scrim" data-act="dfscrim" hidden></div>
      <div class="df-sheet" id="ar-dfsheet" role="group" aria-label="Công cụ và tuỳ chọn" hidden>
        <div class="df-sheet-head"><b>Công cụ và tuỳ chọn</b><button type="button" data-act="dfsheetclose" aria-label="Đóng">${icon('x')}</button></div>
        <div data-o="dfsheetbody"></div>
      </div>
    </div>
    <aside class="panel">
      <div class="panel-fixed">
      <section>
        <h2>Chạy</h2>
        <div class="row run-buttons">
          <button data-run="toggle" class="primary"></button>
          <button data-run="stop" title="Dừng hẳn, đưa xe về vạch xuất phát, giữ kết quả lần vừa chạy (phím Esc)" aria-keyshortcuts="Escape">${ICONS.stop}<span>Dừng</span></button>
          <button data-run="step" title="Chạy thêm 10 ms rồi tạm dừng">${ICONS.step}<span>+10 ms</span></button>
        </div>
        <p class="warn-note" data-o="nofinish" role="status" hidden>${icon('flag')}<span>Sân chưa có đích: xe vẫn chạy để thử code, nhưng không tính hoàn thành. Đặt đích bằng công cụ <b>Đích</b>.</span></p>
        <div class="row">
          <label>Tốc độ <select data-k="speed"><option value="1">×1</option><option value="4">×4</option><option value="max">nhanh nhất</option></select></label>
          <label>Số ngẫu nhiên (seed) <input data-k="seed" type="number" step="1" title="Cùng số = chạy lại y hệt (cùng nhiễu, cùng kết quả)"></label>
        </div>
        <button type="button" class="limit-toggle" data-act="limitedit" aria-expanded="false" aria-controls="ar-limit"><span>Giới hạn thời gian: <b data-o="limit">3 phút</b></span>${icon('chevron-down')}</button>
        <div class="row limit-box" id="ar-limit" role="group" aria-label="Giới hạn thời gian một lượt chạy" hidden>
          <label>Phút <input data-k="lmin" type="number" min="0" max="600" step="1" inputmode="numeric"></label>
          <label>Giây <input data-k="lsec" type="number" min="0" max="59" step="1" inputmode="numeric"></label>
          <label class="inline-check"><input type="checkbox" data-k="lnone"> Không giới hạn</label>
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
  const out0 = k => $(`[data-o="${k}"]`);
  const canvas = $('canvas.field');
  const view = new View(canvas);
  // ---------- touch screens: the page scrolls until the field is unlocked for drawing ----------
  // A finger dragged over the field to scroll the page used to draw a stray line (a user report). Like
  // Google Maps' "cooperative" gestures, on a touch screen the field starts locked: one finger scrolls the page,
  // a tap shows how to unlock. The lock button turns drawing on (one finger draws, two fingers move and zoom the
  // field) and back off. Mouse and pen are never locked.
  const touchScreen = matchMedia('(pointer: coarse)');
  const isFinger = e => !!e?.pointerType && e.pointerType !== 'mouse'; // a finger or a pen
  let touchLocked = touchScreen.matches;
  // The way in is "Vẽ trên sân": the field fills the screen (below), where one finger always draws.
  function applyTouchLock() {
    const locked = touchLocked && touchScreen.matches;
    canvas.style.touchAction = locked ? 'pan-y' : 'none'; // set before the next touch: the browser reads it as a touch starts
    const b = root.querySelector('[data-act="touchlock"]');
    b.setAttribute('aria-pressed', String(drawFull));
    b.innerHTML = `${icon('pencil')}<span>Vẽ trên sân</span>`;
    b.title = 'Sân phủ màn hình: một ngón vẽ, hai ngón dời và phóng sân. Ngoài chế độ này một ngón cuộn trang.';
    canvas.classList.toggle('touch-locked', locked);
    if (mounted) showHint();
  }
  let mounted = false, drawFull = false;
  root.querySelector('[data-act="touchlock"]').onclick = () => setDrawFull(true);
  touchScreen.addEventListener('change', applyTouchLock);
  let lockNoteAt = -1e9;
  // first in line (capture, registered before every other handler): a locked field ignores fingers
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (e) => {
      if (e.pointerType !== 'touch' || !touchLocked || !touchScreen.matches) return;
      e.stopImmediatePropagation();
      if (type === 'pointerup' && e.timeStamp - lockNoteAt > 4000) {
        lockNoteAt = e.timeStamp;
        toast('Một ngón trên sân là cuộn trang. Chạm "Vẽ trên sân" (dưới sân) để vẽ.');
      }
    }, true);
  }
  // ---------- touch screens: live numbers in a fixed strip, not in a bubble on the field ----------
  // A bubble by the point being placed sits under the finger, or over the line being drawn. On a touch screen the
  // numbers go to a one-line strip outside the field while a finger is on it. Above the field by default (the hand
  // comes from below; a top strip also stays clear of the on-screen keyboard); 'below' puts it right under the field.
  // The default is this one constant; "?strip=below" (or "above") in the address tries the other place on a real phone.
  const MEASURE_STRIP_DEFAULT = 'above'; // 'above' | 'below'
  const stripAsked = new URLSearchParams(location.search).get('strip');
  const MEASURE_STRIP_AT = stripAsked === 'above' || stripAsked === 'below' ? stripAsked : MEASURE_STRIP_DEFAULT;
  if (MEASURE_STRIP_AT === 'below') { $('.stage').classList.add('strip-below'); canvas.after(out0('strip')); }
  const fingers = new Set(); // touch and pen pointers down on the field (registered after the lock: a locked field has none)
  let stripText = '';
  let fingerAt = null; // where the last finger or pen on the field is (canvas px)
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (e) => {
      if (e.pointerType === 'mouse') return;
      const r = canvas.getBoundingClientRect();
      if (type === 'pointermove') { if (fingers.has(e.pointerId)) fingerAt = { px: e.clientX - r.left, py: e.clientY - r.top }; return; }
      if (type === 'pointerdown') { fingers.add(e.pointerId); fingerAt = { px: e.clientX - r.left, py: e.clientY - r.top }; }
      else fingers.delete(e.pointerId);
      syncStrip();
      if (!fingers.size) syncLoupe(null);
    }, true); // capture, before the two-finger handler below, which stops the lift of a pinching finger from going on
  }

  // ---------- touch screens: a magnifier shows what the finger hides ----------
  // While a finger or a pen places something precisely (a point, a handle, a thing on the field), a round magnifier in a
  // corner of the field away from the finger shows the place under it, twice as large, centred on where it will land
  // (snapped). Top corners first (the hand comes from below), the far side of the finger first; it stays in its corner
  // until the finger or the point comes near it. No waiting time: what we place is always smaller than a finger.
  const LOUPE_ON = true;   // one switch for the whole magnifier
  const loupePx = () => (drawFull ? 120 : 96); // diameter (CSS px), larger over the whole screen; to tune on real phones
  const LOUPE_ZOOM = 2;    // times the field as it is shown
  const LOUPE_GAP = 8;     // from the field's edges
  const loupe = $('canvas.loupe');
  let loupeCorner = null;  // 'tl' | 'tr' | 'bl' | 'br'
  /** The snapped place being set by a finger or pen, in canvas px, or null. */
  function loupeTarget() {
    if (!LOUPE_ON || !fingers.size || running || touches.size > 1 || pinch) return null;
    if (clickMode() && tap && tap.type !== 'mouse' && lineHover) { const [px, py] = view.px(lineHover.x, lineHover.y); return { px, py }; }
    if (drag && drag.kind !== 'stroke') return drag.ptr ? { px: drag.ptr.px, py: drag.ptr.py } : fingerAt;
    return null;
  }
  function pickCorner(f, t) {
    const L = loupePx(), W = canvas.clientWidth, H = canvas.clientHeight, half = L / 2;
    const centre = k => ({ x: k[1] === 'l' ? LOUPE_GAP + half : W - LOUPE_GAP - half, y: k[0] === 't' ? LOUPE_GAP + half : H - LOUPE_GAP - half });
    const free = k => { const c = centre(k); return [f, t].every(p => !p || Math.hypot(p.px - c.x, p.py - c.y) > half + 16); };
    if (loupeCorner && free(loupeCorner)) return loupeCorner;
    const far = f && f.px < W / 2 ? 'r' : 'l', near = far === 'r' ? 'l' : 'r';
    // over the whole screen the zoom buttons sit in the bottom right corner
    return ['t' + far, 't' + near, 'b' + far, 'b' + near].filter(k => !(drawFull && k === 'br')).find(free) || 't' + far;
  }
  /** Shows the magnifier at target t (canvas px), or hides it (null). Called after the field is drawn. */
  function syncLoupe(t) {
    if (!t) { if (!loupe.hidden) { loupe.hidden = true; loupeCorner = null; delete loupe.dataset.at; } return; }
    const L = loupePx(), dpr = globalThis.devicePixelRatio || 1;
    loupeCorner = pickCorner(fingerAt, t);
    if (loupe.width !== Math.round(L * dpr)) { loupe.width = loupe.height = Math.round(L * dpr); loupe.style.width = loupe.style.height = L + 'px'; }
    loupe.style.left = canvas.offsetLeft + (loupeCorner[1] === 'l' ? LOUPE_GAP : canvas.clientWidth - LOUPE_GAP - L) + 'px';
    loupe.style.top = canvas.offsetTop + (loupeCorner[0] === 't' ? LOUPE_GAP : canvas.clientHeight - LOUPE_GAP - L) + 'px';
    const g = loupe.getContext('2d'), s = L / LOUPE_ZOOM;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = getComputedStyle(root).getPropertyValue('--panel-2').trim() || '#eef0ec'; // outside the canvas
    g.fillRect(0, 0, loupe.width, loupe.height);
    g.drawImage(canvas, (t.px - s / 2) * dpr, (t.py - s / 2) * dpr, s * dpr, s * dpr, 0, 0, L * dpr, L * dpr);
    // a cross on the place, open in the middle so the place itself stays visible: a dark line on a light one, seen on a
    // white floor and on a black one
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const m = L / 2;
    g.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(m + dx * 5, m + dy * 5); g.lineTo(m + dx * 14, m + dy * 14); }
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255, 255, 255, 0.95)'; g.lineWidth = 3.5; g.stroke();
    g.strokeStyle = 'rgba(28, 32, 38, 0.95)'; g.lineWidth = 1.5; g.stroke();
    loupe.dataset.at = `${Math.round(t.px)},${Math.round(t.py)}`; // for checks: the canvas px shown in the middle
    loupe.hidden = false;
  }
  /** Touch words for a hint written for the mouse ("bấm" is a click, "chạm" a tap). */
  const touchWords = s => s.replaceAll('Bấm', 'Chạm').replaceAll('bấm', 'chạm');
  /** Live numbers: a bubble by the pointer with a mouse; the strip on a touch screen (its first line only). */
  function measureOut(text, x, y) {
    // (a number never wraps away from its unit)
    if (touchScreen.matches) stripText = touchWords(String(text).split('\n')[0]).replace(/(\d) (mm|ô)/g, '$1 $2');
    else view.bubble(text, x, y);
  }
  function syncStrip() {
    const t = fingers.size ? stripText : '', s = out0('strip');
    if (s.textContent !== t) s.textContent = t;
    // Above the field, but the page is scrolled so far that its place is off the screen (the field at the top of the
    // screen): while the finger is down it shows right under the field instead (the buttons there are not needed
    // then), or, with no room there, at the top of the screen.
    let moved = false;
    if (t && MEASURE_STRIP_AT === 'above') {
      const row = s.parentElement.getBoundingClientRect();
      if (row.top < 0) {
        const f = canvas.getBoundingClientRect(), bar = root.querySelector('.run-buttons');
        const floor = bar && getComputedStyle(bar).position === 'fixed' ? bar.getBoundingClientRect().top : innerHeight;
        const top = f.bottom + row.height <= floor ? f.bottom : 0;
        Object.assign(s.style, { position: 'fixed', inset: 'auto', top: top + 'px', left: row.left + 'px', width: row.width + 'px', height: row.height + 'px' });
        moved = true;
      }
    }
    if (!moved && s.getAttribute('style')) s.removeAttribute('style');
  }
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
    $('section.result').classList.remove('stale');
    frame = null; done = false;
    sim.load({ track: state.track, robot: state.robot, program: state.program, run: state.run });
  }
  function showLive() {
    if (!frame) return;
    out('time').textContent = clock(frame.t);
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
  /** The bracket after the reason: how long it ran (or the limit it reached) and since when the robot stood still. */
  function whyMore(r) {
    const bits = [];
    if (r.reason === 'timeout') bits.push(`đủ ${limitText(Math.round(r.metrics.simTime_s))}`);
    if (!r.completed && r.metrics.stillSince_s != null) bits.push(`xe đứng yên từ giây ${r.metrics.stillSince_s.toFixed(1)}`);
    const after = r.reason !== 'timeout' && r.time_s == null ? ` sau ${clock(r.metrics.simTime_s, 1)}` : '';
    return after + (bits.length ? ` (${bits.join('; ')})` : '');
  }
  function showResult(r) {
    showLive();
    // only completed / not completed (the % of the route is not shown); no finish line: a trial run, neither
    out('done').textContent = !r.hasFinish ? 'Chạy thử' : r.completed ? 'Có' : 'Không';
    out('done').className = 'v ' + (!r.hasFinish ? '' : r.completed ? 'good' : 'bad');
    out('time').textContent = r.time_s != null ? clock(r.time_s, 3) : '–';
    out('reason').textContent = (r.hasFinish ? '' : 'Sân chưa có đích, không tính hoàn thành. Dừng vì: ') + `${REASONS[r.reason] || r.reason}${whyMore(r)}${r.error ? `: ${r.error.message} (dòng ${r.error.line})` : ''}. `
      + (r.models.battery ? `Pin ${r.battery.start_pct} % → ${r.battery.end_pct.toFixed(2)} % (${r.battery.end_volts} V) · ` : '')
      + `Lệch vạch trung bình ${r.metrics.meanOffset_mm} mm · mất vạch ${r.metrics.lineLost} lần`
      + (r.warnings.length ? ` · Cảnh báo: ${r.warnings.join('; ')}` : '');
    out('techbox').hidden = false;
    out('tech').textContent = `Mức mô phỏng ${r.level} · seed ${r.seed} · dấu vết ${r.traceHash}`;
  }

  // ---------- drawing ----------
  function draw() { stripText = ''; drawField(); syncStrip(); syncLoupe(loupeTarget()); }
  function drawField() {
    view.bg = getComputedStyle(root).getPropertyValue('--panel-2').trim() || '#eef0ec'; // margin follows light / dark
    if (drag || chain) forgetLines(state.track); // the track is being changed in place while drawing
    // the snap grid shows faintly while the field is being made with "Ô" on; never over a running robot
    const snapGrid = !running && snaps.grid && gridStep > 0 ? gridStep : 0;
    view.drawTrack(state.track, { selected: sel, hover, finishOn: tool === 'finish' || (tool === 'edit' && editThing === 'finish'), snapGrid });
    // Before a run (or while placing it) the real-size robot stands on the start pose; during a run, the live pose.
    const placing = (tool === 'start' || (tool === 'edit' && editThing === 'start')) && !running && !(frame && frame.t > 0);
    if (frame && !placing) view.drawRobot(state.robot, frame);
    else view.drawRobotAt(state.robot, startPose(), { handle: placing });
    if (drag?.kind === 'stroke' && drag.ptr) drawMeasure(drag);
    if (running) return; // no previews, marks or handles over a running robot
    if (tool === 'obstacle' || (tool === 'edit' && sel?.kind === 'obstacle')) view.handles(boxHandleList(), editHover, drag?.kind === 'box' ? drag.h : null);
    if ((drag?.kind === 'handle' || drag?.kind === 'box') && drag.ptr) {
      const text = handleText(drag);
      if (text) { measureOut(text, drag.ptr.px + 16, drag.ptr.py + 18); out('measure').textContent = text; }
    }
    if (clickMode() && lineHover) drawLinePreview();
    if (tool === 'erase' && eraseHover?.mark) view.eraseMark(eraseHover.mark);
    if (tool === 'edit' && editSel) { const o = selObj(); if (o) view.selectMark(selRuns()); }
    if (tool === 'edit') view.handles(shownHandles(state.track), editHover, drag?.kind === 'handle' ? drag.h : null, coarse.matches ? 1.5 : 1);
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
    if (drawFull) {
      // the whole screen: the field takes what the bars leave (its box is sized by the layout, not by the canvas)
      const fw = $('.field-wrap'), others = [...fw.children].filter(el => el !== canvas && el.offsetParent && getComputedStyle(el).position === 'static');
      maxH = Math.max(120, fw.clientHeight - others.reduce((h, el) => h + el.offsetHeight + parseFloat(getComputedStyle(el).marginTop || 0), 0));
      split.style.removeProperty('--arena-h');
    } else if (wide.matches) {
      const top = canvas.getBoundingClientRect().top + scrollY;
      const stagePad = 11; // stage padding + border under the canvas
      // rows laid out under the field (a touch screen: the drawing buttons, the zoom row); none with a mouse
      const below = $('.field-wrap').getBoundingClientRect().bottom - canvas.getBoundingClientRect().bottom;
      maxH = Math.max(240, innerHeight - top - stagePad - below - BOTTOM_GAP);
      split.style.setProperty('--arena-h', Math.max(320, innerHeight - (split.getBoundingClientRect().top + scrollY) - BOTTOM_GAP) + 'px');
    } else {
      // a short screen (a phone turned sideways): the rows under the field stay in sight too
      const below = innerHeight < 500 ? $('.field-wrap').getBoundingClientRect().bottom - canvas.getBoundingClientRect().bottom : 0;
      maxH = Math.max(160, Math.round(innerHeight * 0.75) - below);
      split.style.removeProperty('--arena-h');
    }
    view.fit(state.track, maxH, drawFull); syncZoom(); draw();
  }
  // also when the rows above the field change height (an options row with more fields, a two-line hint)
  const sizeWatch = new ResizeObserver(refit);
  // (every block above the field: the toolbar grows when the web font arrives, an options row when a lamp is picked)
  sizeWatch.observe($('.field-wrap'));
  for (const el of $('.field-wrap').parentElement.children) if (el !== $('.field-wrap')) sizeWatch.observe(el);
  document.fonts?.ready.then(refit);
  // a turned phone moves every point on screen: a finger's unplaced point is dropped (a phone's address bar showing or
  // hiding changes only the height: kept)
  let shownW = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== shownW) { shownW = innerWidth; cancelTouch(); } refit(); });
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
  // Space pressed and let go without a drag runs or pauses the robot (like a media player); Esc stops a run.
  // Neither key acts while a control has the focus: there Space presses that control and Esc closes what it opened.
  let spaceDown = false, spacePanned = false, panning = null;
  const KEY_OWNERS = 'button, input, select, textarea, summary, a, [role^="menuitem"], [contenteditable="true"]';
  const keyIsFree = e => !root.hidden && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.(KEY_OWNERS);
  addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || !keyIsFree(e)) return;
    e.preventDefault(); // no page scroll
    if (e.repeat || spaceDown) return;
    spaceDown = true; spacePanned = false;
    if (view.zoom > 1.001) canvas.classList.add('pan-ready');
  });
  addEventListener('keyup', (e) => {
    if (e.code !== 'Space' || !spaceDown) return;
    spaceDown = false; canvas.classList.remove('pan-ready');
    if (!spacePanned && keyIsFree(e)) $('[data-run="toggle"]').click();
  });
  addEventListener('blur', () => { spaceDown = false; canvas.classList.remove('pan-ready'); });
  addEventListener('keydown', (e) => {
    // Esc stops a run that is under way (running, or paused part-way); drawing, menus and selections use it first
    if (e.key !== 'Escape' || e.defaultPrevented || !keyIsFree(e)) return;
    if (!(running || (loaded && frame && frame.t > 0 && !done))) return;
    e.preventDefault(); $('[data-run="stop"]').click();
  });
  function panStart(e) {
    if (view.zoom <= 1.001 || !(e.button === 1 || (e.button === 0 && spaceDown))) return false;
    if (spaceDown) spacePanned = true;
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
  // A pen (stylus) draws at once, outside "Vẽ trên sân" too. Once a pen is seen ("pen mode") fingers stop drawing: in
  // the full-screen mode one finger moves the view and two fingers zoom; any finger while the pen is down is taken for
  // the palm and ignored. A chip "Ngón tay vẽ: tắt" turns fingers back on (like Excalidraw's and tldraw's pen mode).
  let penMode = false, penAt = -1e9; // when a pen last touched or left the field
  const penDown = new Set();
  const mid = () => { const [a, b] = [...touches.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || penDown.size) return; // a palm under a drawing pen is not a pinch
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size !== 2) return;
    e.stopImmediatePropagation();
    if (drag) { drag = null; state.track = JSON.parse(shownSnap); syncSel(); }
    eraseHover = null; // the eraser's mark of the first finger
    if (tap) { tap = null; lineHover = null; } // the first finger's unplaced point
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
  // pen mode (after the two-finger handler, before the tools)
  let fingerPan = null;
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (e) => {
      if (e.pointerType === 'pen') {
        if (type === 'pointerdown') {
          penAt = e.timeStamp; penDown.add(e.pointerId);
          // the pen wins: whatever a finger (or the palm) had started is dropped
          if (drag) { drag = null; state.track = JSON.parse(shownSnap); syncSel(); }
          if (tap && tap.type === 'touch') { tap = null; lineHover = null; }
          eraseHover = null; fingerPan = null;
          if (!penMode) { penMode = true; syncPenChip(); }
        } else if (type !== 'pointermove') { penDown.delete(e.pointerId); penAt = e.timeStamp; }
        return;
      }
      if (e.pointerType !== 'touch' || !(penMode || penDown.size)) return;
      e.stopImmediatePropagation(); // fingers do not work the tools now
      if (penDown.size || pinch) { fingerPan = null; return; }
      if (type === 'pointerdown') { fingerPan = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }
      else if (type === 'pointermove' && fingerPan?.id === e.pointerId) {
        view.panBy(e.clientX - fingerPan.x, e.clientY - fingerPan.y); fingerPan.x = e.clientX; fingerPan.y = e.clientY; draw();
      } else if (type !== 'pointermove') fingerPan = null;
    }, true);
  }
  // a pen on the field never scrolls the page or zooms it on a double tap (iPad and Apple Pencil, as tldraw does)
  // (a pointer event comes just before the touch event it makes: a touch right after a pen went down or up is the pen's.
  // A finger later on is left alone, so the page scrolls under it as usual.)
  for (const type of ['touchstart', 'touchend']) canvas.addEventListener(type, (e) => { if (penDown.size || e.timeStamp - penAt < 100) e.preventDefault(); }, { passive: false });
  function syncPenChip() {
    const b = $('[data-act="penoff"]');
    b.hidden = !penMode;
    (drawFull ? $('.df-top') : phoneWidth.matches ? out('chainslot') : chainHome).append(b); // with the drawing buttons
    showHint();
  }
  $('[data-act="penoff"]').onclick = () => { penMode = false; syncPenChip(); };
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
    if (e.ctrlKey || e.metaKey || e.altKey || chain || shape) return; // while drawing by presses, digits are lengths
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
    start: ['Kéo thân xe để dời, kéo chấm tròn ở mũi xe để xoay.', 'Xoay bắt góc mỗi 15°; giữ Shift: tự do, không bắt. Bấm chỗ khác trên sân để đưa xe tới đó. Bàn phím: mũi tên dời 10 mm, Q / E xoay 15° (thêm Shift: 1 mm, 1°).'],
    obstacle: ['Kéo ở chỗ trống để thêm vật cản; kéo vật cản để dời. Rê gần cạnh: kéo ô vuông, hình thoi để đổi cỡ, chấm tròn để xoay.', 'Xoay bắt mỗi 15°, cỡ bắt theo ô; giữ Shift: tự do, không bắt. Xoá: bấm × cạnh vật đang chọn hoặc phím Delete.'],
    lamp: ['Bấm chỗ trống để thêm đèn. Bấm vào đèn để chọn, kéo để dời.', 'Xoá: bấm × cạnh đèn đang chọn hoặc phím Delete.'],
    edit: ['Kéo xe, đích, vật cản, đèn để dời; kéo tay nắm để sửa vạch. Bấm một thứ để chọn và chỉnh số.', 'Tay nắm: ô vuông dời điểm, chấm tròn đổi độ cong hay bán kính, hình thoi đổi tay nắm cong hay cỡ ô lưới. Tay nắm của vạch được ưu tiên hơn vật nằm dưới. Mỗi lần kéo là một bước hoàn tác. Giữ Shift: tự do, không bắt điểm.'],
    erase: ['Rê lên vạch hay vật: phần sắp xoá sáng đỏ. Bấm để xoá; chọn Xoá một đoạn hay Xoá cả vạch ở hàng trên.', 'Xoá được vạch, đích, đèn, vật cản; xe xuất phát thì không (chỉ dời được). Xoá đoạn ở giữa thì vạch tách đôi. Lưới và vòng tròn xoá cả cái. Mỗi lần xoá là một bước hoàn tác (Ctrl+Z).'],
    finish: ['Bấm lên đường để đặt đích: vạch tự nằm cắt ngang đường. Kéo để dời.', 'Mỗi sân một đích; xe chạm vạch là về đích. Chưa đặt đích thì xe chỉ chạy thử, không tính hoàn thành. Bàn phím: mũi tên dời 10 mm, Q / E xoay 15° (thêm Shift: 1 mm, 1°), Delete xoá.'],
  };
  // Touch screens: the same hints without keys, mouse buttons or hovering (none of them exist on a phone)
  const TOUCH_HINTS = {
    start: [HINTS.start[0], 'Xoay bắt góc mỗi 15°. Chạm chỗ khác trên sân để đưa xe tới đó.'],
    obstacle: ['Kéo chỗ trống để thêm vật cản, kéo vật cản để dời. Chạm chọn rồi kéo tay nắm để đổi cỡ, xoay.',
      'Xoay bắt mỗi 15°, cỡ bắt theo ô. Xoá: chạm × cạnh vật đang chọn.'],
    lamp: [HINTS.lamp[0], 'Xoá: chạm × cạnh đèn đang chọn.'],
    edit: ['Chạm vạch hay vật (xe, đích, đèn, vật cản) để chọn, rồi kéo nó hoặc tay nắm.', 'Tay nắm: ô vuông dời điểm, chấm tròn đổi độ cong hay bán kính, hình thoi đổi tay nắm cong hay cỡ ô lưới. Tay nắm của vạch được ưu tiên hơn vật nằm dưới. Nhấc ngón ra ngoài sân: trả về như cũ. Mỗi lần kéo là một bước hoàn tác.'],
    erase: ['Chạm lên vạch: phần sẽ xoá sáng đỏ; nhấc ngón là xoá, nhấc ra ngoài sân là thôi.', 'Xe xuất phát không xoá được (chỉ dời được). Một đoạn hay Cả vạch: nút ở hàng dưới (hoặc trong Tuỳ chọn). Xoá đoạn ở giữa thì vạch tách đôi. Lưới và vòng tròn xoá cả cái. Mỗi lần xoá là một bước hoàn tác.'],
    finish: [HINTS.finish[0], 'Mỗi sân một đích; xe chạm vạch là về đích. Chưa đặt đích thì xe chỉ chạy thử, không tính hoàn thành.'],
  };
  const stripWhere = () => (MEASURE_STRIP_AT === 'below' ? 'dưới' : 'trên');
  // a finger touches, drags (the point follows, snapped) and lifts to place each point
  const TOUCH_DRAW = { // first lines kept to two lines on a phone: a longer hint would push the field down mid-stroke
    line: () => [chain ? 'Chạm, kéo, thả để đặt điểm tiếp. Xong: chạm lại điểm cuối.' : 'Chạm, kéo, thả để đặt từng điểm (từ ô đỏ: vẽ tiếp vạch đó).',
      `Số đo hiện ở dải ${stripWhere()} sân khi ngón đang chạm. Xong nét: chạm lại điểm cuối, hoặc nút Xong nét. Nhấc ngón ra ngoài sân: bỏ điểm đang kéo. Nút Lùi điểm bỏ điểm vừa đặt.`],
    arc: () => [chain ? 'Chạm, kéo, thả để đặt điểm cuối của cung (tự nối tiếp).' : 'Chạm, kéo, thả từ ô đỏ để nối cong từ một vạch có sẵn.',
      `Đoạn đầu của vạch mới là đoạn thẳng. Bán kính cua hiện ở dải ${stripWhere()} sân; dưới 100 mm là cua gắt, dưới 75 mm quá gắt so với luật thi. Xong nét: chạm lại điểm cuối, hoặc nút Xong nét.`],
    curve: () => [chain ? (chain.bend ? 'Chạm, kéo, thả để đặt điểm cuối của đường cong.' : 'Chạm, kéo, thả để đặt điểm uốn (đường cong kéo về phía nó).') : 'Chạm, kéo, thả để đặt điểm đầu của đường cong.',
      'Mỗi đường cong cần thêm hai điểm: điểm uốn rồi điểm cuối. Nút Lùi điểm bỏ điểm vừa đặt.'],
    circle: () => [shape ? 'Chạm, kéo, thả một điểm trên vòng để chốt bán kính.' : 'Chạm, kéo, thả để đặt tâm vòng tròn.',
      'Hai bước: tâm, rồi một điểm trên vòng. Bán kính làm tròn theo bước lưới (hoặc 10 mm khi bật Độ dài).'],
    grid: () => [!shape ? 'Chạm, kéo, thả để đặt một góc của lưới.' : shape.pts.length === 1 ? 'Chạm, kéo, thả để chốt chiều dài và hướng.' : 'Chạm, kéo, thả để chốt chiều rộng.',
      'Số ô làm tròn theo ô. Ô lưới: gõ Dài và Rộng (mm) trong Tuỳ chọn; ổ khoá đóng thì Rộng luôn bằng Dài (ô vuông). Sân RoboCup Junior dùng ô 300 mm.'],
  };
  // Shift has one meaning in every tool that places or drags something: free, no snapping (the eraser has nothing to snap)
  const SHIFT_NOTE = 'Giữ Shift: tự do, không bắt điểm.';
  function showHint() {
    showHint0();
    const h0 = out('hint');
    if (tool !== 'erase' && !touchScreen.matches && h0.title && !/Shift/.test(h0.title)) h0.title += ' ' + SHIFT_NOTE;
    const t = h0.title; out('hint2').textContent = t; $('[data-act="hintmore"]').hidden = !t; if (!t) { out('hint2').hidden = true; $('[data-act="hintmore"]').setAttribute('aria-expanded', 'false'); }
    syncDrawFull(); }
  function showHint0() {
    const h = out('hint'), touch = touchScreen.matches;
    if (touchLocked && touchScreen.matches) {
      h.textContent = 'Một ngón trên sân là cuộn trang. Chạm "Vẽ trên sân" dưới sân để vẽ, sửa.';
      h.title = ''; return;
    }
    if (tool === 'draw' && CLICK_MODES.has(drawMode)) {
      const H = {
        line: [chain ? 'Bấm điểm tiếp theo, hoặc gõ độ dài rồi Enter. Xong: Enter, Esc hoặc bấm lại điểm cuối.' : 'Bấm để đặt điểm đầu (bấm ở ô đỏ để vẽ tiếp vạch đó), rồi bấm từng điểm.',
          'Gõ số = độ dài (mm), Tab = góc quay (°, dương là quay trái). Chuột phải hoặc Backspace: bỏ điểm vừa đặt. Giữ Shift: tự do, không bắt điểm.'],
        arc: [chain ? 'Bấm điểm cuối của cung: cung tự nối tiếp, không gãy góc. Xong: Enter hoặc Esc.' : 'Bấm ở ô đỏ để nối cong từ một vạch có sẵn (đoạn đầu của vạch mới là đoạn thẳng).',
          'Bán kính cua hiện trong bong bóng; dưới 100 mm là cua gắt, dưới 75 mm quá gắt so với luật thi.'],
        curve: [chain ? (chain.bend ? 'Bấm điểm cuối của đường cong.' : 'Bấm điểm uốn: đường cong bị kéo về phía điểm này.') : 'Bấm để đặt điểm đầu của đường cong.',
          'Mỗi đường cong cần hai lần bấm: điểm uốn rồi điểm cuối. Chuột phải: bỏ lần bấm vừa rồi.'],
        circle: [shape ? 'Bấm để chốt bán kính.' : 'Bấm để đặt tâm vòng tròn.', 'Bán kính làm tròn theo bước lưới (hoặc 10 mm khi bật Độ dài).'],
        grid: [!shape ? 'Bấm để đặt một góc của lưới.' : shape.pts.length === 1 ? 'Bấm để chốt chiều dài và hướng (số ô làm tròn theo ô).' : 'Bấm để chốt chiều rộng.',
          'Ô lưới: gõ Dài và Rộng (mm) ở hàng tuỳ chọn; ổ khoá đóng thì Rộng luôn bằng Dài (ô vuông), mở thì nhập riêng. Sân RoboCup Junior dùng ô 300 mm.'],
      }[drawMode];
      const T = touch && TOUCH_DRAW[drawMode]?.();
      h.textContent = T ? T[0] : H[0]; h.title = T ? T[1] : H[1];
    } else if (tool === 'draw') {
      h.textContent = (state.track.pieces.length ? 'Kéo ở chỗ trống để vẽ một vạch mới; bắt đầu kéo ở ô đỏ để vẽ tiếp vạch đó.'
        : 'Sân chưa có đường. Kéo trên sân để vẽ.') + STYLE_HINT[lineStyle];
      h.title = touch ? 'Mỗi lần kéo là một nét; nút Hoàn tác bỏ thao tác vừa làm.' : 'Mỗi lần kéo là một nét; Hoàn tác (Ctrl+Z) bỏ thao tác vừa làm.';
    } else { const T = (touch && TOUCH_HINTS[tool]) || HINTS[tool]; h.textContent = T[0]; h.title = T[1]; }
    if (touch) { h.textContent = touchWords(h.textContent); h.title = touchWords(h.title); }
  }
  // ---------- the tool row on a narrow screen: one scrolling row that shows there is more ----------
  // An edge with more tools beyond it fades out and carries a "‹" or "›" button that scrolls on; the row is padded so
  // the last tool in sight shows about half (a cut between two buttons looks like the end of the row); choosing a tool
  // out of sight scrolls it in (Material Design, scrollable tabs; NN/g on horizontal scrolling).
  const tsWrap = $('.ts-wrap'), tsRow = $('.tool-scroll');
  const tsScrolls = () => getComputedStyle(tsRow).display === 'flex' && tsRow.scrollWidth > tsRow.clientWidth + 1;
  function syncToolRow() {
    const on = tsScrolls(), max = tsRow.scrollWidth - tsRow.clientWidth;
    tsWrap.classList.toggle('can-left', on && tsRow.scrollLeft > 2);
    tsWrap.classList.toggle('can-right', on && tsRow.scrollLeft < max - 2);
  }
  function peekToolRow() {
    tsRow.style.paddingLeft = '';
    if (!tsScrolls()) { syncToolRow(); return; }
    // (the "›" button covers the last 44 px: the half-shown tool sits just left of it)
    const W = tsRow.clientWidth - 44, base = parseFloat(getComputedStyle(tsRow).paddingLeft) || 0;
    const tools = [...tsRow.querySelectorAll('button')].map(b => [b.offsetLeft, b.offsetWidth]);
    for (let p = 0; p <= 40; p += 2) {
      if (tools.some(([x0, w]) => W - p >= x0 + 0.35 * w && W - p <= x0 + 0.65 * w)) { tsRow.style.paddingLeft = base + p + 'px'; break; }
    }
    syncToolRow();
  }
  function showTool(name) {
    if (!tsScrolls()) return;
    const b = tsRow.querySelector(`[data-tool="${name}"]`), room = 40; // keep it clear of the arrow
    if (!b) return;
    if (b.offsetLeft - room < tsRow.scrollLeft) tsRow.scrollTo({ left: b.offsetLeft - room, behavior: 'smooth' });
    else if (b.offsetLeft + b.offsetWidth + room > tsRow.scrollLeft + tsRow.clientWidth) tsRow.scrollTo({ left: b.offsetLeft + b.offsetWidth + room - tsRow.clientWidth, behavior: 'smooth' });
  }
  tsRow.addEventListener('scroll', syncToolRow, { passive: true });
  $('[data-act="tsprev"]').onclick = () => tsRow.scrollBy({ left: -tsRow.clientWidth * 0.7, behavior: 'smooth' });
  $('[data-act="tsnext"]').onclick = () => tsRow.scrollBy({ left: tsRow.clientWidth * 0.7, behavior: 'smooth' });
  new ResizeObserver(peekToolRow).observe(tsRow);
  document.fonts?.ready.then(peekToolRow);
  function setTool(name) {
    cancelTouch();
    if (chain && chain.t.pieces[chain.pi]?.segs.length > chain.n0) { finishChain(); toast('Đã xong nét đang vẽ.'); }
    if (chain || shape) finishChain();
    tool = name; sel = null;
    root.querySelectorAll('[data-tool]').forEach(x => { x.classList.toggle('on', x.dataset.tool === name); x.setAttribute('aria-pressed', x.dataset.tool === name); });
    showTool(name);
    editThing = null; syncCtx();
    out('snaprow').classList.toggle('off', name === 'erase'); // snapping means nothing to the eraser (its place is kept: the field does not jump)
    editSel = null; syncEditSel();
    eraseHover = null; editHover = null;
    canvas.style.cursor = ['lamp', 'obstacle', 'start', 'finish', 'erase', 'edit'].includes(name) ? 'pointer' : 'crosshair';
    showHint();
    syncSel(); draw();
  }
  root.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => {
    if (running) { sim.pause(); running = false; syncRun(); toast('Đang chạy: đã tạm dừng xe để sửa sân.'); }
    setTool(b.dataset.tool);
  }));

  // Line style: one picker that shows the line itself (like an office program's line-style menu).
  let lineStyle = 'solid';
  const STYLES = [{ value: 'solid', text: 'Liền' }, { value: 'dashed', text: 'Đứt' }, { value: 'none', text: 'Bỏ trống' }]
    .map(s => ({ ...s, pic: linePic(s.value) }));
  const styleMenu = menuButton({ items: STYLES, radio: true, value: lineStyle, label: 'Kiểu vạch', cls: 'style-btn', face: it => `${it.pic}<span class="face-text">${it.text}</span>` });
  $('[data-slot="style"]').replaceWith(styleMenu.el);
  styleMenu.button.setAttribute('aria-describedby', 'ar-style-l');
  styleMenu.on(v => { lineStyle = v; showHint(); });
  // Line thickness: a list of drawn lines, thin to thick, each with its mm value (no word to confuse with a cell's width)
  const weightMenu = menuButton({ items: WEIGHTS, radio: true, value: 20, label: 'Độ dày vạch kẻ', cls: 'style-btn weight-btn', fallback: weightItem,
    face: it => `${it.pic}<span class="face-text">${it.text}</span>` });
  $('[data-slot="weight"]').replaceWith(weightMenu.el);
  weightMenu.button.setAttribute('aria-describedby', 'ar-weight-l');
  const esWeightMenu = menuButton({ items: WEIGHTS, radio: true, value: 20, label: 'Độ dày đoạn đã chọn', cls: 'style-btn weight-btn', fallback: weightItem,
    face: it => `${it.pic}<span class="face-text">${it.text}</span>` });
  $('[data-slot="es-weight"]').replaceWith(esWeightMenu.el);
  esWeightMenu.button.setAttribute('aria-describedby', 'ar-esweight-l');

  // "Sân" menu: big steps that change the whole field, kept apart from the tools (NN/g Modes).
  const fieldMenu = menuButton({
    items: [{ value: 'reset', text: 'Về sân mẫu', icon: 'refresh-ccw' }, { value: 'blank', text: 'Sân trống', icon: 'trash-2' },
      { value: 'size', text: 'Cỡ sân…', icon: 'scan' },
      ...TEST_TRACKS.map(([k, text]) => ({ value: 'test:' + k, text: 'Sân thử: ' + text, icon: 'map' })),
      { value: 'export', text: 'Lưu sân vào máy', icon: 'download' }, { value: 'import', text: 'Mở sân từ máy…', icon: 'folder-open' },
      { value: 'floor:white', text: 'Nền trắng, vạch đen' }, { value: 'floor:black', text: 'Nền đen, vạch trắng' }],
    label: 'Sân: về sân mẫu, sân trống, sân thử, lưu, mở, màu nền', faceHtml: `${icon('map')}<span class="menu-name">Sân</span>`,
  });
  $('[data-slot="fieldmenu"]').replaceWith(fieldMenu.el);
  // the snap grid choices are one radio group inside the action menu (APG: menuitemradio + aria-checked)
  function syncGridMenu() {
    const black = state.track.floor.color === FLOORS.black.color;
    ['white', 'black'].forEach((f, k) => {
      const li = fieldMenu.item('floor:' + f);
      li.setAttribute('role', 'menuitemradio'); li.setAttribute('aria-checked', String((f === 'black') === black));
      li.classList.toggle('menu-sep', k === 0);
    });
  }
  fieldMenu.button.title = 'Sân: về sân mẫu, sân thử, lưu, mở';
  const val = k => $(`[data-k="${k}"]`);
  // The line colour follows the floor every time the track changes (sample, test track, file, undo, floor menu):
  // black lines on a white floor, white lines on a black one. A colour close to the floor gets a warning.
  const isBlackFloor = () => state.track.floor?.color === '#111111';
  function syncInkToFloor() {
    const black = isBlackFloor(), ink = val('ink');
    if (black && ink.value === 'black') ink.value = 'white';
    if (!black && ink.value === 'white') ink.value = 'black';
    inkWarn();
  }
  val('ink').addEventListener('change', () => inkWarn());
  function inkWarn() {
    const black = isBlackFloor(), v = val('ink').value;
    const bad = black ? v !== 'white' : v === 'white';
    out('inkwarn').textContent = bad ? (black ? 'Vạch tối trên nền đen: mắt dò khó thấy.' : 'Vạch trắng trên nền trắng: mắt dò khó thấy.') : '';
    out('inkwarn').hidden = !bad;
  }
  function syncInputs() {
    syncInkToFloor();
    val('seed').value = state.run.seed;
    syncLimit();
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
  // ---------- time limit of a run: 3 minutes unless the user changes it or ticks "Không giới hạn" ----------
  const limitNow = () => { const v = state.run.scoring?.timeLimit; return v === undefined ? DEFAULT_SCORING.timeLimit : v; };
  function syncLimit() {
    const v = limitNow(), none = v == null || !(v > 0);
    out('limit').textContent = limitText(v);
    val('lnone').checked = none;
    if (!none) { val('lmin').value = String(Math.floor(v / 60)); val('lsec').value = String(Math.round(v % 60)); }
    else if (val('lmin').value === '') { val('lmin').value = String(DEFAULT_SCORING.timeLimit / 60); val('lsec').value = '0'; }
    val('lmin').disabled = val('lsec').disabled = none;
  }
  function setLimit(v) { const r = clone(state.run); r.scoring = { ...(r.scoring || {}), timeLimit: v }; set('run', r); }
  const typedLimit = () => {
    const m = Math.max(0, Math.min(600, Math.round(Number(val('lmin').value) || 0)));
    const s = Math.max(0, Math.min(59, Math.round(Number(val('lsec').value) || 0)));
    return Math.max(1, m * 60 + s); // at least one second
  };
  $('[data-act="limitedit"]').onclick = (ev) => {
    const box = $('#ar-limit'), open = box.hidden;
    box.hidden = !open; ev.currentTarget.setAttribute('aria-expanded', String(open));
    if (open) (val('lnone').checked ? val('lnone') : val('lmin')).focus();
  };
  val('lmin').onchange = val('lsec').onchange = () => setLimit(typedLimit());
  // the value on the row follows the boxes while typing, so it reads right once the box is closed again
  val('lmin').oninput = val('lsec').oninput = () => { out('limit').textContent = limitText(typedLimit()); };
  val('lnone').onchange = () => setLimit(val('lnone').checked ? null : typedLimit());

  function setSim(patch) {
    const r = clone(state.run);
    r.simulation = { ...(r.simulation || {}), ...patch };
    for (const k of Object.keys(r.simulation)) if (r.simulation[k] === undefined) delete r.simulation[k];
    set('run', r);
  }

  // ---------- direct manipulation on the field (lamps, obstacles, start pose) ----------
  const listOf = (t, kind) => (kind === 'lamp' ? (t.lights ||= []) : (t.obstacles ||= []));
  // pick distances, wider for a finger (a 44 px target)
  const grabPx = () => (coarse.matches ? 22 : 16), xPx = () => (coarse.matches ? 22 : 14);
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
        const inside = d <= Math.max(grabPx(), L.r * view.scale);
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
    return pxDist(px, py, hx, hy) <= xPx();
  }
  /** The thing under the pointer for Sửa: a lamp by its centre, a box by its shape, the finish line, the car's body
   * (a little slack for a mouse, none for a finger that may mean a line next to it). {kind, i?} or null. */
  function thingAt(t, x, y, px, py, finger = false) {
    const i = (t.lights || []).findIndex(L => { const [cx, cy] = view.px(L.x, L.y); return pxDist(px, py, cx, cy) <= grabPx(); });
    if (i >= 0) return { kind: 'lamp', i };
    const b = hitItem(t, 'obstacle', x, y); if (b >= 0) return { kind: 'obstacle', i: b };
    if (t.finish && view.finishHit(t.finish, x, y)) return { kind: 'finish' };
    if (t.start && view.robotHit(state.robot, startPose(), x, y, finger ? 0 : 8)) return { kind: 'start' };
    return null;
  }
  /** The car's turning handle (the dot ahead of its nose) under the pointer. */
  // (a line next to the dot wins when the press is nearer the line's edge than the dot, outside the dot itself: the dot
  // sits just ahead of the nose, often over the line the car stands on)
  function turnHandleHit(px, py, x, y) {
    const [hx, hy] = view.rotateHandle(state.robot, startPose()), d = pxDist(px, py, hx, hy);
    if (d > (coarse.matches ? 22 : 16)) return false;
    const runs = flattenTrack(state.track);
    if (!runs.length) return true;
    const n = new LineIndex(runs).nearest(x, y, 60 / view.scale);
    if (n.dist === Infinity) return true;
    const w = runs[n.run].seg[n.i]?.width ?? 20, lineD = Math.max(0, n.dist - w / 2) * view.scale;
    return d <= Math.max(8, lineD); // the dot itself (its drawn size) always turns the car
  }
  // In Sửa the chosen thing: 'start' or 'finish' (a lamp or a box is sel, as in their own tools). Choosing one drops
  // the chosen line, and the other way round. The options row shows what is chosen.
  let editThing = null;
  function chooseThing(th) {
    editThing = th && (th.kind === 'start' || th.kind === 'finish') ? th.kind : null;
    sel = th && (th.kind === 'lamp' || th.kind === 'obstacle') ? { kind: th.kind, i: th.i } : null;
    if (th) { editSel = null; syncEditSel(); }
    syncCtx();
  }
  /** Which options row shows: the tool's own, or in Sửa the chosen thing's. */
  function syncCtx() {
    const ctx = tool === 'edit' ? (sel ? 'item' : editThing || 'edit') : (tool === 'lamp' || tool === 'obstacle') ? 'item' : tool;
    for (const k of ['draw', 'start', 'item', 'finish', 'erase', 'edit']) $(`[data-ctx="${k}"]`).hidden = ctx !== k;
    const kind = tool === 'edit' ? sel?.kind : tool;
    out('lampopts').hidden = kind !== 'lamp';
    // in Sửa the row edits the chosen thing only: no "add one", no list of them
    $('[data-act="additem"]').hidden = tool === 'edit';
    $('[data-o="listname"]').closest('label').hidden = tool === 'edit';
    if (kind === 'lamp' || kind === 'obstacle') {
      const what = kind === 'lamp' ? 'đèn' : 'vật cản';
      out('addname').textContent = `Thêm ${what} giữa sân`;
      out('listname').textContent = `Danh sách ${what}`;
    }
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
    const name = sel ? niceName(sel.kind, item, sel.i) : '';
    out('selinfo').textContent = sel ? `Đang chọn: ${name}` : '';
    $('[data-act="delsel"]').hidden = !sel;
    if (sel) out('delname').textContent = sel.kind === 'lamp' ? 'Xoá đèn này' : 'Xoá vật cản này';
    if (tool === 'lamp' || tool === 'obstacle') {
      const items = tool === 'lamp' ? (state.track.lights || []) : (state.track.obstacles || []);
      val('pick').innerHTML = `<option value="">(chưa chọn)</option>` + items.map((it, i) =>
        `<option value="${i}"${sel && sel.i === i ? ' selected' : ''}>${niceName(tool, it, i)}</option>`).join('');
    }
    syncLamp(sel && sel.kind === 'lamp' ? item : null);
    syncFinish();
    if (editThing === 'finish' && !state.track.finish) editThing = null;
    if (tool === 'edit') syncCtx();
    syncDrawFull();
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
    if (!free && t.pieces.length) {
      const p = new LineIndex(flattenTrack(t)).nearest(x, y, 60); // on a line: centre on it, across it
      if (p.dist <= 60) { f.x = Math.round(p.x); f.y = Math.round(p.y); f.theta = normDeg(p.dir * 180 / Math.PI); }
    }
    return f;
  }
  function setFinish(patch) { const t = clone(state.track); if (!t.finish) return; Object.assign(t.finish, patch); commit(t); }
  function removeFinish() {
    if (!state.track.finish) return;
    const t = clone(state.track); delete t.finish; commit(t);
    toast('Đã xoá đích: xe chạy thử, không tính hoàn thành.');
  }
  function syncFinish() {
    const f = state.track.finish;
    out('nofinish').hidden = !!f; // a track without a finish line still runs, as a trial
    out('finfo').textContent = f ? `Đích ở x ${f.x}, y ${f.y} mm, hướng ${f.theta || 0}°.` : 'Chưa có đích: xe chạy thử, không tính hoàn thành. Bấm lên đường để đặt.';
    val('flen').value = f ? (f.length || 240) : '';
    val('flen').disabled = !f;
    root.querySelectorAll('[data-frot], [data-act="delfinish"]').forEach(b => { b.hidden = !f; });
    val('flen').closest('label').hidden = !f;
  }
  val('flen').onchange = () => setFinish({ length: Math.max(60, Math.min(1000, Math.round(Number(val('flen').value) || 240))) });
  root.querySelectorAll('[data-frot]').forEach(b => b.onclick = () => setFinish({ theta: normDeg((state.track.finish?.theta || 0) - Number(b.dataset.frot)) }));
  $('[data-act="delfinish"]').onclick = removeFinish;

  // ---------- hidden snap grid: everything put on the field lands on a grid point (Shift: free) ----------
  // The grid is not drawn (on purpose: a clean field); a small mark shows the snapped point while drawing. The step is a
  // setting of this browser (not of the track), chosen in the field menu: 10 / 20 / 50 / 100 mm or off.
  const GRID_KEY = 'mo-phong-robot:grid-mm';
  // the length snap's step: typed by the user (whole mm, at least 1), kept in this browser
  const LEN_KEY = 'mo-phong-robot:length-step-mm';
  const lenStepOf = v => { v = Math.round(Number(v)); return v >= 1 && v <= 5000 ? v : LENGTH_STEP; };
  let lengthStep = (() => { try { return lenStepOf(localStorage.getItem(LEN_KEY) ?? LENGTH_STEP); } catch { return LENGTH_STEP; } })();
  let gridStep = (() => { const v = Number(localStorage.getItem(GRID_KEY) ?? 10); return [0, 10, 20, 50, 100].includes(v) ? v : 10; })();
  const snaps = (() => { try { return { end: true, angle: true, length: false, grid: true, ...JSON.parse(localStorage.getItem(SNAP_KEY) || '{}') }; } catch { return { end: true, angle: true, length: false, grid: true }; } })();
  // Shift with a mouse, or the snap switch of the full-screen drawing mode turned off: free, no snapping
  let snapAll = true;
  const freeOf = e => !!e?.shiftKey || !snapAll;
  const gridOn = e => gridStep > 0 && snaps.grid && !freeOf(e);
  function snapE(v, e) { return gridOn(e) ? Math.round(v / gridStep) * gridStep : Math.round(v); }

  /** Line style the next stroke takes: the one picked in the options row (a new stroke keeps it). */
  function currentStyle() {
    const st = { style: lineStyle, width: Number(weightMenu.get()) || 20, ink: val('ink').value };
    if (lineStyle === 'dashed') Object.assign(st, { dash: 40, gap: 30 });
    return st;
  }
  const END_PX = 14; // a press this close (screen px) to the open end of a piece draws on from it
  /** Open end of a piece under the pointer: {i, x, y, dir}, or null. */
  function endNear(t, px, py) {
    let best = null, bd = END_PX;
    t.pieces.forEach((p, i) => {
      const e = pieceEnd(p);
      if (!e) return;
      const [ex, ey] = view.px(e.x, e.y), d = pxDist(px, py, ex, ey);
      if (d <= bd) { bd = d; best = { i, ...e }; }
    });
    return best;
  }
  /** A new free-hand segment of the given style for piece p (the piece's own width / ink are not repeated). */
  /** Copies an ink into the track the first time a line uses it. */
  function ensureInk(t, ink) { if (!t.inks[ink] && INK_LIBRARY[ink]) t.inks[ink] = { ...INK_LIBRARY[ink] }; }
  function newSeg(p, st) {
    const seg = { style: st.style, points: [] };
    if (st.width !== p.width) seg.width = st.width;
    if (st.ink !== p.ink) seg.ink = st.ink;
    if (st.style === 'dashed') { seg.dash = st.dash; seg.gap = st.gap; }
    return seg;
  }
  const coarse = matchMedia('(pointer: coarse)');
  /**
   * Measuring bubble while drawing: length of this stroke (mm), and how much it turns from the line before it
   * (degrees, + = to the left); the first line gives its heading instead. Next to the pointer; on a touch screen at the
   * strip outside the field, so the finger does not hide it. A small mark shows the grid point the stroke will end on.
   */
  function drawMeasure(d) {
    const pts = [d.start, ...d.seg.points], p = d.ptr;
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const [x0, y0] = pts[0], lastP = pts.at(-1);
    len += Math.hypot(p.gx - lastP[0], p.gy - lastP[1]);
    const dir = Math.atan2(p.gy - y0, p.gx - x0);
    const deg = a => Math.round(((a * 180 / Math.PI) % 360 + 540) % 360 - 180);
    const turn = d.before === null ? `Hướng ${deg(dir)}°` : `Quay ${deg(dir - d.before) > 0 ? '+' : ''}${deg(dir - d.before)}°`;
    const text = `Dài ${Math.round(len)} mm · ${turn}` + (p.snap ? ` · ô ${gridStep} mm` : ' · tự do');
    const [mx, my] = view.px(p.gx, p.gy);
    view.snapMark(mx, my, p.snap);
    measureOut(text, p.px + 16, p.py + 18);
    out('measure').textContent = text;
  }

  // ---------- way of drawing and snap switches ----------
  let drawMode = 'hand';
  function setMode(m) {
    cancelTouch();
    if (chain && chain.t.pieces[chain.pi]?.segs.length > chain.n0) { finishChain(); toast('Đã xong nét đang vẽ.'); }
    if (chain || shape) finishChain();
    drawMode = m; lineHover = null;
    out('cellrow').hidden = m !== 'grid';
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    canvas.style.cursor = 'crosshair';
    if (tool === 'draw') showHint();
    draw();
  }
  root.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  function syncSnaps() {
    if (!gridStep) { gridStep = 10; snaps.grid = false; } // "no grid" from older versions: grid switched off instead
    root.querySelectorAll('[data-snap]').forEach(b => b.setAttribute('aria-pressed', String(!!snaps[b.dataset.snap])));
    val('gridstep').value = String(gridStep);
    val('gridstep').disabled = !snaps.grid;
    val('lenstep').value = String(lengthStep);
    val('lenstep').disabled = !snaps.length;
  }
  val('lenstep').onchange = () => {
    lengthStep = lenStepOf(val('lenstep').value);
    try { localStorage.setItem(LEN_KEY, String(lengthStep)); } catch { /* storage may be blocked */ }
    syncSnaps(); draw();
  };
  val('gridstep').onchange = () => {
    gridStep = Number(val('gridstep').value) || 10;
    try { localStorage.setItem(GRID_KEY, String(gridStep)); } catch { /* storage may be blocked */ }
    syncSnaps(); draw();
  };
  root.querySelectorAll('[data-snap]').forEach(b => b.addEventListener('click', () => {
    snaps[b.dataset.snap] = !snaps[b.dataset.snap];
    try { localStorage.setItem(SNAP_KEY, JSON.stringify(snaps)); } catch { /* storage may be blocked */ }
    syncSnaps(); draw();
  }));

  // ---------- drawing by presses: straight, tangent arc, curve (a chain); circle, grid (a shape) ----------
  // A chain (Thẳng, Nối cong, Cong) builds segments on a working copy of the track (shown live) and becomes one undo
  // step when it ends: Enter, Esc, a double press, a press on the last point, closing on its first point, "Xong nét",
  // or switching tool. Right press or Backspace takes the last press back. While drawing straight lines, digits set
  // the next length (mm), Tab moves to the turn (degrees, + = left), Enter places it (like SketchUp's measurements
  // box). Tròn (centre, then radius) and Lưới (corner, then width and direction, then depth) are shapes: the last
  // press adds them as one piece, one undo step.
  const CLICK_MODES = new Set(['line', 'arc', 'curve', 'circle', 'grid']);
  const clickMode = () => tool === 'draw' && CLICK_MODES.has(drawMode);
  let chain = null, shape = null, lineHover = null, tap = null;
  const END_TOL_PX = 14;
  const R_NOTE = 100, R_WARN = 75; // mm: tight-turn note and warning (RobotChallenge minimum 75 mm)
  /** Every end of every chain piece (start and end), and the first point of the chain being drawn. */
  function snapEnds(t) {
    const out = [];
    for (const p of t.pieces) {
      if (p.grid || p.circle || !p.from) continue;
      out.push(p.from);
      const e = pieceEnd(p); if (e) out.push([e.x, e.y]);
    }
    if (chain) out.push(chain.first);
    return out;
  }
  /** Snapped point under the pointer for the current mode and step. */
  function linePoint(e, x, y) {
    const t = chain ? chain.t : state.track;
    let pen = null, before = null, angle = snaps.angle;
    if (chain) {
      pen = chain.bend || chain.pen; before = chain.bend ? null : chain.before;
      if (drawMode === 'arc' && chain.before !== null) angle = false;        // the arc's end: grid / end only
      if (drawMode === 'curve' && chain.bend) angle = false;                  // the curve's end: grid / end only
    } else if (shape) {
      pen = shape.pts.at(-1);
      if (shape.kind === 'circle') angle = false;
    }
    const r = snapPoint([x, y], pen, before, snapEnds(t), {
      end: snaps.end, angle, length: snaps.length, lengthStep, grid: snaps.grid, gridStep,
      endTol: (e?.pointerType && e.pointerType !== 'mouse' ? END_SNAP_TOUCH_PX : END_TOL_PX) / view.scale, free: freeOf(e),
    });
    // a press in the grey margin around the field lands on the field's edge
    const cx = Math.max(0, Math.min(t.size.w, r.x)), cy = Math.max(0, Math.min(t.size.h, r.y));
    if (cx !== r.x || cy !== r.y) {
      r.x = cx; r.y = cy;
      if (pen) { r.len = Math.hypot(cx - pen[0], cy - pen[1]); r.dir = Math.atan2(cy - pen[1], cx - pen[0]) * 180 / Math.PI; }
    }
    return r;
  }
  function lineMove(e, x, y, px, py) { lineHover = { ...linePoint(e, x, y), px, py }; draw(); }
  // A press places its point on release. The mouse clicks (a press dragged more than 12 px places nothing). A finger or a
  // pen touches, drags and lifts: the point under it follows (snapped) and is placed where it lifts, or where it came
  // down for a tap; a tap on the last point of an open stroke finishes it. Lifting off the field, a second finger,
  // the browser taking the touch, or a change of tool drops the unplaced point; the points placed before stay.
  function lineDown(e, px, py) {
    tap = { id: e.pointerId, px, py, type: e.pointerType, samples: [[e.timeStamp, px, py]], path: 0 };
    canvas.setPointerCapture(e.pointerId);
  }
  /** Adds a finger's moves (every one the browser merged into this event, where it says) to the open touch. */
  function tapSamples(e) {
    const r = canvas.getBoundingClientRect();
    for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const s = [c.timeStamp, c.clientX - r.left, c.clientY - r.top], last = tap.samples.at(-1);
      tap.path += Math.hypot(s[1] - last[1], s[2] - last[2]);
      tap.samples.push(s);
    }
    // only the last moments matter for the lift
    while (tap.samples.length > 2 && tap.samples[1][0] < e.timeStamp - 400) tap.samples.shift();
  }
  function cancelTouch() {
    if (!tap || tap.type === 'mouse') return;
    tap = null; lineHover = null; draw();
  }
  canvas.addEventListener('pointercancel', (e) => { if (tap?.id === e.pointerId) cancelTouch(); });
  canvas.addEventListener('pointerup', (e) => {
    if (!tap || tap.id !== e.pointerId || !clickMode()) { tap = null; return; }
    const r = canvas.getBoundingClientRect(), t = tap;
    if (t.type === 'mouse') {
      tap = null;
      if (pxDist(e.clientX - r.left, e.clientY - r.top, t.px, t.py) > 12) return;
      const { x, y, px, py } = at(e);
      lineHover = { ...linePoint(e, x, y), px, py };
      press([lineHover.x, lineHover.y]);
      return;
    }
    tapSamples(e);
    tap = null;
    const ux = e.clientX - r.left, uy = e.clientY - r.top;
    if (ux < 0 || uy < 0 || ux > r.width || uy > r.height) { lineHover = null; draw(); return; } // lifted off the field
    if (isTap(t.path) && chain && !chain.bend) {
      const [ex, ey] = view.px(chain.pen[0], chain.pen[1]);
      if (pxDist(t.px, t.py, ex, ey) <= FINISH_TAP_PX) { lineHover = null; finishChain(); return; }
    }
    const [px, py] = isTap(t.path) ? [t.px, t.py] : stablePoint(t.samples, e.timeStamp);
    const [x, y] = view.world(px, py).map(v => Math.round(v));
    lineHover = { ...linePoint(e, x, y), px, py };
    press([lineHover.x, lineHover.y]);
  });
  function press(p) {
    if (drawMode === 'circle' || drawMode === 'grid') shapePress(p);
    else placeLinePoint(p);
  }

  // --- chains: straight, tangent arc, curve ---
  function startChain(p) {
    const t = clone(state.track), st = currentStyle();
    // starting on the open end of a piece continues it; anywhere else is a new piece
    const near = t.pieces.findIndex(pc => { const en = pieceEnd(pc); return en && Math.abs(en.x - p[0]) < 1e-6 && Math.abs(en.y - p[1]) < 1e-6; });
    let pi, before = null;
    if (near >= 0) { pi = near; before = pieceEnd(t.pieces[near]).dir; }
    else {
      const ids = new Set(t.pieces.map(q => q.id)); let n = t.pieces.length + 1; while (ids.has('p' + n)) n++;
      t.pieces.push({ id: 'p' + n, from: [p[0], p[1]], width: st.width, ink: st.ink, segs: [] });
      pi = t.pieces.length - 1;
    }
    ensureInk(t, st.ink);
    chain = { t, pi, fresh: near < 0, n0: t.pieces[pi].segs.length, first: [p[0], p[1]], pen: [p[0], p[1]], before, bend: null, dirs: [], typed: { len: '', ang: '', field: 'len' } };
    state.track = t;
    syncChain(); draw();
  }
  /** The segment the next press would add (for the preview and for placing it). */
  function nextSeg(p) {
    const piece = chain.t.pieces[chain.pi], st = currentStyle();
    const seg = newSeg(piece, st); delete seg.points;
    if (drawMode === 'arc') {
      const a = tangentArc(chain.pen, chain.before, p);
      if (a?.tooTight) return null;
      if (a) { seg.arc = [p[0], p[1]]; seg.bulge = Math.round(a.bulge * 1e6) / 1e6; return { seg, endDir: a.endDir, r: a.r }; }
    }
    if (drawMode === 'curve') {
      if (!chain.bend) return null;
      // one bend point: a quadratic curve through the pull of the bend point, stored as a cubic Bezier
      const b = chain.bend, p0 = chain.pen;
      const c1 = [p0[0] + 2 / 3 * (b[0] - p0[0]), p0[1] + 2 / 3 * (b[1] - p0[1])], c2 = [p[0] + 2 / 3 * (b[0] - p[0]), p[1] + 2 / 3 * (b[1] - p[1])];
      const r3 = v => Math.round(v * 1000) / 1000;
      seg.cubic = [[r3(c1[0]), r3(c1[1])], [r3(c2[0]), r3(c2[1])], [p[0], p[1]]];
      return { seg, endDir: Math.atan2(p[1] - b[1], p[0] - b[0]), r: cubicMinRadius(p0, c1, c2, p) };
    }
    seg.line = [p[0], p[1]];
    return { seg, endDir: Math.atan2(p[1] - chain.pen[1], p[0] - chain.pen[0]), r: Infinity };
  }
  function placeLinePoint(p) {
    if (!chain) { startChain(p); return; }
    const piece = chain.t.pieces[chain.pi];
    if (Math.hypot(p[0] - chain.pen[0], p[1] - chain.pen[1]) < 0.5 && !chain.bend) { finishChain(); return; } // same point again: done
    if (drawMode === 'curve' && !chain.bend) { chain.bend = [p[0], p[1]]; syncChain(); draw(); return; }
    const nx = nextSeg(p);
    if (!nx) { toast('Cung này quay gần trọn vòng: chọn điểm khác.'); return; }
    piece.segs.push(nx.seg);
    chain.dirs.push(chain.before);
    chain.before = nx.endDir; chain.pen = [p[0], p[1]]; chain.bend = null;
    chain.typed = { len: '', ang: '', field: 'len' };
    if (Math.hypot(p[0] - chain.first[0], p[1] - chain.first[1]) < 0.5) { finishChain(); return; } // closed loop
    forgetLines(state.track); syncChain(); draw();
  }
  function backPoint() {
    if (shape) { shape.pts.pop(); if (!shape.pts.length) shape = null; syncChain(); draw(); return; }
    if (!chain) return;
    if (chain.bend) { chain.bend = null; draw(); return; }
    const segs = chain.t.pieces[chain.pi].segs;
    if (segs.length <= chain.n0) { cancelChain(); return; }
    segs.pop();
    const e = pieceEnd(chain.t.pieces[chain.pi]);
    chain.pen = e ? [e.x, e.y] : chain.first;
    chain.before = chain.dirs.pop() ?? null;
    forgetLines(state.track); syncChain(); draw();
  }
  function cancelChain() { chain = null; state.track = JSON.parse(shownSnap); syncChain(); draw(); }
  function finishChain() {
    if (shape) { shape = null; syncChain(); draw(); }
    if (!chain) return;
    const c = chain; chain = null;
    const piece = c.t.pieces[c.pi];
    if (piece.segs.length === c.n0 && c.fresh) c.t.pieces.splice(c.pi, 1);
    syncChain();
    commit(c.t);
  }
  // On a phone the options drawer is closed while drawing, and on any touch screen the field may fill the screen:
  // "Lùi điểm" and "Xong nét" move right under the field
  const phoneWidth = matchMedia('(max-width: 600px), (pointer: coarse)');
  const chainHome = out('chainacts').parentElement;
  function placeChainActs() { (drawFull ? out('dfbottom') : phoneWidth.matches ? out('chainslot') : chainHome).append(out('chainacts')); if (penMode) syncPenChip(); }
  placeChainActs();
  phoneWidth.addEventListener('change', placeChainActs);
  function syncChain() {
    out('chainacts').hidden = !(chain || shape);
    if (tool === 'draw') showHint();
    syncDrawFull();
  }

  // ---------- touch screens: "Vẽ trên sân", the field over the whole screen ----------
  // Outside it one finger scrolls the page (the field is locked); inside it the page does not move and one finger
  // always works the tool, two fingers move and zoom the field. From the top: ✕, the tool in use (opens a sheet with
  // the tools, their options and the snap switches), undo, redo; the numbers strip (the hint while no finger is down);
  // the field; at the bottom, in reach of the thumb, Lùi điểm · Bắt (all snapping on or off) · Xong nét. No Fullscreen
  // API (an iPhone has none): a fixed layer. The phone's Back leaves it (a history entry), so does Esc.
  const stage = $('.stage');
  const sheetParts = [$('.main-tools'), $('#ar-opts'), out('snaprow')];
  const sheetHomes = sheetParts.map(el => { const mark = document.createComment(''); el.before(mark); return mark; });
  let optsWasOpen = false;
  function setDrawFull(on, fromHistory = false) {
    if (on === drawFull) return;
    cancelTouch();
    fingers.clear(); fingerAt = null; // no finger counts across the switch (the strip and the magnifier go)
    let finished = false;
    if (!on && (chain || shape)) {
      finished = !!(chain && chain.t.pieces[chain.pi]?.segs.length > chain.n0);
      finishChain();
    }
    drawFull = on;
    touchLocked = !on && touchScreen.matches;
    stage.classList.toggle('draw-full', on);
    document.documentElement.classList.toggle('no-scroll', on);
    $('.df-top').hidden = out('dfbottom').hidden = !on;
    if (on) {
      optsWasOpen = stage.classList.contains('opts-open');
      stage.classList.add('opts-open');
      for (const el of sheetParts) out('dfsheetbody').append(el);
      stage.setAttribute('role', 'dialog'); stage.setAttribute('aria-modal', 'true'); stage.setAttribute('aria-label', 'Vẽ trên sân');
      if (!fromHistory) history.pushState({ ...(history.state || {}), drawFull: ++dfMark }, '');
    } else {
      setSheet(false);
      sheetParts.forEach((el, i) => sheetHomes[i].after(el));
      stage.classList.toggle('opts-open', optsWasOpen);
      stage.removeAttribute('role'); stage.removeAttribute('aria-modal'); stage.removeAttribute('aria-label');
      if (!fromHistory && history.state?.drawFull === dfMark) history.back();
    }
    applyTouchLock(); placeChainActs(); syncPenChip(); syncDrawFull();
    refit(); syncStrip(); syncLoupe(null);
    if (finished) toast('Đã xong nét đang vẽ.'); // once the page is laid out again, so the notice sits over the field
    if (on) $('[data-act="dfclose"]').focus();
    else { canvas.scrollIntoView({ block: 'center' }); root.querySelector('[data-act="touchlock"]').focus({ preventScroll: true }); }
  }
  function setSheet(open) {
    $('.df-sheet').hidden = $('.df-scrim').hidden = !open;
    $('[data-act="dfsheet"]').setAttribute('aria-expanded', String(open));
    if (open) $('[data-act="dfsheetclose"]').focus();
  }
  const TOOL_NAMES = { draw: 'Vẽ', edit: 'Sửa', erase: 'Tẩy', start: 'Xe', finish: 'Đích', obstacle: 'Vật cản', lamp: 'Đèn' };
  /** The name of the tool in use on the top bar; the bottom bar: the drawing buttons, or a way to this tool's options. */
  function syncDrawFull() {
    if (!drawFull) return;
    const mode = DRAW_MODES.find(m => m.mode === drawMode);
    // (with the pen's button on the top bar there is room only for the short name)
    out('dftool').textContent = tool === 'draw' ? (penMode ? (mode ? mode.text : 'Vẽ') : `Vẽ · ${mode ? mode.text : ''}`) : TOOL_NAMES[tool];
    out('dfbottom').classList.toggle('drawing', tool === 'draw');
    const idle = !(chain || shape);
    for (const b of out('chainacts').querySelectorAll('button')) b.setAttribute('aria-disabled', String(idle));
    syncDfCtx();
  }
  // The bottom bar of the other tools: their own buttons (the same ones as in the options, pressed for you), and arrows
  // that move the chosen thing 10 mm (the arrow keys of a keyboard), so nothing needs a drag (WCAG 2.5.7).
  const ARROWS = [['ArrowLeft', '←', 'Dời sang trái 10 mm'], ['ArrowUp', '↑', 'Dời lên 10 mm'], ['ArrowDown', '↓', 'Dời xuống 10 mm'], ['ArrowRight', '→', 'Dời sang phải 10 mm']];
  let dfCtxKey = '';
  function syncDfCtx() {
    const box = out('dfctx'), item = sel && listOf(state.track, sel.kind)[sel.i];
    let acts = [], arrows = false;
    if (tool === 'edit' && editSel) acts = [['[data-act="es-del"]', 'Xoá đoạn này']];
    else if (tool === 'edit' && editThing === 'start') { acts = [['[data-rot="-15"]', '⟲ 15°', 'Xoay trái 15°'], ['[data-rot="15"]', '⟳ 15°', 'Xoay phải 15°']]; arrows = true; }
    else if (tool === 'edit' && editThing === 'finish' && state.track.finish) { acts = [['[data-frot="-15"]', '⟲ 15°', 'Xoay trái 15°'], ['[data-frot="15"]', '⟳ 15°', 'Xoay phải 15°'], ['[data-act="delfinish"]', 'Xoá', 'Xoá đích']]; arrows = true; }
    else if (tool === 'edit' && item) { acts = [['[data-act="delsel"]', 'Xoá', sel.kind === 'lamp' ? 'Xoá đèn này' : 'Xoá vật cản này']]; arrows = true; }
    else if (tool === 'erase') acts = [['[data-erase="seg"]', 'Một đoạn', 'pressed'], ['[data-erase="piece"]', 'Cả vạch', 'pressed']];
    else if (tool === 'start') { acts = [['[data-rot="-15"]', '⟲ 15°', 'Xoay trái 15°'], ['[data-rot="15"]', '⟳ 15°', 'Xoay phải 15°']]; arrows = true; }
    else if (tool === 'finish' && state.track.finish) { acts = [['[data-frot="-15"]', '⟲ 15°', 'Xoay trái 15°'], ['[data-frot="15"]', '⟳ 15°', 'Xoay phải 15°'], ['[data-act="delfinish"]', 'Xoá', 'Xoá đích']]; arrows = true; }
    else if ((tool === 'lamp' || tool === 'obstacle') && item) { acts = [['[data-act="delsel"]', 'Xoá', sel.kind === 'lamp' ? 'Xoá đèn này' : 'Xoá vật cản này']]; arrows = true; }
    const key = JSON.stringify([tool, acts, arrows, acts.map(a => a[2] === 'pressed' ? $(a[0]).getAttribute('aria-pressed') : '')]);
    out('dfbottom').classList.toggle('has-ctx', acts.length > 0);
    if (key === dfCtxKey) return;
    dfCtxKey = key;
    box.innerHTML = acts.map(([q, text, how], i) => `<button type="button" data-proxy="${i}"${how === 'pressed' ? ` aria-pressed="${$(q).getAttribute('aria-pressed')}"` : how ? ` aria-label="${how}"` : ''}>${text}</button>`).join('')
      + (arrows ? ARROWS.map(([k, a, label]) => `<button type="button" class="df-arrow" data-key="${k}" aria-label="${label}">${a}</button>`).join('') : '');
    box.querySelectorAll('[data-proxy]').forEach(b => { b.onclick = () => { $(acts[b.dataset.proxy][0]).click(); dfCtxKey = ''; syncDfCtx(); }; });
    box.querySelectorAll('[data-key]').forEach(b => { b.onclick = () => canvas.dispatchEvent(new KeyboardEvent('keydown', { key: b.dataset.key, bubbles: true, cancelable: true })); });
  }
  $('[data-act="dfclose"]').onclick = () => setDrawFull(false);
  $('[data-act="dfsheet"]').onclick = () => setSheet($('.df-sheet').hidden);
  $('[data-act="dfopts"]').onclick = () => setSheet(true);
  $('[data-act="dfsheetclose"]').onclick = () => { setSheet(false); $('[data-act="dfsheet"]').focus(); };
  $('[data-act="dfscrim"]').onclick = () => setSheet(false);
  $('[data-act="dfundo"]').onclick = () => $('[data-act="undo"]').click();
  $('[data-act="dfredo"]').onclick = () => $('[data-act="redo"]').click();
  // choosing a tool or a way of drawing closes the sheet (after the choice is made)
  out('dfsheetbody').addEventListener('click', (e) => { if (drawFull && e.target.closest('[data-tool], [data-mode]')) setTimeout(() => setSheet(false)); });
  // each time in gets its own mark: a page reloaded while inside keeps an old mark in its history entry
  let dfMark = 0;
  if (history.state?.drawFull) history.replaceState({ ...history.state, drawFull: 0 }, '');
  addEventListener('popstate', () => { if (drawFull && history.state?.drawFull !== dfMark) setDrawFull(false, true); });
  document.addEventListener('keydown', (e) => {
    if (!drawFull || e.key !== 'Escape') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!$('.df-sheet').hidden) setSheet(false); else setDrawFull(false);
  }, true);
  // keyboard focus stays inside while the layer covers the page
  document.addEventListener('focusin', (e) => { if (drawFull && !stage.contains(e.target)) $('[data-act="dfclose"]').focus(); });
  // the snap master switch: off = free, as holding Shift with a mouse
  $('[data-act="snapall"]').onclick = (e) => {
    snapAll = !snapAll;
    e.currentTarget.setAttribute('aria-pressed', String(snapAll));
    out('snapall').textContent = snapAll ? 'Bắt: bật' : 'Bắt: tắt';
    draw();
  };
  globalThis.visualViewport?.addEventListener('resize', () => { if (drawFull) refit(); });

  // --- shapes: circle (centre, radius), grid (corner, width + direction, depth) ---
  function shapeParts(p) {
    const s0 = shape.pts[0];
    if (shape.kind === 'circle') {
      const step = snaps.length ? lengthStep : (snaps.grid && gridStep) ? gridStep : 1;
      const r = Math.max(step, Math.round(Math.hypot(p[0] - s0[0], p[1] - s0[1]) / step) * step);
      return { circle: { center: [s0[0], s0[1]], r_mm: r } };
    }
    const [cu, cv] = cellSize();
    const a = shape.pts[1] || p;
    const ang = Math.atan2(a[1] - s0[1], a[0] - s0[0]);
    const cols = Math.max(1, Math.round(Math.hypot(a[0] - s0[0], a[1] - s0[1]) / cu));
    let rows = 1, origin = [s0[0], s0[1]];
    if (shape.pts[1]) {
      const d = -(p[0] - s0[0]) * Math.sin(ang) + (p[1] - s0[1]) * Math.cos(ang); // across, + = left of the width
      rows = Math.max(1, Math.round(Math.abs(d) / cv));
      if (d < 0) origin = [Math.round((s0[0] + Math.sin(ang) * rows * cv) * 1000) / 1000, Math.round((s0[1] - Math.cos(ang) * rows * cv) * 1000) / 1000];
    }
    return { grid: { origin, angle_deg: Math.round(ang * 180 / Math.PI * 1000) / 1000, cell_mm: cu, ...(cv !== cu ? { cell_w_mm: cv } : {}), cols, rows } };
  }
  function shapePress(p) {
    if (!shape) { shape = { kind: drawMode, pts: [[p[0], p[1]]] }; syncChain(); draw(); return; }
    const need = shape.kind === 'circle' ? 2 : 3;
    if (shape.pts.length + 1 < need) { shape.pts.push([p[0], p[1]]); showHint(); draw(); return; }
    const t = clone(state.track), st = currentStyle();
    const ids = new Set(t.pieces.map(q => q.id)), pre = shape.kind === 'circle' ? 'c' : 'g';
    let n = 1; while (ids.has(pre + n)) n++;
    const piece = { id: pre + n, ...shapeParts(p), width: st.width, ink: st.ink, style: st.style === 'none' ? 'solid' : st.style };
    if (piece.style === 'dashed') { piece.dash = 40; piece.gap = 30; }
    ensureInk(t, st.ink);
    t.pieces.push(piece);
    shape = null; syncChain();
    commit(t);
  }
  // Cell of the next grid: length along the first two presses x width across, typed in 1 mm steps. The lock between the
  // two boxes (closed: width follows length, a square cell; open: each its own) is the padlock of drawing programs.
  const cellOf = k => Math.max(50, Math.min(1000, Math.round(Number(val(k).value) || 200)));
  const cellSize = () => [cellOf('cellu'), cellOf('cellv')];
  let cellLock = true;
  function syncCellLock() {
    const b = $('[data-act="celllock"]');
    b.innerHTML = `${icon(cellLock ? 'lock' : 'lock-open')}<span class="sr">Khoá rộng bằng dài</span>`;
    b.setAttribute('aria-pressed', String(cellLock));
    b.title = cellLock ? 'Đang khoá: rộng luôn bằng dài (ô vuông). Bấm để mở khoá, nhập riêng.' : 'Đang mở: dài và rộng nhập riêng. Bấm để khoá (rộng bằng dài).';
  }
  $('[data-act="celllock"]').onclick = () => {
    cellLock = !cellLock;
    if (cellLock) val('cellv').value = val('cellu').value;
    syncCellLock(); draw();
  };
  val('cellu').addEventListener('input', () => { if (cellLock) val('cellv').value = val('cellu').value; draw(); });
  val('cellv').addEventListener('input', () => { if (cellLock) val('cellu').value = val('cellv').value; draw(); });
  for (const k of ['cellu', 'cellv']) val(k).addEventListener('change', () => { val(k).value = String(cellOf(k)); if (cellLock) val(k === 'cellu' ? 'cellv' : 'cellu').value = val(k).value; });
  syncCellLock();

  // A finger acts on release: right after a drag on the field the browser may take the next tap to stop the "fling"
  // and send no click for about a second. The click that may still follow is then ignored; mouse and keys use click.
  // Any click at that spot shortly after is swallowed too, whatever is there by then (the buttons hide when done).
  let swallow = { until: -1e9, x: 0, y: 0 };
  root.addEventListener('click', (e) => {
    if (e.timeStamp < swallow.until && Math.hypot(e.clientX - swallow.x, e.clientY - swallow.y) < 40) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  for (const [act, run] of [['backpt', backPoint], ['donechain', finishChain]]) {
    const b = $(`[data-act="${act}"]`);
    let tappedAt = -1e9;
    b.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' || b.hidden) return;
      const r = b.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return; // slid off: no press
      tappedAt = e.timeStamp; swallow = { until: e.timeStamp + 400, x: e.clientX, y: e.clientY }; run();
    });
    b.addEventListener('click', (e) => {
      if (e.timeStamp - tappedAt < 1500) return; // the same tap, already done on release
      run(); canvas.focus();
    });
  }
  // the browser's menu never opens on the field (in every tool); while drawing by presses a right press takes a point back
  canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); if (clickMode()) backPoint(); });
  // keys while drawing by presses (unless a text box has the focus)
  document.addEventListener('keydown', (e) => {
    if (root.hidden || !clickMode() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const k = e.key;
    if (shape) {
      if (k === 'Escape') { e.preventDefault(); shape = null; syncChain(); draw(); }
      else if (k === 'Backspace') { e.preventDefault(); backPoint(); }
      return;
    }
    if (!chain) {
      if (k === 'Escape') { lineHover = null; draw(); }
      // keyboard drawing: Enter on the focused field starts a straight line at the last open end (or at the car)
      if (k === 'Enter' && drawMode === 'line' && document.activeElement === canvas) {
        e.preventDefault();
        const ends = state.track.pieces.map(pieceEnd).filter(Boolean), last = ends.at(-1);
        const p0 = last ? [last.x, last.y] : [state.track.start.x, state.track.start.y];
        startChain(p0);
        lineHover = { ...linePoint(null, p0[0], p0[1]), px: view.px(p0[0], p0[1])[0], py: view.px(p0[0], p0[1])[1] };
        out('measure').setAttribute('aria-live', 'polite');
        toast('Vẽ bằng bàn phím: gõ độ dài (mm), Tab rồi gõ góc quay (°), Enter để đặt điểm; Esc để xong.');
        draw();
      }
      return;
    }
    const ty = chain.typed, typing = drawMode === 'line';
    if (typing && (/^[0-9]$/.test(k) || ((k === '.' || k === ',') && !ty[ty.field].includes('.')) || (k === '-' && ty.field === 'ang' && !ty.ang))) {
      e.preventDefault(); ty[ty.field] += k === ',' ? '.' : k; draw(); return;
    }
    if (typing && k === 'Tab') { e.preventDefault(); ty.field = ty.field === 'len' ? 'ang' : 'len'; draw(); return; }
    if (k === 'Backspace') { e.preventDefault(); if (ty[ty.field]) { ty[ty.field] = ty[ty.field].slice(0, -1); draw(); } else backPoint(); return; }
    if (k === 'Escape') { e.preventDefault(); if (ty.len || ty.ang) { chain.typed = { len: '', ang: '', field: 'len' }; draw(); } else finishChain(); return; }
    if (k === 'Enter') {
      e.preventDefault();
      const L = parseFloat(ty.len);
      if (typing && L > 0) {
        const hoverDir = lineHover && lineHover.len ? lineHover.dir * Math.PI / 180 : (chain.before ?? 0);
        const p = typedPoint(chain.pen, chain.before, L, ty.ang === '' || ty.ang === '-' ? null : parseFloat(ty.ang), hoverDir);
        placeLinePoint([p.x, p.y]);
      } else finishChain();
    }
  });

  /** Radius words for the bubble, with the tight-turn note and the robot's eye distance. */
  function radiusText(r) {
    if (!isFinite(r)) return '';
    const eyes = Math.max(0, ...state.robot.parts.filter(c => c.type === 'ir-array').map(c => c.forward_mm || 0));
    let t = ` · R ${Math.round(r)} mm`;
    if (r < R_WARN) t += ' · cua quá gắt (luật thi: R ≥ 75 mm)';
    else if (r < R_NOTE) t += ' · cua gắt (nên R ≥ 100 mm)';
    if (eyes && r < eyes) t += ` · nhỏ hơn khoảng mắt–trục bánh (${Math.round(eyes)} mm)`;
    return t;
  }
  /** Preview of the next segment or shape at the snapped pointer, the snap mark and the measuring bubble. */
  function drawLinePreview() {
    let h = lineHover;
    const st = currentStyle(), w = Math.max(1, st.width * view.scale);
    // a typed length (and turn) shows where the point will go, not where the pointer is
    if (chain && drawMode === 'line' && chain.typed.len && parseFloat(chain.typed.len) > 0) {
      const ty = chain.typed, L = parseFloat(ty.len);
      const p = typedPoint(chain.pen, chain.before, L, ty.ang === '' || ty.ang === '-' ? null : parseFloat(ty.ang), h.len ? h.dir * Math.PI / 180 : (chain.before ?? 0));
      const dir = Math.atan2(p.y - chain.pen[1], p.x - chain.pen[0]) * 180 / Math.PI;
      const turn = chain.before === null ? null : ((dir - chain.before * 180 / Math.PI) % 360 + 540) % 360 - 180;
      h = { ...h, x: p.x, y: p.y, len: L, dir, turn, kind: 'typed' };
    }
    const [mx, my] = view.px(h.x, h.y);
    const P = q => view.px(q[0], q[1]);
    let text, extra = '';
    if (chain) {
      const nx = (drawMode !== 'curve' || chain.bend) ? nextSeg([h.x, h.y]) : null;
      if (drawMode === 'curve' && !chain.bend) { const [ax, ay] = P(chain.pen); view.previewLine(ax, ay, mx, my, 2, 'solid'); }
      else if (nx && !nx.seg.line) {
        const run = flattenPiece({ from: chain.pen, segs: [nx.seg] })[0];
        view.previewPath(run.pts.map(P), w, st.style);
        if (chain.bend) { const [bx, by] = P(chain.bend); view.snapMark(bx, by, true); }
        extra = radiusText(nx.r);
      } else { const [ax, ay] = P(chain.pen); view.previewLine(ax, ay, mx, my, w, st.style); }
      const ty = chain.typed, cur = f => (ty.field === f && drawMode === 'line' && !coarse.matches ? '▌' : ''); // a phone types no lengths here
      const len = ty.len ? `${ty.len}${cur('len')}` : `${Math.round(h.len || 0)}${cur('len')}`;
      const turnVal = ty.ang ? ty.ang : h.turn === null || h.turn === undefined ? Math.round(h.dir || 0) : Math.round(h.turn);
      const turn = chain.before === null ? `Hướng ${turnVal}${cur('ang')}°` : `Quay ${turnVal > 0 && !ty.ang ? '+' : ''}${turnVal}${cur('ang')}°`;
      const lenSnap = h.kind === 'angle' && snaps.length && !ty.len ? ` · bắt ${lengthStep} mm` : '';
      const kindText = h.kind === 'length' ? `bắt ${lengthStep} mm` : KIND_TEXT[h.kind];
      if (drawMode === 'line') text = `Dài ${len} mm · ${turn} · ${kindText}${lenSnap}`;
      else if (drawMode === 'arc') text = (chain.before === null ? `Đoạn đầu là đoạn thẳng (từ điểm thứ hai mới nối cong) · Dài ${len} mm` : nx ? `Cung nối tiếp` : 'Cung quay gần trọn vòng') + `${extra} · ${kindText}`;
      else text = (chain.bend ? 'Bấm điểm cuối của đường cong' : 'Bấm điểm uốn') + `${extra} · ${kindText}`;
      // a second line says how to finish: the stroke goes on press after press until the user ends it
      // (a chain always holds at least its first point, so there is always one to take back); a touch screen shows the
      // "Lùi điểm" and "Xong nét" buttons instead
      if (!coarse.matches) text += '\nXong nét: Enter hoặc bấm đúp\nLùi điểm: chuột phải hoặc Backspace';
    } else if (shape) {
      const parts = shapeParts([h.x, h.y]), piece = { ...parts, width: st.width, ink: st.ink, style: 'solid' };
      for (const run of flattenPiece(piece)) view.previewPath(run.pts.map(P), w, st.style === 'none' ? 'solid' : st.style);
      if (shape.kind === 'circle') text = `Tròn${radiusText(parts.circle.r_mm)}`; // radiusText starts with " · R … mm"
      else {
        const g = parts.grid;
        const [cu, cv] = gridCell(g);
        text = `${g.cols} × ${g.rows} ô ${cu} × ${cv} mm · cả lưới ${g.cols * cu} × ${g.rows * cv} mm · ${shape.pts.length === 1 ? 'bấm để chốt chiều dài' : 'bấm để chốt chiều rộng'}`;
      }
    } else {
      text = { line: 'Bấm để đặt điểm đầu', arc: 'Bấm để đặt điểm đầu (bấm ở ô đỏ để nối cong từ vạch có sẵn)', curve: 'Bấm để đặt điểm đầu',
        circle: 'Bấm để đặt tâm', grid: 'Bấm để đặt góc lưới' }[drawMode] + ` · ${KIND_TEXT[h.kind]}`;
    }
    // the angle snap shows the heading it holds as a ray from the last point
    const pen = chain ? (chain.bend || chain.pen) : shape?.pts.at(-1);
    if (h.kind === 'angle' && pen) { const [ax, ay] = P(pen); view.angleRay(ax, ay, mx, my); }
    view.snapMark(mx, my, h.kind !== 'free', h.kind);
    measureOut(text, h.px + 16, h.py + 18);
    out('measure').textContent = text.replaceAll('\n', '. ');
  }

  // ---------- eraser: a segment, a whole piece, or a thing on the field; one undo step each ----------
  // A segment is what one press drew (a straight edge, an arc, a curve, a free-hand stroke). Erasing one in the middle
  // of a line splits it in two. Circles and grids are erased whole: a grid is one object you can resize with its
  // handles, cutting single lines out of it would turn it into loose lines and lose that.
  let eraseHover = null, wholePiece = false;
  const ERASE_PX = 10, ERASE_TOUCH_PX = 16; // reach of the eraser around the pointer: wider under a finger
  // the second line of the hint (shortcuts and details) opens on demand: a tooltip alone is out of reach by touch
  $('[data-act="hintmore"]').onclick = (ev) => {
    const open = out('hint2').hidden; out('hint2').hidden = !open; ev.currentTarget.setAttribute('aria-expanded', String(open));
  };
  $('[data-act="snaphelp"]').onclick = (ev) => {
    const box = $('#ar-snaphelp'), open = box.hidden; box.hidden = !open; ev.currentTarget.setAttribute('aria-expanded', String(open));
  };
  // phone: the options and snapping rows fold away behind one button, so the field shows on the first screen
  $('[data-act="optstoggle"]').onclick = (ev) => {
    const open = root.querySelector('.stage').classList.toggle('opts-open');
    ev.currentTarget.setAttribute('aria-expanded', String(open));
  };
  root.querySelectorAll('[data-erase]').forEach(b => b.addEventListener('click', () => {
    wholePiece = b.dataset.erase === 'piece';
    root.querySelectorAll('[data-erase]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  }));
  /** What a press at (x, y) would erase, with the shape to light up: {kind, pi?, si?, i?, mark}. */
  function eraseTarget(e, x, y, px, py, linesOnly = false) {
    const t = state.track, whole = !linesOnly && wholePiece;
    if (!linesOnly && t.finish && view.finishHit(t.finish, x, y)) return { kind: 'finish', mark: { finish: t.finish } };
    const li = linesOnly ? -1 : (t.lights || []).findIndex(L => { const [cx, cy] = view.px(L.x, L.y); return pxDist(px, py, cx, cy) <= grabPx(); });
    if (li >= 0) return { kind: 'lamp', i: li, mark: { lamp: t.lights[li] } };
    const runs = flattenTrack(t);
    if (runs.length) {
      const tol = (isFinger(e) ? ERASE_TOUCH_PX : ERASE_PX) / view.scale;
      const n = new LineIndex(runs).nearest(x, y, tol + 25);
      if (n.dist !== Infinity) {
        const run = runs[n.run], st = run.seg[n.i];
        if (n.dist <= tol + (st?.width ?? 20) / 2) {
          const pi = run.piece, piece = t.pieces[pi], si = run.src[n.i];
          if (whole || si < 0 || piece.grid || piece.circle) return { kind: 'piece', pi, mark: { runs: flattenPiece(piece) } };
          return { kind: 'seg', pi, si, mark: { runs: flattenPiece({ ...piece, from: segStarts(piece)[si], segs: [piece.segs[si]] }) } };
        }
      }
    }
    const oi = linesOnly ? -1 : hitItem(t, 'obstacle', x, y);
    if (oi >= 0) return { kind: 'obstacle', i: oi, mark: { obstacle: t.obstacles[oi] } };
    // the start car is never erased (a field always has one): a press on it only says so
    if (!linesOnly && t.start && view.robotHit(state.robot, startPose(), x, y, isFinger(e) ? 0 : 8)) return { kind: 'start', mark: null };
    return null;
  }
  function eraseAt(e, x, y, px, py, target = eraseTarget(e, x, y, px, py)) {
    if (!target) return;
    if (target.kind === 'start') { toast('Xe xuất phát không xoá được, chỉ dời được (bằng Sửa hoặc Xe).'); return; }
    let t;
    if (target.kind === 'seg') t = eraseSegment(state.track, target.pi, target.si);
    else if (target.kind === 'piece') t = erasePiece(state.track, target.pi);
    else {
      t = clone(state.track);
      if (target.kind === 'finish') delete t.finish;
      else if (target.kind === 'lamp') t.lights.splice(target.i, 1);
      else t.obstacles.splice(target.i, 1);
    }
    eraseHover = null; sel = null;
    commit(t);
    const what = { seg: 'một đoạn vạch', piece: 'cả vạch', finish: 'đích', lamp: 'đèn', obstacle: 'vật cản' }[target.kind];
    toast(`Đã xoá ${what}.`);
  }

  // ---------- edit: choose a segment and change its style, ink, width (e.g. turn a gap back into a line) ----------
  let editSel = null; // {pi, si} (si = -1: a circle or a grid, the whole piece)
  function editSelTarget(e, x, y, px, py) {
    const t = eraseTarget(e, x, y, px, py, true); // a finger reaches a little wider
    return t && (t.kind === 'seg' || t.kind === 'piece') ? { pi: t.pi, si: t.kind === 'seg' ? t.si : -1, mark: t.mark } : null;
  }
  function selObj(t = state.track) {
    if (!editSel) return null;
    const p = t.pieces[editSel.pi];
    if (!p) return null;
    return editSel.si < 0 ? p : p.segs?.[editSel.si] ? { seg: p.segs[editSel.si], piece: p } : null;
  }
  function selRuns() {
    const p = state.track.pieces[editSel.pi];
    return editSel.si < 0 ? flattenPiece(p) : flattenPiece({ ...p, from: segStarts(p)[editSel.si], segs: [p.segs[editSel.si]] });
  }
  function syncEditSel() {
    const o = selObj();
    if (!o) editSel = null;
    out('esprops').hidden = !editSel;
    out('esinfo').hidden = !!editSel;
    syncDrawFull();
    if (!o) return;
    const seg = o.seg || {}, piece = o.piece || o;
    val('es-style').value = seg.style || piece.style || 'solid';
    val('es-ink').value = seg.ink ?? piece.ink ?? 'black';
    esWeightMenu.set(seg.width ?? piece.width ?? 20);
  }
  function editSetProp(k, v) {
    const t = clone(state.track), o = selObj(t);
    if (!o) return;
    const target = o.seg || o;
    if (k === 'style') {
      target.style = v;
      if (v === 'dashed') { target.dash = target.dash || 40; target.gap = target.gap || 30; } else { delete target.dash; delete target.gap; }
    } else if (k === 'ink') { target.ink = v; ensureInk(t, v); }
    else target.width = Math.max(10, Math.min(40, Math.round(Number(v) || 20)));
    commit(t);
  }
  val('es-style').onchange = () => editSetProp('style', val('es-style').value);
  val('es-ink').onchange = () => editSetProp('ink', val('es-ink').value);
  esWeightMenu.on(v => editSetProp('width', v));
  $('[data-act="es-del"]').onclick = () => {
    if (!editSel) return;
    const t = editSel.si < 0 ? erasePiece(state.track, editSel.pi) : eraseSegment(state.track, editSel.pi, editSel.si);
    editSel = null; commit(t); toast('Đã xoá đoạn đã chọn.');
  };

  // ---------- edit handles: drag a point, an arc's bow, a curve's handle, a circle, a grid ----------
  let editHover = null;
  const HANDLE_PX = 10, HANDLE_TOUCH_PX = 22; // pick distance: wider for a finger
  const handlePx = () => (coarse.matches ? HANDLE_TOUCH_PX : HANDLE_PX);
  /** Every handle of every piece: {type, pi, si?, vi?, x, y, shape: 'square' | 'round' | 'diamond', from?: [x, y]}. */
  function editHandles(t) {
    const out = [];
    t.pieces.forEach((p, pi) => {
      if (p.circle) {
        const c = p.circle;
        out.push({ type: 'cc', pi, x: c.center[0], y: c.center[1], shape: 'square' });
        out.push({ type: 'cr', pi, x: c.center[0] + c.r_mm, y: c.center[1], shape: 'round' });
        return;
      }
      if (p.grid) {
        const g = p.grid, a = (g.angle_deg || 0) * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
        const [cu, cv] = gridCell(g);
        const at = (i, j) => [g.origin[0] + ux * i * cu - uy * j * cv, g.origin[1] + uy * i * cu + ux * j * cv];
        out.push({ type: 'go', pi, x: g.origin[0], y: g.origin[1], shape: 'square' });
        const f = at(g.cols, g.rows); out.push({ type: 'gf', pi, x: f[0], y: f[1], shape: 'round' });
        const c = at(1, 0); out.push({ type: 'gc', pi, x: c[0], y: c[1], shape: 'diamond' });
        const w = at(0, 1); out.push({ type: 'gw', pi, x: w[0], y: w[1], shape: 'diamond' });
        return;
      }
      const starts = segStarts(p);
      (p.segs || []).forEach((sg, si) => {
        if (sg.arc) { const m = arcMiddle(starts[si], sg.arc, sg.bulge || 0); out.push({ type: 'mid', pi, si, x: m[0], y: m[1], shape: 'round' }); }
        if (sg.cubic) {
          out.push({ type: 'c1', pi, si, x: sg.cubic[0][0], y: sg.cubic[0][1], shape: 'diamond', from: starts[si] });
          out.push({ type: 'c2', pi, si, x: sg.cubic[1][0], y: sg.cubic[1][1], shape: 'diamond', from: sg.cubic[2] });
        }
      });
      for (const v of vertices(p)) out.push({ type: 'v', pi, vi: v.vi, x: v.x, y: v.y, shape: 'square' });
    });
    return out;
  }
  // On a touch screen only the selected piece shows its handles (tap a line first): on a small field the handles of
  // pieces close together would overlap under a finger. With a mouse, every handle as before.
  const shownHandles = t => (!coarse.matches ? editHandles(t) : editSel ? editHandles(t).filter(h => h.pi === editSel.pi) : []);
  function handleAt(px, py) {
    let best = null, bd = handlePx();
    for (const h of shownHandles(state.track)) {
      const [hx, hy] = view.px(h.x, h.y), d = pxDist(px, py, hx, hy);
      if (d <= bd) { bd = d; best = h; }
    }
    return best;
  }
  /** Measuring bubble while dragging a handle: what is being changed, in numbers, and what it snaps to. */
  function handleText(d) {
    const mm = v => `${Math.round(v)} mm`, snapTxt = d.ptr.snap ? ` · ô ${gridStep} mm` : ' · tự do';
    if (d.kind === 'box') {
      const pts = d.t.obstacles[d.i].points, w = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), h = Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]);
      const ang = Math.round(Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]) * 180 / Math.PI);
      return d.h.hd.type === 'turn' ? `Góc ${ang}°${d.ptr.snap ? ' · bước 15°' : ' · tự do'}` : `${mm(w)} × ${mm(h)}${snapTxt}`;
    }
    const h = d.h, p = d.t.pieces[h.pi];
    if (!p) return '';
    if (h.type === 'v') {
      const v = vertices(p), k = v.findIndex(q => q.vi === h.vi), here = v[k], prev = v[k - 1], next = v[k + 1];
      const seg = (a, b, sg) => (a && b && sg?.line ? ` · đoạn ${mm(Math.hypot(b.x - a.x, b.y - a.y))}` : '');
      return `Điểm x ${mm(here.x)}, y ${mm(here.y)}${seg(prev, here, p.segs[h.vi])}${seg(here, next, p.segs[h.vi + 1])}${snapTxt}`;
    }
    if (h.type === 'mid') { const sg = p.segs[h.si], g = arcGeometry(segStarts(p)[h.si], sg.arc, sg.bulge || 0); return g ? `Cung${radiusText(g.r)}` : 'Thẳng (không cong)'; }
    if (h.type === 'c1' || h.type === 'c2') { const sg = p.segs[h.si], r = cubicMinRadius(segStarts(p)[h.si], sg.cubic[0], sg.cubic[1], sg.cubic[2]); return `Đường cong · R nhỏ nhất ${isFinite(r) ? mm(r) : '∞'}${radiusText(r)}`; }
    if (h.type === 'cc') return `Tâm x ${mm(p.circle.center[0])}, y ${mm(p.circle.center[1])}${snapTxt}`;
    if (h.type === 'cr') return `Vòng tròn${radiusText(p.circle.r_mm)}`;
    const g = p.grid;
    if (h.type === 'go') return `Góc lưới x ${mm(g.origin[0])}, y ${mm(g.origin[1])}${snapTxt}`;
    const [cu, cv] = gridCell(g);
    if (h.type === 'gf') return `${g.cols} × ${g.rows} ô · ${mm(g.cols * cu)} × ${mm(g.rows * cv)}`;
    return `Ô dài ${mm(cu)} × rộng ${mm(cv)}`;
  }
  /** The track with handle h dragged to p (from the track as it was when the drag started). */
  function applyHandle(h, base, p, e) {
    p = [Math.max(0, Math.min(base.size.w, p[0])), Math.max(0, Math.min(base.size.h, p[1]))];
    const piece = base.pieces[h.pi];
    if (h.type === 'v') return moveVertex(base, h.pi, h.vi, p);
    if (h.type === 'mid') return setBulge(base, h.pi, h.si, bulgeThrough(segStarts(piece)[h.si], piece.segs[h.si].arc, p));
    if (h.type === 'c1' || h.type === 'c2') { const t = clone(base); t.pieces[h.pi].segs[h.si].cubic[h.type === 'c1' ? 0 : 1] = p; return t; }
    if (h.type === 'cc') return patchShape(base, h.pi, { center: p });
    if (h.type === 'cr') {
      const c = piece.circle.center, step = gridOn(e) ? gridStep : 1;
      return patchShape(base, h.pi, { r_mm: Math.max(step, Math.round(Math.hypot(p[0] - c[0], p[1] - c[1]) / step) * step) });
    }
    const g = piece.grid, a = (g.angle_deg || 0) * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
    if (h.type === 'go') return patchShape(base, h.pi, { origin: p });
    const du = (p[0] - g.origin[0]) * ux + (p[1] - g.origin[1]) * uy, dv = -(p[0] - g.origin[0]) * uy + (p[1] - g.origin[1]) * ux;
    const [cu, cv] = gridCell(g), step = gridOn(e) ? gridStep : 1;
    const size = d => Math.max(50, Math.min(1000, Math.round(d / step) * step));
    if (h.type === 'gf') return patchShape(base, h.pi, { cols: Math.max(1, Math.round(du / cu)), rows: Math.max(1, Math.round(dv / cv)) });
    // 'gc': cell length (a square cell stays square); 'gw': cell width (the cell becomes a rectangle)
    if (h.type === 'gc') return patchShape(base, h.pi, { cell_mm: size(du) });
    const t = patchShape(base, h.pi, { cell_w_mm: size(dv) });
    if (t.pieces[h.pi].grid.cell_w_mm === cu) delete t.pieces[h.pi].grid.cell_w_mm;
    return t;
  }

  // ---------- boxes: handles to resize (edges, corners) and turn, shown near the box under the pointer ----------
  let boxHover = -1;
  const BOX_NEAR_PX = 14;
  /** Box under or near the pointer (inside, or within a few pixels of an edge), or -1. */
  function boxNear(x, y, px, py) {
    const obs = state.track.obstacles || [];
    const inside = hitItem(state.track, 'obstacle', x, y);
    if (inside >= 0) return inside;
    for (let i = obs.length - 1; i >= 0; i--) {
      for (const hd of boxHandles(obs[i].points, 30 / view.scale)) {
        const [hx, hy] = view.px(hd.xy[0], hd.xy[1]);
        if (pxDist(px, py, hx, hy) <= Math.max(BOX_NEAR_PX, handlePx())) return i;
      }
    }
    return -1;
  }
  /** Boxes whose handles show: the one chosen and the one under the pointer. */
  const boxesShown = () => [...new Set([sel?.kind === 'obstacle' ? sel.i : -1, tool === 'obstacle' ? boxHover : -1].filter(i => i >= 0 && state.track.obstacles?.[i]))];
  function boxHandleList() {
    const out = [];
    for (const i of boxesShown()) {
      for (const hd of boxHandles(state.track.obstacles[i].points, 30 / view.scale)) {
        out.push({ type: 'box', pi: i, vi: `${hd.type}${hd.sx}${hd.sy}`, hd, x: hd.xy[0], y: hd.xy[1], shape: hd.type === 'turn' ? 'round' : hd.type === 'corner' ? 'square' : 'diamond', from: hd.from });
      }
    }
    return out;
  }
  function boxHandleAt(px, py) {
    let best = null, bd = handlePx();
    for (const h of boxHandleList()) {
      const [hx, hy] = view.px(h.x, h.y), d = pxDist(px, py, hx, hy);
      if (d <= bd) { bd = d; best = h; }
    }
    return best;
  }

  let drag = null;
  applyTouchLock(); // 'none' (draw) or 'pan-y' (a locked field on a touch screen)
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
    // a finger has no hover: the preview and its numbers jump to where it lands
    if (clickMode()) { lineDown(e, px, py); if (e.pointerType !== 'mouse') lineMove(e, x, y, px, py); return; }
    // the eraser: a mouse press erases at once (it showed what while hovering); a finger lights up what it would erase,
    // follows the finger, and erases on the lift (lifting off the field erases nothing)
    if (tool === 'erase') {
      if (!isFinger(e)) { eraseAt(e, x, y, px, py); return; }
      drag = { kind: 'erase', t: state.track, finger: true };
      eraseHover = eraseTarget(e, x, y, px, py);
      canvas.setPointerCapture(e.pointerId); draw();
      return;
    }
    // Sửa works on everything on the field (verb first, then the thing; the place tools only add new things). One rule
    // for mouse and finger, in this order: a line's handle; the chosen box's own handles, its ×, the chosen car's turning
    // handle; a thing's body (car, finish, lamp, box), which is then chosen and moves with the drag; a line, chosen.
    if (tool === 'edit') {
      const h = handleAt(px, py);
      if (h) { drag = { kind: 'handle', h, base: clone(state.track), t: clone(state.track), finger: isFinger(e), samples: [[e.timeStamp, px, py]] }; canvas.setPointerCapture(e.pointerId); state.track = drag.t; draw(); return; }
      const bh = sel?.kind === 'obstacle' && boxHandleAt(px, py);
      if (bh) drag = { kind: 'box', t, i: bh.pi, h: bh, base: clone(t.obstacles[bh.pi].points) };
      else if (hitDelete(px, py)) { deleteSel(); return; }
      else if (editThing === 'start' && turnHandleHit(px, py, x, y)) drag = { kind: 'rotate', t };
      else {
        const th = thingAt(t, x, y, px, py, isFinger(e));
        if (!th) { chooseThing(null); const s2 = editSelTarget(e, x, y, px, py); editSel = s2 ? { pi: s2.pi, si: s2.si } : null; syncEditSel(); draw(); return; }
        chooseThing(th);
        if (th.kind === 'start') { const st = t.start; drag = { kind: 'move-start', t, dx: st.x - x, dy: st.y - y }; }
        else if (th.kind === 'finish') drag = { kind: 'move-finish', t, dx: t.finish.x - x, dy: t.finish.y - y };
        else drag = { kind: 'move-item', t, x, y, orig: clone(listOf(t, th.kind)[th.i]), moved: false };
      }
      drag.finger = isFinger(e);
      canvas.setPointerCapture(e.pointerId);
      state.track = drag.t; syncSel(); draw();
      return;
    }
    if (tool === 'draw') {
      // a press on the open end of a piece draws on from it; anywhere else starts a new piece
      const st = currentStyle(), near = endNear(t, px, py);
      let pi, start, before = null;
      if (near) { pi = near.i; start = [near.x, near.y]; before = near.dir; }
      else {
        const ids = new Set(t.pieces.map(p => p.id)); let n = t.pieces.length + 1; while (ids.has('p' + n)) n++;
        t.pieces.push({ id: 'p' + n, from: [gx, gy], width: st.width, ink: st.ink, segs: [] });
        pi = t.pieces.length - 1; start = [gx, gy];
      }
      const seg = newSeg(t.pieces[pi], st);
      t.pieces[pi].segs.push(seg);
      ensureInk(t, st.ink);
      drag = { kind: 'stroke', t, pi, seg, start, before, fresh: !near, ptr: { px, py, gx, gy, snap: gridOn(e) } };
    } else if (tool === 'start') {
      const s = t.start || (t.start = { x, y, theta: 0 });
      const pose = startPose();
      const [hx, hy] = view.rotateHandle(state.robot, pose);
      if (pxDist(px, py, hx, hy) <= (coarse.matches ? 22 : 16)) drag = { kind: 'rotate', t };
      else if (view.robotHit(state.robot, pose, x, y)) drag = { kind: 'move-start', t, dx: s.x - x, dy: s.y - y };
      else { s.x = clampX(gx); s.y = clampY(gy); drag = { kind: 'move-start', t, dx: 0, dy: 0 }; }
    } else if (tool === 'finish') {
      if (t.finish && view.finishHit(t.finish, x, y)) drag = { kind: 'move-finish', t, dx: t.finish.x - x, dy: t.finish.y - y };
      else { t.finish = placeFinish(t, x, y); drag = { kind: 'move-finish', t, dx: 0, dy: 0 }; }
    } else if (tool === 'obstacle' && boxHandleAt(px, py)) {
      const h = boxHandleAt(px, py);
      sel = { kind: 'obstacle', i: h.pi };
      drag = { kind: 'box', t, i: h.pi, h, base: clone(t.obstacles[h.pi].points) };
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
    if (drag) drag.finger = isFinger(e);
    canvas.setPointerCapture(e.pointerId);
    state.track = drag.t; syncSel(); draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    const { x, y, px, py, gx, gy } = at(e);
    if (drag?.kind === 'erase') { eraseHover = eraseTarget(e, x, y, px, py); draw(); return; }
    if (drag?.kind === 'handle' && drag.finger) { drag.samples.push([e.timeStamp, px, py]); while (drag.samples.length > 2 && drag.samples[1][0] < e.timeStamp - 400) drag.samples.shift(); }
    if (!drag && clickMode()) { if (tap?.id === e.pointerId && tap.type !== 'mouse') tapSamples(e); lineMove(e, x, y, px, py); return; }
    if (!drag && tool === 'erase') { eraseHover = eraseTarget(e, x, y, px, py); canvas.style.cursor = eraseHover ? 'pointer' : 'default'; draw(); return; }
    if (!drag && tool === 'edit') { const h = handleAt(px, py); editHover = h; canvas.style.cursor = h || thingAt(state.track, x, y, px, py) ? 'move' : 'default'; draw(); return; }
    if (drag?.kind === 'handle') { drag.ptr = { px, py, snap: gridOn(e) }; drag.t = applyHandle(drag.h, drag.base, [snapE(x, e), snapE(y, e)], e); state.track = drag.t; forgetLines(state.track); draw(); return; }
    if (!drag) {
      // hover: show a lamp's label only when pointed at, so overlapping lamps do not clutter the field
      if (tool === 'obstacle') {
        const nb = boxNear(x, y, px, py), hh = boxHandleAt(px, py);
        if (nb !== boxHover) { boxHover = nb; draw(); }
        if (hh) { canvas.style.cursor = hh.hd.type === 'turn' ? 'grab' : 'move'; editHover = hh; draw(); return; }
        if (editHover?.type === 'box') { editHover = null; draw(); }
      }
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
      const pts = drag.seg.points;
      const p = pts.at(-1) || drag.start;
      // free hand: samples in between stay where the hand went (snapping them would make stairs on slanted lines);
      // the two ends land on the grid (the first at the press, the last at the release)
      if (Math.hypot(x - p[0], y - p[1]) >= 10) pts.push([x, y]); // one point per >= 10 mm
      drag.ptr = { px, py, gx, gy, snap: gridOn(e) };
    } else if (drag.kind === 'rotate') {
      let deg = Math.atan2(y - t.start.y, x - t.start.x) * 180 / Math.PI;
      deg = freeOf(e) ? Math.round(deg) : Math.round(deg / 15) * 15;
      t.start.theta = normDeg(deg);
    } else if (drag.kind === 'move-start') {
      t.start.x = clampX(snapE(x + drag.dx, e)); t.start.y = clampY(snapE(y + drag.dy, e));
    } else if (drag.kind === 'move-finish') {
      t.finish = placeFinish(t, x + drag.dx, y + drag.dy, freeOf(e));
    } else if (drag.kind === 'move-item') {
      const item = listOf(t, sel.kind)[sel.i], o = drag.orig;
      // a lamp's centre lands on the grid; a box moves by whole grid steps (so a box on the grid stays on it)
      const dx = sel.kind === 'lamp' ? snapE(o.x + x - drag.x, e) - o.x : snapE(x - drag.x, e);
      const dy = sel.kind === 'lamp' ? snapE(o.y + y - drag.y, e) - o.y : snapE(y - drag.y, e);
      if (Math.abs(dx) + Math.abs(dy) > 0) drag.moved = true;
      if (sel.kind === 'lamp') { item.x = clampX(o.x + dx); item.y = clampY(o.y + dy); }
      else item.points = o.points.map(([px0, py0]) => [px0 + dx, py0 + dy]);
    } else if (drag.kind === 'box') {
      drag.ptr = { px, py, snap: gridOn(e) };
      t.obstacles[drag.i].points = dragBox(drag.base, drag.h.hd, [x, y], { step: gridOn(e) ? gridStep : 0, angleStep: freeOf(e) ? 0 : 15 });
    } else if (drag.kind === 'obstacle') {
      const ob = t.obstacles.at(-1); const x0 = drag.x, y0 = drag.y;
      ob.points = [[x0, y0], [gx, y0], [gx, gy], [x0, gy]];
    }
    if (drag.kind === 'move-start' || drag.kind === 'rotate' || drag.kind === 'move-finish') syncSel();
    draw();
  });
  const end = (e) => {
    if (!drag) return;
    // A finger or pen lifted off the field, or a touch the browser took: nothing is changed (WCAG 2.5.2). The mouse
    // keeps its old ways.
    if (drag.finger) {
      const r = canvas.getBoundingClientRect();
      const off = e.type !== 'pointerup' || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      if (drag.kind === 'erase') {
        const target = off ? null : eraseHover;
        drag = null; eraseHover = null;
        if (target) eraseAt(e, 0, 0, 0, 0, target); else draw();
        return;
      }
      if (off && drag.kind !== 'stroke') { drag = null; state.track = JSON.parse(shownSnap); syncSel(); draw(); return; }
      // a handle lands where the finger was before it rolled off as it lifted
      if (drag.kind === 'handle' && drag.samples?.length > 1) {
        const [sx, sy] = stablePoint([...drag.samples, [e.timeStamp, e.clientX - r.left, e.clientY - r.top]], e.timeStamp);
        const [wx, wy] = view.world(sx, sy).map(v => Math.round(v));
        drag.t = applyHandle(drag.h, drag.base, [snapE(wx, e), snapE(wy, e)], e);
      }
    }
    const t = drag.t;
    if (drag.kind === 'stroke' && e.type === 'pointerup') {
      // the last point lands on the grid point under the release
      const { gx, gy } = at(e), pts = drag.seg.points, p = pts.at(-1) || drag.start;
      if (pts.length && Math.hypot(gx - p[0], gy - p[1]) < 10) pts[pts.length - 1] = [gx, gy];
      else if (gx !== p[0] || gy !== p[1]) pts.push([gx, gy]);
    }
    if (drag.kind === 'stroke') {
      // a press without a drag leaves nothing behind (no empty segment, no one-point piece)
      const piece = t.pieces[drag.pi];
      if (!drag.seg.points.length) piece.segs.pop();
      if (drag.fresh && !piece.segs.length) t.pieces.splice(drag.pi, 1);
    }
    if (drag.kind === 'obstacle') {
      const ob = t.obstacles.at(-1);
      const [a, , c] = ob.points;
      if (Math.abs(c[0] - a[0]) < 10 || Math.abs(c[1] - a[1]) < 10) t.obstacles.pop();
      else sel = { kind: 'obstacle', i: t.obstacles.length - 1 };
    }
    if (drag.kind === 'handle') { const t2 = drag.t; drag = null; commit(t2); return; }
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
    // Shift means free, not snapped, here too: 1 mm and 1 degree instead of 10 mm and 15 degrees
    const step = e.shiftKey ? 1 : 10, turn = e.shiftKey ? 1 : 15;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    const actsOn = k => tool === k || (tool === 'edit' && editThing === k); // the car's tool, or Sửa with the car chosen
    if (actsOn('start')) {
      const s = state.track.start || { x: 0, y: 0, theta: 0 };
      if (d) { e.preventDefault(); setStart({ x: s.x + d[0], y: s.y + d[1] }); }
      else if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); setStart({ theta: (s.theta || 0) + turn }); }
      else if (e.key === 'e' || e.key === 'E') { e.preventDefault(); setStart({ theta: (s.theta || 0) - turn }); }
      return;
    }
    if (actsOn('finish')) {
      const f = state.track.finish;
      if (!f) return;
      if (d) { e.preventDefault(); setFinish({ x: clampX(f.x + d[0]), y: clampY(f.y + d[1]) }); }
      else if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); setFinish({ theta: normDeg((f.theta || 0) + turn) }); }
      else if (e.key === 'e' || e.key === 'E') { e.preventDefault(); setFinish({ theta: normDeg((f.theta || 0) - turn) }); }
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
  // undo: what the notice's Hoàn tác does (default: one step back)
  let toastUndo = null;
  function toast(text, undo = null) {
    out('toast').textContent = text;
    toastUndo = undo;
    // over the bottom of the field itself, never over the rows under it (the drawing buttons, the zoom row); over the
    // whole screen at the top of the field (the zoom buttons sit at its bottom)
    if (drawFull) { toastEl.style.top = '8px'; toastEl.style.bottom = 'auto'; }
    else { toastEl.style.top = ''; toastEl.style.bottom = Math.max(10, $('.field-wrap').clientHeight - (canvas.offsetTop + canvas.offsetHeight) + 10) + 'px'; }
    toastEl.hidden = false;
    armToast();
  }
  function hideToast() { clearTimeout(toastTimer); if (toastEl) toastEl.hidden = true; }
  toastEl.addEventListener('pointerenter', () => clearTimeout(toastTimer));
  toastEl.addEventListener('focusin', () => clearTimeout(toastTimer));
  toastEl.addEventListener('pointerleave', armToast);
  toastEl.addEventListener('focusout', armToast);
  {
    // like Lùi điểm and Xong nét: a finger acts on release (right after a drag the browser may send no click)
    const b = $('[data-act="toast-undo"]');
    let tappedAt = -1e9;
    const run = () => { if (toastUndo) { const u = toastUndo; toastUndo = null; u(); hideToast(); } else travel(-1); };
    b.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' || toastEl.hidden) return;
      const r = b.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      tappedAt = e.timeStamp; run();
    });
    b.addEventListener('click', (e) => { if (e.timeStamp - tappedAt < 1500) return; run(); canvas.focus(); });
  }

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
    } else if (v.startsWith('floor:')) {
      // the whole field turns over: floor colour and the black / white lines swap, so the lines stay visible
      const f = v.slice(6), t = clone(state.track);
      if (t.floor.color === FLOORS[f].color) return;
      t.floor = { ...t.floor, ...FLOORS[f] };
      const swap = k => (k === 'black' ? 'white' : k === 'white' ? 'black' : k);
      for (const p of t.pieces) { if (p.ink) p.ink = swap(p.ink); for (const sg of p.segs || []) if (sg.ink) sg.ink = swap(sg.ink); }
      ensureInk(t, 'black'); ensureInk(t, 'white');
      val('ink').value = f === 'black' ? 'white' : 'black';
      commit(t); syncGridMenu();
      toast(f === 'black' ? 'Nền đen, vạch trắng: vạch sáng hơn nền, code dò line cần đổi theo.' : 'Nền trắng, vạch đen.');
    } else if (v === 'size') {
      const got = await sizeBox(state.track.size);
      if (!got) return;
      const t = clone(state.track);
      t.size = got;
      // the car stays on the field; lines, boxes and lamps outside are kept (hidden) so a bigger field brings them back
      t.start = { ...t.start, x: Math.min(got.w, t.start.x), y: Math.min(got.h, t.start.y) };
      commit(t); toast(`Cỡ sân: ${got.w} × ${got.h} mm.`);
    } else if (v === 'blank') {
      // an empty field: no lines, finish, boxes or lamps; the car and the field size stay
      const t = clone(state.track);
      if (!t.pieces.length && !t.finish && !(t.obstacles || []).length && !(t.lights || []).length) { toast('Sân đã trống.'); return; }
      t.pieces = []; delete t.finish; t.obstacles = []; t.lights = [];
      sel = null; commit(t); toast('Đã làm sân trống (giữ xe).');
    } else if (v === 'export') {
      // a name a teacher can tell apart later: the track's name and today's date
      const slug = (state.track.name || 'san').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'san';
      const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      exportDoc('track', `${slug}_${day}.json`);
      toast(`Đã lưu sân vào thư mục Tải về (${slug}_${day}.json).`);
    }
    else if (v === 'import') $('[data-io="import"]').click();
  });

  /** Asks for the field size in a page dialog (no browser dialog): resolves {w, h} in mm, or null. */
  function sizeBox(size) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'confirm';
      d.setAttribute('aria-labelledby', 'ar-size-h');
      d.innerHTML = `<h2 id="ar-size-h">Cỡ sân</h2>
        <p class="small">Bạt sân thi đấu thường 1800 × 1400 mm; sân RoboCup Junior ghép ô 300 mm.</p>
        <div class="row"><label>Rộng <input type="number" data-s="w" min="600" max="5000" step="10" value="${size.w}"> mm</label>
        <label>Dài <input type="number" data-s="h" min="600" max="5000" step="10" value="${size.h}"> mm</label></div>
        <div class="row end"><button type="button" data-s="cancel">Huỷ</button><button type="button" class="primary" data-s="ok">Đổi cỡ</button></div>`;
      root.appendChild(d);
      const done = (v) => { d.close(); d.remove(); resolve(v); };
      d.querySelector('[data-s="cancel"]').onclick = () => done(null);
      d.addEventListener('cancel', (e) => { e.preventDefault(); done(null); });
      d.querySelector('[data-s="ok"]').onclick = () => {
        const n = k => Math.max(600, Math.min(5000, Math.round((Number(d.querySelector(`[data-s="${k}"]`).value) || 0) / 10) * 10));
        done({ w: n('w'), h: n('h') });
      };
      d.showModal();
      d.querySelector('[data-s="w"]').focus();
    });
  }

  // ---------- run controls ----------
  const speed = () => { const v = val('speed').value; return v === 'max' ? 'max' : Number(v); };
  // One button toggles run / pause; the square stops for good and puts the robot back on the start.
  // Rewrite the button only when its state changes. It used to be rebuilt on every frame (30 times a second);
  // when the label under the pointer is replaced between mouse press and release, the browser fires no click, so
  // "Tạm dừng" could not be pressed with a mouse (keyboard and scripted clicks still worked).
  let runFace = '';
  function syncRun() {
    // while the robot runs the field cannot be edited: the option rows are dimmed and the handles hidden
    root.querySelector('.stage').classList.toggle('running', running);
    const b = $('[data-run="toggle"]');
    const face = running ? 'pause' : (loaded && frame && frame.t > 0 && !done ? 'resume' : 'run');
    if (face !== runFace) {
      runFace = face;
      b.innerHTML = face === 'pause' ? `${ICONS.pause}<span>Tạm dừng</span>` : `${ICONS.play}<span>${face === 'resume' ? 'Chạy tiếp' : 'Chạy'}</span>`;
      b.title = face === 'pause' ? 'Tạm dừng, bấm lại để chạy tiếp (phím Space)' : 'Chạy (phím Space)';
      b.setAttribute('aria-keyshortcuts', 'Space');
    }
    $('[data-run="step"]').disabled = running;
    syncUndo();
    // the field shows other things while running (no snap grid, no handles): redraw when that switches
    if (running !== drawnRunning) { drawnRunning = running; draw(); }
  }
  let drawnRunning = false;
  $('[data-run="toggle"]').onclick = () => {
    if (running) { sim.pause(); running = false; syncRun(); return; }
    if (chain || shape) finishChain();
    hideToast(); // the note sits at the bottom of the field, where the car usually starts
    if (!state.track.pieces.length) { out('reason').textContent = 'Sân chưa có đường. Bấm Vẽ đường rồi kéo trên sân.'; return; }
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
    out('reason').textContent = err || '';
    if (!err) toast('Đã mở sân từ tệp.');
  };

  // Any document change invalidates the loaded session.
  onChange((kind) => {
    loaded = false; running = false; done = false; sim.pause(); frame = null;
    if (kind === 'track' && out('done').textContent !== '–') {
      // an old result next to another field misleads: dim it and say so
      $('section.result').classList.add('stale');
      out('reason').textContent = 'Sân đã đổi, bấm Chạy để chấm lại.';
    }
    if (kind === 'track') { trackChanged(); syncGridMenu(); if (state.track.size.w !== view.w || state.track.size.h !== view.h) { view.fitAll(); refit(); } }
    syncInputs(); syncSel(); syncEditSel(); syncRun(); if (tool === 'draw') showHint(); draw();
  });
  toolbar = rovingToolbar($('.main-tools'));
  syncInputs();
  setTool('draw');
  syncGridMenu();
  setMode('hand'); syncSnaps();
  mounted = true; showHint();
  syncUndo();
  syncRun();
  refit();

  return {
    shown() { refit(); },
    /** For automated screenshots: load and run at max speed. */
    autoRun() { loadSession(); sim.start('max'); running = true; syncRun(); },
  };
}
