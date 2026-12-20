# ЭЛЬБРУС-ЯЗЫК / ELBRUS-LANG

**这是编程语言仓库，不是 AI 主应用仓库。**

- AI 主应用（ЭЛЬБРУС-1）：https://github.com/Junfeng2012/elbrus-1
- 编程语言与独立语言应用（本仓库）：ЭЛЬБРУС-ЯЗЫК

## 内容

| 目录 | 内容 |
|---|---|
| `lang/` | 自研语言内核：汇编语法、EBC1 字节码、虚拟机、校验器、表达式编译器，以及 20,000 个经实测通过的初始模块（603,065 字节 / 120,613 条静态指令） |
| `app/` | 独立跨平台语言应用（PWA）：Windows / macOS / Linux / Android / iOS 浏览器可安装；编程语言可选 中文 / English / Русский，内置模块库搜索与逐项运行 |
| `android/` | 独立语言应用的 Android 原生壳工程（包名 `su.kombain.elbruslang`） |

## 快速运行

语言测试：

```bash
cd lang
node tests/test_vm.cjs
node tests/test_seed.cjs
```

独立应用：

```bash
cd app
python3 -m http.server 8080
# 浏览器打开 http://localhost:8080
```

Android 工程：用 Android Studio 打开 `android/`，或填入自己的签名配置后用 Gradle 构建 `assembleRelease`。仓库不包含任何签名密钥。

## 诚实说明

- 当前初始代码库是 **20,000 个真实可运行模块、603,065 字节**，20,000/20,000 实测通过；**还没有达到 1GB**，也没有用重复空指令填充。
- 语言已经真实执行 L4/L5 演化阶段的字节码；独立应用和 Android 壳已构建测试。
- Windows 与苹果平台当前通过可安装 PWA 覆盖，不包含原生 Windows exe 或已签名 iOS 应用。
