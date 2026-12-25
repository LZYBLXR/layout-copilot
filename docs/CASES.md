# 三个测试用例（可复现）

三个用例都对着**真实工程**跑，不看截图，只看数字。每个用例都给出：输入、命令、期望结果、以及"这条结论为什么可信"。

一键跑完：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tests\run-cases.ps1 `
  -EdaExe "E:\单片机\嘉立创\lceda-pro\lceda-pro.exe" -Node "<node.exe 的路径>"
# 只想跑不需要 EDA 的部分：
powershell -NoProfile -ExecutionPolicy Bypass -File tests\run-cases.ps1 -SkipEda
```

---

## 用例 1：电源与去耦审计（离线，不需要 EDA）

**输入**：`examples/555-breath-led/design.json` —— 555 呼吸灯板（31 器件 / 24 网络）的真实读数快照。

**命令**

```powershell
node bin/lpc.js review --design examples/555-breath-led/design.json --out out/555-report.md
```

**期望结果**（12 条规则全部有结论，共 19 条问题）

| 规则 | 条数 | 代表证据 |
| --- | --- | --- |
| R04 去耦电容距引脚 | 7 | `U3.5(VBAT)` 最近电容 C6 距离 **22.2 mm**，阈值 5 mm；同板的 `U1.8 / U2.8` 分别是 12.1 / 13.6 mm |
| R08 不同网络走线间距 | 11 | 最小**边到边 0.107 mm**（`N_LED1A ↔ N_CV`，底层），工艺下限 0.2 mm；其余 0.13–0.20 mm |
| R06 信号过孔附近的地过孔 | 1（info） | 27 个信号过孔 5 mm 内无 GND 过孔；整板 GND 过孔仅 4 个（2 层板，降级为提示） |
| R11 对外接口 ESD | 1（info） | 连接器 J1(Type-C)/J2(电池) 无 TVS/ESD 器件 |

**为什么可信**

- 每条问题都带坐标（`x,y`）、对象（位号/引脚/网络）和原始数值，报告里贴了阈值。
- 阈值可解释、可改：把 `config` 里 `decoupling.maxDistanceMm` 从 5 改成 25，R04 的 7 条全部消失 —— 说明结论是"按规则算出来的"，不是写死的。
- 无法判定的项如实标 skip：R12 丝印压焊盘在本版 CLI 拿不到丝印原语，报告写"无法判定"，而不是假装通过（见 `docs/RULES.md`）。

---

## 用例 2：悬空引脚 → 安全修复 → 回读验证（需要 EDA，约 2 分钟）

**输入**：`examples/nc-fix/demo-nc/` —— 555 板的干净副本（夹具，1.35 MB），没有任何 No-Connect。

**步骤**（`tests/demo-nc.ps1` 全自动）

1. 复制夹具到临时目录并以 headless 会话打开（**不碰原始例板**）。
2. 用编辑器自己的 API 删掉 `R6.2` 引脚上的导线（`sch_SourcePrimitiveWire.removePinWires`），制造一个真实的悬空引脚。
3. `lpc snapshot` → 评审：**R10 = 1**（`R6.2` 悬空，来自 DRC 规则 `CHECKFLOATPIN`）。
4. `lpc fix --fix NC`（dry-run）→ 计划 1 条；`--apply` → 写入"不连接"标记并等落盘。
5. 再次 `lpc snapshot` → **R10 = 0**，且其它规则条数不变（R04=3、R08=11 与修复前一致，说明没有"顺手"改到别的东西）。

**实际输出**

```
R10 dangling pins: before=1  after=0  applied=1
apply: planned=1 applied=1 confirmed=True
```

**证据**（已入库）：`examples/nc-fix/before.design.json`、`before.report.md`、`after.design.json`、
`after.report.md`、`plan.json`、`apply.json`。任何人可以拿 `after.design.json` 复算：
`node tests/count-findings.js examples/nc-fix/after.design.json R10` → `0`。

**为什么可信**：验证不是"脚本说成功"，而是**重新跑编辑器 DRC** 后 `CHECKFLOATPIN` 归零；
写入只动目标引脚（`pinId` 由 `sch_SourcePrimitiveComponent.get` 解析，不是手工拼字符串）。

---

## 用例 3：同一份快照，两种判据 —— 为什么不用"单引脚网络"猜悬空

**输入**：`examples/nc-fix/after.design.json`（R6.2 已经加了 No-Connect 的状态）。

**对比**

| 判据 | 结果 | 说明 |
| --- | --- | --- |
| 旧思路：网表里引脚数 ≤ 1 的网络 | 报 **≥1** 条假问题 | 加过"不连接"标记的引脚在 Protel2 网表里恰好表现为单引脚网络（`N_LED1A` 只剩 D1.1），会被误判成漏连线 |
| 现判据：原理图 DRC `CHECKFLOATPIN` | **0** 条 | 编辑器自己认定该引脚是有意不接的，DRC 不再报 |

**命令**

```powershell
node bin/lpc.js review --design examples/nc-fix/after.design.json | Select-String "R10"
node tests/count-findings.js examples/nc-fix/after.design.json R10    # → 0
```

**为什么保留这个用例**：它是一条**回归护栏**。如果哪天有人把 R10 改回"数单引脚网络"，
`tests/rules.test.js` 里「R10 在没有 DRC 数据时 skip 而不是 pass」与这个用例会一起失败。
这也是项目对"AI 不要编结论"红线的具体实现：宁可 skip，也不猜。
