'use strict';
/**
 * count-findings.js — count review findings of one rule in a saved design.json.
 *
 *   node tests/count-findings.js <design.json> [ruleId=R10]
 *
 * Exists because Windows PowerShell 5.1's ConvertFrom-Json fails on the ~180 KB snapshot and
 * passing JavaScript through `node -e` mangles quotes. Prints a bare number.
 */
const fs = require('fs');

const [, , file, rule = 'R10'] = process.argv;
if (!file) {
  console.error('usage: node tests/count-findings.js <design.json> [ruleId]');
  process.exit(2);
}
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
const n = ((d.review && d.review.findings) || []).filter((f) => f.rule === rule).length;
process.stdout.write(String(n));
