'use strict';
/**
 * server.js — MCP server over stdio (JSON-RPC 2.0, Content-Length framing).
 *
 * Implements the subset an MCP host needs for tools: initialize, tools/list, tools/call, ping.
 * No SDK, no dependencies — the whole transport is ~100 lines, which keeps the audit surface small
 * and lets the project run from a bare checkout.
 */

const readline = require('readline');
const { TOOLS } = require('./tools');

const SERVER_INFO = { name: 'layout-copilot', version: require('../package.json').version };
const PROTOCOL_VERSION = '2024-11-05';

function log(...a) {
  process.stderr.write('[layout-copilot] ' + a.join(' ') + '\n');
}

function write(msg) {
  // MCP stdio transport is newline-delimited JSON (one message per line). Do NOT use LSP-style
  // Content-Length framing here: hosts such as Claude Code and Cursor only speak newlines.
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function reply(id, result) {
  write({ jsonrpc: '2.0', id, result });
}

function fail(id, code, message, data) {
  write({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message, ...(data ? { data } : {}) } });
}

/** Tool result envelope: MCP wants content blocks; we also keep the structured payload. */
function toolResult(payload, isError = false) {
  return {
    content: [{ type: 'text', text: payload.text || JSON.stringify(payload.design || payload) }],
    structuredContent: payload.design ? payload.design : undefined,
    isError,
  };
}

async function handle(msg, ctx) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return reply(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER_INFO,
    });
  }
  if (method === 'notifications/initialized' || method === 'initialized') return;
  if (method === 'ping') return reply(id, {});
  if (method === 'tools/list') {
    return reply(id, {
      tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })),
    });
  }
  if (method === 'tools/call') {
    const name = params && params.name;
    const args = (params && params.arguments) || {};
    const tool = TOOLS.find((t) => t.name === name);
    if (!tool) return fail(id, -32602, `unknown tool: ${name}`);
    const t0 = Date.now();
    try {
      const out = await tool.handler(ctx, args);
      log(`${name} ok in ${Date.now() - t0} ms`);
      return reply(id, toolResult(out));
    } catch (e) {
      log(`${name} failed in ${Date.now() - t0} ms: ${e.message}`);
      return reply(id, toolResult({ text: `工具执行失败：${e.message}` }, true));
    }
  }
  if (method === 'shutdown') { reply(id, {}); setTimeout(() => process.exit(0), 50); return; }
  return fail(id, -32601, `method not found: ${method}`);
}

function start({ project, session, host = 'stdio' }) {
  const ctx = { project, session };
  if (host !== 'stdio') throw new Error('only stdio transport is implemented');

  let buffer = Buffer.alloc(0);
  process.stdin.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      // Content-Length framed message?
      const headerEnd = buffer.indexOf('\r\n\r\n');
      if (headerEnd >= 0) {
        const header = buffer.slice(0, headerEnd).toString('utf8');
        const m = /Content-Length:\s*(\d+)/i.exec(header);
        if (m) {
          const len = Number(m[1]);
          const start = headerEnd + 4;
          if (buffer.length >= start + len) {
            const body = buffer.slice(start, start + len).toString('utf8');
            buffer = buffer.slice(start + len);
            safeHandle(body, ctx);
            continue;
          }
          return; // wait for more bytes
        }
      }
      // newline-delimited JSON fallback (handy when testing with `echo`)
      const nl = buffer.indexOf('\n');
      if (nl < 0) return;
      const line = buffer.slice(0, nl).toString('utf8').trim();
      buffer = buffer.slice(nl + 1);
      if (line) safeHandle(line, ctx);
      else continue;
    }
  });

  process.stdin.on('end', () => process.exit(0));
  log(`ready (tools: ${TOOLS.map((t) => t.name).join(', ')})`);
}

function safeHandle(body, ctx) {
  let msg;
  try {
    msg = JSON.parse(body);
  } catch {
    return fail(null, -32700, 'parse error');
  }
  if (Array.isArray(msg)) { msg.forEach((m) => safeHandle(JSON.stringify(m), ctx)); return; }
  handle(msg, ctx).catch((e) => fail(msg && msg.id, -32603, e.message));
}

module.exports = { start, SERVER_INFO };

// CLI entry: `node src/server.js` serves MCP over stdio. The project/session for live reads come
// from the environment so an MCP host can configure them without extra args.
if (require.main === module) {
  start({
    project: process.env.LPC_PROJECT || '',
    session: process.env.LPC_SESSION || '',
  });
}