// MCP 冒烟测试：真正启动 src/server.js，走 stdio JSON-RPC，验证 initialize / tools/list / tools/call。
// 用 examples 里的 555 板快照，不碰 EDA。
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const SERVER = path.join(ROOT, "src", "server.js");

function startServer() {
  const child = spawn(process.execPath, [SERVER], { cwd: ROOT, stdio: ["pipe", "pipe", "pipe"] });
  let buf = "";
  const waiters = new Map();
  child.stdout.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      const w = waiters.get(msg.id);
      if (w) {
        waiters.delete(msg.id);
        w(msg);
      }
    }
  });
  let id = 0;
  const call = (method, params) =>
    new Promise((resolve, reject) => {
      const myId = ++id;
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 15000);
      waiters.set(myId, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: myId, method, params }) + "\n");
    });
  return { child, call };
}

test("MCP server speaks JSON-RPC: initialize, tools/list, tools/call", async (t) => {
  const { child, call } = startServer();
  t.after(() => child.kill());
  try {
    const init = await call("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    });
    assert.equal(init.result.serverInfo.name, "layout-copilot");

    const list = await call("tools/list", {});
    const names = list.result.tools.map((x) => x.name).sort();
    assert.deepEqual(names, ["design_summary", "fix_design", "get_drc", "get_netlist", "review_design"]);

    const design = path.join(ROOT, "examples", "555-breath-led", "design.json");
    const nl = await call("tools/call", { name: "get_netlist", arguments: { designPath: design, minPins: 3 } });
    const payload = JSON.parse(nl.result.content[0].text);
    assert.ok(Array.isArray(payload.nets) && payload.nets.length > 0);

    const review = await call("tools/call", {
      name: "review_design",
      arguments: { designPath: design },
    });
    const report = JSON.parse(review.result.content[0].text);
    assert.ok(Array.isArray(report.findings) && report.findings.length >= 1);
    assert.equal(report.review.ruleCount, 12);
  } catch (err) {
    if (err && /EPERM|spawn/.test(String(err))) {
      t.skip(`spawn blocked in this sandbox: ${err.message}`);
      return;
    }
    throw err;
  }
});