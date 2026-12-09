'use strict';
/**
 * config.js — thresholds for the rule set. Units are mil unless the key says _mm.
 *
 * Rationale for the defaults (kept short on purpose, details in docs/RULES.md):
 *  - 1 oz outer copper, 10 °C rise, IPC-2221: ~1 A per 10 mil of width; inner layers need ~2×.
 *  - 0.2 mm is the typical 2-layer "low cost" clearance at JLCPCB; 0.15 mm costs more.
 */

const MIL_PER_MM = 39.3700787;

module.exports = {
  units: { milPerMm: MIL_PER_MM },
  power: {
    // assumed current per power-net class, amps
    current: [
      { match: /^(VBUS|USB|5V)/i, amps: 0.5 },
      { match: /^(VBAT|BAT|VCC|VDD|3V3|P3V3)/i, amps: 0.5 },
      { match: /^(GND|VSS)/i, amps: 1.0 },
    ],
    defaultAmps: 0.3,
    // mil of width per amp on an outer layer (10 °C rise, 1 oz)
    milPerAmpOuter: 10,
    innerLayerMultiplier: 2,
  },
  vias: {
    minHoleMil: 12,        // 0.3 mm drill
    minAnnularRingMil: 6,  // (diameter - hole) / 2
    powerViaMinCount: 2,   // per layer transition on a power net
  },
  decoupling: {
    maxDistanceMm: 5,      // capacitor pad to IC power pad, edge to edge
    warnDistanceMm: 3,
  },
  returnPath: {
    maxGroundViaDistanceMm: 5,
  },
  width: {
    maxJumpRatio: 2,       // max/min width inside one net
  },
  clearances: {
    minPadToPadMm: 0.2,    // different nets, same layer
    minTrackToTrackMm: 0.2,
    minPadToOutlineMm: 0.5,
  },
  connectivity: {
    flagSinglePinNets: true,
  },
};