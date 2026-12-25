// dev helper: run `lceda-pro invoke` with exact argv (PowerShell 5.1 mangles embedded JSON quotes).
// usage: node tools/invoke.js <exe> <session> <codeFile> <jsonArgs>
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const [exe, session, codeFile, jsonArgsRaw] = process.argv.slice(2);
// `@file` form: PowerShell 5.1 strips embedded double quotes when passing JSON to a native exe,
// so the caller writes the JSON to a temp file and passes the path here.
const jsonArgs = jsonArgsRaw && jsonArgsRaw.startsWith('@')
  ? fs.readFileSync(jsonArgsRaw.slice(1), 'utf8').trim()
  : jsonArgsRaw;
const argv = ['invoke', '--session', session, '--ext-uuid', 'eda', '--code-file', codeFile, '--timeout', '180000'];
if (jsonArgs) argv.push('--args', jsonArgs);
try {
  const out = execFileSync(exe, argv, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  process.stdout.write(out);
} catch (e) {
  if (e.stdout) process.stdout.write(String(e.stdout));
  if (e.stderr) process.stderr.write(String(e.stderr));
  process.exitCode = 1;
}
