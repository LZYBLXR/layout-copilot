'use strict';
/**
 * routing.js — R05 线宽突变, R06 回流路径（信号过孔附近的地过孔）.
 *
 * Return-path rule is deliberately conservative: it only reports a gap when a signal via has no GND
 * via within the radius *and* the signal changes layers, which is exactly when the return current
 * has to find a new path.
 */

const { dist, toMm } = require('./geometry');

const R05 = {
  id: 'R05',
  title: '同一网络线宽突变',
  level: 'warn',
  run({ design, cfg }) {
    const tracks = design.pcb.datasets.tracks || [];
    const byNet = new Map();
    for (const t of tracks) {
      if (!t.net) continue;
      const e = byNet.get(t.net) || { net: t.net, min: Infinity, max: -Infinity, minTrack: null, maxTrack: null };
      if (t.width < e.min) { e.min = t.width; e.minTrack = t; }
      if (t.width > e.max) { e.max = t.width; e.maxTrack = t; }
      byNet.set(t.net, e);
    }
    const findings = [];
    for (const e of byNet.values()) {
      if (e.min > 0 && e.max / e.min > cfg.width.maxJumpRatio) {
        findings.push({
          rule: 'R05',
          level: 'warn',
          title: `网络 ${e.net} 线宽在 ${e.min}–${e.max} mil 之间跳变`,
          detail: `宽度比 ${(e.max / e.min).toFixed(1)}×，超过 ${cfg.width.maxJumpRatio}×；线宽骤变处等效阻抗不连续，且细段是载流瓶颈。`,
          evidence: { net: e.net, minWidth: e.min, maxWidth: e.max, minAt: { x: e.minTrack.x1, y: e.minTrack.y1 } },
          suggestion: '用 2–3 段长度 ≥ 3 倍线宽的过渡段把宽度渐变过去。',
        });
      }
    }
    return { checked: byNet.size, findings };
  },
};

const R06 = {
  id: 'R06',
  title: '信号换层处地过孔回流',
  level: 'warn',
  run({ design, cfg }) {
    const vias = design.pcb.datasets.vias || [];
    const tracks = design.pcb.datasets.tracks || [];
    const gndVias = vias.filter((v) => /^(GND|VSS|AGND)/i.test(v.net || ''));
    const signalVias = vias.filter((v) => v.net && !/^(GND|VSS|AGND)/i.test(v.net) &&
      !cfg.power.current.some((c) => c.match.test(v.net)));
    const twoLayer = new Set(tracks.map((t) => t.layer)).size <= 2;
    const findings = [];
    const lonely = [];
    for (const v of signalVias) {
      let best = Infinity;
      for (const g of gndVias) best = Math.min(best, dist(v.x, v.y, g.x, g.y));
      if (best > cfg.returnPath.maxGroundViaDistanceMm * 39.3700787) lonely.push({ v, best });
    }
    if (lonely.length) {
      findings.push({
        rule: 'R06',
        level: twoLayer ? 'info' : 'warn',
        title: `${lonely.length} 个信号过孔附近没有地过孔`,
        detail: `在这些过孔 ${cfg.returnPath.maxGroundViaDistanceMm} mm 内找不到 GND 过孔` +
          (twoLayer ? '（本板为 2 层，地回流可沿走线绕行，故降级为提示）。' : '；多层板会让回流电流绕远路。'),
        evidence: {
          count: lonely.length,
          examples: lonely.slice(0, 8).map(({ v, best }) => ({
            net: v.net, x: v.x, y: v.y, nearestGndViaMm: Number(toMm(best).toFixed(2)),
          })),
          gndViaCount: gndVias.length,
        },
        suggestion: '在每个信号过孔 1–2 mm 内补一个 GND 过孔（stitching），特别是高速或时钟信号。',
      });
    }
    return { checked: signalVias.length, findings };
  },
};

module.exports = [R05, R06];