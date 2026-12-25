#!/usr/bin/env node
'use strict';
/**
 * lpc — layout-copilot CLI.
 *
 *   lpc doctor                       check the EasyEDA CLI, sessions and (optionally) a project
 *   lpc snapshot --project <x.eprj3> [--out dir] [--session id]
 *   lpc serve    --project <x.eprj3> [--session id]      MCP server on stdio
 *   lpc review   --design design.json [--out report.md]  run the 12 rules on a saved snapshot (no EDA)
 *   lpc fix      --project <x.eprj3> [--fix NC] [--apply]  write dangling-pin No-Connect flags (dry run by default)
 *
 * The project path defaults to LP_PROJECT, the session to the live session that has that project.
 */

const fs = require('fs');
const path = require('path');
const eda = require('../src/eda');
const server = require('../src/server');
const report = require('../src/report');
const rules = require('../src/rules');

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) { out[key] = next; i++; } else { out[key] = true; }
    } else out._.push(a);
  }
  return out;
}

function needProject(opts) {
  const p = opts.project || process.env.LP_PROJECT;
  if (!p) throw new Error('缺少 --project（或设置环境变量 LP_PROJECT 指向 .eprj3）');
  return path.resolve(p);
}

function cmdDoctor(opts) {
  const lines = [];
  try {
    const exe = eda.resolveExe();
    lines.push(`CLI：${exe}`);
  } catch (e) {
    lines.push(`CLI：未找到（${e.message.split('\n')[0]}）`);
    console.log(lines.join('\n'));
    process.exitCode = 1;
    return;
  }
  const sessions = eda.listSessions();
  lines.push(`会话：${sessions.length} 个`);
  for (const s of sessions) lines.push(`  - ${s.sessionId}  ${s.status}  ${s.path || ''}`);
  const project = opts.project || process.env.LP_PROJECT;
  if (project) {
    const target = path.resolve(project);
    lines.push(`工程：${target}${fs.existsSync(target) ? '' : '（不存在）'}`);
    const hit = sessions.find((s) => s.path && path.resolve(s.path) === target && s.status === 'alive');
    lines.push(hit ? `  已有活会话：${hit.sessionId}` : '  需要 open（会在 snapshot/serve 时自动打开）');
  }
  console.log(lines.join('\n'));
}

async function cmdSnapshot(opts) {
  const project = needProject(opts);
  const session = opts.session || eda.ensureSession(project).sessionId;
  const design = eda.invokeScript(session, 'collect.design.js', { include: ['schematic', 'pcb', 'drc'] }, 300000);
  const review = rules.runAll(design);
  const merged = { ...design, review };
  const outDir = path.resolve(opts.out || path.join(process.cwd(), 'out'));
  fs.mkdirSync(outDir, { recursive: true });
  const designPath = path.join(outDir, 'design.json');
  const reportPath = path.join(outDir, 'report.md');
  fs.writeFileSync(designPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  fs.writeFileSync(reportPath, report.build(merged, { source: project, review }) + '\n', 'utf8');
  console.log(`已写入：${designPath}`);
  console.log(`已写入：${reportPath}`);
  console.log(`会话 ${session}；规则 ${review.ruleCount} 条 → error ${review.counts.error} / warn ${review.counts.warn} / info ${review.counts.info}`);
}

function cmdReview(opts) {
  const designPath = opts.design || process.env.LPC_DESIGN;
  if (!designPath) throw new Error('缺少 --design（已保存的 design.json）');
  const design = JSON.parse(fs.readFileSync(path.resolve(designPath), 'utf8'));
  const review = rules.runAll(design);
  const merged = { ...design, review };
  const text = report.build(merged, { source: path.resolve(designPath), review });
  if (opts.out) {
    const outPath = path.resolve(opts.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, text + '\n', 'utf8');
    console.log('已写入：' + outPath);
  } else {
    console.log(text);
  }
  const counts = review.counts;
  console.error(`规则 ${review.ruleCount} 条 → error ${counts.error} / warn ${counts.warn} / info ${counts.info}`);
}

function cmdFix(opts) {
  const project = needProject(opts);
  const session = opts.session || eda.ensureSession(project).sessionId;
  const fixes = String(opts.fix || 'NC').split(',').map((s) => s.trim()).filter(Boolean);
  const apply = opts.apply === true || opts.apply === 'true';
  const result = eda.invokeScript(session, 'apply.fix.js', { fixes, apply, maxApply: opts['max-apply'] ? Number(opts['max-apply']) : undefined }, 300000);
  const out = { ...result, request: { fixes, apply, project } };
  console.log(JSON.stringify(out, null, 2));
  if (apply && out.verify && out.verify.confirmed === false) {
    console.error('注意：写入后回读没有看到悬空引脚减少，请人工确认。');
    process.exitCode = 2;
  }
}

function cmdServe(opts) {
  const project = needProject(opts);
  const session = opts.session || eda.ensureSession(project).sessionId;
  server.start({ project, session });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const cmd = opts._[0];
  if (!cmd || cmd === 'help' || cmd === '--help') {
    console.log('用法：lpc <doctor|snapshot|serve|review|fix> [--project <x.eprj3>] [--session <id>] [--design <design.json>] [--out <path>] [--fix NC] [--apply] [--max-apply n]');
    return;
  }
  if (cmd === 'doctor') return cmdDoctor(opts);
  if (cmd === 'snapshot') return cmdSnapshot(opts);
  if (cmd === 'serve') return cmdServe(opts);
  if (cmd === 'review') return cmdReview(opts);
  if (cmd === 'fix') return cmdFix(opts);
  throw new Error(`未知命令：${cmd}`);
}

main().catch((e) => {
  console.error(`错误：${e.message}`);
  process.exitCode = 1;
});