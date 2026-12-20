const assert = require('assert');
const vm = require('../vm.js');

const src = `
  PUSH 10
  STORE 0
  PUSH 0
  STORE 1
loop:
  LOAD 0
  JZ done
  LOAD 1
  LOAD 0
  ADD
  STORE 1
  LOAD 0
  PUSH 1
  SUB
  STORE 0
  JMP loop
done:
  LOAD 1
  OUT
  HALT
`;
const b = vm.assemble(src);
assert.strictEqual(b.length % 5, 0);
assert.strictEqual(vm.verify(b).ok, true);
assert.deepStrictEqual(vm.run(b).out, [55]);
assert.strictEqual(vm.run(b, {fuel:10}).ok, false);
assert.strictEqual(vm.verify(Uint8Array.from([1,2,3])).ok, false);

const e = vm.compileExpr('(clamp (inc x) 0 31)');
assert.strictEqual(e.ok, true);
assert.strictEqual(vm.run(e.bytes, {x:0}).out[0], 1);
assert.strictEqual(vm.run(e.bytes, {x:50}).out[0], 31);
const f = vm.compileExpr('(if (> x 0) (+ x 1) 0)');
assert.strictEqual(vm.run(f.bytes, {x:0}).out[0], 0);
assert.strictEqual(vm.run(f.bytes, {x:2}).out[0], 3);
const c = vm.encodeContainer(b);
assert.strictEqual(vm.decodeContainer(c).bytes.length, b.length);
console.log('VM_TESTS_PASS', {bytes:b.length, instructions:b.length/5, exprBytes:e.bytes.length});
