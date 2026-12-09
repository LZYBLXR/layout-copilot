'use strict';
/**
 * tests/mcp_smoke.js — end-to-end check of the MCP transport and the three read tools.
 *
 * Spawns `bin/lpc.js serve` exactly like an MCP host would, sends framed requests on stdin and
 * asserts on the framed responses. Run: node tests/mcp_smoke.js [--project <x.eprj3>]
 */

const { spawn } = require('child_process');
const path = require('path');
const assert = require('assert');

const project = process.argv.includes('--project')
  ? process.argv[process.argv.indexOf('--project') + 1]
  : process.env.LP_PROJECT;
if (!project) {
  console.error('usage: node tests/mcp_smoke.js --project <x.eprj3>');
  process.exit(2);
}

const child = spawn(process.execPath, [path.join(__dirname, '..', 'bin', 'lpc.js'), 'serve', '--project', project], {
  stdio: ['pipe', 'pipe', 'pipe'],
});

let buf = Buffer.alloc(0);
const pending = new Map();
let nextId = 1;

child.stdout.on('data', (chunk) => {
  buf = Buffer.concat([buf, chunk]);
  for (;;) {
    const end = buf.indexOf('\r\n\r\n');
    if (end < 0) return;
    const header = buf.slice(0, end).toString('utf8');
    const len = Number(/Content-Length:\s*(\d+)/i.exec(header)[1]);
    if (buf.length < end + 4 + len) return;
    const body = JSON.parse(buf.slice(end + 4, end + 4 + len).toString('utf8'));
    buf = buf.slice(end + 4 + len);
    const key = body.id;
    if (pending.has(key)) { pending.get(key)(body); pending.delete(key); }
  }
});
child.stderr.on('data', (d) => process.stderr.write('[server] ' + d));

function rpc(method, params) {
  const id = nextId++;
  const body = JSON.stringify({ jsonrpc: '2.0', id, method, params });
  child.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  return new Promise((resolve, reject) => {
    pending.set(id, resolve);
    setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 180000);
  });
}

function callTool(name, args) {
  return rpc('tools/call', { name, arguments: args || {} });
}

(async () => {
  const init = await rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } });
  assert.strictEqual(init.result.serverInfo.name, 'layout-copilot');
  console.log('initialize ok:', init.result.protocolVersion, init.result.serverInfo.version);

  const list = await rpc('tools/list', {});
  const names = list.result.tools.map((t) => t.name);
  assert.deepStrictEqual(names.sort(), ['design_summary', 'get_drc', 'get_netlist']);
  console.log('tools/list ok:', names.join(', '));

  const summary = await callTool('design_summary');
  const sText = summary.result.content[0].text;
  assert(!summary.result.isError, sText);
  assert(/555|Board|板/.test(sText));
  console.log('design_summary ok, chars:', sText.length);

  const net = await callTool('get_netlist', {});
  const nText = net.result.content[0].text;
  assert(!net.result.isError, nText);
  const nets = JSON.parse(nText);
  assert(nets.netCount > 20 && nets.pinCount > 50);
  assert(nets.nets.some((n) => n.name === 'GND'));
  console.log('get_netlist ok, nets:', nets.netCount, 'pins:', nets.pinCount);

  const drc = await callTool('get_drc', {});
  const dText = drc.result.content[0].text;
  assert(!drc.result.isError, dText);
  const drcObj = JSON.parse(dText);
  assert(drcObj.schematic && typeof drcObj.schematic.total === 'number');
  console.log('get_drc ok, sch total:', drcObj.schematic.total, 'pcb:', drcObj.pcb.state);

  console.log('MCP SMOKE PASSED');
  child.stdin.end();
  setTimeout(() => process.exit(0), 300);
})().catch((e) => {
  console.error('MCP SMOKE FAILED:', e.message);
  child.kill();
  process.exit(1);
});