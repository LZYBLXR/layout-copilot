# 布线参谋 LayoutCopilot

> 嘉立创EDA「AI 驱动硬件开发工具生态热身赛」参赛项目 · AI Agent 赛道
> 标签：`#嘉立创EDA AI生态热身赛`

**把"资深 Layout 工程师的眼看手改"做成可调用、可复现、可量化的 Agent 能力。**

接一块 PCB → 自动读出设计 → 跑 DRC 之外的工程规则（载流、去耦距离、回流路径、ESD 距离、丝印压焊盘、散热过孔…）→ 输出带位置与证据的评审报告 → 对安全项一键修复并回读验证。

- 计划书：[PLAN.md](PLAN.md)
- 读数样例：[examples/555-breath-led/report.md](examples/555-breath-led/report.md)、`design.json`

## 架构

```
MCP host (Claude / Cursor / DSH …)
        │  JSON-RPC over stdio
        ▼
layout-copilot  ──  src/server.js     零依赖 MCP 传输（换行分隔 JSON）
                   src/eda.js         调 lceda-pro CLI：session / invoke / 产物落盘
                   src/tools.js       工具目录（4 个只读 + 1 个写：fix_design）
                   src/rules/…        规则引擎（12 条规则）
        │  `cli invoke` 在编辑器内执行
        ▼
mcp/scripts/collect.design.js   编辑器内读数脚本（Source API + 网表 + PCB 原语 + DRC）
```

读数脚本以 **editor-script** 方式在客户端进程里执行，所以拿得到 `pcb_PrimitiveLine.getAll()` 这类
只有编辑器内部才有的对象；MCP 服务本身不碰 GUI。设计数据只在内存中过一遍，工程文件不被改写。

## 快速开始

```powershell
# 0) 环境：Node >= 18；嘉立创EDA专业版已安装并开启 CLI（dsh 里用 load_workspace_dependencies 给 node）
$env:LCEDA_EXE = "E:\单片机\嘉立创\lceda-pro\lceda-pro.exe"   # 可选，默认自动探测

# 1) 自检：CLI、会话、工程
node bin/lpc.js doctor --project "E:\单片机\嘉立创\555呼吸灯板\555呼吸灯板.eprj3"

# 2) 生成设计读数（design.json + report.md）
node bin/lpc.js snapshot --project "...\555呼吸灯板.eprj3" --out examples/555-breath-led

# 3) 作为 MCP 服务端
node bin/lpc.js serve --project "...\555呼吸灯板.eprj3"

# 4) 离线评审（不连 EDA，读已保存的 design.json）
node bin/lpc.js review --design examples/555-breath-led/design.json

# 5) 写侧：悬空引脚修复（默认 dry-run，--apply 才写入；需要 EDA 会话）
node bin/lpc.js fix --project "...\555呼吸灯板.eprj3" --fix NC
node bin/lpc.js fix --project "...\555呼吸灯板.eprj3" --fix NC --apply

# 6) 测试：10 项规则单测 + 1 项 MCP 端到端（真起 server.js 走 stdio）
npm test

# 7) 三个可复现用例（-SkipEda 只跑离线两例）
powershell -NoProfile -ExecutionPolicy Bypass -File tests\run-cases.ps1 -SkipEda
powershell -NoProfile -ExecutionPolicy Bypass -File tests\run-cases.ps1

# 8) 一键端到端演示（复制例板 → 制造悬空 → 修复 → 回读验证，不碰原始工程）
powershell -NoProfile -ExecutionPolicy Bypass -File tests\demo-nc.ps1 -EdaExe $env:LCEDA_EXE
```

更多：[规则与阈值](docs/RULES.md)、[三个用例](docs/CASES.md)、[录屏脚本](docs/DEMO_SCRIPT.md)、
[踩坑笔记](docs/API_NOTES.md)、[提交对照](docs/SUBMISSION.md)。

MCP 客户端配置（示例见 [docs/mcp-config.example.json](docs/mcp-config.example.json)）：

```json
{ "mcpServers": { "layout-copilot": { "command": "node",
  "args": ["E:\\path\\to\\layout-copilot\\bin\\lpc.js", "serve", "--project", "E:\\...\\555呼吸灯板.eprj3"] } } }
```

首次调用某工具时会先 `open` 工程（约 1–3 s），之后复用同一会话；`snapshot` 与每次 `tools/call`
都会重新读一遍工程，所以改完板子直接再问一次即可。

## 工具

| 工具 | 作用 |
| --- | --- |
| `design_summary` | 工程/板名、页与器件/网络/引脚数、板框、走线与线宽分布、过孔、飞线、两侧 DRC |
| `get_netlist` | 网表（可按网络名正则、最小引脚数过滤） |
| `get_drc` | 两侧 DRC 明细，并识别 "Import Changes" 假警报（比对两侧网络名集合） |
| `review_design` | 12 条工程规则（R01–R12），返回按 error → warn → info 排序、带坐标与证据的问题清单 |
| `fix_design` | **写工具（默认 dry-run）**：把评审出的安全项变成修复。v0.1 只做 `NC`（悬空引脚打"不连接"），落盘后回读编辑器 DRC 自我验证 |

前四个工具都接受 `designPath`：给出已保存的 `design.json` 时离线评审，不给时读当前打开的工程。
`fix_design` 必须连真实工程（它要写回源数据），并强制 `apply:true` 才真正写入，单次上限 `maxApply`（默认 20）。

写侧的证据链：DRC `CHECKFLOATPIN` 定位引脚 → `sch_SourcePrimitiveComponent.get` 换出 `pinId` →
`sch_SourcePin.setNoConnect` 写入 → `SCH_SourceDocument.waitForPersistReady` 等落盘 → 重新跑 DRC 证明
`CHECKFLOATPIN` 归零。脚本在 `mcp/scripts/apply.fix.js`。

## 状态

| 阶段 | 状态 |
|---|---|
| 计划定稿 | ✅ 2026-12-04 |
| MCP 服务骨架 + 读数层（4 工具） | ✅ 2026-12-09 |
| 规则引擎 + 12 条规则 | ✅ 2026-12-09（初版，例板跑出 R04/R06/R11 等真实问题） |
| 写侧闭环：`fix_design` 修 + 回读验证 | ✅ 2026-12-25（`examples/nc-fix/` 是端到端证据） |
| 3 个测试用例（好坏对比） | ✅ 2026-12-25（`docs/CASES.md`，均可由 `tests/run-cases.ps1` 复现） |
| 演示脚本（录屏用） | ✅ 2026-12-25（`docs/DEMO_SCRIPT.md`，一条命令跑通） |

## 本机环境备注

- 本机 PATH 无 `node`：用 `load_workspace_dependencies` 拿到的 node 绝对路径运行即可。
- 本机 DNS 把 `github.com` 解析到 `127.0.0.1`，`git push` 需经 `tools/gh-relay.js` 中继；
  `tools/push.ps1` 已内置"直连失败→自动起中继→推送→关闭中继"的兜底。

MIT License.