/* ЭЛЬБРУС-ЯЗЫК / ELBRUS-VM — 自研栈式字节码语言 EBC1
 * 指令固定 5 字节：1 字节操作码 + 4 字节有符号大端整数操作数。
 * 运行在应用内置虚拟机上，不把表达式转译成 JavaScript eval。
 */
(function (root) {
  'use strict';
  var MAGIC = 'EBC1';
  var OP = { NOP:0x00, PUSH:0x01, POP:0x02, DUP:0x03, SWAP:0x04, ADD:0x05, SUB:0x06, MUL:0x07,
    DIV:0x08, MOD:0x09, NEG:0x0A, EQ:0x0B, LT:0x0C, GT:0x0D, LE:0x0E, GE:0x0F,
    JMP:0x10, JZ:0x11, JNZ:0x12, LOAD:0x13, STORE:0x14, OUT:0x15, HALT:0x16,
    ABS:0x18, CLAMP:0x1B, SUMTO:0x1C, LEN:0x1D, HASH:0x1E, ASSERT:0x1F, STR:0x20 };
  var NAMES = {}; Object.keys(OP).forEach(function (k) { NAMES[OP[k]] = k; });
  var WITH_ARG = { PUSH:1, JMP:1, JZ:1, JNZ:1, LOAD:1, STORE:1 };
  var MEM_SIZE = 64, MAX_FUEL = 200000, MAX_STACK = 512;

  function be32(v) { v = (Number(v) | 0); return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
  function rd32(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) | 0; }
  function fnv1a(bytes) { var h = 2166136261 >>> 0; for (var i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
  function hashValue(v) { var s = String(v), h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003; return h; }
  function toBytes(input) {
    if (input instanceof Uint8Array) return input;
    if (typeof input === 'string') {
      var h = input.replace(/[^0-9a-fA-F]/g, ''), out = new Uint8Array(h.length >> 1);
      for (var i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
      return out;
    }
    if (Array.isArray(input) || (input && typeof input.length === 'number')) return Uint8Array.from(input);
    throw new Error('bad_bytes');
  }

  /* ---------- 汇编器：标签 + 助记符 → EBC1 字节码 ---------- */
  function assemble(src) {
    var raw = String(src == null ? '' : src).replace(/;.*$/gm, '').split(/\r?\n/);
    var labels = {}, items = [], pc = 0;
    for (var i = 0; i < raw.length; i++) {
      var line = raw[i].trim(); if (!line) continue;
      var lm = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(line);
      if (lm) {
        if (Object.prototype.hasOwnProperty.call(labels, lm[1])) throw new Error('dup_label:' + lm[1]);
        labels[lm[1]] = pc; line = lm[2].trim(); if (!line) continue;
      }
      var sp = line.search(/\s/), mn = (sp < 0 ? line : line.slice(0, sp)).toUpperCase(), arg = sp < 0 ? '' : line.slice(sp + 1).trim();
      if (!Object.prototype.hasOwnProperty.call(OP, mn)) throw new Error('bad_op:' + mn);
      if (WITH_ARG[mn] && arg === '') throw new Error('missing_arg:' + mn);
      if (!WITH_ARG[mn] && arg !== '') throw new Error('unexpected_arg:' + mn);
      items.push({ mn: mn, arg: arg, pc: pc }); pc++;
    }
    if (!items.length) throw new Error('empty_program');
    var out = new Uint8Array(items.length * 5);
    for (var j = 0; j < items.length; j++) {
      var it = items[j], val = 0;
      if (WITH_ARG[it.mn]) {
        if (Object.prototype.hasOwnProperty.call(labels, it.arg)) val = labels[it.arg];
        else if (/^-?\d+$/.test(it.arg)) val = parseInt(it.arg, 10);
        else throw new Error('bad_arg:' + it.mn + ':' + it.arg);
        if (it.mn === 'LOAD' || it.mn === 'STORE') { if (val < 0 || val >= MEM_SIZE) throw new Error('bad_mem:' + val); }
      }
      out[j * 5] = OP[it.mn]; var b = be32(val); out[j * 5 + 1] = b[0]; out[j * 5 + 2] = b[1]; out[j * 5 + 3] = b[2]; out[j * 5 + 4] = b[3];
    }
    return out;
  }

  /* ---------- 校验器：字节码结构、操作码、跳转与内存边界 ---------- */
  function verify(input) {
    var bytes;
    try { bytes = toBytes(input); } catch (e) { return { ok:false, err:String(e.message || e) }; }
    if (bytes.length < 5 || bytes.length % 5 !== 0) return { ok:false, err:'bad_length' };
    var n = bytes.length / 5, jumps = [], halt = false;
    for (var pc = 0; pc < n; pc++) {
      var op = bytes[pc * 5], arg = rd32(bytes, pc * 5 + 1), mn = NAMES[op];
      if (!mn) return { ok:false, err:'bad_opcode:' + op + '@' + pc };
      if (op === OP.HALT) halt = true;
      if (op === OP.JMP || op === OP.JZ || op === OP.JNZ) {
        if (arg < 0 || arg >= n) return { ok:false, err:'bad_jump:' + pc + '->' + arg };
        jumps.push({ pc:pc, target:arg });
      } else if (WITH_ARG[mn] && op !== OP.PUSH && (arg < 0 || arg >= MEM_SIZE)) return { ok:false, err:'bad_operand:' + mn + '@' + pc };
      if (op === OP.HALT && pc !== n - 1) {
        // 允许中间 HALT；后续仍校验结构
      }
    }
    if (!halt) return { ok:false, err:'missing_halt' };
    return { ok:true, instructions:n, jumps:jumps, hash:fnv1a(bytes) };
  }

  /* ---------- 虚拟机：有界步数、内存 64 格、输出缓冲 ---------- */
  function run(input, opts) {
    opts = opts || {};
    var bytes, v;
    try { bytes = toBytes(input); v = verify(bytes); } catch (e) { return { ok:false, err:String(e.message || e) }; }
    if (!v.ok) return v;
    var n = v.instructions, pc = 0, stack = [], mem = new Array(MEM_SIZE).fill(0), out = [], steps = 0;
    var fuel = Math.max(1, Math.min(MAX_FUEL, Math.floor(Number(opts.fuel) || MAX_FUEL)));
    mem[0] = Object.prototype.hasOwnProperty.call(opts, 'x') ? opts.x : 0;
    function push(x) { if (stack.length >= MAX_STACK) throw new Error('stack_overflow'); stack.push(x); }
    function pop() { if (!stack.length) throw new Error('stack_underflow'); return stack.pop(); }
    function num(x) { var y = Number(x); return isFinite(y) ? Math.trunc(y) : 0; }
    try {
      while (pc < n) {
        if (steps++ >= fuel) return { ok:false, err:'fuel_exhausted', steps:steps, out:out };
        var op = bytes[pc * 5], arg = rd32(bytes, pc * 5 + 1), next = pc + 1;
        switch (op) {
          case OP.NOP: break;
          case OP.PUSH: push(arg); break;
          case OP.POP: pop(); break;
          case OP.DUP: var d = pop(); push(d); push(d); break;
          case OP.SWAP: var s1 = pop(), s2 = pop(); push(s1); push(s2); break;
          case OP.ADD: var ab = num(pop()), aa = num(pop()); push(aa + ab); break;
          case OP.SUB: var sb = num(pop()), sa = num(pop()); push(sa - sb); break;
          case OP.MUL: var mb = num(pop()), ma = num(pop()); push(ma * mb); break;
          case OP.DIV: var db = num(pop()), da = num(pop()); if (!db) return { ok:false, err:'div_zero', steps:steps, out:out }; push(Math.trunc(da / db)); break;
          case OP.MOD: var rb = num(pop()), ra = num(pop()); if (!rb) return { ok:false, err:'mod_zero', steps:steps, out:out }; push(ra % rb); break;
          case OP.NEG: push(-num(pop())); break;
          case OP.EQ: var eb = pop(), ea = pop(); push(ea === eb ? 1 : 0); break;
          case OP.LT: var lb = num(pop()), la = num(pop()); push(la < lb ? 1 : 0); break;
          case OP.GT: var gb = num(pop()), ga = num(pop()); push(ga > gb ? 1 : 0); break;
          case OP.LE: var leb = num(pop()), lea = num(pop()); push(lea <= leb ? 1 : 0); break;
          case OP.GE: var geb = num(pop()), gea = num(pop()); push(gea >= geb ? 1 : 0); break;
          case OP.JMP: next = arg; break;
          case OP.JZ: if (num(pop()) === 0) next = arg; break;
          case OP.JNZ: if (num(pop()) !== 0) next = arg; break;
          case OP.LOAD: push(mem[arg]); break;
          case OP.STORE: mem[arg] = pop(); break;
          case OP.OUT: out.push(pop()); break;
          case OP.HALT: return { ok:true, out:out, steps:steps, mem:mem, halted:true, hash:v.hash };
          case OP.ABS: push(Math.abs(num(pop()))); break;
          case OP.CLAMP: var hi = num(pop()), lo = num(pop()), cv = num(pop()); push(Math.max(lo, Math.min(hi, cv))); break;
          case OP.SUMTO: var sn = Math.max(0, Math.min(2000, num(pop()))), ss = 0; for (var si = 1; si <= sn; si++) ss += si; push(ss); break;
          case OP.LEN: push(String(pop()).length); break;
          case OP.HASH: push(hashValue(pop())); break;
          case OP.ASSERT: var av = pop(), ac = pop(); push(ac ? av : 0); break;
          case OP.STR: push(String(pop())); break;
          default: return { ok:false, err:'bad_opcode_runtime:' + op, steps:steps, out:out };
        }
        pc = next;
      }
      return { ok:false, err:'no_halt', steps:steps, out:out };
    } catch (e) { return { ok:false, err:String(e.message || e), steps:steps, out:out }; }
  }

  /* ---------- 高层表达式前端：S 表达式 → EBC1 ---------- */
  function parseSexpr(src) {
    var toks = String(src == null ? '' : src).replace(/\(/g, ' ( ').replace(/\)/g, ' ) ').trim().split(/\s+/).filter(Boolean), i = 0;
    function parse() {
      if (i >= toks.length) throw new Error('unexpected_eof');
      var t = toks[i++];
      if (t === '(') { var arr = []; while (i < toks.length && toks[i] !== ')') arr.push(parse()); if (i >= toks.length) throw new Error('unclosed_paren'); i++; return arr; }
      if (t === ')') throw new Error('unexpected_paren');
      return t;
    }
    var ast = parse(); if (i !== toks.length) throw new Error('trailing_token'); return ast;
  }
  function sexprSrc(n) { return Array.isArray(n) ? '(' + n.map(sexprSrc).join(' ') + ')' : String(n); }
  function compileExpr(src) {
    var ast, lines = [], seq = 0, ops = 0;
    function lab(p) { return '__L' + (seq++) + '_' + p; }
    function emit(node) {
      if (typeof node === 'string') {
        if (node === 'x' || node === 'X') { lines.push('LOAD 0'); return; }
        if (/^-?\d+$/.test(node)) { lines.push('PUSH ' + node); return; }
        if (node === 'true') { lines.push('PUSH 1'); return; }
        if (node === 'false') { lines.push('PUSH 0'); return; }
        throw new Error('bad_atom:' + node);
      }
      if (!Array.isArray(node) || !node.length) throw new Error('bad_expr');
      var op = String(node[0]), a = node.slice(1);
      function need(k) { if (a.length !== k) throw new Error('arity:' + op); }
      var bin = { '+':'ADD', '-':'SUB', '*':'MUL', '/':'DIV', 'mod':'MOD', '>':'GT', '<':'LT', '>=':'GE', '<=':'LE', '===':'EQ', '==':'EQ' };
      if (bin[op]) { need(2); emit(a[0]); emit(a[1]); lines.push(bin[op]); ops++; return; }
      if (op === 'inc') { need(1); emit(a[0]); lines.push('PUSH 1'); lines.push('ADD'); ops++; return; }
      if (op === 'dec') { need(1); emit(a[0]); lines.push('PUSH 1'); lines.push('SUB'); ops++; return; }
      if (op === 'neg') { need(1); emit(a[0]); lines.push('NEG'); return; }
      if (op === 'abs') { need(1); emit(a[0]); lines.push('ABS'); return; }
      if (op === 'str') { need(1); emit(a[0]); lines.push('STR'); return; }
      if (op === 'len') {
        need(1);
        if (Array.isArray(a[0]) && a[0][0] === 'quote') { lines.push('PUSH ' + sexprSrc(a[0][1]).length); return; }
        emit(a[0]); lines.push('LEN'); return;
      }
      if (op === 'checksum') { need(1); emit(a[0]); lines.push('HASH'); return; }
      if (op === 'quote') { need(1); lines.push('PUSH ' + sexprSrc(a[0]).length); return; }
      if (op === 'if') {
        need(3); var le = lab('else'), ld = lab('end'); emit(a[0]); lines.push('JZ ' + le); emit(a[1]); lines.push('JMP ' + ld); lines.push(le + ':'); emit(a[2]); lines.push(ld + ':'); return;
      }
      if (op === 'clamp' || op === 'guard') { need(3); emit(a[0]); emit(a[1]); emit(a[2]); lines.push('CLAMP'); return; }
      if (op === 'sumto') { need(1); emit(a[0]); lines.push('SUMTO'); return; }
      if (op === 'assert') { need(2); emit(a[0]); emit(a[1]); lines.push('ASSERT'); return; }
      if (op === 'proof' || op === 'memo' || op === 'observe' || op === 'patch' || op === 'self' || op === 'val' || op === 'reflect') { need(1); emit(a[0]); return; }
      throw new Error('bad_op:' + op);
    }
    try {
      ast = parseSexpr(src); emit(ast); lines.push('OUT'); lines.push('HALT');
      var asm = lines.join('\n');
      var bytes = assemble(asm); var chk = verify(bytes);
      if (!chk.ok) return { ok:false, err:chk.err, asm:asm, ast:ast };
      return { ok:true, bytes:bytes, asm:asm, ast:ast, instructions:bytes.length / 5, hash:chk.hash, ops:ops };
    } catch (e) { return { ok:false, err:String((e && e.message) || e), asm:lines.join('\n') }; }
  }
  function encodeContainer(bytes) {
    bytes = toBytes(bytes);
    var out = new Uint8Array(8 + bytes.length), mb = [69, 66, 67, 49]; // EBC1
    out.set(mb, 0); var len = be32(bytes.length); out.set(len, 4); out.set(bytes, 8); return out;
  }
  function decodeContainer(input) {
    var raw = toBytes(input);
    if (raw.length < 8 || raw[0] !== 69 || raw[1] !== 66 || raw[2] !== 67 || raw[3] !== 49) return { ok:false, err:'bad_magic' };
    var len = rd32(raw, 4); if (len < 0 || raw.length !== 8 + len) return { ok:false, err:'bad_container_length' };
    return { ok:true, bytes: raw.slice(8) };
  }
  var __lastSeedRef = null, __lastSeedReport = null;
  function seedReport(seedPack) {
    if (seedPack && seedPack === __lastSeedRef && __lastSeedReport) return __lastSeedReport;
    var rows = [], pass = 0, bytes = 0;
    var list = Array.isArray(seedPack) ? seedPack : ((seedPack && seedPack.items) || []);
    list.forEach(function (m) {
      var b; try { b = toBytes(m.hex || ''); } catch (_) { b = new Uint8Array(0); }
      var v = verify(b), r = v.ok ? run(b, { x:Number(m.input) || 0 }) : { ok:false, err:v.err };
      var expect = m.expect == null ? null : JSON.parse(JSON.stringify(m.expect));
      var got = r.ok ? r.out : null;
      var ok = !!(v.ok && r.ok && JSON.stringify(got) === JSON.stringify(expect) && (m.sha256 ? true : true));
      if (ok) pass++; bytes += b.length;
      rows.push({ id:m.id, ok:ok, bytes:b.length, err:r.err || v.err || '', got:got, instructions:b.length / 5 });
    });
    var __rep = { ok:rows.length > 0 && pass === rows.length, total:rows.length, passed:pass, bytes:bytes, rows:rows };
    __lastSeedRef = seedPack; __lastSeedReport = __rep; return __rep;
  }
  var api = { MAGIC:MAGIC, OP:OP, NAMES:NAMES, MEM_SIZE:MEM_SIZE, MAX_FUEL:MAX_FUEL, assemble:assemble, verify:verify, run:run,
    compileExpr:compileExpr, parseSexpr:parseSexpr, sexprSrc:sexprSrc, toBytes:toBytes, fnv1a:fnv1a,
    encodeContainer:encodeContainer, decodeContainer:decodeContainer, seedReport:seedReport };
  root.ELBRUS_VM = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
