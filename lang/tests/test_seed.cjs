const assert = require('assert'), crypto = require('crypto');
const vm = require('../vm.js');
const pack = require('../seed_pack.js');
assert.strictEqual(pack.format, 'EBC1');
assert.ok(pack.items.length >= 20000);
let total = 0, instr = 0;
for (const m of pack.items) {
  const b = vm.toBytes(m.hex);
  assert.strictEqual(b.length, m.bytes, 'bytes ' + m.id);
  assert.strictEqual(vm.fnv1a(b), m.hash, 'hash ' + m.id);
  assert.strictEqual(crypto.createHash('sha256').update(b).digest('hex'), m.sha256, 'sha256 ' + m.id);
  const v = vm.verify(b); assert.ok(v.ok, 'verify ' + m.id + ' ' + v.err);
  const r = vm.run(b, { x: m.input }); assert.ok(r.ok, 'run ' + m.id + ' ' + r.err);
  assert.strictEqual(JSON.stringify(r.out), JSON.stringify(m.expect), 'expect ' + m.id);
  total += b.length; instr += b.length / 5;
}
assert.strictEqual(total, pack.totalBytes); assert.strictEqual(instr, pack.totalInstructions);
const rep = vm.seedReport(pack); assert.ok(rep.ok); assert.strictEqual(rep.passed, pack.items.length);
const expr = vm.compileExpr('(assert (>= x 0) (sumto (mod (inc x) 40)))');
assert.deepStrictEqual(vm.run(expr.bytes, { x: 2 }).out, [6]);
console.log('SEED_TESTS_PASS', { modules: rep.total, bytes: rep.bytes, instructions: instr });
