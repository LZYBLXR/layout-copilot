/*
 * apply.fix.js — runs INSIDE the EasyEDA editor (via `lceda-pro invoke --code-file`).
 *
 * The write-side counterpart of collect.design.js: it turns one review finding into an
 * applied fix, then re-reads the editor's own derived data to prove the fix landed.
 *
 * Contract:
 *   __CLI__.args = {
 *     fixes: ['NC']      // v0.1 supports one fix: mark dangling pins No-Connect
 *     apply: boolean     // false = plan only (default), true = write into the project
 *     maxApply: number   // safety cap, default 20
 *     settleMs: number   // delay after a write before reading derived data, default 1500
 *   }
 *   returns: { before, after, planned[], applied[], verify }
 *
 * Detection source: schematic DRC rule `CHECKFLOATPIN` (the editor's own floating-pin check).
 * The Protel2 netlist is NOT usable here — it only emits nets with two or more pins, so a
 * dangling pin never shows up as a one-pin net (see docs/API_NOTES.md).
 *
 * Fix path per pin: DRC gives `<componentPrimitiveId>-<templatePinId>` plus the designator;
 * `sch_SourcePrimitiveComponent.get({designator})` resolves the source primitiveId and the
 * pin ids that `sch_SourcePin.setNoConnect` expects.
 */

const args = (typeof __CLI__ !== 'undefined' && __CLI__ && __CLI__.args) || {};
const wantFixes = Array.isArray(args.fixes) && args.fixes.length ? args.fixes : ['NC'];
const apply = args.apply === true;
const maxApply = Number.isFinite(args.maxApply) && args.maxApply > 0 ? Math.floor(args.maxApply) : 20;
const settleMs = Number.isFinite(args.settleMs) ? args.settleMs : 1500;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const asArr = (r) => {
  if (Array.isArray(r)) return r;
  if (r && Array.isArray(r.value)) return r.value;
  if (r && r.value && Array.isArray(r.value.items)) return r.value.items;
  if (r && Array.isArray(r.items)) return r.items;
  return [];
};

const out = { schemaVersion: 1, request: { fixes: wantFixes, apply, maxApply }, planned: [], applied: [], warnings: [] };
if (!wantFixes.includes('NC')) {
  out.warnings.push('NO_SUPPORTED_FIX: only NC is implemented');
  return out;
}

// Wait until the opened project is loaded AND its document tree is populated (see
// collect.design.js: `waitForReady(undefined)` returns a boolean and `getReadyState === 'ready'`
// can arrive before `getCurrentProjectInfo().data` is filled).
let proj = null;
let board = null;
for (let i = 0; i < 120; i++) {
  proj = await eda.dmt_Project.getCurrentProjectInfo();
  board = proj && Array.isArray(proj.data) ? proj.data.find((x) => x.itemType === 'Board') : null;
  if (board && board.schematic && Array.isArray(board.schematic.page) && board.schematic.page.length) break;
  board = null;
  await sleep(1000);
}
if (!proj) throw new Error('PROJECT_NOT_READY: open the project first (lceda-pro open --path <x.eprj3>)');
if (!board) throw new Error('NO_BOARD: project has no Board item with a schematic page');

const page = board.schematic.page[0];
const identity = { projectId: proj.uuid, schematicName: board.schematic.name, pageName: page.name };

/** Bring the schematic page to the foreground and return its DRC list (canvas-derived). */
async function readSchDrc(extraSettle = 0) {
  const tab = await eda.dmt_EditorControl.openDocument(page.uuid);
  await eda.dmt_EditorControl.waitForDocumentReady(tab);
  await eda.dmt_EditorControl.activateDocument(tab);
  await sleep(settleMs + extraSettle);
  return asArr(await eda.sch_Drc.check(true, false, true));
}

/** CHECKFLOATPIN primitives -> [{ pinId, componentPrimitiveId, designator, pinNumber }] */
function floatingPins(drcItems) {
  const pins = [];
  for (const item of drcItems) {
    if (!item || item.rule !== 'CHECKFLOATPIN') continue;
    for (const p of item.primitives || []) {
      const pinId = String(p.primitiveId || '');
      const dash = pinId.lastIndexOf('-');
      pins.push({
        pinId,
        componentPrimitiveId: dash > 0 ? pinId.slice(0, dash) : '',
        designator: p.designator || '',
        pinNumber: p.name != null ? String(p.name) : '',
      });
    }
  }
  return pins;
}

const before = floatingPins(await readSchDrc());
out.before = before.length;
out.beforePins = before.map((p) => `${p.designator}.${p.pinNumber}`).sort();

/* Resolve each designator once; the fix needs the source primitiveId and the exact pinId. */
const byDesignator = new Map();
for (const pin of before) {
  if (!pin.designator || byDesignator.has(pin.designator)) continue;
  const r = await eda.sch_SourcePrimitiveComponent.get({ ...identity, designator: pin.designator });
  if (!r || !r.ok) {
    out.warnings.push('GET_FAILED:' + pin.designator + ':' + (r && r.error && r.error.code));
    byDesignator.set(pin.designator, null);
    continue;
  }
  byDesignator.set(pin.designator, r.value);
}

for (const pin of before) {
  const detail = byDesignator.get(pin.designator);
  if (!detail) {
    out.planned.push({ pin: `${pin.designator}.${pin.pinNumber}`, ok: false, reason: 'COMPONENT_NOT_FOUND' });
    continue;
  }
  const match = (detail.pins || []).find((p) => String(p.pinNumber) === pin.pinNumber);
  if (!match) {
    out.planned.push({ pin: `${pin.designator}.${pin.pinNumber}`, ok: false, reason: 'PIN_NOT_FOUND' });
    continue;
  }
  out.planned.push({
    pin: `${pin.designator}.${pin.pinNumber}`,
    primitiveId: detail.primitiveId,
    pinId: match.pinId,
    ok: true,
  });
}

if (!apply) {
  out.after = out.before;
  out.verify = { applied: false, note: 'plan only (apply:true to write)' };
  return out;
}

for (const t of out.planned.filter((p) => p.ok).slice(0, maxApply)) {
  const r = await eda.sch_SourcePin.setNoConnect({ ...identity, primitiveId: t.primitiveId, pinId: t.pinId, noConnect: true });
  if (r && r.ok) out.applied.push(t);
  else out.warnings.push('NC_FAILED:' + t.pin + ':' + (r && r.error && r.error.code));
}

try {
  // Source writes are async-persist: `ok` only means "queued". Class is exposed as sch_SourceDocument.
  const sd = eda.sch_SourceDocument || eda.SCH_SourceDocument;
  if (sd && typeof sd.waitForPersistReady === 'function') {
    await sd.waitForPersistReady({ projectId: identity.projectId, timeoutMs: 30000 });
  } else {
    out.warnings.push('PERSIST_WAIT_UNAVAILABLE');
  }
} catch (e) {
  out.warnings.push('PERSIST_WAIT_FAILED:' + String(e && e.message ? e.message : e));
}

/* Re-read: DRC is canvas-derived, so give it a beat after the Source write. */
const after = floatingPins(await readSchDrc(settleMs));
out.after = after.length;
out.afterPins = after.map((p) => `${p.designator}.${p.pinNumber}`).sort();
out.verify = {
  applied: out.applied.length,
  before: out.before,
  after: out.after,
  delta: out.before - out.after,
  remaining: out.afterPins.slice(0, 10),
  confirmed: out.before > 0 && out.after === 0,
};
return out;
