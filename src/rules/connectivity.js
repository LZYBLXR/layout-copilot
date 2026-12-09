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
  title: '单引脚网络（悬空）',
  level: 'warn',
  run({ design, cfg }) {
    if (!cfg.connectivity.flagSinglePinNets) return { checked: 0, findings: [] };
    const nets = (design.schematic && design.schematic.nets) || [];
    const findings = nets.filter((n) => n.pinCount <= 1).map((n) => ({
      rule: 'R10',
      level: 'warn',
      title: `网络 ${n.name} 只有 ${n.pinCount} 个引脚`,
      detail: '单引脚网络通常意味着漏连线或多余的网络标签，PCB 上会表现为一段孤立的铜。',
      evidence: { net: n.name, pins: n.pins },
      suggestion: '确认该引脚是否本该接其它网络；若是刻意悬空，请加"不连接"标记并说明原因。',
    }));
    return { checked: nets.length, findings };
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