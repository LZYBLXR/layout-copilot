# 演示视频脚本（3–5 分钟）

目标：让评委在 3 分钟内看懂三件事 —— **能读**、**能写**、**不吹**。

录制前准备（约 2 分钟，不录进视频）：

```powershell
$env:LCEDA_EXE = "E:\单片机\嘉立创\lceda-pro\lceda-pro.exe"
$node = "<node.exe 的路径>"
cd E:\AI\deepseek工作区\projects\layout-copilot
# 预热一次，确保会话已开、示例数据在
node bin\lpc.js doctor --project "E:\单片机\嘉立创\555呼吸灯板\555呼吸灯板.eprj3"
```

把终端字号调大（≥16pt），清屏，然后再开始录。

---

## 0:00–0:25 一句话＋仓库

**画面**：README 顶部（标题、副标题、状态表）。

**口播**

> 这是「布线参谋 LayoutCopilot」：把资深 Layout 工程师的眼看手改，做成 MCP Agent 能调用的工具。
> 它读嘉立创EDA专业版的真实工程，跑 12 条 EDA 自带的 DRC 之外的工程规则，出一份带坐标和证据的评审报告，
> 对安全项一键修复，并且**修完会重新跑 DRC 证明改对了**。

---

## 0:25–0:50 环境自检

**画面**：执行 `node bin/lpc.js doctor ...`，展示 CLI 版本、会话、工程结构。

**口播**

> 底层直接用官方 CLI，headless 会话打开工程；不需要模拟点击。

---

## 0:50–1:45 读数与评审（核心）

**画面**：执行

```powershell
node bin/lpc.js snapshot --project "E:\单片机\嘉立创\555呼吸灯板\555呼吸灯板.eprj3" --out out\555
```

然后打开 `out\555\report.md`，滚动给镜头看：

1. 顶部统计：31 器件 / 24 网络 / 12 条规则结论；
2. R04：**U3.5 的去耦电容 C6 在 22.2 mm 外**（阈值 5 mm），指出这是"能算出来的"；
3. R08：`N_LED1A ↔ N_CV` **边到边 0.107 mm**（工艺下限 0.2 mm），附坐标；
4. R12：明确写"无法判定"，不是绿色通过。

**口播**

> 每一条都有对象、坐标、原始数值、阈值。R12 拿不到丝印原语，报告写"无法判定"——
> 我们宁可标 skip，也不刷一个假的"全绿"。

---

## 1:45–2:20 在 AI 客户端里用（MCP）

**画面**：切到 MCP host（Claude Desktop / Cursor / DSH），问：

> 帮我看看 555 呼吸灯板有哪些电源和走线风险？

展示工具调用卡片：`review_design` 返回按 error → warn → info 排序的清单。

**口播**

> 同一套能力通过 MCP 暴露成 5 个工具，Agent 不需要懂 EDA 的内部结构。

---

## 2:20–3:30 写侧闭环（最关键的 70 秒）

**画面**：执行一键 demo：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tests\demo-nc.ps1 -EdaExe $env:LCEDA_EXE -Node $node
```

**口播（边说边指出终端行）**

> 这个脚本把示例板复制到临时目录 —— 不碰原始工程 —— 先用编辑器自己的 API 删掉 R6.2 的一根线，
> 制造一个真正的悬空引脚。评审立刻报 1 条：**R10 引脚 R6.2 悬空**，依据是编辑器 DRC 的 CHECKFLOATPIN。
> 然后 `lpc fix`：先 dry-run 给出计划，再 `--apply` 写入"不连接"标记，等落盘，
> **重新读一遍** —— R10 变成 0，而且 R04、R08 的条数与修复前一模一样，说明没有顺手改到别的东西。

指一下最后两行：

```
R10 dangling pins: before=1  after=0  applied=1
apply: planned=1 applied=1 confirmed=True
```

---

## 3:30–4:10 诚实性（加分项，别省）

**画面**：`docs/RULES.md` 的"关于无法判定"一节。

**口播**

> 这里有个我们踩过的坑：网表里"单引脚网络"不能当悬空判据 —— 加了 No-Connect 的引脚恰好就是单引脚网络，
> 会把有意不接的引脚全误报。所以 R10 只用 DRC，没有 DRC 数据就 skip。
> 这条写进了回归用例 `docs/CASES.md` 用例 3。

---

## 4:10–4:30 收尾

**画面**：`docs/CASES.md` 三个用例 + 一键复现命令。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tests\run-cases.ps1 -EdaExe $env:LCEDA_EXE -Node $node
```

**口播**

> 三个用例都能一条命令复现，证据在 `examples/`。仓库地址在屏幕下方。谢谢。

---

## 录制检查清单

- [ ] 终端可见区域能同时放下 `before=1 after=0` 那两行
- [ ] `out\555\report.md` 用等宽字体，滚动速度放慢
- [ ] MCP 客户端那一屏提前连好，避免录到连接等待
- [ ] 视频标题/描述带上 `#嘉立创EDA AI生态热身赛`
- [ ] 时长控制在 5 分钟内，超过就砍 MCP 那一段
