// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Small shared UI building blocks (application layer, no simulation logic). Parts may use these; they never import
// each other's UI. Markup uses plain class names styled through CSS variables in style.css, so a UI library can
// restyle them later without touching the parts.

import { icon } from '../ui/icons.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * A labelled slider with a typed number box and its unit on the same row, right of the slider:
 *   Label
 *   [=====o======]  [115] mm
 * Dragging updates the box; typing moves the slider. `id` must be unique on the page.
 */
export function rangeField({ id, label, min, max, step, unit = '', attrs = '' }) {
  return `<div class="range-field">
    <label for="${id}">${esc(label)}</label>
    <div class="range-row">
      <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" ${attrs}>
      <span class="range-num"><input type="number" min="${min}" max="${max}" step="${step}" inputmode="decimal"
        aria-label="${esc(label)}${unit ? ` (${esc(unit)})` : ''}, gõ số"><span class="unit" aria-hidden="true">${esc(unit)}</span></span>
    </div>
  </div>`;
}

/** Decimal places of a step such as 0.01 -> 2. */
const decimals = step => (String(step).split('.')[1] || '').length;

/**
 * Wires a rangeField. onInput(v) runs while dragging or typing (preview only); onCommit(v) runs once the value is
 * settled (slider released, Enter or leaving the box). Returns {set(v), get(), setMax(v)}.
 */
export function bindRange(range, { onInput, onCommit } = {}) {
  const num = range.closest('.range-field').querySelector('input[type="number"]');
  const lim = () => ({ min: Number(range.min), max: Number(range.max), step: Number(range.step) || 1 });
  const clean = (v) => {
    const { min, max, step } = lim();
    if (!Number.isFinite(v)) return null;
    v = Math.min(max, Math.max(min, v));
    v = min + Math.round((v - min) / step) * step;
    return Number(v.toFixed(decimals(step)));
  };
  range.addEventListener('input', () => { num.value = range.value; onInput?.(Number(range.value)); });
  range.addEventListener('change', () => { num.value = range.value; onCommit?.(Number(range.value)); });
  num.addEventListener('input', () => {
    const raw = num.value.trim();
    if (raw === '') return;
    const v = Number(raw.replace(',', '.'));
    const { min, max } = lim();
    if (Number.isFinite(v) && v >= min && v <= max) { range.value = v; onInput?.(clean(v)); }
  });
  let last = null; // the last value committed from the box: Enter then leaving the box must not save twice
  const settle = () => {
    const v = clean(Number(num.value.trim().replace(',', '.')));
    if (v === null) { num.value = range.value; return; }
    num.value = v; range.value = v;
    if (v === last) return;
    last = v;
    onCommit?.(v);
  };
  num.addEventListener('focus', () => { last = Number(range.value); });
  num.addEventListener('change', settle);
  num.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); settle(); } });
  return {
    set(v) { range.value = v; num.value = v; },
    get: () => Number(range.value),
    setMax(v) { range.max = v; num.max = v; },
  };
}

/** Icons of the run buttons (Lucide sprite, src/ui/icons.js). Decorative: the button text carries the meaning. */
export const ICONS = { play: icon('play'), pause: icon('pause'), stop: icon('square'), step: icon('step-forward') };

// ---------- menu button, toolbar keys, confirm box, readable part names ----------

let menuSeq = 0;
/**
 * A menu button (WAI-ARIA APG "menu button"): a button that opens a small list. Used like the line-style picker in
 * office programs: each item can show a picture (`pic`, SVG markup) next to its words.
 *   items: [{ value, text, pic?, icon? }]   radio: true = one item is the current choice (menuitemradio + aria-checked)
 *   label: the name read out for the button (the current choice is added for radio menus)
 *   face(item): markup shown on the button for the current item (radio) ; for action menus pass `faceHtml`.
 *   fallback(value): the item to show when the current value is none of the items (e.g. a width typed in an old file).
 * Returns { el, set(value), get(), on(fn) } ; fn(value) runs when the user picks an item.
 */
export function menuButton({ items, radio = false, value = null, label, face, faceHtml = '', cls = '', fallback = null }) {
  const id = `mb${++menuSeq}`;
  const wrap = document.createElement('span');
  wrap.className = 'menu-wrap';
  wrap.innerHTML = `<button type="button" class="menu-btn ${cls}" id="${id}" aria-haspopup="menu" aria-expanded="false" aria-controls="${id}-m"></button>
    <ul class="menu" role="menu" id="${id}-m" aria-labelledby="${id}" hidden>${items.map(it =>
      `<li role="${radio ? 'menuitemradio' : 'menuitem'}" tabindex="-1" data-v="${esc(it.value)}">${it.pic ? `<span class="pic" aria-hidden="true">${it.pic}</span>` : ''}${it.icon ? icon(it.icon) : ''}<span>${esc(it.text)}</span></li>`).join('')}</ul>`;
  const btn = wrap.querySelector('button'), menu = wrap.querySelector('ul');
  const lis = [...menu.children];
  let cur = value; const fns = [];
  function paint() {
    if (radio) {
      const it = items.find(x => String(x.value) === String(cur)) || (fallback ? fallback(cur) : items[0]);
      btn.innerHTML = `${face ? face(it) : esc(it.text)}${icon('chevron-down')}`;
      btn.setAttribute('aria-label', `${label}: ${it.text}`);
      btn.title = `${label}: ${it.text}`;
      lis.forEach(li => li.setAttribute('aria-checked', String(li.dataset.v === String(cur))));
    } else {
      btn.innerHTML = `${faceHtml}${icon('chevron-down')}`;
      if (label) btn.setAttribute('aria-label', label);
    }
  }
  const isOpen = () => !menu.hidden;
  function open(focus = 'current') {
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    let i = focus === 'last' ? lis.length - 1 : 0;
    if (focus === 'current' && radio) i = Math.max(0, lis.findIndex(li => li.dataset.v === String(cur)));
    lis[i].focus();
    document.addEventListener('pointerdown', outside, true);
  }
  function close(refocus = true) {
    if (!isOpen()) return;
    menu.hidden = true; btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    if (refocus) btn.focus();
  }
  function outside(e) { if (!wrap.contains(e.target)) close(false); }
  function pick(li) {
    const it = items.find(x => String(x.value) === li.dataset.v);
    if (radio) { cur = it.value; paint(); }
    close();
    fns.forEach(fn => fn(it.value));
  }
  btn.addEventListener('click', () => (isOpen() ? close() : open()));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); open(e.key === 'ArrowUp' ? 'last' : 'current'); }
  });
  menu.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) pick(li); });
  menu.addEventListener('keydown', (e) => {
    const i = lis.indexOf(document.activeElement);
    const move = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: lis.length - 1 }[e.key];
    if (move !== undefined) { e.preventDefault(); e.stopPropagation(); lis[(move + lis.length) % lis.length].focus(); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (i >= 0) pick(lis[i]); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') { close(false); return; }
    // typing a letter jumps to the next item starting with it
    if (e.key.length === 1) {
      const k = e.key.toLowerCase();
      const n = lis.findIndex((li, j) => j > i && li.textContent.trim().toLowerCase().startsWith(k));
      const m = n >= 0 ? n : lis.findIndex(li => li.textContent.trim().toLowerCase().startsWith(k));
      if (m >= 0) lis[m].focus();
    }
  });
  paint();
  return {
    el: wrap, button: btn,
    set(v) { cur = v; paint(); }, get: () => cur,
    on(fn) { fns.push(fn); },
    item(v) { return lis.find(li => li.dataset.v === String(v)); },
  };
}

/** Pictures of the three line styles, drawn like the field draws them (solid ink, dashed ink, thin blue gap guide). */
export function linePic(style, w = 56) {
  const y = 8, a = 3, b = w - 3;
  const line = style === 'none'
    ? `<line x1="${a}" y1="${y}" x2="${b}" y2="${y}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="2 4"/>`
      + `<line x1="${a}" y1="${y - 4}" x2="${a}" y2="${y + 4}" stroke="currentColor" stroke-width="1.5"/><line x1="${b}" y1="${y - 4}" x2="${b}" y2="${y + 4}" stroke="currentColor" stroke-width="1.5"/>`
    : `<line x1="${a}" y1="${y}" x2="${b}" y2="${y}" stroke="currentColor" stroke-width="4"${style === 'dashed' ? ' stroke-dasharray="9 6"' : ''}/>`;
  return `<svg class="linepic" width="${w}" height="16" viewBox="0 0 ${w} 16" aria-hidden="true" focusable="false">${line}</svg>`;
}

/** A line drawn as thick as a floor line of w mm (like an office program's line weight list), for a picker. */
export function weightPic(w, len = 56) {
  const t = Math.max(1, Math.round(w * 0.3 * 10) / 10); // 40 mm -> 12 px: the thickest still fits the 16 px row
  return `<svg class="linepic" width="${len}" height="16" viewBox="0 0 ${len} 16" aria-hidden="true" focusable="false"><line x1="3" y1="8" x2="${len - 3}" y2="8" stroke="currentColor" stroke-width="${t}"/></svg>`;
}

/**
 * Toolbar keys (WAI-ARIA APG "toolbar"): the toolbar is one Tab stop; Left / Right (and Home / End) move between its
 * buttons. Buttons that are hidden or disabled are skipped. Call again after buttons change.
 */
export function rovingToolbar(bar) {
  const items = () => [...bar.querySelectorAll(':scope button, :scope .menu-wrap > button')]
    .filter((b, i, all) => all.indexOf(b) === i && !b.disabled && b.offsetParent !== null && !b.closest('[role="menu"]') && !b.hasAttribute('data-skip-roving'));
  function settle(active) {
    const list = items();
    const keep = active && list.includes(active) ? active : (list.find(b => b.tabIndex === 0) || list[0]);
    list.forEach(b => { b.tabIndex = b === keep ? 0 : -1; });
  }
  bar.addEventListener('focusin', (e) => { if (items().includes(e.target)) settle(e.target); });
  bar.addEventListener('keydown', (e) => {
    const list = items(), i = list.indexOf(document.activeElement);
    if (i < 0) return;
    const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 }[e.key];
    if (j === undefined) return;
    e.preventDefault();
    const next = list[(j + list.length) % list.length];
    settle(next); next.focus();
  });
  settle();
  return { refresh: () => settle(document.activeElement) };
}

/**
 * Asks before a step that would overwrite the user's work. Drawn by the page (an HTML <dialog> styled here, not the
 * browser's own confirm box): focus stays inside, Escape = cancel. Resolves true when the user agrees.
 */
export function confirmBox({ title, text, ok = 'Đồng ý', cancel = 'Thôi', danger = false }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'confirm';
    d.setAttribute('aria-labelledby', 'cf-t'); d.setAttribute('aria-describedby', 'cf-x');
    d.innerHTML = `<h2 id="cf-t">${esc(title)}</h2><p id="cf-x">${esc(text)}</p>
      <div class="row end"><button type="button" data-v="0">${esc(cancel)}</button><button type="button" data-v="1" class="${danger ? 'primary danger-fill' : 'primary'}">${esc(ok)}</button></div>`;
    document.body.append(d);
    const back = document.activeElement;
    const done = (v) => { d.close(); d.remove(); back?.focus?.(); resolve(v); };
    d.addEventListener('cancel', (e) => { e.preventDefault(); done(false); });
    d.addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) done(b.dataset.v === '1'); else if (e.target === d) done(false); });
    d.showModal();
    d.querySelector('[data-v="0"]').focus(); // the safe choice has focus, so Enter does not overwrite by accident
  });
}

/** Readable names of the parts of a robot (ids in RobotDoc stay as they are). */
export const PART_NAMES = { line: 'Mắt dò line', sonar: 'Siêu âm trước', sonarL: 'Siêu âm trái', sonarR: 'Siêu âm phải', drv: 'Mạch motor', vbat: 'Mạch đo pin', cam: 'Camera' };
/** "line.OUT0" -> "Mắt dò line · OUT0" */
export function portName(key) {
  const [id, port] = String(key).split('.');
  return `${PART_NAMES[id] || id}${port ? ' · ' + port : ''}`;
}
