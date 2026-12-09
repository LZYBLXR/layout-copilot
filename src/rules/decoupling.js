'use strict';
/**
 * decoupling.js — R04 去耦电容到芯片电源引脚的距离.
 *
 * One finding per IC (the worst pin), not per pin: a 20-pin board otherwise drowns in duplicates
 * that all point at the same missing capacitor. Distance is pad-to-pad centre distance.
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
      const isGnd = (n) => /^(GND|VSS)/i.test(n || '');
      const findings = [];

      const icPads = pads.filter(
        (p) => p.net && isPower(p.net) && !isGnd(p.net) && /^U\d+/i.test(p.designator || ''),
      );
      const capPads = pads.filter((p) => /^C\d+/i.test(p.designator || '') && isPower(p.net) && !isGnd(p.net));

      const byIc = new Map();
      for (const p of icPads) {
        const arr = byIc.get(p.designator) || [];
        arr.push(p);
        byIc.set(p.designator, arr);
      }

      for (const [designator, pins] of byIc) {
        let worst = null;
        for (const p of pins) {
          const nearby = capPads.filter((c) => c.net === p.net);
          if (!nearby.length) {
            worst = {
              pin: p,
              nearest: null,
              mm: Infinity,
              title: `${designator}.${p.padNumber}（${p.net}）引脚旁没有去耦电容`,
              detail: `网络 ${p.net} 上没有找到电容焊盘。`,
            };
            break;
          }
          const nearest = nearby.reduce((best, c) => {
            const d = dist(p.x, p.y, c.x, c.y);
            return !best || d < best.d ? { c, d } : best;
          }, null);
          const mm = toMm(nearest.d);
          if (!worst || mm > worst.mm) {
            worst = {
              pin: p,
              nearest: nearest.c,
              mm,
              title: `${designator}.${p.padNumber}（${p.net}）去耦电容太远`,
              detail: `最近电容 ${nearest.c.designator} 距该引脚 ${mm.toFixed(1)} mm，超过 ${cfg.decoupling.maxDistanceMm} mm。`,
            };
          }
        }
        if (!worst || worst.mm <= cfg.decoupling.warnDistanceMm) continue;
        const level = worst.mm > cfg.decoupling.maxDistanceMm ? 'error' : 'warn';
        findings.push({
          rule: 'R04',
          level,
          title: worst.title,
          detail: worst.detail,
          evidence: {
            designator,
            net: worst.pin.net,
            pin: worst.pin.padNumber,
            cap: worst.nearest && worst.nearest.designator,
            distanceMm: Number.isFinite(worst.mm) ? Number(worst.mm.toFixed(2)) : null,
            powerPins: pins.length,
          },
          suggestion: '把电容移到引脚 3 mm 内，并让地端过孔直接落到地平面上；一颗电容服务不了相距 1 cm 以上的多个电源脚。',
        });
      }
      return { checked: byIc.size, findings };
    },
  },
];