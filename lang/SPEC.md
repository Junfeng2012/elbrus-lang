# ЭЛЬБРУС-ЯЗЫК / ELBRUS-VM 语言规范（EBC1 v1）

## 1. 执行模型
- 栈式虚拟机，固定 5 字节指令：1 字节操作码 + 4 字节有符号大端整数操作数。
- 内存 64 格（`M0`–`M63`），`M0` 初始化为输入 `x`；数据栈最多 512 项。
- 每条程序受步数上限保护（默认 200000 步），执行结束必须有 `HALT`。
- 程序不调用 `eval` / `new Function`；应用内 L4/L5 演化表达式直接编译为 EBC1 字节码后交给虚拟机执行。

## 2. 指令集
| 操作码 | 助记符 | 操作数 | 语义 |
|---|---|---|---|
| 0x00 | NOP | – | 空操作 |
| 0x01 | PUSH | 立即数 | 压栈 |
| 0x02 | POP | – | 弹栈丢弃 |
| 0x03 | DUP | – | 复制栈顶 |
| 0x04 | SWAP | – | 交换栈顶两项 |
| 0x05–0x09 | ADD SUB MUL DIV MOD | – | 整数算术，除零/模零报错 |
| 0x0A | NEG | – | 取负 |
| 0x0B–0x0F | EQ LT GT LE GE | – | 比较，结果 0/1 |
| 0x10–0x12 | JMP JZ JNZ | 指令地址 | 跳转 / 条件跳转 |
| 0x13–0x14 | LOAD STORE | 0–63 | 读/写内存 |
| 0x15 | OUT | – | 弹出并写入输出列表 |
| 0x16 | HALT | – | 停机 |
| 0x18 | ABS | – | 绝对值 |
| 0x1B | CLAMP | – | 弹出 hi、lo、v，压入 `max(lo,min(hi,v))` |
| 0x1C | SUMTO | – | 弹出 n，压入 1+…+n（n 截到 0–2000） |
| 0x1D | LEN | – | 字符串长度 |
| 0x1E | HASH | – | 兼容旧内核的 31 进制字符串校验和 |
| 0x1F | ASSERT | – | 弹出 value、cond；cond 为真压回 value，否则压入 0 |
| 0x20 | STR | – | 转字符串 |

## 3. 汇编语法
- 每行一条：`MNEMONIC [operand]`，`;` 后为注释。
- 标签独占 `name:` 可接语句；跳转操作数可写标签或整数指令地址。
- 例：
```
PUSH 10
STORE 1
loop:
LOAD 1
JZ done
LOAD 1
PUSH 1
SUB
STORE 1
JMP loop
done:
LOAD 1
OUT
HALT
```

## 4. 表达式前端
支持 S 表达式：`+ - * / mod > < >= <= ===`、`inc dec neg abs str len checksum`、`if clamp guard sumto assert quote proof memo observe patch self val reflect`。原子 `x` 读取 `M0`。`quote` 返回源码文本长度（编译期常量）。编译产物先经 `verify()` 校验，再执行。

## 5. 容器与校验
- 容器魔数 `EBC1` + 4 字节小端长度 + 字节码；FNV-1a 32 位哈希与 SHA-256 写入清单。
- 清单字段：`id / summary / input / expect / bytes / instructions / hash / sha256`。
- 上架前必须通过：结构校验、边界校验、预期输出比对。

## 6. 增长账本
只有通过验证并实际加载的字节码增加 `appCodeBytes`；外部数据和缓存分别记在 `dataBytes` / `cacheBytes`，当前恒为 0，不参与代码增长。
