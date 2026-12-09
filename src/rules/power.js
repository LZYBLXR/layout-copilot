'use strict';
/**
 * power.js — R01 载流宽度, R02 电源过孔.
 *
 * Current per net is *assumed* from the net name (see config.power.current) rather than measured:
 * without a simulation export that is the honest ceiling, and the report says so explicitly.
 */

const { toMm } = require('./geometry');

function assumedAmps(net, cfg) {
  for (const c of cfg.power.current) if (c.match.test(net)) return c.amps;
  return cfg.power.defaultAmps;
}

function requiredWidthMil(net, layer, cfg) {
  const amps = assumedAmps(net, cfg);
  const base = amps * cfg.power.milPerAmpOuter;
  // layer 1 = top, 2 = bottom in EasyEDA; anything else is treated as an inner layer
  return Number(layer) === 1 || Number(layer) === 2 ? base : base * cfg.power.innerLayerMultiplier;
}

const R01 = {
  id: 'R01',
  title: '电源网络走线载流',
  level: 'error',
  run({ design, cfg }) {
    const tracks = design.pcb.datasets.tracks || [];
    const findings = [];
    const byNetLayer = new Map();
    for (const t of tracks) {
      if (!t.net) continue;
      const key = `${t.net}|${t.layer}`;
      const e = byNetLayer.get(key) || { net: t.net, layer: t.layer, minWidth: Infinity, segments: 0 };
      e.minWidth = Math.min(e.minWidth, t.width);
      e.segments += 1;
      byNetLayer.set(key, e);
    }
    for (const e of byNetLayer.values()) {
      const need = requiredWidthMil(e.net, e.layer, cfg);
      if (e.minWidth + 1e-6 < need) {
        findings.push({
          rule: 'R01',
          level: 'error',
          title: `电源网络 ${e.net} 走线偏窄（层 ${e.layer}）`,
          detail: `最窄 ${e.minWidth.toFixed(1)} mil，按假定电流 ${assumedAmps(e.net, cfg)} A 需要 ${need.toFixed(1)} mil。`,
          evidence: { net: e.net, layer: e.layer, minWidthMil: e.minWidth, requiredMil: need, segments: e.segments },
          suggestion: `把该层 ${e.net} 的走线加宽到 ≥ ${Math.ceil(need)} mil，或改走内层/加锡。`,
        });
      }
    }
    return { checked: byNetLayer.size, findings };
  },
};

const R02 = {
  id: 'R02',
  title: '电源网络换层过孔',
  level: 'error',
  run({ design, cfg }) {
    const tracks = design.pcb.datasets.tracks || [];
    const vias = design.pcb.datasets.vias || [];
    const findings = [];
    const nets = new Map();
    for (const t of tracks) {
      if (!t.net) continue;
      const e = nets.get(t.net) || { net: t.net, layers: new Set(), vias: 0 };
      e.layers.add(t.layer);
      nets.set(t.net, e);
    }
    for (const v of vias) {
      if (!v.net) continue;
      const e = nets.get(v.net) || { net: v.net, layers: new Set(), vias: 0 };
      e.vias += 1;
      nets.set(v.net, e);
    }
    const isPower = (n) => cfg.power.current.some((c) => c.match.test(n));
    for (const e of nets.values()) {
      if (!isPower(e.net)) continue;
      if (e.layers.size > 1 && e.vias < cfg.vias.powerViaMinCount) {
        findings.push({
          rule: 'R02',
          level: 'error',
          title: `电源网络 ${e.net} 跨层但过孔不足`,
          detail: `该网络出现在 ${e.layers.size} 个信号层（${[...e.layers].join('、')}），只有 ${e.vias} 个过孔；` +
            `按 ${e.net} 的电流估计至少要 ${cfg.vias.powerViaMinCount} 个并行过孔。`,
          evidence: { net: e.net, layers: [...e.layers], vias: e.vias, required: cfg.vias.powerViaMinCount },
          suggestion: '在换层处并排加过孔（间距 ≥ 2 倍孔径），或把换层改到电流更小的位置。',
        });
      }
    }
    return { checked: nets.size, findings };
  },
};

const R03 = {
  id: 'R03',
  title: '单端过孔载流（孔径/环宽）',
  level: 'warn',
  run({ design, cfg }) {
    const vias = design.pcb.datasets.vias || [];
    const findings = [];
    const seen = new Map();
    for (const v of vias) {
      if (!v.net || !(cfg.power.current.some((c) => c.match.test(v.net)))) continue;
      const key = `${v.hole}/${v.diameter}`;
      const e = seen.get(key) || { count: 0, nets: new Set(), hole: v.hole, diameter: v.diameter };
      e.count += 1;
      e.nets.add(v.net);
      seen.set(key, e);
    }
    for (const e of seen.values()) {
      const ring = (e.diameter - e.hole) / 2;
      if (e.hole < cfg.vias.minHoleMil || ring < cfg.vias.minAnnularRingMil) {
        findings.push({
          rule: 'R03',
          level: ring < cfg.vias.minAnnularRingMil ? 'error' : 'warn',
          title: '电源过孔孔径/环宽偏小',
          detail: `${e.count} 个电源过孔：钻孔 ${e.hole} mil（${toMm(e.hole).toFixed(2)} mm），焊盘直径 ${e.diameter} mil，环宽 ${ring.toFixed(1)} mil。` +
            `工艺下限：钻孔 ≥ ${cfg.vias.minHoleMil} mil、环宽 ≥ ${cfg.vias.minAnnularRingMil} mil。`,
          evidence: { holeMil: e.hole, diameterMil: e.diameter, ringMil: ring, count: e.count, nets: [...e.nets] },
          suggestion: '改用 0.45/0.25 mm（18/10 mil）以上的过孔，或减少电流后复查。',
        });
      }
    }
    return { checked: seen.size, findings };
  },
};

module.exports = [R01, R02, R03];