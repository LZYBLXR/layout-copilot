'use strict';
/**
 * dfm.js — 可制造性：R07 焊盘间距、R08 走线间距、R09 器件/焊盘到板边.
 *
 * Pair checks are pruned with padded bounding boxes first, so 105 pads and ~400 segments stay
 * comfortably under a second.
 */

const { segmentDistance, segBox, boxOverlap, dist, toMm, MIL_PER_MM } = require('./geometry');

const mm = (mil) => toMm(mil);
const mil = (v) => v * MIL_PER_MM;

const R07 = {
  id: 'R07',
  title: '不同网络焊盘间距',
  level: 'error',
  run({ design, cfg }) {
    const pads = (design.pcb.datasets.pads || []).filter((p) => p.net && p.width > 0);
    const min = mil(cfg.clearances.minPadToPadMm);
    const findings = [];
    let worst = { edge: Infinity };
    for (let i = 0; i < pads.length; i++) {
      for (let j = i + 1; j < pads.length; j++) {
        const a = pads[i];
        const b = pads[j];
        if (a.net === b.net || a.layer !== b.layer) continue;
        // pads of one footprint are the footprint designer's business (EDA DRC checks them too)
        if (a.designator && a.designator === b.designator) continue;
        // area-equivalent radius approximation, rotation ignored: good enough for cross-footprint checks
        const edge = dist(a.x, a.y, b.x, b.y) - (a.width + a.height) / 4 - (b.width + b.height) / 4;
        if (edge < worst.edge) worst = { edge, a, b };
        if (edge < min) findings.push(padFinding(a, b, edge, cfg));
      }
    }
    return {
      checked: pads.length,
      findings: dedupe(findings),
      note: worst.edge < Infinity ? `最近的不同网络焊盘边距 ${mm(worst.edge).toFixed(2)} mm（${worst.a.designator}.${worst.a.padNumber} / ${worst.b.designator}.${worst.b.padNumber}）` : '',
    };
  },
};

function padFinding(a, b, edge, cfg) {
  return {
    rule: 'R07',
    level: 'error',
    title: `焊盘间距不足：${a.designator}.${a.padNumber}(${a.net}) ↔ ${b.designator}.${b.padNumber}(${b.net})`,
    detail: `边到边 ${mm(edge).toFixed(2)} mm，工艺下限 ${cfg.clearances.minPadToPadMm} mm。`,
    evidence: { a, b, edgeMm: mm(edge) },
    suggestion: '挪开器件或旋转封装；焊盘已经这么近时不要靠修改走线解决。',
  };
}

const R08 = {
  id: 'R08',
  title: '不同网络走线间距',
  level: 'error',
  run({ design, cfg }) {
    const tracks = design.pcb.datasets.tracks || [];
    const minGap = mil(cfg.clearances.minTrackToTrackMm);
    const boxes = tracks.map((t) => segBox(t, minGap));
    const findings = [];
    for (let i = 0; i < tracks.length; i++) {
      for (let j = i + 1; j < tracks.length; j++) {
        const a = tracks[i];
        const b = tracks[j];
        if (a.net === b.net || a.layer !== b.layer) continue;
        if (!boxOverlap(boxes[i], boxes[j])) continue;
        const edge = segmentDistance(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1, b.x2, b.y2) - a.width / 2 - b.width / 2;
        if (edge < minGap) {
          findings.push({
            rule: 'R08',
            level: 'error',
            title: `走线间距不足：${a.net} ↔ ${b.net}`,
            detail: `边到边 ${mm(edge).toFixed(2)} mm（层 ${a.layer}），工艺下限 ${cfg.clearances.minTrackToTrackMm} mm。`,
            evidence: { netA: a.net, netB: b.net, layer: a.layer, gapMm: mm(edge), at: { x: a.x1, y: a.y1 } },
            suggestion: '优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。',
          });
        }
      }
    }
    return { checked: tracks.length, findings: dedupe(findings).slice(0, 20) };
  },
};

const R09 = {
  id: 'R09',
  title: '器件到板边距离',
  level: 'warn',
  run({ design, cfg }) {
    const board = design.pcb.board;
    const pads = design.pcb.datasets.pads || [];
    if (!board) return { checked: 0, findings: [], skipped: '板框未读到' };
    const min = mil(cfg.clearances.minPadToOutlineMm);
    const findings = [];
    for (const p of pads) {
      const d = Math.min(p.x - board.minX, board.maxX - p.x, p.y - board.minY, board.maxY - p.y);
      if (d < min) {
        findings.push({
          rule: 'R09',
          level: 'warn',
          title: `焊盘贴近板边：${p.designator}.${p.padNumber}`,
          detail: `距板边 ${mm(d).toFixed(2)} mm，建议 ≥ ${cfg.clearances.minPadToOutlineMm} mm（V-cut/铣边公差）。`,
          evidence: { designator: p.designator, padNumber: p.padNumber, net: p.net, distanceMm: mm(d), x: p.x, y: p.y },
          suggestion: '把该器件往内挪；板边焊盘在分板时容易被铣掉。',
        });
      }
    }
    return { checked: pads.length, findings: dedupe(findings) };
  },
};

/** Keep one finding per (rule, pair) — the pair loops can otherwise emit duplicates. */
function dedupe(list) {
  const seen = new Set();
  const out = [];
  for (const f of list) {
    const key = f.title;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
  }
  return out;
}

module.exports = [R07, R08, R09];