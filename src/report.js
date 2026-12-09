'use strict';
/**
 * report.js — design snapshot → Markdown report.
 *
 * W1 scope: facts only. The rule engine (W2) will append a findings section; the report is
 * deliberately written so that section can be added without rewriting the fact tables.
 */

const MIL_MM = 0.0254;

function mil(v, d = 1) {
  if (!Number.isFinite(v)) return '—';
  return `${v.toFixed(d)} mil / ${(v * MIL_MM).toFixed(2)} mm`;
}

function table(headers, rows) {
  const out = [`| ${headers.join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`];
  for (const r of rows) out.push(`| ${r.join(' | ')} |`);
  return out.join('\n');
}

function build(design, { source = '' } = {}) {
  const p = design.project;
  const s = design.schematic || {};
  const pcb = design.pcb || {};
  const drc = design.drc || {};
  const L = [];

  L.push(`# 设计读数报告：${p.friendlyName || p.name}`);
  L.push('');
  L.push(`> 由 layout-copilot 读取生成${source ? `（工程：\`${source}\`）` : ''}，` +
    `采集时间 ${design.collectedAt}。本报告只陈述从工程中读到的**事实**；规则判定见 W2 起的"检查项"一节。`);
  L.push('');

  L.push('## 一、概览');
  L.push('');
  L.push(table(['项', '值'], [
    ['工程', p.friendlyName || p.name],
    ['板', p.boardName],
    ['原理图', `${p.schematicName} / ${s.pageName || '—'}（${s.pageCount || 1} 页）`],
    ['PCB', p.pcbName],
    ['器件数', `${(s.components || []).length}`],
    ['网络数 / 引脚数', `${s.netCount} / ${s.pinCount}`],
    ['板框', pcb.board ? `${pcb.board.width} × ${pcb.board.height} mil` : '—'],
    ['走线 / 过孔 / 飞线', pcb.tracks ? `${pcb.tracks.count} / ${pcb.vias.count} / ${pcb.ratlines}` : '—'],
  ]));
  L.push('');

  if ((s.components || []).length) {
    L.push('## 二、原理图器件');
    L.push('');
    L.push(table(['位号', '型号/值', '封装', '说明'], (s.components || []).map((c) => [
      c.designator, c.value || c.partType || '—', c.footprint || '—', (c.description || '').slice(0, 40),
    ])));
    L.push('');
  }

  if ((s.nets || []).length) {
    L.push('## 三、网络（按引脚数降序）');
    L.push('');
    L.push(table(['网络', '引脚数', '引脚'], (s.nets || []).slice().sort((a, b) => b.pinCount - a.pinCount || a.name.localeCompare(b.name)).map((n) => [
      n.name, n.pinCount, n.pins.join(', '),
    ])));
    L.push('');
  }

  if (pcb.tracks) {
    L.push('## 四、PCB');
    L.push('');
    L.push(table(['项', '值'], [
      ['板框尺寸', pcb.board ? `${pcb.board.width} × ${pcb.board.height} mil（${(pcb.board.width * MIL_MM).toFixed(1)} × ${(pcb.board.height * MIL_MM).toFixed(1)} mm）` : '—'],
      ['器件数', `${pcb.componentCount}`],
      ['走线段数', `${pcb.tracks.count}`],
      ['层分布', Object.entries(pcb.tracks.byLayer || {}).map(([l, n]) => `层 ${l}：${n}`).join('，') || '—'],
      ['线宽分布', (pcb.tracks.widthsMil || []).map((w) => `${mil(w.mil, 0)}：${w.count} 段`).join('；') || '—'],
      ['过孔', `${pcb.vias.count} 个，孔径 ${(pcb.vias.holes || []).join('/')} mil，盘径 ${(pcb.vias.diameters || []).join('/')} mil`],
      ['飞线', `${pcb.ratlines}`],
    ]));
    L.push('');
    const wide = (pcb.nets || []).filter((n) => n.segments > 0)
      .sort((a, b) => b.segments - a.segments).slice(0, 12);
    if (wide.length) {
      L.push('各网络走线（前 12 个，按段数）');
      L.push('');
      L.push(table(['网络', '段数', '过孔', '最小线宽', '最大线宽'], wide.map((n) => [
        n.name, n.segments, n.vias, mil(n.minWidth, 0), mil(n.maxWidth, 0),
      ])));
      L.push('');
    }
  }

  if (drc.schematic || drc.pcb) {
    L.push('## 五、DRC 现状');
    L.push('');
    const sch = drc.schematic || { total: 0, byRule: {} };
    const rows = Object.entries(sch.byRule || {}).map(([rule, n]) => [`原理图 ${rule}`, `${n} 条`]);
    const pd = drc.pcb || { state: 'unknown', totalCount: null, violations: [] };
    rows.push(['PCB 总体', `${pd.state}，${pd.totalCount} 条`]);
    for (const v of pd.violations || []) rows.push([`PCB ${v.rule}`, `${v.errorType}：${v.explanation || ''}`]);
    L.push(table(['来源', '结果'], rows));
    L.push('');
    L.push('> 说明：PCB 侧的 “Import Changes / Netlist Error” 是 PCB 保存的导入时间戳落后于原理图时的提示，' +
      '不等价于电气连接错误；`get_drc` 会比对两侧网络名集合来区分真假。');
    L.push('');
  }

  L.push('## 六、检查项');
  L.push('');
  L.push('规则引擎在 W2 接入（电源 / 信号 / EMC / DFM / 工艺 共 12 条，见 `PLAN.md`），本节将列出每条规则的判定、证据与建议。');
  L.push('');

  return L.join('\n');
}

module.exports = { build };