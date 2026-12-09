'use strict';
/**
 * decoupling.js — R04 去耦电容到芯片电源引脚的距离.
 *
 * Distance is pad-to-pad (centre distance minus nothing — pads are small, the error is < 0.5 mm and
 * documented). Only nets that are marked as power in config are considered.
 */

const { dist, toMm } = require('./geometry');

module.exports = [
  {
    id: 'R04',
    title: '去耦电容靠近电源引脚',
    level: 'warn',
    run({ design, cfg }) {
      const pads = design.pcb.datasets.pads || [];
      const isPower = (n) => cfg.power.current.some((c) => c.match.test(n));
      const findings = [];

      const icPads = pads.filter((p) => p.net && isPower(p.net) && !/^(GND|VSS)/i.test(p.net) && /^U\d+/i.test(p.designator || ''));
      const capPads = pads.filter((p) => /^C\d+/i.test(p.designator || '') && isPower(p.net) && !/^(GND|VSS)/i.test(p.net));
      const icByNet = new Map();
      for (const p of icPads) {
        const arr = icByNet.get(p.net) || [];
        arr.push(p);
        icByNet.set(p.net, arr);
      }

      for (const [net, ip] of icByNet) {
        const nearby = capPads.filter((c) => c.net === net);
        for (const p of ip) {
          if (!nearby.length) {
            findings.push({
              rule: 'R04',
              level: 'warn',
              title: `${p.designator}.${p.padNumber}（${net}）引脚旁没有去耦电容`,
              detail: `网络 ${net} 上没有找到电容焊盘。`,
              evidence: { designator: p.designator, net, x: p.x, y: p.y },
              suggestion: '在该引脚 3 mm 内放一颗 100 nF，地端用独立过孔回到地平面。',
            });
            continue;
          }
          const nearest = nearby.reduce((best, c) => {
            const d = dist(p.x, p.y, c.x, c.y);
            return !best || d < best.d ? { c, d } : best;
          }, null);
          const mm = toMm(nearest.d);
          if (mm > cfg.decoupling.maxDistanceMm) {
            findings.push({
              rule: 'R04',
              level: 'error',
              title: `${p.designator}.${p.padNumber}（${net}）去耦电容太远`,
              detail: `最近电容 ${nearest.c.designator} 距引脚 ${mm.toFixed(1)} mm，超过 ${cfg.decoupling.maxDistanceMm} mm。`,
              evidence: { designator: p.designator, net, cap: nearest.c.designator, distanceMm: mm },
              suggestion: '把电容移到引脚 3 mm 内，并让地端过孔直接落到地平面上。',
            });
          } else if (mm > cfg.decoupling.warnDistanceMm) {
            findings.push({
              rule: 'R04',
              level: 'warn',
              title: `${p.designator}.${p.padNumber}（${net}）去耦电容偏近上限`,
              detail: `最近电容 ${nearest.c.designator} 距引脚 ${mm.toFixed(1)} mm（目标 ≤ ${cfg.decoupling.warnDistanceMm} mm）。`,
              evidence: { designator: p.designator, net, cap: nearest.c.designator, distanceMm: mm },
              suggestion: '能挪近就挪近，尤其是 100 nF 的那一颗。',
            });
          }
        }
      }
      return { checked: icByNet.size, findings };
    },
  },
];