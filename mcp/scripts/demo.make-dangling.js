/*
 * demo.make-dangling.js — runs INSIDE the editor. Test-fixture helper for the fix_design demo.
 *
 * Removes the wires attached to ONE pin (`sch_SourcePrimitiveWire.removePinWires`), so that pin
 * becomes dangling and the editor's DRC reports it as CHECKFLOATPIN. `fix_design` then clears it
 * with a No-Connect. Only used by tests/demo-nc.ps1; not part of the MCP server.
 *
 *   __CLI__.args = { designator: 'R6', pinNumber: '2' }
 *   returns: { designator, pinNumber, primitiveId, pinId, removed, floatingBefore, floatingAfter }
 */
const args = (typeof __CLI__ !== 'undefined' && __CLI__ && __CLI__.args) || {};
const designator = String(args.designator || 'R6');
const pinNumber = String(args.pinNumber || '2');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const asArr = (r) => (Array.isArray(r) ? r : r && Array.isArray(r.value) ? r.value : r && r.value && Array.isArray(r.value.items) ? r.value.items : r && Array.isArray(r.items) ? r.items : []);

function floatingPins(drc) {
  const out = [];
  for (const item of asArr(drc)) {
    if (!item || item.rule !== 'CHECKFLOATPIN') continue;
    for (const p of asArr(item.primitives)) {
      if (p && p.designator) out.push(p.designator + '.' + (p.name || p.pinNumber || '?'));
    }
  }
  return out.sort();
}

// Poll until the project tree is populated (see collect.design.js for why "ready" is not enough).
let proj = null;
let board = null;
for (let i = 0; i < 120; i++) {
  proj = await eda.dmt_Project.getCurrentProjectInfo();
  board = proj && Array.isArray(proj.data) ? proj.data.find((it) => it.itemType === 'Board') : null;
  if (board && board.schematic && Array.isArray(board.schematic.page) && board.schematic.page.length) break;
  board = null;
  await sleep(1000);
}
if (!proj || !board) return { error: 'PROJECT_NOT_READY' };
const page = board.schematic.page[0];
const identity = { projectId: proj.uuid, schematicName: board.schematic.name, pageName: page.name };

const readDrc = async () => {
  const tab = await eda.dmt_EditorControl.openDocument(page.uuid);
  await eda.dmt_EditorControl.waitForDocumentReady(tab);
  await eda.dmt_EditorControl.activateDocument(tab);
  await sleep(1200);
  return floatingPins(await eda.sch_Drc.check(true, false, true));
};

const before = await readDrc();

let comp = await eda.sch_SourcePrimitiveComponent.get({ ...identity, designator });
if (comp && comp.value) comp = comp.value;
if (!comp || !comp.primitiveId) return { error: 'COMPONENT_NOT_FOUND', designator, before };
const pin = asArr(comp.pins).find((p) => String(p.pinNumber) === pinNumber);
if (!pin || !pin.pinId) return { error: 'PIN_NOT_FOUND', designator, pinNumber, before };

const res = await eda.sch_SourcePrimitiveWire.removePinWires({ ...identity, primitiveId: comp.primitiveId, pinId: pin.pinId });
try {
  const sd = eda.sch_SourceDocument || eda.SCH_SourceDocument;
  if (sd && typeof sd.waitForPersistReady === 'function') {
    await sd.waitForPersistReady({ projectId: identity.projectId, timeoutMs: 30000 });
  }
} catch { /* the DRC re-read below is the real check */ }
await sleep(1500);

const after = await readDrc();
return {
  designator,
  pinNumber,
  primitiveId: comp.primitiveId,
  pinId: pin.pinId,
  removed: !!(res && res.ok),
  floatingBefore: before,
  floatingAfter: after,
  added: after.filter((p) => !before.includes(p)),
};
