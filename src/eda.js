'use strict';
/**
 * eda.js — the only place that talks to the EasyEDA CLI.
 *
 * Design notes
 *  - No dependencies: child_process + fs only, so the MCP server runs from a checkout with `node bin/lpc.js`.
 *  - The CLI is the *only* integration surface (per the contest rule). We never touch the editor's
 *    internal IPC or the .eprj3 file format.
 *  - Every invoke returns an envelope {ok, value, logs, durationMs}; ok:true only means the snippet ran.
 *    Business failures are thrown inside the snippet, so a thrown EXECUTION_ERROR here is a real failure.
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_WIN = process.platform === 'win32';

/** Candidate install locations, in probe order. */
function candidateExes() {
  const list = [];
  if (process.env.LCEDA_EXE) list.push(process.env.LCEDA_EXE);
  if (IS_WIN) {
    list.push(
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'lceda-pro', 'lceda-pro.exe'),
      path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'lceda-pro', 'lceda-pro.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Programs', 'lceda-pro', 'lceda-pro.exe'),
    );
  } else if (process.platform === 'darwin') {
    list.push('/Applications/lceda-pro.app/Contents/MacOS/lceda-pro');
  } else {
    list.push('/opt/lceda-pro/lceda-pro', '/usr/bin/lceda-pro');
  }
  return list.filter(Boolean);
}

function resolveExe() {
  for (const p of candidateExes()) {
    if (fs.existsSync(p)) return p;
  }
  // fall back to PATH lookup
  const which = IS_WIN ? 'where' : 'which';
  try {
    const out = execFileSync(which, ['lceda-pro'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const first = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)[0];
    if (first && fs.existsSync(first)) return first;
  } catch { /* not on PATH */ }
  throw new Error(
    'LCEDA_NOT_FOUND: cannot find lceda-pro. Set LCEDA_EXE to the executable, e.g.\n' +
    '  LCEDA_EXE="C:\\Program Files\\lceda-pro\\lceda-pro.exe"',
  );
}

/** Run the CLI and parse its JSON envelope. */
function runCli(argv, { timeoutMs = 120000, exe } = {}) {
  const bin = exe || resolveExe();
  let stdout;
  try {
    stdout = execFileSync(bin, argv, {
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    // CLI exits non-zero on business errors but still prints a JSON envelope on stdout
    if (e.stdout) stdout = String(e.stdout);
    else throw new Error(`CLI_FAILED: ${e.message}`);
  }
  const text = String(stdout || '').trim();
  const start = text.indexOf('{');
  if (start < 0) throw new Error(`CLI_NO_JSON: ${text.slice(0, 400)}`);
  let parsed;
  try {
    parsed = JSON.parse(text.slice(start));
  } catch {
    throw new Error(`CLI_BAD_JSON: ${text.slice(0, 400)}`);
  }
  return parsed;
}

function listSessions() {
  const r = runCli(['session', 'list', '--json'], { timeoutMs: 30000 });
  return (r && r.ok && Array.isArray(r.value)) ? r.value : [];
}

/**
 * Ensure there is a live editor session with `projectPath` loaded.
 * Reuses any live session whose path matches; otherwise opens the project headless.
 */
function ensureSession(projectPath, { headless = true } = {}) {
  const target = path.resolve(projectPath);
  if (!fs.existsSync(target)) throw new Error(`PROJECT_NOT_FOUND: ${target}`);

  const sessions = listSessions();
  const match = sessions.find((s) => s.status === 'alive' && s.path && path.resolve(s.path) === target);
  if (match) return { sessionId: match.sessionId, reused: true, title: match.title };

  const r = runCli(['open', '--path', target, '--headless', String(!!headless), '--json'], { timeoutMs: 180000 });
  if (!r.ok) throw new Error(`OPEN_FAILED: ${r.error && r.error.message}`);
  return { sessionId: r.value.sessionId, reused: false, title: r.value.path };
}

/** Write a temp .js file for --code-file. The editor runs it with `eda` in scope. */
function writeTempScript(source) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lpc-'));
  const file = path.join(dir, 'snippet.js');
  fs.writeFileSync(file, source, 'utf8');
  return file;
}

/**
 * Invoke a snippet inside the editor.
 * @param {string} sessionId
 * @param {string} source  JS function body; top-level await and `return` allowed; reads __CLI__.args
 * @param {object} [args]
 * @param {number} [timeoutMs]
 */
function invoke(sessionId, source, args, timeoutMs = 180000) {
  const file = writeTempScript(source);
  const argv = ['invoke', '--session', sessionId, '--ext-uuid', 'eda', '--code-file', file, '--timeout', String(timeoutMs)];
  if (args !== undefined) argv.push('--args', JSON.stringify(args));
  const r = runCli(argv, { timeoutMs: timeoutMs + 30000 });
  try { fs.rmSync(path.dirname(file), { recursive: true, force: true }); } catch { /* ignore */ }
  if (!r.ok) {
    const code = (r.error && r.error.code) || 'INVOKE_FAILED';
    const msg = (r.error && r.error.message) || JSON.stringify(r);
    const err = new Error(`${code}: ${msg}`);
    err.code = code;
    err.detail = r.error;
    throw err;
  }
  return r.value;
}

/** Run a packaged collector script (mcp/scripts/*.js) with args. */
function invokeScript(sessionId, scriptName, args, timeoutMs) {
  const file = path.join(__dirname, '..', 'mcp', 'scripts', scriptName);
  const source = fs.readFileSync(file, 'utf8');
  return invoke(sessionId, source, args, timeoutMs);
}

module.exports = { resolveExe, runCli, listSessions, ensureSession, invoke, invokeScript };