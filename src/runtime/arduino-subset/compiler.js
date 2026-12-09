// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
//
// Copyright (c) 2026 Robot Xi-mu-lay-san contributors
// SPDX-License-Identifier: MPL-2.0
// INTERIM runtime path ([CODE] §3.2): translates a SUBSET of Arduino C/C++ into JavaScript generator functions.
// Chosen for the first skeleton because it is tiny and has no download; the target path is avr-gcc (wasm) + avr8js
// running the real .hex ([CODE] §3.1), which plugs into the same board pins (ProgramRuntime interface).
//
// Supported: #define NAME value, #include (ignored), global/local variables (int, long, unsigned, byte, bool, float,
// double, char, intN_t/uintN_t, const), 1-D arrays with initialisers, functions and prototypes, if/else, while,
// do-while, for, switch/case, break, continue, return, all C operators except pointers/sizeof/comma in general
// expressions, casts to number types, Arduino built-ins (see BUILTINS) and Serial.
// Integer semantics follow AVR: int is 16 bit, long 32 bit, values wrap; double is float.

export class CompileError extends Error {
  constructor(msg, line) { super(msg); this.line = line; }
}

// ---------------- lexer ----------------
const PUNCT = ['<<=', '>>=', '++', '--', '->', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=',
  '%=', '&=', '|=', '^=', '::', '+', '-', '*', '/', '%', '<', '>', '=', '!', '~', '&', '|', '^', '?', ':', ';', ',',
  '.', '(', ')', '[', ']', '{', '}'];

function lex(src) {
  const toks = [];
  const defines = new Map();
  let i = 0, line = 1;
  const push = (type, value) => toks.push({ type, value, line });
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) {
      const e = src.indexOf('*/', i + 2);
      if (e < 0) throw new CompileError('Chú thích /* chưa đóng', line);
      for (let k = i; k < e; k++) if (src[k] === '\n') line++;
      i = e + 2; continue;
    }
    if (c === '#') {
      let e = src.indexOf('\n', i); if (e < 0) e = src.length;
      const dir = src.slice(i, e).trim();
      let m;
      if (/^#\s*include\b/.test(dir) || /^#\s*pragma\b/.test(dir)) { /* ignored */ }
      else if ((m = /^#\s*define\s+([A-Za-z_]\w*)(\(?)(.*)$/.exec(dir))) {
        if (m[2] === '(') throw new CompileError('Chưa hỗ trợ macro có tham số (#define F(x) ...)', line);
        const body = lex(m[3]).toks.slice(0, -1).map(t => ({ ...t, line }));
        defines.set(m[1], body);
      } else throw new CompileError(`Chưa hỗ trợ chỉ thị "${dir.split(/\s/)[0]}"`, line);
      i = e; continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1]))) {
      const m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)([uUlLfF]*)/.exec(src.slice(i));
      const txt = m[1];
      const isFloat = !/^0[xXbB]/.test(txt) && /[.eE]/.test(txt) || /[fF]/.test(m[4]);
      const val = /^0[bB]/.test(txt) ? parseInt(txt.slice(2), 2) : Number(txt);
      push('num', { val, isFloat, suffix: m[4].toUpperCase() });
      i += m[0].length; continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_]\w*/.exec(src.slice(i));
      const id = m[0];
      if (defines.has(id)) for (const t of defines.get(id)) toks.push({ ...t, line });
      else push('id', id);
      i += id.length; continue;
    }
    if (c === '"') {
      let s = '', k = i + 1;
      while (k < src.length && src[k] !== '"') {
        if (src[k] === '\n') throw new CompileError('Chuỗi chưa đóng', line);
        if (src[k] === '\\') { s += unescape(src[k + 1]); k += 2; } else s += src[k++];
      }
      push('str', s); i = k + 1; continue;
    }
    if (c === "'") {
      let ch, k = i + 1;
      if (src[k] === '\\') { ch = unescape(src[k + 1]); k += 2; } else ch = src[k++];
      if (src[k] !== "'") throw new CompileError('Ký tự \'...\' sai', line);
      push('num', { val: ch.charCodeAt(0), isFloat: false, suffix: '' }); i = k + 1; continue;
    }
    const p = PUNCT.find(p => src.startsWith(p, i));
    if (!p) throw new CompileError(`Ký tự lạ "${c}"`, line);
    push('op', p); i += p.length;
  }
  push('eof', null);
  return { toks, defines };
}
function unescape(ch) { return { n: '\n', t: '\t', r: '\r', '0': '\0', '\\': '\\', '"': '"', "'": "'" }[ch] ?? ch; }

// ---------------- types ----------------
// rank: usual arithmetic conversions; small types promote to int.
const T = {
  void: { name: 'void' },
  bool: { name: 'bool', wrap: 'bool', rank: 0, int: true },
  i8: { name: 'char', wrap: 'i8', rank: 0, int: true },
  u8: { name: 'byte', wrap: 'u8', rank: 0, int: true },
  i16: { name: 'int', wrap: 'i16', rank: 1, int: true },
  u16: { name: 'unsigned int', wrap: 'u16', rank: 2, int: true },
  i32: { name: 'long', wrap: 'i32', rank: 3, int: true },
  u32: { name: 'unsigned long', wrap: 'u32', rank: 4, int: true },
  f32: { name: 'float', wrap: 'f32', rank: 5, int: false },
  str: { name: 'string' },
};
const TYPE_WORDS = new Set(['void', 'bool', 'boolean', 'char', 'byte', 'int', 'short', 'long', 'unsigned', 'signed',
  'float', 'double', 'word', 'size_t', 'int8_t', 'uint8_t', 'int16_t', 'uint16_t', 'int32_t', 'uint32_t', 'const',
  'volatile', 'static', 'String']);

function promote(t) { return t.rank < 1 ? T.i16 : t; }
function arith(a, b) {
  if (a === T.str || b === T.str) return T.str;
  const pa = promote(a), pb = promote(b);
  return pa.rank >= pb.rank ? pa : pb;
}

// ---------------- parser + code generator (single pass over an AST) ----------------
const BUILTINS = {
  // name: [return type, kind] kind: 'io' sync with time cost, 'gen' needs yield*, 'pure'
  pinMode: [T.void, 'io'], digitalWrite: [T.void, 'io'], digitalRead: [T.i16, 'io'], analogRead: [T.i16, 'io'],
  analogWrite: [T.void, 'io'], millis: [T.u32, 'io'], micros: [T.u32, 'io'],
  delay: [T.void, 'gen'], delayMicroseconds: [T.void, 'gen'], pulseIn: [T.u32, 'gen'],
  abs: [null, 'pure'], min: [null, 'pure'], max: [null, 'pure'], constrain: [null, 'pure'], map: [T.i32, 'pure'],
  sq: [null, 'pure'], sqrt: [T.f32, 'pure'], sin: [T.f32, 'pure'], cos: [T.f32, 'pure'],
  random: [T.i32, 'io'], randomSeed: [T.void, 'pure'],
};
const CONSTANTS = { HIGH: 1, LOW: 0, true: 1, false: 0, LED_BUILTIN: 13, DEC: 10, HEX: 16, OCT: 8, BIN: 2, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19 };
const MODES = { INPUT: "'INPUT'", OUTPUT: "'OUTPUT'", INPUT_PULLUP: "'INPUT_PULLUP'" };
const FLOAT_CONSTANTS = { PI: 3.141592653589793 };

class Compiler {
  constructor(src) {
    this.toks = lex(src).toks;
    this.p = 0;
    this.scopes = [new Map()]; // name -> {type, array}
    this.funcs = new Map();    // name -> {ret, params}
    this.tmp = 0;
    this.fnTmps = null;
  }
  get t() { return this.toks[this.p]; }
  peek(k = 1) { return this.toks[this.p + k]; }
  err(msg, tok = this.t) { throw new CompileError(msg, tok.line); }
  is(type, value) { const t = this.t; return t.type === type && (value === undefined || t.value === value); }
  isOp(v) { return this.is('op', v); }
  eat(type, value) {
    if (!this.is(type, value)) {
      const got = this.t.type === 'eof' ? 'hết file' : `"${typeof this.t.value === 'object' ? this.t.value?.val : this.t.value}"`;
      this.err(`Thiếu ${value ? `"${value}"` : type}, gặp ${got}`);
    }
    return this.toks[this.p++];
  }
  isTypeStart() { return this.t.type === 'id' && TYPE_WORDS.has(this.t.value); }
  /** Lookahead: '(' type ')' => cast */
  isCast() {
    if (!this.isOp('(')) return false;
    let k = 1;
    while (this.peek(k).type === 'id' && TYPE_WORDS.has(this.peek(k).value)) k++;
    return k > 1 && this.peek(k).type === 'op' && this.peek(k).value === ')';
  }

  parseType() {
    const words = [];
    while (this.isTypeStart()) words.push(this.eat('id').value);
    if (this.isOp('*') || this.isOp('&')) this.err('Chưa hỗ trợ con trỏ / tham chiếu');
    const w = words.filter(x => !['const', 'volatile', 'signed'].includes(x));
    if (w.includes('static')) this.err('Chưa hỗ trợ biến static');
    if (w.includes('String')) this.err('Chưa hỗ trợ kiểu String; dùng Serial.print với chuỗi hằng');
    const key = w.join(' ');
    const map = {
      'void': T.void, 'bool': T.bool, 'boolean': T.bool, 'char': T.i8, 'int8_t': T.i8, 'byte': T.u8, 'uint8_t': T.u8,
      'unsigned char': T.u8, 'int': T.i16, 'short': T.i16, 'short int': T.i16, 'int16_t': T.i16, 'unsigned': T.u16,
      'unsigned int': T.u16, 'word': T.u16, 'uint16_t': T.u16, 'size_t': T.u16, 'long': T.i32, 'long int': T.i32,
      'int32_t': T.i32, 'unsigned long': T.u32, 'unsigned long int': T.u32, 'uint32_t': T.u32, 'float': T.f32,
      'double': T.f32, 'long double': T.f32,
    };
    if (!(key in map)) this.err(`Kiểu "${key || '?'}" chưa hỗ trợ`);
    return map[key];
  }

  lookup(name) {
    for (let i = this.scopes.length - 1; i >= 0; i--) if (this.scopes[i].has(name)) return this.scopes[i].get(name);
    return null;
  }
  declare(name, info, tok) {
    const s = this.scopes[this.scopes.length - 1];
    if (s.has(name)) this.err(`Biến "${name}" khai báo hai lần`, tok);
    s.set(name, info);
  }

  // ---- program ----
  compile() {
    // Pass 1: collect function signatures so calls before definitions work.
    const save = this.p;
    this.collectSignatures();
    this.p = save;
    const globals = [], funcs = [], globalTmps = [];
    while (!this.is('eof')) {
      const startTok = this.t;
      this.fnTmps = globalTmps;
      const type = this.parseType();
      const name = this.eat('id').value;
      if (this.isOp('(')) {
        const fn = this.parseFunction(type, name, startTok);
        if (fn) funcs.push(fn);
      } else {
        globals.push(this.parseVarDeclRest(type, name, startTok, true));
      }
    }
    if (!this.funcs.has('setup') || !this.funcs.get('setup').defined) throw new CompileError('Thiếu hàm void setup()', 1);
    if (!this.funcs.has('loop') || !this.funcs.get('loop').defined) throw new CompileError('Thiếu hàm void loop()', 1);
    const globalNames = [...this.scopes[0].keys()].map(n => 'u_' + n);
    return [
      `let ${globalNames.length ? globalNames.join(', ') : '$unused'};`,
      `function* $init() {`, globalTmps.length ? `let ${globalTmps.join(', ')};` : '', ...globals, `}`,
      ...funcs,
      `return function* $main() { yield* $init(); yield* u_setup(); for (;;) { yield* u_loop(); if ($.tick()) yield 0; } };`,
    ].join('\n');
  }

  collectSignatures() {
    let depth = 0;
    while (!this.is('eof')) {
      if (depth === 0 && this.isTypeStart()) {
        const tok = this.t;
        let type;
        try { type = this.parseType(); } catch (e) { throw e; }
        if (this.t.type === 'id' && this.peek().type === 'op' && this.peek().value === '(') {
          const name = this.eat('id').value;
          this.eat('op', '(');
          const params = this.parseParams();
          const defined = this.isOp('{');
          const prev = this.funcs.get(name);
          if (prev && prev.defined && defined) this.err(`Hàm "${name}" định nghĩa hai lần`, tok);
          this.funcs.set(name, { ret: type, params, defined: defined || (prev && prev.defined) });
          continue;
        }
      }
      if (this.isOp('{')) depth++;
      if (this.isOp('}')) depth--;
      this.p++;
    }
  }

  parseParams() {
    const params = [];
    if (this.is('id', 'void') && this.peek().value === ')') { this.p++; }
    while (!this.isOp(')')) {
      const type = this.parseType();
      const name = this.eat('id').value;
      if (this.isOp('[')) this.err('Chưa hỗ trợ tham số mảng');
      params.push({ type, name });
      if (!this.isOp(')')) this.eat('op', ',');
    }
    this.eat('op', ')');
    return params;
  }

  parseFunction(ret, name, tok) {
    this.eat('op', '(');
    const params = this.parseParams();
    if (this.isOp(';')) { this.p++; return null; } // prototype
    this.scopes.push(new Map());
    for (const p of params) this.declare(p.name, { type: p.type, array: false }, tok);
    this.curRet = ret;
    this.fnTmps = [];
    const body = this.parseBlock(false);
    this.scopes.pop();
    const tmps = this.fnTmps.length ? `let ${this.fnTmps.join(', ')};` : '';
    const wraps = params.map(p => `u_${p.name} = ${wrapExpr(p.type, 'u_' + p.name)};`).join(' ');
    // Fixed call-depth limit (not the JS stack, whose size differs between engines): keeps recursion deterministic.
    return `function* u_${name}(${params.map(p => 'u_' + p.name).join(', ')}) { $.enter(); try { ${tmps} ${wraps} if ($.tick()) yield 0;\n${body}\n} finally { $.leave(); } }`;
  }

  parseVarDeclRest(type, name, tok, isGlobal) {
    if (type === T.void) this.err('Biến không thể có kiểu void', tok);
    const parts = [];
    for (;;) {
      let array = false, size = null;
      if (this.isOp('[')) {
        this.p++;
        array = true;
        if (!this.isOp(']')) size = this.constInt();
        this.eat('op', ']');
        if (this.isOp('[')) this.err('Chưa hỗ trợ mảng nhiều chiều');
      }
      let init = null;
      if (this.isOp('=')) {
        this.p++;
        if (array) {
          this.eat('op', '{');
          const items = [];
          while (!this.isOp('}')) { items.push(wrapExpr(type, this.expr(true).code)); if (!this.isOp('}')) this.eat('op', ','); }
          this.eat('op', '}');
          const n = size ?? items.length;
          if (items.length > n) this.err('Quá nhiều giá trị khởi tạo cho mảng');
          init = `[${items.join(', ')}${items.length < n ? `, ...new Array(${n - items.length}).fill(0)` : ''}]`;
        } else {
          const e = this.assign();
          init = wrapExpr(type, e.code);
        }
      } else if (array) {
        if (size === null) this.err('Mảng cần kích thước');
        init = `new Array(${size}).fill(0)`;
      } else init = '0';
      this.declare(name, { type, array }, tok);
      parts.push(isGlobal ? `u_${name} = ${init};` : `let u_${name} = ${init};`);
      if (this.isOp(',')) { this.p++; name = this.eat('id').value; continue; }
      break;
    }
    this.eat('op', ';');
    return parts.join(' ');
  }

  constInt() {
    const e = this.ternary();
    // Only literal integer sizes (possibly from #define) are allowed.
    if (!/^-?\d+$/.test(e.code)) this.err('Kích thước mảng phải là số hằng');
    return Number(e.code);
  }

  // ---- statements ----
  parseBlock(newScope = true) {
    this.eat('op', '{');
    if (newScope) this.scopes.push(new Map());
    const out = [];
    while (!this.isOp('}')) out.push(this.statement());
    this.eat('op', '}');
    if (newScope) this.scopes.pop();
    return out.join('\n');
  }

  statement() {
    const tok = this.t;
    const ln = `$.line = ${tok.line}; $.t += $.STMT_US;`;
    if (this.isOp('{')) return `{ ${this.parseBlock()} }`;
    if (this.isOp(';')) { this.p++; return ''; }
    if (this.isTypeStart()) {
      const type = this.parseType();
      const name = this.eat('id').value;
      return `${ln} ${this.parseVarDeclRest(type, name, tok, false)}`;
    }
    if (this.t.type === 'id') {
      switch (this.t.value) {
        case 'if': {
          this.p++; this.eat('op', '(');
          const c = this.expr(); this.eat('op', ')');
          const a = this.scoped(() => this.statement());
          let b = '';
          if (this.is('id', 'else')) { this.p++; b = ` else { ${this.scoped(() => this.statement())} }`; }
          return `${ln} if (${c.code}) { ${a} }${b}`;
        }
        case 'while': {
          this.p++; this.eat('op', '(');
          const c = this.expr(); this.eat('op', ')');
          const body = this.scoped(() => this.statement());
          return `${ln} while (${c.code}) { if ($.tick()) yield 0; ${body} }`;
        }
        case 'do': {
          this.p++;
          const body = this.scoped(() => this.statement());
          this.eat('id', 'while'); this.eat('op', '(');
          const c = this.expr(); this.eat('op', ')'); this.eat('op', ';');
          return `${ln} do { if ($.tick()) yield 0; ${body} } while (${c.code});`;
        }
        case 'for': {
          this.p++; this.eat('op', '(');
          this.scopes.push(new Map());
          let init = '';
          if (this.isTypeStart()) {
            const type = this.parseType(); const name = this.eat('id').value;
            init = this.parseVarDeclRest(type, name, tok, false).replace(/;\s*$/, '');
          } else { if (!this.isOp(';')) init = this.expr().code; this.eat('op', ';'); }
          const c = this.isOp(';') ? '' : this.expr().code; this.eat('op', ';');
          const upd = this.isOp(')') ? '' : this.expr().code; this.eat('op', ')');
          const body = this.scoped(() => this.statement());
          this.scopes.pop();
          return `${ln} for (${init}; ${c}; ${upd}) { if ($.tick()) yield 0; ${body} }`;
        }
        case 'switch': {
          this.p++; this.eat('op', '(');
          const v = this.expr(); this.eat('op', ')'); this.eat('op', '{');
          this.scopes.push(new Map());
          const out = [];
          while (!this.isOp('}')) {
            if (this.is('id', 'case')) { this.p++; const k = this.ternary(); this.eat('op', ':'); out.push(`case ${k.code}:`); }
            else if (this.is('id', 'default')) { this.p++; this.eat('op', ':'); out.push('default:'); }
            else out.push(this.statement());
          }
          this.eat('op', '}');
          this.scopes.pop();
          return `${ln} switch (${v.code}) { ${out.join('\n')} }`;
        }
        case 'break': this.p++; this.eat('op', ';'); return 'break;';
        case 'continue': this.p++; this.eat('op', ';'); return 'continue;';
        case 'return': {
          this.p++;
          if (this.isOp(';')) { this.p++; return `${ln} return 0;`; }
          const e = this.expr(); this.eat('op', ';');
          return `${ln} return ${wrapExpr(this.curRet, e.code)};`;
        }
        case 'goto': this.err('Chưa hỗ trợ goto');
      }
    }
    const e = this.expr(); this.eat('op', ';');
    return `${ln} ${e.code};`;
  }
  scoped(fn) { this.scopes.push(new Map()); try { return fn(); } finally { this.scopes.pop(); } }

  // ---- expressions: each returns {code, type, lv?: {get, set(v)}} ----
  expr(noComma = false) {
    let e = this.assign();
    while (!noComma && this.isOp(',')) { this.p++; const r = this.assign(); e = { code: `(${e.code}, ${r.code})`, type: r.type }; }
    return e;
  }

  assign() {
    const left = this.ternary();
    const ops = ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='];
    if (this.t.type === 'op' && ops.includes(this.t.value)) {
      const op = this.eat('op').value;
      if (!left.lv) this.err('Vế trái của phép gán không gán được');
      const right = this.assign();
      const val = op === '=' ? right : binary(op.slice(0, -1), left, right, this);
      return { code: `(${left.lv.set(wrapExpr(left.type, val.code))})`, type: left.type };
    }
    return left;
  }

  ternary() {
    const c = this.binaryLevel(0);
    if (this.isOp('?')) {
      this.p++;
      const a = this.assign(); this.eat('op', ':'); const b = this.assign();
      return { code: `(${c.code} ? ${a.code} : ${b.code})`, type: arith(a.type, b.type) };
    }
    return c;
  }

  binaryLevel(level) {
    const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
    if (level >= LEVELS.length) return this.unary();
    let left = this.binaryLevel(level + 1);
    while (this.t.type === 'op' && LEVELS[level].includes(this.t.value)) {
      const op = this.eat('op').value;
      const right = this.binaryLevel(level + 1);
      left = binary(op, left, right, this);
    }
    return left;
  }

  unary() {
    if (this.isCast()) {
      this.p++;
      const type = this.parseType(); this.eat('op', ')');
      const e = this.unary();
      return { code: wrapExpr(type, e.code), type };
    }
    if (this.t.type === 'op') {
      const op = this.t.value;
      if (op === '-' || op === '+') { this.p++; const e = this.unary(); const t = promote(e.type); return { code: t.int ? `$.${t.wrap}(${op}(${e.code}))` : `(${op}(${e.code}))`, type: t }; }
      if (op === '!') { this.p++; const e = this.unary(); return { code: `(${e.code} ? 0 : 1)`, type: T.i16 }; }
      if (op === '~') { this.p++; const e = this.unary(); const t = promote(e.type); if (!t.int) this.err('~ cần số nguyên'); return { code: `$.${t.wrap}(~(${e.code}))`, type: t }; }
      if (op === '++' || op === '--') {
        this.p++; const e = this.unary();
        if (!e.lv) this.err(`${op} cần một biến`);
        return { code: `(${e.lv.set(wrapExpr(e.type, `${e.code} ${op[0]} 1`))})`, type: e.type };
      }
      if (op === '&' || op === '*') this.err('Chưa hỗ trợ con trỏ');
    }
    return this.postfix();
  }

  postfix() {
    let e = this.primary();
    for (;;) {
      if (this.isOp('[')) {
        this.p++;
        const idx = this.expr(); this.eat('op', ']');
        if (!e.arrayOf) this.err('Chỉ mục [] chỉ dùng cho mảng');
        const base = e.code, elt = e.arrayOf;
        const ref = `${base}[$.idx(${idx.code}, ${base}.length)]`;
        e = { code: ref, type: elt, lv: { set: v => `${ref} = ${v}` } };
      } else if (this.isOp('++') || this.isOp('--')) {
        const op = this.eat('op').value;
        if (!e.lv) this.err(`${op} cần một biến`);
        const tmp = this.newTmp();
        e = { code: `(${tmp} = ${e.code}, ${e.lv.set(wrapExpr(e.type, `${tmp} ${op[0]} 1`))}, ${tmp})`, type: e.type };
      } else return e;
    }
  }

  newTmp() { const n = `$t${this.tmp++}`; (this.fnTmps || []).push(n); return n; }

  args() {
    this.eat('op', '(');
    const a = [];
    while (!this.isOp(')')) { a.push(this.assign()); if (!this.isOp(')')) this.eat('op', ','); }
    this.eat('op', ')');
    return a;
  }

  primary() {
    const tok = this.t;
    if (tok.type === 'num') {
      this.p++;
      const { val, isFloat, suffix } = tok.value;
      if (isFloat) return { code: String(Math.fround(val)), type: T.f32 };
      const type = suffix.includes('U') ? (suffix.includes('L') || val > 0xffff ? T.u32 : T.u16)
        : suffix.includes('L') || val > 32767 ? (val > 0x7fffffff ? T.u32 : T.i32) : T.i16;
      return { code: String(val), type };
    }
    if (tok.type === 'str') { this.p++; return { code: JSON.stringify(tok.value), type: T.str }; }
    if (this.isOp('(')) { this.p++; const e = this.expr(); this.eat('op', ')'); return { ...e, code: `(${e.code})` }; }
    if (tok.type !== 'id') this.err(`Không hiểu "${tok.value}"`);
    const name = tok.value;
    this.p++;

    if (name === 'Serial') {
      if (this.isOp('.')) this.p++; else this.err('Thiếu "." sau Serial');
      const m = this.eat('id').value;
      const a = this.args();
      if (m === 'begin') return { code: `$.serialBegin(${a.map(x => x.code).join(', ')})`, type: T.void };
      if (m === 'print' || m === 'println') {
        const [v, fmt] = a;
        const kind = !v ? 'none' : v.type === T.str ? 'str' : v.type.int ? 'int' : 'float';
        return { code: `$.serialPrint(${v ? v.code : "''"}, '${kind}', ${fmt ? fmt.code : 'undefined'}, ${m === 'println'})`, type: T.u16 };
      }
      if (m === 'available') return { code: '0', type: T.i16 };
      if (m === 'read') return { code: '(-1)', type: T.i16 };
      if (m === 'write') return { code: `$.serialPrint(String.fromCharCode(${a[0].code}), 'str', undefined, false)`, type: T.u16 };
      if (m === 'flush') return { code: '0', type: T.void };
      this.err(`Serial.${m} chưa hỗ trợ`, tok);
    }

    if (this.isOp('(')) {
      const a = this.args();
      const user = this.funcs.get(name);
      if (user) {
        if (!user.defined) this.err(`Hàm "${name}" khai báo nhưng chưa định nghĩa`, tok);
        if (a.length !== user.params.length) this.err(`Hàm "${name}" cần ${user.params.length} tham số`, tok);
        return { code: `(yield* u_${name}(${a.map(x => x.code).join(', ')}))`, type: user.ret };
      }
      const b = BUILTINS[name];
      if (!b) this.err(`Hàm "${name}" chưa có (chưa định nghĩa hoặc chưa hỗ trợ)`, tok);
      return builtinCall(name, b, a, this, tok);
    }

    if (name in CONSTANTS) return { code: String(CONSTANTS[name]), type: name === 'true' || name === 'false' ? T.bool : T.i16 };
    if (name in MODES) return { code: MODES[name], type: T.i16 };
    if (name in FLOAT_CONSTANTS) return { code: String(FLOAT_CONSTANTS[name]), type: T.f32 };
    const v = this.lookup(name);
    if (!v) this.err(`Biến "${name}" chưa khai báo`, tok);
    const code = 'u_' + name;
    if (v.array) return { code, type: v.type, arrayOf: v.type };
    return { code, type: v.type, lv: { set: val => `${code} = ${val}` } };
  }
}

function wrapExpr(type, code) {
  if (!type || type === T.void || type === T.str) return code;
  return `$.${type.wrap}(${code})`;
}

function binary(op, a, b, c) {
  if (a.type === T.str || b.type === T.str) c.err('Không tính toán được với chuỗi');
  if (['==', '!=', '<', '>', '<=', '>='].includes(op)) {
    const jsop = op === '==' ? '===' : op === '!=' ? '!==' : op;
    return { code: `(${a.code} ${jsop} ${b.code} ? 1 : 0)`, type: T.i16 };
  }
  if (op === '&&' || op === '||') return { code: `((${a.code}) ${op} (${b.code}) ? 1 : 0)`, type: T.i16 };
  const t = arith(a.type, b.type);
  if (!t.int) {
    if (['%', '<<', '>>', '&', '|', '^'].includes(op)) c.err(`Phép ${op} cần số nguyên`);
    return { code: `Math.fround(${a.code} ${op} ${b.code})`, type: t };
  }
  let code;
  if (op === '/') code = `$.idiv(${a.code}, ${b.code})`;
  else if (op === '%') code = `$.imod(${a.code}, ${b.code})`;
  else if (op === '*' && t.rank >= 3) code = `Math.imul(${a.code}, ${b.code})`;
  else if (op === '>>') code = t === T.u32 || t === T.u16 ? `((${a.code}) >>> (${b.code}))` : `((${a.code}) >> (${b.code}))`;
  else code = `(${a.code} ${op} ${b.code})`;
  return { code: `$.${t.wrap}(${code})`, type: t };
}

function builtinCall(name, [ret, kind], a, c, tok) {
  const args = a.map(x => x.code).join(', ');
  const need = { pinMode: 2, digitalWrite: 2, digitalRead: 1, analogRead: 1, analogWrite: 2, millis: 0, micros: 0,
    delay: 1, delayMicroseconds: 1, abs: 1, min: 2, max: 2, constrain: 3, map: 5, sq: 1, sqrt: 1, sin: 1, cos: 1 }[name];
  if (need !== undefined && a.length !== need) c.err(`${name}() cần ${need} tham số`, tok);
  if (kind === 'gen') return { code: `(yield* $.${name}(${args}))`, type: ret };
  if (['abs', 'min', 'max', 'constrain', 'sq'].includes(name)) {
    const t = a.reduce((acc, x) => arith(acc, x.type), T.bool);
    return { code: wrapExpr(t, `$.${name}(${args})`), type: t };
  }
  return { code: `$.${name}(${args})`, type: ret };
}

/**
 * Compiles source to a factory: (api) => generator function $main.
 * @returns {{ok:true, factory:Function, js:string} | {ok:false, error:{message, line}}}
 */
export function compileArduinoSubset(src) {
  try {
    const js = new Compiler(src).compile();
    // The generated code only sees `$` (the runtime API); every user identifier is prefixed with u_.
    const factory = new Function('$', js);
    return { ok: true, factory, js };
  } catch (e) {
    if (e instanceof CompileError) return { ok: false, error: { message: e.message, line: e.line } };
    if (e instanceof SyntaxError) return { ok: false, error: { message: 'Lỗi dịch nội bộ: ' + e.message, line: 0 } };
    throw e;
  }
}
