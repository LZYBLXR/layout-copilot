/*
 * collect.design.js — runs INSIDE the EasyEDA editor (via `lceda-pro invoke --code-file`).
 *
 * Contract:
 *   __CLI__.args = {
 *     include: ['schematic'|'pcb'|'drc']  // optional subset, default all
 *     settleMs: number                    // wait after document activation (default 2000)
 *   }
 *   returns: design snapshot object (see docs/design-json.md)
 *
 * Why this file is so defensive:
 *   - Editor read APIs return either {ok,value} envelopes or bare arrays depending on the class
 *     (e.g. sch_SourcePrimitiveComponent.get returns {ok,value}, pcb_PrimitiveComponent.getAll
 *     returns a bare array). `asArr` normalizes both.
 *   - Opening a document is not enough: PCB read APIs return empty results until the document is
 *     the active one, hence activateDocument() + a settle delay.
 */

const args = (typeof __CLI__ !== 'undefined' && __CLI__ && __CLI__.args) || {};
const want = Array.isArray(args.include) && args.include.length ? args.include : ['schematic', 'pcb', 'drc'];
const settleMs = Number.isFinite(args.settleMs) ? args.settleMs : 2000;
const has = (k) => want.includes(k);

const asArr = (r) => {
  if (Array.isArray(r)) return r;
  if (r && Array.isArray(r.value)) return r.value;
  if (r && r.value && Array.isArray(r.value.items)) return r.value.items;
  if (r && Array.isArray(r.items)) return r.items;
  return [];
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Protel2 netlist parsing ---------- */

function parseProtel2(text) {
  const raw = String(text || '').split(/\r?\n/);
  const components = [];
  const nets = [];
  let i = 0;
  while (i < raw.length) {
    const line = raw[i].trim();
    if (line === '[') {
      i++;
      const block = [];
      while (i < raw.length && raw[i].trim() !== ']') { block.push(raw[i]); i++; }
      i++;
      const pairs = {};
      for (let k = 0; k + 1 < block.length; k += 2) {
        const key = String(block[k] || '').trim();
        if (!key) continue;
        pairs[key] = String(block[k + 1] || '').trim();
      }
      if (pairs.DESIGNATOR) components.push(pairs);
      continue;
    }
    if (line === '(') {
      i++;
      let name = null;
      const pins = [];
      while (i < raw.length && raw[i].trim() !== ')') {
        const t = raw[i].trim();
        i++;
        if (!t) continue;
        if (name === null) { name = t; continue; }
        pins.push(t.replace(/,$/, ''));
      }
      i++;
      if (name) nets.push({ name, pins });
      continue;
    }
    i++;
  }
  return { components, nets };
}

/* ---------- document helpers ---------- */

async function openDoc(uuid) {
  const tab = await eda.dmt_EditorControl.openDocument(uuid);
  await eda.dmt_EditorControl.waitForDocumentReady(tab);
  await eda.dmt_EditorControl.activateDocument(tab);
  await sleep(settleMs);
  return tab;
}

function polygonBBox(polygon) {
  const pts = polygon && Array.isArray(polygon.polygon) ? polygon.polygon : [];
  const xs = [];
  const ys = [];
  let expectNum = true;
  for (const tok of pts) {
    if (typeof tok === 'string') { expectNum = true; continue; }
    if (typeof tok === 'number') {
      if (expectNum) { xs.push(tok); expectNum = false; } else { ys.push(tok); expectNum = true; }
    }
  }
  if (!xs.length) return null;
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

const round = (n, d = 2) => (Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : null);

/* ---------- main ---------- */

const out = {
  schemaVersion: 1,
  collectedAt: new Date().toISOString(),
  warnings: [],
};

await eda.dmt_Project.waitForReady(undefined, 60000);
const proj = await eda.dmt_Project.getCurrentProjectInfo();
const board = (proj.data || []).find((x) => x.itemType === 'Board');
if (!board) throw new Error('NO_BOARD: project has no Board item');

out.project = {
  uuid: proj.uuid,
  name: proj.name,
  friendlyName: proj.friendlyName,
  description: proj.description,
  folderUuid: proj.teamUuid,
  boardName: board.name,
  schematicName: board.schematic.name,
  pcbName: board.pcb.name,
};
out.board = { name: board.name };

if (has('schematic') || has('drc')) {
  const page = board.schematic.page[0];
  if (board.schematic.page.length > 1) out.warnings.push('SCHEMATIC_HAS_' + board.schematic.page.length + '_PAGES');
  await openDoc(page.uuid);
  const text = String((await eda.sch_Netlist.getNetlist('Protel2')) || '');
  const parsed = parseProtel2(text);
  out.schematic = {
    name: board.schematic.name,
    pageName: page.name,
    pageUuid: page.uuid,
    pageCount: board.schematic.page.length,
    components: parsed.components.map((c) => ({
      designator: c.DESIGNATOR,
      partType: c.PARTTYPE || '',
      value: c.Value || '',
      footprint: c.FOOTPRINT || '',
      description: c.DESCRIPTION || '',
      supplierPart: c['Supplier Part'] || '',
      manufacturer: c.Manufacturer || '',
      addIntoBom: (c['Add into BOM'] || '').toLowerCase() === 'yes',
    })),
    nets: parsed.nets.map((n) => ({ name: n.name, pinCount: n.pins.length, pins: n.pins })),
    netCount: parsed.nets.length,
    pinCount: parsed.nets.reduce((a, n) => a + n.pins.length, 0),
  };
}

if (has('pcb')) {
  await openDoc(board.pcb.uuid);

  const comps = asArr(await eda.pcb_PrimitiveComponent.getAll());
  const lines = asArr(await eda.pcb_PrimitiveLine.getAll());
  const vias = asArr(await eda.pcb_PrimitiveVia.getAll());
  const polys = asArr(await eda.pcb_PrimitivePolyline.getAll());

  // board outline: the polyline on the outline layer (11) or the one with no net
  let outline = null;
  for (const p of polys) {
    const bb = polygonBBox(p.polygon);
    if (!bb) continue;
    if (p.layer === 11 || p.net === null || outline === null) {
      outline = bb;
      if (p.layer === 11) break;
    }
  }

  const byNet = new Map();
  for (const l of lines) {
    const key = l.net || '(no-net)';
    const e = byNet.get(key) || { name: key, segments: 0, vias: 0, minWidth: null, maxWidth: null, layers: {} };
    e.segments += 1;
    const w = Number.isFinite(l.lineWidth) ? l.lineWidth : null;
    if (w !== null) {
      e.minWidth = e.minWidth === null ? w : Math.min(e.minWidth, w);
      e.maxWidth = e.maxWidth === null ? w : Math.max(e.maxWidth, w);
    }
    e.layers[l.layer] = (e.layers[l.layer] || 0) + 1;
    byNet.set(key, e);
  }
  for (const v of vias) {
    const key = v.net || '(no-net)';
    const e = byNet.get(key) || { name: key, segments: 0, vias: 0, minWidth: null, maxWidth: null, layers: {} };
    e.vias += 1;
    byNet.set(key, e);
  }

  const widths = new Map();
  for (const l of lines) {
    const w = Number.isFinite(l.lineWidth) ? l.lineWidth : null;
    if (w !== null) widths.set(w, (widths.get(w) || 0) + 1);
  }

  const rat = await eda.pcb_Document.getRatlines();
  const ratlines = rat && Number.isFinite(rat.total) ? rat.total : asArr(rat).length;

  out.pcb = {
    name: board.pcb.name,
    board: outline ? {
      width: round(outline.maxX - outline.minX, 1),
      height: round(outline.maxY - outline.minY, 1),
      minX: round(outline.minX, 1),
      minY: round(outline.minY, 1),
      maxX: round(outline.maxX, 1),
      maxY: round(outline.maxY, 1),
      units: 'mil',
    } : null,
    components: comps.map((c) => ({
      designator: c.designator,
      footprint: (c.footprint && c.footprint.name) || '',
      x: round(c.x, 1),
      y: round(c.y, 1),
      rotation: round(((Number(c.rotation) % 360) + 360) % 360, 1),
      padCount: (c.pads || []).length,
      addIntoBom: c.addIntoBom !== false,
      supplierPart: c.supplierId || '',
      value: (c.otherProperty && c.otherProperty.Value) || '',
    })),
    componentCount: comps.length,
    tracks: {
      count: lines.length,
      byLayer: lines.reduce((a, l) => { a[l.layer] = (a[l.layer] || 0) + 1; return a; }, {}),
      widthsMil: Array.from(widths.entries()).sort((a, b) => a[0] - b[0]).map(([mil, n]) => ({ mil, count: n })),
    },
    vias: {
      count: vias.length,
      diameters: Array.from(new Set(vias.map((v) => round(v.diameter, 1)))).sort((a, b) => a - b),
      holes: Array.from(new Set(vias.map((v) => round(v.holeDiameter, 1)))).sort((a, b) => a - b),
    },
    ratlines,
    nets: Array.from(byNet.values()).map((e) => ({
      name: e.name,
      segments: e.segments,
      vias: e.vias,
      minWidth: e.minWidth,
      maxWidth: e.maxWidth,
      layers: e.layers,
    })),
  };
}

if (has('drc')) {
  // Schematic DRC only runs while the schematic is the active document — otherwise the editor
  // answers "SCH_DrcUtil: doctype(3) not support check sch drc".
  let schDrc = { total: 0, byRule: {}, items: [] };
  try {
    await openDoc(board.schematic.page[0].uuid);
    const v = await eda.sch_Drc.check(true, false, true);
    const arr = asArr(v);
    const byRule = {};
    for (const it of arr) {
      const rule = (it && (it.rule || it.ruleName)) || 'unknown';
      byRule[rule] = (byRule[rule] || 0) + 1;
    }
    schDrc = { total: arr.length, byRule, items: arr.slice(0, 50) };
  } catch (e) {
    schDrc = { total: null, byRule: {}, items: [], error: String(e && e.message || e) };
  }

  // PCB DRC → {state, totalCount, violations}
  let pcbDrc = { state: 'unknown', totalCount: null, violations: [] };
  try {
    if (board.pcb && board.pcb.uuid) await openDoc(board.pcb.uuid);
    const d = await eda.pcb_Drc.checkDetailed();
    pcbDrc = {
      state: d && d.state,
      totalCount: d && d.totalCount,
      violations: ((d && d.violations) || []).map((x) => ({
        rule: x.ruleName,
        errorType: x.errorType,
        explanation: x.explanation,
        position: x.position,
        obj1: x.obj1,
        obj2: x.obj2,
      })),
    };
  } catch (e) {
    pcbDrc = { state: 'error', totalCount: null, violations: [], error: String(e && e.message || e) };
  }

  out.drc = { schematic: schDrc, pcb: pcbDrc };
}

return out;