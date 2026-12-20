# ЭЛЬБРУС-ЯЗЫК 内核工程

- `vm.js`：汇编器、EBC1 校验器、虚拟机、表达式编译器。
- `seed_pack.js`：经逐项校验的初始模块库，**20,000 个模块 / 603,065 字节 / 120,613 条静态指令**，20,000/20,000 实测通过。
- `SPEC.md`：EBC1 指令集规范（固定 5 字节指令：1 字节操作码 + 4 字节有符号大端操作数；64 格内存；29 种操作码）。
- `tests/test_vm.cjs`、`tests/test_seed.cjs`：基础与全量种子校验。
- `tools/build_seed.cjs`：生成与校验工具。

运行测试：

```bash
cd lang
node tests/test_vm.cjs
node tests/test_seed.cjs
```

当前为真实可运行的语言内核与种子库，**不是 1GB**；没有使用空指令或重复填充冒充。
