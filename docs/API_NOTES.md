# API 实测笔记（嘉立创EDA专业版 4.1.117）

> 只记录**实测过**的行为。每条后面标了验证方式，便于回归时复现。

## 1. 客户端与 CLI

- `lceda-pro.exe` 安装后自带 CLI：`lceda-pro.exe cli session list` / `cli invoke --file ... --session <id>` / `cli open --path ...`。
- 当前环境：`E:\单片机\嘉立创\lceda-pro\lceda-pro.exe`（4.1.117.3627a1cf，build `v45.4.1-jlc-SW-win-x64.0`）。
- 无参 `lceda-pro.exe` 启动 GUI 并顺带拉起宿主；**`open --headless true` 只开无头会话，不弹窗**。
- `cli invoke` 必须带 `--session`；`session list` 给 JSON（`sessionId`/`status`/`path`）。
- 脚本内参数通过 `--args <json>` 传入，编辑器侧以 `__CLI__.args` 暴露（实测）。

## 2. 文档与活动文档（成败关键）

- `dmt_EditorControl.openDocument(uuid)` → tab；`waitForDocumentReady(tab)`；**`activateDocument(tab)` 后才能读数据**，且要等约 1–2 s。
- 不做 `activateDocument` 时：PCB 原语读到空数组；原理图 DRC 报
  `Error: SCH_DrcUtil: doctype(3) not support check sch drc`（`doctype(3)` 就是 PCB 文档）——**DRC 只对当前活动文档所属类型生效**。
- `sch_SourcePrimitiveComponent.get()` 返回 `{ok, value}`；而 `pcb_PrimitiveLine/Via/Polyline/Component.getAll()`
  **直接返回裸数组**，不要按 `{ok}` 解析。

## 3. 工程结构与 id

- `dmt_Project.getCurrentProjectInfo()` → `{uuid, name, friendlyName, description, data, libraryUuid}`；
  `data[]` 内 `itemType` 为 `Board` / `Schematic` / `PCB` / `Panel`。
- 原理图页在 `data[].schematic.page[]`（键名是 **page**，不是 pages），每页 `{uuid, name}`；本次工程为 `P3`/`79291269773b80b9`。
- `dmt_Project.waitForReady(undefined, 60000)` 在读数前调用，避免文档未就绪。

## 4. 网表

- `sch_Netlist.getNetlist('Protel2')` 返回**文本**，两段：`[...]` 器件块（`DESIGNATOR` / `FOOTPRINT` / `PARTTYPE` / `DESCRIPTION` / `Value` / `Supplier Part` / `Manufacturer` / `Add into BOM` 交替行）与 `(...)` 网络块（首行网名，随后 `U1-8,` 形式的引脚）。
- 本次 555 板：31 器件 / 24 网络 / 98 引脚，与 PCB 侧网络名集合完全一致。

## 5. PCB 原语字段

- 走线：`{net, layer, startX, startY, endX, endY, lineWidth, primitiveId}`，`lineWidth` 单位 **mil**（该板 404 段全为 10 mil）。
- 过孔：`{net, x, y, holeDiameter, diameter, viaType}`（该板 48 个）。
- 板框：`layer === 11` 的 Polyline；`polygon.polygon` 是 `[0,0,"L",0,1181,1575,1181,1575,0,0,0]` 这种「坐标与 L 指令混排」的数组，解析时按 `typeof === 'string'` 跳过命令字。1575×1181 mil = 40.0×30.0 mm。
- `pcb_Drc.checkDetailed()` → `{state, totalCount, violations[]}`；`sch_Drc.check(true, false, true)` → 违规数组。

## 6. 已知误报

- PCB 侧 `ruleName: "Import Changes" / errorType: "Netlist Error"`（"PCB and schematic netlist does not match"）
  在两侧网络名集合一致时仍会出现，属于**导入时间戳过期**的提示。`get_drc` 会比对两侧网络集合后再判定，
  避免把这类提示当电气缺陷报给用户。

## 7. 运行环境（本机）

- PATH 中没有 `node`/`npm`/`python`；node 由 DSH 提供：
  `C:\Users\Lenovo\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`。
- Windows PowerShell 5.1 会把**无 BOM 的 UTF-8** 当 ANSI 读，脚本里出现中文注释会导致解析错误；
  `.ps1` 要么存成 UTF-8 with BOM，要么保持纯 ASCII。
## 8. 网络环境（本机）

- 系统 DNS 把 `github.com` 解析到 `127.0.0.1`（`api.github.com` 正常），因此 `git push` 直连失败。
  解决办法：`tools/gh-relay.js` 起一个本地 CONNECT 隧道，用 `Resolve-DnsName -Server 223.5.5.5`
  拿真实 IP（`--map github.com=<ip>`）后转发；`tools/push.ps1` 直连失败会自动起中继、推完再关掉。
- Node 的 `dgram` 用公共 DNS 的 UDP 查询在本机无响应，DoH（1.1.1.1:443）也被拒，所以中继的
  解析走 PowerShell 侧解析 + `--map` 传入，不在 Node 里解析。
## 9. 规则引擎用到的读数口径（W2 实测）

- **焊盘原语**：`pcb_PrimitivePad.getAll()` 返回 105 个焊盘，字段含 `x/y/layer/net/padNumber/pad:["OVAL",w,h]`，
  但**没有 designator**；归属靠 `pad.primitiveId` 以器件 `primitiveId` 为前缀匹配（如 `596d3a9dc24fca3d` + `e23`）。
- **器件原语**：`pcb_PrimitiveComponent.getAll()` 的 `pads[]` 只有 `primitiveId/net/padNumber`，**不含坐标**，
  所以间距类规则必须用 `pcb_PrimitivePad` 的坐标，不能用器件内嵌的 pads。
- **丝印**：`pcb_PrimitiveString.getAll()` 在 4.1.117 上恒为 0 条（丝印未作为原语暴露），R12 因此标 skip。
- **`round()` 返回 null**：collector 里 `round(undefined)` 会变成 `null`，`null - 0 === 0`，
  于是坐标缺失会被误判成"贴板边"。凡是用坐标的规则必须先过滤 `Number.isFinite`。

## 10. MCP 传输

- **stdio 用换行分隔的 JSON**，不是 LSP 的 Content-Length 分帧。第一版写成 Content-Length 后，
  Claude Code / Cursor 这类宿主一个字节都读不到；现在只写 `JSON.stringify(msg) + "\n"`，读入两种格式都容错。
- `src/server.js` 必须有 `require.main === module` 入口才能被 `node src/server.js` 直接跑；
  只 `module.exports = { start }` 的话进程会静默退出 0，表现为"测试超时"，不是崩溃。
- 端到端测试 `tests/mcp.test.js` 真起子进程、真发 initialize / tools/list / tools/call，
  靠 `designPath` 指向 examples 里的快照，因此不依赖 EDA 是否在跑。

## 11. 工程加载时序（W4 实测，最容易踩的坑）

- `dmt_Project.waitForReady(undefined, 60000)` 是 **beta 且不阻塞**：立即返回一个 boolean，不能当"等加载完"用。
- `dmt_Project.getReadyState()` 返回 `"notLoaded"` / `"ready"`；但 **`ready` 可能早于文档树填充**，
  此时 `getCurrentProjectInfo().data` 还是 `[]`。
- 新开会话后立刻 `invoke`，`getCurrentProjectInfo()` 可能是 `undefined`。可靠做法是**轮询**：
  直到 `getCurrentProjectInfo().data` 里出现 `itemType === 'Board'` 且 `board.schematic.page.length > 0`
  （本机 2–8 s）。`collect.design.js`、`apply.fix.js`、`demo.make-dangling.js` 都已按此实现，最多等 120 s。
- 症状对照：没等够时脚本报 `Cannot read properties of undefined (reading 'data')`
  或 `... (reading 'schematic')`；不是 API 不存在，是工程还没加载。

## 12. 写侧 API（W4 实测）

- 删除某引脚上的全部导线：`SCH_SourcePrimitiveWire.removePinWires({projectId, schematicName, pageName, primitiveId, pinId})`
  （`SCH_SourcePrimitiveWire` 只有 `add` / `remove` / `removePinWires` 三个方法）。
  `pinId` 形如 `<器件图元ID>-<模板引脚ID>`，直接取 `sch_SourcePrimitiveComponent.get({designator}).value.pins[].pinId`。
- 加"不连接"：`sch_SourcePin.setNoConnect({projectId, schematicName, pageName, primitiveId, pinId, noConnect: true})`。
- 写后必须等落盘：`sch_SourceDocument.waitForPersistReady({projectId, timeoutMs})`；网表/DRC 是画布派生数据，
  没有等待接口，通常再延迟约 1 s 读取才稳。
- 验证方式：写完重新 `sch_Drc.check(true, false, true)`，确认对应规则归零，而不是只信 `ok:true`。

## 13. 悬空引脚与 No-Connect 的语义（规则设计直接相关）

- 原理图 DRC 里"引脚没接任何东西"是 `CHECKFLOATPIN`，每个悬空引脚一条，primitives 带 `designator` 和引脚名。
- "导线端悬空"是另一条规则 `SHOWDANDLING`（示例板自带一条 `$1N41`），与引脚无关，不要混用。
- **加了 No-Connect 的引脚在 Protel2 网表里会表现为单引脚网络**。因此"单引脚网络 = 漏连线"是错的判据：
  它既看不见真正的悬空引脚（网表省略单引脚网络），又会把有意 NC 的引脚全部误报（实测一次误报 24 条）。
  R10 因此只用 DRC；没有 DRC 数据时返回 skip。

## 14. 本机工具注意事项

- Windows PowerShell 5.1 的 `ConvertFrom-Json` 解析 ~180 KB 的 `design.json` 会直接抛
  `System.ArgumentException`；`tests/count-findings.js` 就是为此存在的（用 node 读）。
- 同一环境里 `node -e "..."` 经 PowerShell 传参会丢引号，`require('fs')` 变成 `require(fs)`；
  需要多行逻辑就写成独立 `.js` 文件，别用 `-e`。
- `.ps1` 文件保持纯 ASCII，或存成 UTF-8 with BOM：PS 5.1 会把无 BOM 的 UTF-8 当中文 ANSI 读，中文会把解析器带崩。
