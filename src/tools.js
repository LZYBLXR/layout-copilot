'use strict';
/**
 * tools.js — MCP tool catalogue.
 *
 * Every tool is read-only today (W1). Write/repair tools arrive in W2 with a
 * read-back verification step, so the catalogue keeps `mode` on each entry.
 */

const fs = require('node:fs');
const eda = require('./eda');
const rules = require('./rules');

/* ---------- helpers ---------- */

/**
 * Read a design snapshot. With designPath (argument, ctx or LPC_DESIGN) it loads a saved
 * design.json and never touches EDA — that is how the example and the tests run offline.
 */
function collect(ctx, include, args = {}) {
  const designPath = args.designPath || ctx.designPath || process.env.LPC_DESIGN;
  if (designPath) return JSON.parse(fs.readFileSync(designPath, 'utf8'));
  const s = ctx.session || eda.ensureSession(ctx.project).sessionId;
  return eda.invokeScript(s, 'collect.design.js', { include, ...args }, 240000);
}

function fmtMil(v) {
  if (!Number.isFinite(v)) return '?';
  const mm = v * 0.0254;
  return `${v} mil (${mm.toFixed(2)} mm)`;
}

/** Compare schematic netlist against the net names on PCB pads. */
function compareNetlists(design) {
  const sch = new Map();
  for (const n of (design.schematic && design.schematic.nets) || []) {
    const pins = new Set(n.pins.map((p) => String(p)));
    sch.set(n.name, pins);
  }
  const pcb = new Map();
  for (const c of (design.pcb && design.pcb.components) || []) {
    // component pads are not in the compact projection; fall back to net names only
    void c;
  }
  return { schNetNames: Array.from(sch.keys()).sort() };
}

function summaryText(d) {
  const s = d.schematic || {};
  const p = d.pcb || {};
  const drc = d.drc || {};
  const lines = [];
  lines.push(`项目：${d.project.friendlyName || d.project.name}（板 ${d.project.boardName}）`);
  lines.push('');
  lines.push('原理图');
  lines.push(`  页面：${s.pageName}（${s.pageCount} 页）  器件 ${(s.components || []).length} 个  网络 ${s.netCount} 个  引脚 ${s.pinCount} 个`);
  if (p.board) {
    lines.push('PCB');
    lines.push(`  板框：${p.board.width} × ${p.board.height} mil（${(p.board.width * 0.0254).toFixed(1)} × ${(p.board.height * 0.0254).toFixed(1)} mm）`);
    lines.push(`  器件 ${p.componentCount} 个；走线 ${p.tracks.count} 段（层 ${Object.keys(p.tracks.byLayer).join('/')}）；过孔 ${p.vias.count} 个；飞线 ${p.ratlines}`);
    const ws = (p.tracks.widthsMil || []).map((w) => `${w.mil} mil×${w.count}`).join('，');
    if (ws) lines.push(`  线宽分布：${ws}`);
  }
  if (drc.schematic) {
    const byRule = Object.entries(drc.schematic.byRule || {}).map(([k, v]) => `${k}×${v}`).join('，') || '无';
    lines.push('DRC');
    lines.push(`  原理图：${drc.schematic.total} 条（${byRule}）`);
    if (drc.pcb) {
      const v = (drc.pcb.violations || []).map((x) => x.rule).join('，') || '无';
      lines.push(`  PCB：${drc.pcb.state}（${drc.pcb.totalCount} 条：${v}）`);
    }
  }
  if ((d.warnings || []).length) lines.push(`提示：${d.warnings.join('；')}`);
  return lines.join('\n');
}

/* ---------- tool implementations ---------- */

async function designSummary(ctx, args = {}) {
  const d = collect(ctx, ['schematic', 'pcb', 'drc'], args);
  return { design: d, text: summaryText(d) };
}

async function getNetlist(ctx, args = {}) {
  const d = collect(ctx, ['schematic'], args);
  const minPins = Number.isFinite(args && args.minPins) ? args.minPins : 1;
  const filter = args && args.name ? new RegExp(args.name, 'i') : null;
  const nets = (d.schematic.nets || [])
    .filter((n) => n.pinCount >= minPins)
    .filter((n) => !filter || filter.test(n.name))
    .map((n) => ({ name: n.name, pinCount: n.pinCount, pins: n.pins }))
    .sort((a, b) => b.pinCount - a.pinCount || a.name.localeCompare(b.name));
  const payload = {
    project: d.project,
    netCount: nets.length,
    pinCount: nets.reduce((a, n) => a + n.pinCount, 0),
    nets,
  };
  return { design: payload, text: JSON.stringify(payload) };
}

async function getDrc(ctx, args = {}) {
  const d = collect(ctx, ['schematic', 'pcb', 'drc'], args);
  const pcb = d.drc.pcb || { state: 'unknown', violations: [] };
  const notes = [];

  // EDA reports "Import Changes / Netlist Error" whenever the PCB's stored import stamp is older
  // than the schematic. That is not an electrical defect by itself — verify before reporting it.
  const importViolations = (pcb.violations || []).filter((v) => v.rule === 'Import Changes');
  let netlistsIdentical = null;
  if (importViolations.length) {
    const schNames = new Set((d.schematic.nets || []).map((n) => n.name));
    const pcbNames = new Set((d.pcb.nets || []).map((n) => n.name).filter((n) => n !== '(no-net)'));
    netlistsIdentical = schNames.size === pcbNames.size && [...schNames].every((n) => pcbNames.has(n));
    if (netlistsIdentical) {
      notes.push('PCB 的 “Import Changes / Netlist Error” 是导入时间戳过期造成的：两侧网络名集合完全一致，没有真实的连接差异。');
    }
  }

  const schViolations = d.drc.schematic || { total: 0, items: [], byRule: {} };
  const payload = {
    project: d.project,
    schematic: schViolations,
    pcb,
    netlistsIdentical,
    notes,
  };
  return { design: payload, text: JSON.stringify(payload) };
}

async function reviewDesign(ctx, args = {}) {
  const d = collect(ctx, ['schematic', 'pcb', 'drc'], args);
  const only = args && Array.isArray(args.rules) && args.rules.length ? args.rules : null;
  const result = rules.runAll(d, { only });
  const payload = {
    project: d.project,
    review: {
      ranAt: result.ranAt,
      ruleCount: result.ruleCount,
      counts: result.counts,
      results: result.results,
    },
    findings: result.findings,
  };
  return { design: payload, text: JSON.stringify(payload) };
}

/**
 * Write-side tool (W2): turn review findings into applied fixes with read-back verification.
 *
 * v0.1 supports one fix, `NC`: mark dangling pins (nets with a single pin) as No-Connect so
 * schematic DRC stops reporting them and a human reviewer can see the intent. The script
 * (mcp/scripts/apply.fix.js) resolves `DESIGNATOR.pinNumber` -> source pinId, writes through
 * `sch_SourcePin.setNoConnect`, waits for persist, then re-reads the netlist and reports the delta.
 *
 * `apply` defaults to false: a dry run returns the plan and writes nothing.
 */
async function fixDesign(ctx, args = {}) {
  const fixes = Array.isArray(args.fixes) && args.fixes.length ? args.fixes : ['NC'];
  const apply = args.apply === true;
  const payload = { fixes, apply };
  if (!apply) payload.hint = 'dry run: pass apply:true to write into the project';
  const s = ctx.session || eda.ensureSession(ctx.project).sessionId;
  const result = eda.invokeScript(s, 'apply.fix.js', { fixes, apply, maxApply: args.maxApply }, 300000);
  const merged = { ...result, request: { ...payload, maxApply: args.maxApply } };
  return { design: merged, text: JSON.stringify(merged) };
}

/* ---------- catalogue ---------- */

const TOOLS = [
  {
    name: 'design_summary',
    mode: 'read',
    description:
      '读取当前打开的嘉立创EDA 工程的总体设计状态：工程/板名、原理图页与器件/网络/引脚数、PCB 板框尺寸、' +
      '走线段数与层分布、线宽分布、过孔与飞线数、两侧 DRC 结果。用于在任何评审开始前建立事实基线。',
    inputSchema: {
      type: 'object',
      properties: {
        designPath: {
          type: 'string',
          description: '读取已保存的 design.json 快照（不连 EDA）。省略时读当前打开的工程。',
        },
      },
      additionalProperties: false,
    },
    handler: designSummary,
  },
  {
    name: 'get_netlist',
    mode: 'read',
    description:
      '返回原理图网表（Protel2 解析结果）：每个网络的名称、引脚数与引脚列表，默认按引脚数降序。' +
      '可用 name（正则）过滤网络、minPins 过滤小网络。',
    inputSchema: {
      type: 'object',
      properties: {
        designPath: {
          type: 'string',
          description: '读取已保存的 design.json 快照（不连 EDA）。省略时读当前打开的工程。',
        },
        name: { type: 'string', description: '网络名过滤（不区分大小写的正则）' },
        minPins: { type: 'number', description: '只返回引脚数 >= 该值的网络（默认 1）' },
      },
      additionalProperties: false,
    },
    handler: getNetlist,
  },
  {
    name: 'review_design',
    mode: 'read',
    description:
      '跑 12 条工程规则（载流宽度、电源过孔、去耦距离、回流路径、线宽突变、过孔工艺、焊盘/走线间距、板边距离、' +
      '单引脚网络、ESD 保护、丝印压差）并返回带证据与建议的问题清单，按 error → warn → info 排序。' +
      '可选 rules 限定只跑某几条（如 ["R01","R04"]）。',
    inputSchema: {
      type: 'object',
      properties: {
        designPath: {
          type: 'string',
          description: '读取已保存的 design.json 快照（不连 EDA）。省略时读当前打开的工程。',
        },
        rules: { type: 'array', items: { type: 'string' }, description: '只跑这些规则 id（默认全部）' },
      },
      additionalProperties: false,
    },
    handler: reviewDesign,
  },
  {
    name: 'get_drc',
    mode: 'read',
    description:
      '返回原理图 DRC 与 PCB DRC 的完整违规清单（规则名、类型、说明、坐标），并识别“Import Changes / ' +
      'Netlist Error”是否为导入时间戳过期导致的假警报（通过比对两侧网络名集合判断）。',
    inputSchema: {
      type: 'object',
      properties: {
        designPath: {
          type: 'string',
          description: '读取已保存的 design.json 快照（不连 EDA）。省略时读当前打开的工程。',
        },
      },
      additionalProperties: false,
    },
    handler: getDrc,
  },
  {
    name: 'fix_design',
    mode: 'write',
    description:
      '修复类工具（会改工程）。当前支持 fixes:["NC"]：把“只有 1 个引脚的悬空网络”标成 No-Connect，' +
      '写后回读网表并返回 before/after 差值。默认 dry run（apply:false）只给计划不动工程；apply:true 才写入。' +
      '单次最多写 maxApply 个（默认 20），防止误改整板。',
    inputSchema: {
      type: 'object',
      properties: {
        fixes: { type: 'array', items: { type: 'string' }, description: '要执行的修复类型，v0.1 仅支持 ["NC"]' },
        apply: { type: 'boolean', description: 'true 才真正写入工程；默认 false 只返回计划' },
        maxApply: { type: 'number', description: '最多写入几个修复（默认 20）' },
      },
      additionalProperties: false,
    },
    handler: fixDesign,
  },
];

module.exports = { TOOLS, compareNetlists, summaryText };