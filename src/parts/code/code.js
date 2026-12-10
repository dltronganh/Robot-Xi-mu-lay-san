// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Part 2 · Code: edit the Arduino program, check it compiles, see which pins the robot uses.
// Reads the robot document (wiring); writes the program document.

import { state, set, clone, onChange } from '../../app/state.js';
import { compileArduinoSubset } from '../../runtime/arduino-subset/compiler.js';
import { menuButton, confirmBox, portName } from '../../app/ui.js';
import { icon } from '../../ui/icons.js';
import { sonarSample } from './samples.js';


export function mountCode(root) {
  root.innerHTML = `
  <div class="split">
    <div class="stage">
      <div class="toolbar">
        <button type="button" data-a="check" class="primary" title="Dịch thử code, báo dòng có lỗi">${icon('circle-check')}Kiểm tra code</button>
        <span data-slot="samples"></span>
      </div>
      <div class="editor">
        <pre class="gutter" aria-hidden="true"></pre>
        <textarea spellcheck="false" aria-label="Mã nguồn Arduino" wrap="off"></textarea>
      </div>
      <p class="diag" aria-live="polite"></p>
    </div>
    <aside class="panel">
      <section>
        <h2>Code viết được gì</h2>
        <details class="small"><summary>Hỗ trợ một phần Arduino C: xem danh sách</summary>
        <p class="small">Có: biến, mảng, hàm, if/while/for/switch, <code>pinMode</code>, <code>digitalRead/Write</code>, <code>analogRead/Write</code>,
        <code>millis</code>, <code>delay</code>, <code>pulseIn</code>, <code>Serial</code>. Chưa có: con trỏ, <code>String</code>, thư viện ngoài.</p></details>
      </section>
      <section>
        <h2>Robot nối vào chân nào</h2>
        <table class="pins"><thead><tr><th>Linh kiện</th><th>Chân</th></tr></thead><tbody></tbody></table>
        <p class="small">Sửa ở tab Xưởng. Mắt dò line đánh số từ trái sang phải.</p>
      </section>
    </aside>
  </div>`;
  const ta = root.querySelector('textarea'), gutter = root.querySelector('.gutter'), diag = root.querySelector('.diag');

  function gutterSync() {
    const n = ta.value.split('\n').length;
    gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
    gutter.scrollTop = ta.scrollTop;
  }
  function check(quiet = false) {
    const r = compileArduinoSubset(ta.value);
    diag.className = 'diag ' + (r.ok ? 'good' : 'bad');
    diag.textContent = r.ok ? (quiet ? '' : 'Code không lỗi. Sang tab Sân để chạy.') : `Dòng ${r.error.line}: ${r.error.message}`;
    if (!r.ok && !quiet) {
      // Select the faulty line so the student sees it.
      const lines = ta.value.split('\n'); let a = 0;
      for (let i = 0; i < r.error.line - 1 && i < lines.length; i++) a += lines[i].length + 1;
      ta.focus(); ta.setSelectionRange(a, a + (lines[r.error.line - 1] || '').length);
    }
    return r.ok;
  }
  function save() { const p = clone(state.program); p.source = ta.value; set('program', p); }
  function pins() {
    const rows = [];
    for (const w of state.robot.wires || []) rows.push([portName(w.from), w.to]);
    root.querySelector('tbody').innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  }

  ta.value = state.program.source;
  gutterSync(); pins();
  ta.addEventListener('input', () => { gutterSync(); clearTimeout(ta._t); ta._t = setTimeout(save, 400); });
  ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); gutterSync(); }
  });
  root.querySelector('[data-a="check"]').onclick = () => { save(); check(); };
  // Sample code: one menu; asks before it replaces code the student wrote.
  // two line followers to compare (basic P control vs PD + sharp corners), loaded when the menu is used
  let proSource = '';
  const loadPro = async () => proSource || (proSource = await (await fetch('examples/line-follow-pro.ino')).text());
  const SAMPLES = {
    line: { text: 'Dò line cơ bản (P)', src: () => state.defaults.program.source },
    pro: { text: 'Dò line nâng cao (PD, góc gấp, khe)', src: () => proSource },
    sonar: { text: 'Đo siêu âm (mọi cảm biến đang gắn)', src: () => sonarSample(state.robot) },
  };
  const samples = menuButton({
    items: Object.entries(SAMPLES).map(([value, x]) => ({ value, text: x.text })),
    label: 'Code mẫu: dò line cơ bản, dò line nâng cao, đo siêu âm', faceHtml: `${icon('file-code')}<span>Code mẫu</span>`,
  });
  root.querySelector('[data-slot="samples"]').replaceWith(samples.el);
  samples.on(async (v) => {
    try { await loadPro(); } catch { /* offline file missing: the menu item then gives an empty program */ }
    const src = SAMPLES[v].src();
    const mine = ta.value.trim() && !Object.values(SAMPLES).some(x => x.src().trim() === ta.value.trim());
    if (mine) {
      const yes = await confirmBox({ title: `Thay code bằng mẫu "${SAMPLES[v].text}"?`, text: 'Toàn bộ code đang có trong khung sẽ được thay bằng code mẫu. Code đang viết sẽ mất.', ok: 'Thay bằng code mẫu', cancel: 'Giữ code đang viết', danger: true });
      if (!yes) return;
    }
    ta.value = src; gutterSync(); save(); check();
  });
  onChange(kind => { if (kind === 'robot') pins(); if (kind === 'program' && ta.value !== state.program.source) { ta.value = state.program.source; gutterSync(); } });
  check(true);
  return { shown() { gutterSync(); } };
}
