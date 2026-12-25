# 提交清单与对照（报名要求 → 仓库产物）

比赛报名要求的三样交付物：**可运行的代码仓库**、**演示视频**、**说明文档**。下面是逐条对照，
以及"评委不看视频也能自己验证"的路径。

## 1. 代码仓库（已就绪）

| 要求 | 位置 | 怎么验证 |
| --- | --- | --- |
| 能装、能跑 | `bin/lpc.js`（零依赖，Node ≥ 18） | `node bin/lpc.js doctor --project <x.eprj3>` |
| 真接 EDA | `src/eda.js` + `mcp/scripts/*.js`（官方 CLI、headless 会话、编辑器内脚本） | `node bin/lpc.js snapshot --project <x.eprj3>` |
| 作为 MCP 服务 | `src/server.js`、`src/tools.js`（5 个工具） | `node bin/lpc.js serve --project <x.eprj3>`，或用 `docs/mcp-config.example.json` |
| 规则可解释 | `src/rules/`（R01–R12，纯函数）+ `docs/RULES.md` | `node tests/rules.test.js` → 10 项通过 |
| 写侧不只是"建议" | `mcp/scripts/apply.fix.js`（DRC → NC → 落盘 → 回读验证） | `tests/demo-nc.ps1` → `before=1 after=0` |
| 有证据、不伪造 | `examples/555-breath-led/`、`examples/nc-fix/` | 打开 `report.md`，每条带坐标与数值 |

## 2. 说明文档（已就绪）

- `PLAN.md` —— 计划书：定位、12 条规则、4 周里程碑、验收标准、风险。
- `README.md` —— 5 分钟上手：环境、三条命令、MCP 配置、工具表、状态表。
- `docs/RULES.md` —— 每条规则的判定方式、阈值、已知近似、为什么 R12/R10 会 skip。
- `docs/CASES.md` —— 3 个可复现用例（含"同一份快照两种判据"的回归护栏）。
- `docs/DEMO_SCRIPT.md` —— 3–5 分钟录屏脚本（分镜 + 口播 + 检查清单）。
- `docs/API_NOTES.md` —— 14 节踩坑记录：加载时序、写侧 API、NC 语义、MCP 传输、本机环境。
- `docs/报名文案.md` —— 报名表四项正文 + 写作规范。

## 3. 演示视频（脚本已就绪，待录制）

按 `docs/DEMO_SCRIPT.md` 录 3–5 分钟，核心必须出现的三个画面：

1. `snapshot` 跑出 19 条问题，其中 **R04 U3.5 去耦 22.2 mm**；
2. `tests/demo-nc.ps1` 的 **`before=1 after=0`**（写侧闭环）；
3. `docs/RULES.md` 里 **"无法判定就 skip"** 的说明（诚实性）。

## 4. 一键复现（评委最省事的路径）

```powershell
$env:LCEDA_EXE = "E:\单片机\嘉立创\lceda-pro\lceda-pro.exe"   # 换成你本机路径
node bin/lpc.js doctor --project "E:\...\555呼吸灯板.eprj3"
node bin/lpc.js snapshot --project "E:\...\555呼吸灯板.eprj3" --out out\555
node tests/rules.test.js
powershell -NoProfile -ExecutionPolicy Bypass -File tests\run-cases.ps1 -SkipEda   # 离线两例，30 秒
powershell -NoProfile -ExecutionPolicy Bypass -File tests\run-cases.ps1            # 含写侧闭环，约 2 分钟
```

## 5. 已知边界（写在这里，避免被当成"隐藏缺陷"）

- R12 丝印压焊盘：4.1.117 的 CLI 不暴露丝印原语 → 规则标 **skip**，需 GUI 复核。
- R04 距离是**焊盘中心距**，未扣焊盘尺寸，误差 < 1 mm。
- R07 用面积等效半径近似焊盘外形，旋转未参与；同一封装内引脚间距不判。
- `fix_design` v0.1 只覆盖 **NC**（悬空引脚）；其它安全项（加缝合过孔、改线宽）在路线图 v0.2。
- 所有规则阈值集中在 `config/default.json`，改阈值即改结论，便于评审。
