'use strict';
/**
 * rules.test.js — no framework, no deps: `node tests/rules.test.js`.
 *
 * Each case builds a tiny synthetic design and asserts the rule fires (or stays quiet) for the
 * reason it is supposed to. Synthetic designs keep the tests fast and make the intent obvious.
 */

const assert = require('assert');
const { runAll } = require('../src/rules');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (e) {
    console.error(`FAIL  ${name}\n      ${e.message}`);
    process.exitCode = 1;
  }
}

/** Minimal design: one board, no components, given tracks/vias/pads/nets. */
function design({ tracks = [], vias = [], pads = [], nets = [], board = { minX: 0, minY: 0, maxX: 2000, maxY: 2000 } } = {}) {
  return {
    project: { name: 'synthetic' },
    schematic: { components: nets.flatMap((n) => n.pins.map((p) => ({ designator: String(p).split('.')[0] }))), nets },
    pcb: {
      board,
      components: [],
      datasets: { tracks, vias, pads, silkscreenAvailable: false },
      nets: [],
    },
  };
}

function find(res, ruleId) {
  return res.findings.filter((f) => f.rule === ruleId);
}

// R01: a 5 mil VBUS track cannot carry the assumed 0.5 A (needs 5 mil, so use 3 mil to trip it)
test('R01 flags a too-narrow power track', () => {
  const res = runAll(design({
    tracks: [{ net: 'VBUS', layer: 1, width: 3, x1: 0, y1: 0, x2: 100, y2: 0 }],
  }));
  assert.strictEqual(find(res, 'R01').length, 1);
  assert.ok(find(res, 'R01')[0].detail.includes('需要'));
});

test('R01 stays quiet on an adequately wide track', () => {
  const res = runAll(design({
    tracks: [{ net: 'VBUS', layer: 1, width: 20, x1: 0, y1: 0, x2: 100, y2: 0 }],
  }));
  assert.strictEqual(find(res, 'R01').length, 0);
});

// R05: 6 mil next to 30 mil in one net is a 5x jump
test('R05 flags a width jump inside one net', () => {
  const res = runAll(design({
    tracks: [
      { net: 'SIG', layer: 1, width: 30, x1: 0, y1: 0, x2: 100, y2: 0 },
      { net: 'SIG', layer: 1, width: 6, x1: 100, y1: 0, x2: 200, y2: 0 },
    ],
  }));
  assert.strictEqual(find(res, 'R05').length, 1);
});

// R10 without schematic DRC data must not guess: the netlist omits one-pin nets and No-Connect
// pins still look like one-pin nets, so the honest answer is "cannot check".
test('R10 skips (does not pass) when no schematic DRC is available', () => {
  const res = runAll(design({
    nets: [{ name: 'FLOAT', pinCount: 1, pins: ['U1.7'] }],
  }));
  assert.strictEqual(find(res, 'R10').length, 0);
  const r10 = res.results.find((r) => r.id === 'R10');
  assert.strictEqual(r10.status, 'skip');
  assert.ok(/DRC/.test(r10.skipped));
  assert.deepStrictEqual(r10.findings, []);
});

// R10 primary source: the editor's own schematic DRC (CHECKFLOATPIN), one finding per pin
test('R10 uses schematic DRC floating-pin items when present', () => {
  const d = design({});
  d.drc = {
    schematic: {
      items: [
        { rule: 'ATTRMATCHCODE', primitives: [] },
        {
          rule: 'CHECKFLOATPIN',
          primitives: [
            { primitiveId: 'abc-e4', designator: 'R6', name: '2' },
            { primitiveId: 'def-e13', designator: 'D1', name: '1' },
          ],
        },
      ],
    },
  };
  const res = runAll(d);
  const r10 = find(res, 'R10');
  assert.strictEqual(r10.length, 2);
  assert.ok(r10.some((f) => f.title.includes('R6.2')));
  assert.ok(r10.some((f) => f.title.includes('D1.1')));
});

// R08: two parallel tracks 5 mil apart edge to edge
test('R08 flags two tracks that are too close', () => {
  const res = runAll(design({
    tracks: [
      { net: 'A', layer: 1, width: 10, x1: 0, y1: 0, x2: 200, y2: 0 },
      { net: 'B', layer: 1, width: 10, x1: 0, y1: 15, x2: 200, y2: 15 },
    ],
  }));
  const f = find(res, 'R08');
  assert.ok(f.length >= 1, 'expected a clearance finding');
  assert.ok(f[0].detail.includes('工艺下限'));
});

test('R08 ignores two tracks on different layers', () => {
  const res = runAll(design({
    tracks: [
      { net: 'A', layer: 1, width: 10, x1: 0, y1: 0, x2: 200, y2: 0 },
      { net: 'B', layer: 2, width: 10, x1: 0, y1: 15, x2: 200, y2: 15 },
    ],
  }));
  assert.strictEqual(find(res, 'R08').length, 0);
});

// R09: a pad 10 mil from the board edge
test('R09 flags a pad too close to the board edge', () => {
  const res = runAll(design({
    pads: [{ designator: 'J1', padNumber: '1', net: 'VBUS', layer: 1, x: 10, y: 100, width: 20, height: 20 }],
  }));
  assert.strictEqual(find(res, 'R09').length, 1);
});

// R12 must be honest: with no silkscreen data it is a skip, not a pass
test('R12 reports itself as skipped, not passed', () => {
  const res = runAll(design({}));
  const r12 = res.results.find((r) => r.id === 'R12');
  assert.strictEqual(r12.status, 'skip');
  assert.ok(/丝印/.test(r12.skipped));
});

// every rule must produce a result entry even on an empty design (no crashes)
test('all 12 rules return a result on an empty design', () => {
  const res = runAll(design({}));
  assert.strictEqual(res.results.length, 12);
  assert.ok(res.results.every((r) => ['pass', 'warn', 'error', 'skip'].includes(r.status)));
});

console.log(`\n${passed} test(s) passed${process.exitCode ? ' — with failures' : ''}`);