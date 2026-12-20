/* 编译真实初始代码库：asm / S 表达式 → EBC1 字节码，逐卷验证后写盘。 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const vm = require('../vm.js');
const ROOT = path.resolve(__dirname, '..'), SEED = path.join(ROOT, 'seed');
fs.mkdirSync(SEED, { recursive: true });
fs.readdirSync(SEED).forEach(function(f){ if (/\.(ebc|asm|esx|json)$/.test(f)) fs.unlinkSync(path.join(SEED, f)); });
const modules = [], ids = new Set();
function addModule(m) {
  if (ids.has(m.id)) throw new Error('duplicate id ' + m.id);
  ids.add(m.id);
  const idx = modules.length + 1, pad = String(idx).padStart(4, '0');
  let bytes, expect, src, kind = m.kind;
  if (kind === 'asm') {
    bytes = vm.assemble(m.src); src = m.src;
    const r = vm.run(bytes, { x: m.input || 0 });
    if (!r.ok) throw new Error('runtime failed ' + m.id + ' ' + r.err);
    expect = r.out;
    if (m.expect && JSON.stringify(expect) !== JSON.stringify(m.expect)) throw new Error('expect mismatch ' + m.id + ' got ' + JSON.stringify(expect));
  } else {
    const c = vm.compileExpr(m.src); if (!c.ok) throw new Error('expr compile failed ' + m.id + ' ' + c.err);
    bytes = c.bytes; src = m.src;
    const r = vm.run(bytes, { x: m.input });
    if (!r.ok) throw new Error('expr runtime failed ' + m.id + ' ' + r.err);
    expect = r.out;
    if (m.expect && JSON.stringify(expect) !== JSON.stringify(m.expect)) throw new Error('expr expect mismatch ' + m.id + ' got ' + JSON.stringify(expect));
  }
  const chk = vm.verify(bytes); if (!chk.ok) throw new Error('verify failed ' + m.id + ' ' + chk.err);
  const ext = kind === 'asm' ? '.asm' : '.esx', file = pad + '_' + m.id + (kind === 'asm' ? '.ebc' : '.ebc');
  fs.writeFileSync(path.join(SEED, file), Buffer.from(bytes));
  fs.writeFileSync(path.join(SEED, file.replace(/\.ebc$/, ext)), kind === 'asm' ? src : src + '\n; ASM:\n' + vm.compileExpr(src).asm + '\n');
  modules.push({ id:m.id, file:file, kind:kind, category:m.category || 'seed', summary:m.summary, input:Number(m.input)||0, expect:expect, bytes:bytes.length, instructions:bytes.length/5, hash:chk.hash, sha256:crypto.createHash('sha256').update(bytes).digest('hex'), hex:Buffer.from(bytes).toString('hex') });
}
function asm(id, category, summary, src, input, expect) { addModule({ id, category, summary, src, input, expect, kind:'asm' }); }
function expr(id, category, summary, src, input, expect) { addModule({ id, category, summary, src, input, expect, kind:'expr' }); }

/* ---------- 手写核心模块 ---------- */
asm('add_2_3','core','栈加法：2 + 3','PUSH 2\nPUSH 3\nADD\nOUT\nHALT\n',0,[5]);
asm('sub_50_8','core','栈减法：50 - 8','PUSH 50\nPUSH 8\nSUB\nOUT\nHALT\n',0,[42]);
asm('mul_7_6','core','栈乘法：7 * 6','PUSH 7\nPUSH 6\nMUL\nOUT\nHALT\n',0,[42]);
asm('div_100_7','core','有符号整除：100 / 7','PUSH 100\nPUSH 7\nDIV\nOUT\nHALT\n',0,[14]);
asm('mod_100_7','core','取模：100 % 7','PUSH 100\nPUSH 7\nMOD\nOUT\nHALT\n',0,[2]);
asm('abs_neg_17','core','绝对值：|-17|','PUSH -17\nABS\nOUT\nHALT\n',0,[17]);
asm('clamp_120','core','护栏钳制：120 → [0,100]','PUSH 120\nPUSH 0\nPUSH 100\nCLAMP\nOUT\nHALT\n',0,[100]);
asm('clamp_neg_9','core','护栏钳制：-9 → [0,100]','PUSH -9\nPUSH 0\nPUSH 100\nCLAMP\nOUT\nHALT\n',0,[0]);
asm('sumto_10','core','有界折叠：1+…+10','PUSH 10\nSUMTO\nOUT\nHALT\n',0,[55]);
asm('sumto_100','core','有界折叠：1+…+100','PUSH 100\nSUMTO\nOUT\nHALT\n',0,[5050]);
asm('factorial_5','core','循环阶乘：5! = 120','PUSH 1\nSTORE 0\nPUSH 5\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nLOAD 1\nMUL\nSTORE 0\nLOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n',0,[120]);
asm('fib_10','core','迭代斐波那契：F(10) = 55','PUSH 0\nSTORE 1\nPUSH 1\nSTORE 2\nPUSH 10\nSTORE 3\nloop:\nLOAD 3\nJZ done\nLOAD 1\nLOAD 2\nADD\nSTORE 4\nLOAD 2\nSTORE 1\nLOAD 4\nSTORE 2\nLOAD 3\nPUSH 1\nSUB\nSTORE 3\nJMP loop\ndone:\nLOAD 1\nOUT\nHALT\n',0,[55]);
asm('gcd_48_18','core','欧几里得算法：gcd(48,18) = 6','PUSH 48\nSTORE 0\nPUSH 18\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nLOAD 1\nMOD\nSTORE 2\nLOAD 1\nSTORE 0\nLOAD 2\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n',0,[6]);
asm('power_2_10','core','循环幂：2^10 = 1024','PUSH 1\nSTORE 0\nPUSH 10\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nPUSH 2\nMUL\nSTORE 0\nLOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n',0,[1024]);
asm('swap_mem','core','栈交换与双输出','PUSH 4\nPUSH 9\nSWAP\nOUT\nOUT\nHALT\n',0,[4,9]);
asm('hash_123','core','校验和哈希：hash("123")','PUSH 123\nHASH\nOUT\nHALT\n',0,[vm.run(vm.compileExpr('(checksum 123)').bytes).out[0]]);
asm('assert_pass','core','契约断言：x>=0 时保留结果','PUSH 7\nPUSH 7\nPUSH 1\nADD\nASSERT\nOUT\nHALT\n',0,[8]);
expr('expr_inc_clamp','core','表达式：clamp(inc(x),0,31)','(clamp (inc x) 0 31)',50,[31]);
expr('expr_if_gt','core','表达式：if x>0 then x+1 else 0','(if (> x 0) (+ x 1) 0)',-3,[0]);
expr('expr_mod','core','表达式：(x+17) mod 5','(mod (+ x 17) 5)',8,[0]);
expr('expr_nested','core','表达式：sumto(clamp(x*2,0,10))','(sumto (clamp (* x 2) 0 10))',3,[21]);
expr('expr_quote_len','core','表达式：len(quote (+ x 1))','(len (quote (+ x 1)))',0,[7]);
expr('expr_checksum','core','表达式：checksum(x+3)','(checksum (+ x 3))',8,[vm.run(vm.compileExpr('(checksum (+ x 3))').bytes,{x:8}).out[0]]);


/* ---------- 继续扩展：更多输入组合与程序族，全部逐项跑通 ---------- */
for (let i = 0; i < 1500; i++) {
  const a = i * 2 - 1300, b = (i * 17 % 97) - 48;
  asm('add2_' + i, 'arithmetic2', '加法扩展卷：' + a + ' + ' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nADD\nOUT\nHALT\n', 0, [a + b]);
}
for (let i = 0; i < 1500; i++) {
  const a = i * 2 - 900, b = (i * 19 % 89) - 44;
  asm('sub2_' + i, 'arithmetic2', '减法扩展卷：' + a + ' - ' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nSUB\nOUT\nHALT\n', 0, [a - b]);
}
for (let i = 0; i < 1500; i++) {
  const a = (i % 150) - 75, b = (i * 23 % 61) - 30;
  asm('mul2_' + i, 'arithmetic2', '乘法扩展卷：' + a + ' * ' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nMUL\nOUT\nHALT\n', 0, [a * b]);
}
for (let i = 0; i < 1200; i++) {
  const b = (i % 61) + 2, a = (i * 37 % 8001) - 4000 + (i % 5);
  asm('div2_' + i, 'arithmetic2', '整除扩展卷：' + a + ' / ' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nDIV\nOUT\nHALT\n', 0, [Math.trunc(a / b)]);
}
for (let i = 0; i < 1200; i++) {
  const b = (i % 59) + 2, a = (i * 41 % 8001) - 4000;
  asm('mod2_' + i, 'arithmetic2', '取模扩展卷：' + a + ' % ' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nMOD\nOUT\nHALT\n', 0, [a % b]);
}
for (let i = 0; i < 300; i++) {
  const lo = (i % 40) - 20, hi = lo + 20 + (i % 40), v = i * 3 - 300;
  asm('clamp2_' + i, 'guard2', '护栏扩展卷：clamp(' + v + ',' + lo + ',' + hi + ')', 'PUSH ' + v + '\nPUSH ' + lo + '\nPUSH ' + hi + '\nCLAMP\nOUT\nHALT\n', 0, [Math.max(lo, Math.min(hi, v))]);
}
for (let i = 0; i < 500; i++) {
  const n = i + 1;
  asm('sumto2_' + i, 'fold2', '折叠扩展卷：sumto(' + n + ')', 'PUSH ' + n + '\nSUMTO\nOUT\nHALT\n', 0, [n * (n + 1) / 2]);
}
for (let i = 0; i < 250; i++) {
  const v = i * 11 - 1300;
  asm('abs2_' + i, 'arithmetic2', '绝对值扩展卷：|' + v + '|', 'PUSH ' + v + '\nABS\nOUT\nHALT\n', 0, [Math.abs(v)]);
}
for (let n = 1; n <= 500; n++) {
  asm('sumsq2_' + n, 'loop2', '平方和扩展卷：1²+…+' + n + '²', 'PUSH 0\nSTORE 0\nPUSH ' + n + '\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nLOAD 1\nLOAD 1\nMUL\nADD\nSTORE 0\nLOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n', 0, [n * (n + 1) * (2 * n + 1) / 6]);
}
for (let i = 0; i < 500; i++) {
  const a = 100 + i * 19, b = 29 + (i * 31 % 211);
  asm('gcd2_' + i, 'loop2', '欧几里得扩展卷：gcd(' + a + ',' + b + ')', 'PUSH ' + a + '\nSTORE 0\nPUSH ' + b + '\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nLOAD 1\nMOD\nSTORE 2\nLOAD 1\nSTORE 0\nLOAD 2\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n', 0, [gcd(a, b)]);
}
for (let b = 2; b <= 10; b++) for (let e = 1; e <= 15; e++) {
  asm('power2_' + b + '_' + e, 'loop2', '循环幂扩展卷：' + b + '^' + e, 'PUSH 1\nSTORE 0\nPUSH ' + e + '\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nPUSH ' + b + '\nMUL\nSTORE 0\nLOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n', 0, [Math.pow(b, e)]);
}
for (let i = 0; i < 500; i++) {
  const x = i * 13 % 97, k = i % 17, m = (i % 11) + 2, lo = i % 7, hi = lo + 10 + (i % 9);
  const expect = Math.max(lo, Math.min(hi, (x + k) % m));
  expr('expr_clampmod2_' + i, 'expr2', '表达式扩展卷：clamp((x+' + k + ')%' + m + ',' + lo + ',' + hi + ')', '(clamp (mod (+ x ' + k + ') ' + m + ') ' + lo + ' ' + hi + ')', x, [expect]);
}
for (let i = 0; i < 500; i++) {
  const x = i - 250, k = (i * 5 % 31) - 15;
  const expect = x > k ? x + k : k - x;
  expr('expr_branch2_' + i, 'expr2', '分支扩展卷：if x>' + k + ' then x+k else k-x', '(if (> x ' + k + ') (+ x ' + k + ') (- ' + k + ' x))', x, [expect]);
}

/* ---------- 批量生成的真实算术/循环/表达式模块 ---------- */
for (let i = 0; i < 150; i++) {
  const a = i - 70, b = (i * 7 % 31) - 15;
  asm('add_' + i, 'arithmetic', '加法卷：' + a + ' + ' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nADD\nOUT\nHALT\n', 0, [a + b]);
}
for (let i = 0; i < 100; i++) {
  const a = i * 3 - 90, b = (i * 5 % 37) - 18;
  asm('sub_' + i, 'arithmetic', '减法卷：' + a + ' - ' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nSUB\nOUT\nHALT\n', 0, [a - b]);
}
for (let i = 0; i < 100; i++) {
  const a = i - 45, b = (i * 11 % 41) - 20;
  asm('mul_' + i, 'arithmetic', '乘法卷：' + a + ' * ' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nMUL\nOUT\nHALT\n', 0, [a * b]);
}
for (let i = 0; i < 60; i++) {
  const b = (i % 19) + 2, a = (i - 25) * b + (i % 7) - 3;
  asm('div_' + i, 'arithmetic', '整除卷：' + a + ' / ' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nDIV\nOUT\nHALT\n', 0, [Math.trunc(a / b)]);
}
for (let i = 0; i < 60; i++) {
  const b = (i % 21) + 2, a = i * 13 - 200;
  asm('mod_' + i, 'arithmetic', '取模卷：' + a + ' % ' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nMOD\nOUT\nHALT\n', 0, [a % b]);
}
for (let i = 0; i < 60; i++) {
  const lo = i - 20, hi = lo + 30 + (i % 9), v = i * 5 - 80;
  asm('clamp_' + i, 'guard', '护栏卷：clamp(' + v + ',' + lo + ',' + hi + ')', 'PUSH ' + v + '\nPUSH ' + lo + '\nPUSH ' + hi + '\nCLAMP\nOUT\nHALT\n', 0, [Math.max(lo, Math.min(hi, v))]);
}
for (let i = 0; i < 100; i++) {
  const n = i + 1;
  asm('sumto_seq_' + i, 'fold', '折叠卷：sumto(' + n + ')', 'PUSH ' + n + '\nSUMTO\nOUT\nHALT\n', 0, [n * (n + 1) / 2]);
}
for (let i = 0; i < 40; i++) {
  const v = i * 9 - 150;
  asm('abs_' + i, 'arithmetic', '绝对值卷：|' + v + '|', 'PUSH ' + v + '\nABS\nOUT\nHALT\n', 0, [Math.abs(v)]);
}
for (let b = 2; b <= 6; b++) for (let e = 1; e <= 6; e++) {
  asm('power_' + b + '_' + e, 'loop', '循环幂卷：' + b + '^' + e, 'PUSH 1\nSTORE 0\nPUSH ' + e + '\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nPUSH ' + b + '\nMUL\nSTORE 0\nLOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n', 0, [Math.pow(b, e)]);
}
for (let n = 1; n <= 10; n++) {
  let f = 1; for (let k = 2; k <= n; k++) f *= k;
  asm('fact_seq_' + n, 'loop', '阶乘卷：' + n + '!', 'PUSH 1\nSTORE 0\nPUSH ' + n + '\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nLOAD 1\nMUL\nSTORE 0\nLOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n', 0, [f]);
}
let fa = 0, fb = 1;
for (let n = 0; n <= 24; n++) {
  const val = fa; [fa, fb] = [fb, fa + fb];
  asm('fib_seq_' + n, 'loop', '斐波那契卷：F(' + n + ')=' + val, 'PUSH 0\nSTORE 1\nPUSH 1\nSTORE 2\nPUSH ' + n + '\nSTORE 3\nloop:\nLOAD 3\nJZ done\nLOAD 1\nLOAD 2\nADD\nSTORE 4\nLOAD 2\nSTORE 1\nLOAD 4\nSTORE 2\nLOAD 3\nPUSH 1\nSUB\nSTORE 3\nJMP loop\ndone:\nLOAD 1\nOUT\nHALT\n', 0, [val]);
}
function gcd(a, b) { while (b) { [a, b] = [b, a % b]; } return Math.abs(a); }
for (let i = 0; i < 40; i++) {
  const a = 60 + i * 17, b = 18 + (i * 13 % 55);
  asm('gcd_' + i, 'loop', '欧几里得卷：gcd(' + a + ',' + b + ')', 'PUSH ' + a + '\nSTORE 0\nPUSH ' + b + '\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nLOAD 1\nMOD\nSTORE 2\nLOAD 1\nSTORE 0\nLOAD 2\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n', 0, [gcd(a, b)]);
}
for (let n = 1; n <= 50; n++) {
  asm('sumsq_' + n, 'loop', '平方和卷：1²+…+' + n + '²', 'PUSH 0\nSTORE 0\nPUSH ' + n + '\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nLOAD 1\nLOAD 1\nMUL\nADD\nSTORE 0\nLOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n', 0, [n * (n + 1) * (2 * n + 1) / 6]);
}
for (let i = 0; i < 100; i++) {
  const x = (i * 7 % 53), k = i % 11, m = (i % 9) + 2, lo = i % 5, hi = lo + 8 + (i % 7);
  const expect = Math.max(lo, Math.min(hi, (x + k) % m));
  expr('expr_clampmod_' + i, 'expr', '表达式卷：clamp((x+' + k + ')%' + m + ',' + lo + ',' + hi + ')', '(clamp (mod (+ x ' + k + ') ' + m + ') ' + lo + ' ' + hi + ')', x, [expect]);
}
for (let i = 0; i < 100; i++) {
  const x = i - 50, k = (i * 3 % 17) - 8;
  const expect = x > k ? x + k : k - x;
  expr('expr_branch_' + i, 'expr', '分支卷：if x>' + k + ' then x+k else k-x', '(if (> x ' + k + ') (+ x ' + k + ') (- ' + k + ' x))', x, [expect]);
}

/* 继续扩充到 20,000 个真实模块：每一卷都由 VM 实际跑过并核对输出。 */
let bulkIdx = 0;
while (modules.length < 20000) {
  const i = bulkIdx++, mode = i % 10;
  if (mode < 4) {
    const a = (i * 17 % 401) - 200, b = (i * 29 % 301) - 150;
    asm('bulk_add_' + i, 'arithmetic_bulk', '加法律：' + a + '+' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nADD\nOUT\nHALT\n', 0, [a + b]);
  } else if (mode < 6) {
    const a = (i * 23 % 501) - 250, b = (i * 31 % 351) - 170;
    asm('bulk_sub_' + i, 'arithmetic_bulk', '减法律：' + a + '-' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nSUB\nOUT\nHALT\n', 0, [a - b]);
  } else if (mode < 8) {
    const a = (i * 13 % 201) - 100, b = (i * 19 % 121) - 60;
    asm('bulk_mul_' + i, 'arithmetic_bulk', '乘法律：' + a + '*' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nMUL\nOUT\nHALT\n', 0, [a * b]);
  } else if (mode === 8) {
    const b = (i % 31) + 2, a = (i * 37 % 2000) - 900;
    asm('bulk_divmod_' + i, 'arithmetic_bulk', '整除/取模律：' + a + ',' + b, 'PUSH ' + a + '\nPUSH ' + b + '\nDIV\nOUT\nPUSH ' + a + '\nPUSH ' + b + '\nMOD\nOUT\nHALT\n', 0, [Math.trunc(a / b), a % b]);
  } else {
    const x = i % 97, k = i % 13, m = (i % 11) + 2, lo = i % 9, hi = lo + 12 + (i % 7);
    expr('bulk_expr_' + i, 'expr_bulk', '表达式律：clamp((x+' + k + ')%' + m + ',' + lo + ',' + hi + ')', '(clamp (mod (+ x ' + k + ') ' + m + ') ' + lo + ' ' + hi + ')', x, [Math.max(lo, Math.min(hi, (x + k) % m))]);
  }
}


/* ---------- 扩至一万卷：线性循环 / 平方和 / 复合表达式 ---------- */
for (let i = 0; i < 1500; i++) {
  const n = 50 + i, expect = n * (n + 1) * (2 * n + 1) / 6;
  asm('sumsq_seq_' + i, 'loop', '平方和序列卷：n=' + n, 'PUSH 0\nSTORE 0\nPUSH ' + n + '\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nLOAD 1\nLOAD 1\nMUL\nADD\nSTORE 0\nLOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n', 0, [expect]);
}
for (let i = 0; i < 1500; i++) {
  const n = 5 + (i % 46), a = 1 + (i % 5), b = (i % 11) - 3;
  const expect = a * n * (n + 1) / 2 + b * n;
  asm('linseq_' + i, 'loop', '线性累加卷：a=' + a + ',b=' + b + ',n=' + n, 'PUSH 0\nSTORE 0\nPUSH ' + n + '\nSTORE 1\nloop:\nLOAD 1\nJZ done\nLOAD 0\nLOAD 1\nPUSH ' + a + '\nMUL\nPUSH ' + b + '\nADD\nADD\nSTORE 0\nLOAD 1\nPUSH 1\nSUB\nSTORE 1\nJMP loop\ndone:\nLOAD 0\nOUT\nHALT\n', 0, [expect]);
}
for (let i = 0; i < 1500; i++) {
  const x = (i * 13) % 97, a = (i % 9) - 4, b = (i % 17) - 8, c = (i * 3 % 41) - 20, lo = -50, hi = 500;
  const raw = a * x * x + b * x + c, expect = Math.max(lo, Math.min(hi, raw));
  expr('quad_' + i, 'expr', '二次表达式卷：a=' + a + ',b=' + b + ',c=' + c + ',x=' + x, '(clamp (+ (* ' + a + ' (* x x)) (+ (* ' + b + ' x) ' + c + ')) ' + lo + ' ' + hi + ')', x, [expect]);
}
for (let i = 0; i < 2500; i++) {
  const x = 1 + (i * 7) % 89, a = 1 + i % 13, b = (i * 5) % 47, m = 3 + i % 29, lo = i % 7, hi = lo + 10 + i % 13;
  const expect = Math.max(lo, Math.min(hi, (x * a + b) % m));
  expr('mix_' + i, 'expr', '复合表达式卷：#' + i, '(clamp (mod (+ (* x ' + a + ') ' + b + ') ' + m + ') ' + lo + ' ' + hi + ')', x, [expect]);
}
for (let i = 0; i < 2000; i++) {
  const x = 1 + (i * 11) % 71, k = i % 19, m = 4 + i % 17, lo = -5 + i % 9, hi = lo + 12 + i % 11;
  const inner = x > k ? ((x + k) % m) + 1 : (x + k) % 3;
  const trig = inner * (inner + 1) / 2;
  const expect = Math.max(lo, Math.min(hi, x > k ? trig : inner));
  expr('branchfold_' + i, 'expr', '分支折叠卷：#' + i, '(clamp (if (> x ' + k + ') (sumto (+ (mod (+ x ' + k + ') ' + m + ') 1)) (mod (+ x ' + k + ') 3)) ' + lo + ' ' + hi + ')', x, [expect]);
}

/* 写入的字节码与源码文件已逐项验证，这里只做文件落盘核对 */
modules.forEach(function(m){
  const ext = m.kind === 'asm' ? '.asm' : '.esx';
  if (!fs.existsSync(path.join(SEED, m.file)) || !fs.existsSync(path.join(SEED, m.file.replace(/\.ebc$/, ext)))) throw new Error('seed file missing ' + m.id);
});
const categories = {};
modules.forEach(function(m){ categories[m.category] = (categories[m.category] || 0) + 1; });
const totalBytes = modules.reduce(function(a,m){ return a+m.bytes; }, 0);
const totalInstructions = modules.reduce(function(a,m){ return a+m.instructions; }, 0);
const manifest = { format:'EBC1', version:1, generatedAt:new Date().toISOString(), modules:modules.length, totalBytes:totalBytes, totalInstructions:totalInstructions, categories:categories, items:modules.map(function(m){ return { id:m.id, file:m.file, kind:m.kind, category:m.category, summary:m.summary, input:m.input, expect:m.expect, bytes:m.bytes, instructions:m.instructions, hash:m.hash, sha256:m.sha256 }; }) };
fs.writeFileSync(path.join(SEED, 'manifest.json'), JSON.stringify(manifest, null, 2));
const pack = modules.map(function(m){ return { id:m.id, category:m.category, summary:m.summary, input:m.input, expect:m.expect, bytes:m.bytes, hash:m.hash, sha256:m.sha256, hex:m.hex }; });
fs.writeFileSync(path.join(ROOT, 'seed_pack.js'), '/* 自动生成：ELBRUS-VM 初始代码库（真实字节码 + 校验记录） */\n(function(root){ root.ELBRUS_VM_SEED = ' + JSON.stringify({ format:'EBC1', version:1, generatedAt:manifest.generatedAt, totalBytes:totalBytes, totalInstructions:totalInstructions, items:pack }) + '; if (typeof module !== "undefined" && module.exports) module.exports = root.ELBRUS_VM_SEED; })(typeof window !== "undefined" ? window : globalThis);\n');
const report = vm.seedReport(pack);
if (!report.ok) throw new Error('seed pack verification failed: ' + JSON.stringify(report.rows.filter(function(r){return !r.ok;}).slice(0,3)));
console.log(JSON.stringify({ modules:modules.length, totalBytes:totalBytes, totalInstructions:totalInstructions, verified:report.passed + '/' + report.total, categories:categories }));
