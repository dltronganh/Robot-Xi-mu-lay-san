// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// Entry point: loads the documents, mounts the three parts as tabs.
import { init } from './state.js';
import { mountIcons, icon } from '../ui/icons.js';
import { mountArena } from '../parts/arena/arena.js';
import { mountCode } from '../parts/code/code.js';
import { mountBuilder } from '../parts/builder/builder.js';

mountIcons();
for (const t of document.querySelectorAll('[data-icon]')) t.insertAdjacentHTML('afterbegin', icon(t.dataset.icon));
// Light / dark: follows the system until the user picks one here (remembered in this browser only).
const themeBtn = document.querySelector('[data-theme-toggle]');
function applyTheme(pick) {
  if (pick) document.documentElement.dataset.theme = pick; else delete document.documentElement.dataset.theme;
  const dark = pick ? pick === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  themeBtn.innerHTML = icon(dark ? 'sun' : 'moon');
  themeBtn.setAttribute('aria-pressed', dark);
}
let themePick = null;
try { themePick = localStorage.getItem('mpr-theme'); } catch { /* storage may be blocked */ }
applyTheme(themePick);
themeBtn.addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  themePick = dark ? 'light' : 'dark';
  try { localStorage.setItem('mpr-theme', themePick); } catch { /* ignore */ }
  applyTheme(themePick);
});
await init();
const parts = {
  arena: mountArena(document.getElementById('tab-arena')),
  code: mountCode(document.getElementById('tab-code')),
  builder: mountBuilder(document.getElementById('tab-builder')),
};
const tabs = [...document.querySelectorAll('[role="tab"]')];
function show(name) {
  for (const t of tabs) {
    const on = t.dataset.tab === name;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
    document.getElementById('tab-' + t.dataset.tab).hidden = !on;
  }
  parts[name].shown?.();
  try { sessionStorage.setItem('mpr-tab', name); } catch { /* ignore */ }
}
tabs.forEach(t => t.addEventListener('click', () => show(t.dataset.tab)));
// ARIA tabs pattern: arrow keys move between tabs, only the selected tab is in the Tab order.
tabs.forEach((t, i) => t.addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowLeft: -1, Home: -i, End: tabs.length - 1 - i }[e.key];
  if (d === undefined) return;
  e.preventDefault();
  const next = tabs[(i + d + tabs.length) % tabs.length];
  next.focus(); show(next.dataset.tab);
}));
const params = new URLSearchParams(location.search);
let first = params.get('tab') || 'arena';
try { first = params.get('tab') || sessionStorage.getItem('mpr-tab') || 'arena'; } catch { /* ignore */ }
show(first);
if (params.get('demo') === 'run') { show('arena'); parts.arena.autoRun(); }
if (params.get('sub')) parts.builder.sub(params.get('sub'));
if (params.get('wire')) parts.builder.select(params.get('wire'));
document.body.classList.add('ready');
