'use strict';
/**
 * index.js — rule registry and runner.
 *
 * A rule is `{ id, title, level, run(ctx) }`; run() returns `{ checked, findings, note?, skipped? }`.
 * One rule throwing never stops the others: the failure is recorded as a finding of level `error`
 * with the rule id, because a rule that cannot run is itself information the user needs.
 */

const cfg = require('./config');
const power = require('./power');
const decoupling = require('./decoupling');
const routing = require('./routing');
const dfm = require('./dfm');
const connectivity = require('./connectivity');

const RULES = [...power, ...decoupling, ...routing, ...dfm, ...connectivity];

const LEVEL_ORDER = { error: 0, warn: 1, info: 2 };

function runAll(design, { only = null } = {}) {
  const ctx = { design, cfg };
  const results = [];
  for (const rule of RULES) {
    if (only && !only.includes(rule.id)) continue;
    const started = Date.now();
    try {
      const r = (rule.run(ctx)) || {};
      results.push({
        id: rule.id,
        title: rule.title,
        level: rule.level,
        status: summarize(r),
        checked: r.checked || 0,
        skipped: r.skipped || null,
        note: r.note || '',
        findings: (r.findings || []).map((f) => ({ ...f, rule: f.rule || rule.id })),
        durationMs: Date.now() - started,
      });
    } catch (e) {
      results.push({
        id: rule.id,
        title: rule.title,
        level: 'error',
        status: 'error',
        checked: 0,
        skipped: null,
        note: `规则执行失败：${e.message}`,
        findings: [{
          rule: rule.id,
          level: 'error',
          title: `规则 ${rule.id} 无法执行`,
          detail: e.message,
          evidence: { stack: String(e.stack || '').split('\n').slice(0, 3) },
          suggestion: '这是工具缺陷，请附 design.json 反馈。',
        }],
        durationMs: Date.now() - started,
      });
    }
  }
  const findings = results.flatMap((r) => r.findings)
    .sort((a, b) => (LEVEL_ORDER[a.level] ?? 9) - (LEVEL_ORDER[b.level] ?? 9));
  const counts = { error: 0, warn: 0, info: 0 };
  for (const f of findings) counts[f.level] = (counts[f.level] || 0) + 1;
  return {
    ranAt: new Date().toISOString(),
    ruleCount: results.length,
    counts,
    results,
    findings,
  };
}

function summarize(r) {
  if (r.skipped) return 'skip';
  if (!r.findings || !r.findings.length) return 'pass';
  return r.findings.some((f) => f.level === 'error') ? 'error' : 'warn';
}

module.exports = { RULES, runAll, cfg };