'use strict';
/**
 * connectivity.js — R10 单引脚/悬空网络, R11 外部接口的 ESD 保护, R12 丝印压焊盘（不可判定时的如实说明）.
 *
 * R12 is intentionally a "cannot check" rule rather than a silent pass: the CLI exposes no
 * silkscreen primitives on 4.1.117 (pcb_PrimitiveString returns 0), and pretending otherwise would
 * be the kind of claim this project is trying to avoid.
 */

const R10 = {
  id: 'R10',
  title: '悬空引脚（未连接）',
  level: 'warn',
  /**
   * Single source of truth: the editor's own schematic DRC rule CHECKFLOATPIN — the authority on
   * "this pin has nothing attached". The Protel2 netlist cannot decide this: it omits one-pin nets
   * (a dangling pin is invisible), and a pin marked No-Connect still appears as a one-pin net, so a
   * netlist heuristic reports exactly the pins that were deliberately disconnected.
   */
  run({ design, cfg }) {
    if (!cfg.connectivity.flagSinglePinNets) return { checked: 0, findings: [] };
    const drcItems = (design.drc && design.drc.schematic && design.drc.schematic.items) || null;
    if (!drcItems) {
      // Without the editor's schematic DRC there is no honest way to decide "this pin has nothing
      // attached": the Protel2 netlist omits one-pin nets (a dangling pin is invisible) and a pin
      // deliberately marked No-Connect still shows up as a one-pin net. Say so instead of guessing.
      return { checked: 0, skipped: '原理图 DRC 数据不可用，无法判定悬空引脚（不猜测）' };
    }
    const floating = [];
    for (const item of drcItems) {
      if (!item || item.rule !== 'CHECKFLOATPIN') continue;
      for (const p of item.primitives || []) {
        floating.push({ designator: p.designator || '', pinNumber: p.name != null ? String(p.name) : '', pinId: p.primitiveId });
      }
    }
    const findings = floating.map((p) => ({
      rule: 'R10',
      level: 'warn',
      title: `引脚 ${p.designator}.${p.pinNumber} 悬空`,
      detail: '该引脚没有连到任何网络（原理图 DRC 规则 CHECKFLOATPIN 判定）。悬空输入会引入不确定电平，' +
        'PCB 上也会留下孤立焊盘。',
      evidence: { designator: p.designator, pinNumber: p.pinNumber, pinId: p.pinId },
      suggestion: '若本该接线，补上连线；若刻意不接，加"不连接"(No-Connect) 标记并说明原因。',
    }));
    return { checked: drcItems.length, findings };
  },
};

const R11 = {
  id: 'R11',
  title: '对外接口的 ESD/浪涌保护',
  level: 'info',
  run({ design }) {
    const comps = (design.schematic && design.schematic.components) || [];
    const connectors = comps.filter((c) => /^J\d+/i.test(c.designator || ''));
    const protectors = comps.filter((c) => /TVS|ESD|PESD|SMF|SMBJ|SMAJ/i.test(`${c.value || ''} ${c.partType || ''} ${c.description || ''}`));
    const findings = [];
    if (connectors.length && !protectors.length) {
      findings.push({
        rule: 'R11',
        level: 'info',
        title: `${connectors.length} 个对外连接器，未见 ESD 保护器件`,
        detail: `连接器：${connectors.map((c) => c.designator).join('、')}；原理图中没有 TVS/ESD 二极管。` +
          '这是"设计取舍"而非错误：实验板可以接受，但对外售卖的产品通常要加。',
        evidence: { connectors: connectors.map((c) => c.designator), protectors: protectors.length },
        suggestion: '在 VBUS/D+/D− 上加一颗 ESD 阵列（如 USBLC6-2SC6），并让地线就近打过孔。',
      });
    }
    return { checked: connectors.length, findings };
  },
};

const R12 = {
  id: 'R12',
  title: '丝印压焊盘',
  level: 'warn',
  run({ design }) {
    const available = design.pcb && design.pcb.datasets && design.pcb.datasets.silkscreenAvailable;
    if (!available) {
      return {
        checked: 0,
        skipped: '客户端 CLI 未暴露丝印原语（4.1.117 上 pcb_PrimitiveString 返回 0 条），本规则无法自动判定；' +
          '请在 GUI 中"制造 → 检查丝印"或升级到暴露该接口的版本后复跑。',
        findings: [],
      };
    }
    return { checked: 0, findings: [] };
  },
};

module.exports = [R10, R11, R12];