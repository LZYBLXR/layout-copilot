// probe2: what PCB primitives do we actually have (pads, silkscreen, copper pours, zones)?
var out = { api: {}, comp: null, padCount: null, padSample: null, silkSample: null, pourCount: null, layerNames: null };
var keys = Object.keys(typeof eda !== 'undefined' ? eda : {});
out.api.pad = keys.filter(function (k) { return /Pad/i.test(k); });
out.api.silk = keys.filter(function (k) { return /String|Silk|Text/i.test(k); });
out.api.region = keys.filter(function (k) { return /Region|Pour|Zone|Copper/i.test(k); });
out.api.component = keys.filter(function (k) { return /PrimitiveComponent|Component/i.test(k); });

function asArr(v) { if (Array.isArray(v)) return v; if (v && Array.isArray(v.data)) return v.data; if (v && Array.isArray(v.value)) return v.value; return []; }

// the editor answers about the ACTIVE document — make the PCB active first
var proj = await eda.dmt_Project.getCurrentProjectInfo();
var board = (proj.data || []).filter(function (x) { return x.itemType === 'Board'; })[0];
var tab = await eda.dmt_EditorControl.openDocument(board.pcb.uuid);
await eda.dmt_EditorControl.waitForDocumentReady(tab);
await eda.dmt_EditorControl.activateDocument(tab);
await new Promise(function (r) { setTimeout(r, 1500); });

var comps = asArr(await eda.pcb_PrimitiveComponent.getAll());
out.comp = comps.length ? JSON.parse(JSON.stringify(comps[0])) : null;
out.compCount = comps.length;

try {
  var pads = asArr(await eda.pcb_PrimitivePad.getAll());
  out.padCount = pads.length;
  out.padSample = pads.length ? JSON.parse(JSON.stringify(pads.slice(0, 3))) : null;
} catch (e) { out.padError = String(e.message || e); }

try {
  var silk = asArr(await eda.pcb_PrimitiveString.getAll());
  out.silkCount = silk.length;
  out.silkSample = silk.length ? JSON.parse(JSON.stringify(silk.slice(0, 3))) : null;
} catch (e) { out.silkError = String(e.message || e); }

try {
  var pours = asArr(await eda.pcb_PrimitivePour.getAll());
  out.pourCount = pours.length;
} catch (e) { out.pourError = String(e.message || e); }

return out;