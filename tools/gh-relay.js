'use strict';
/**
 * tools/gh-relay.js — minimal HTTP CONNECT relay used only when this machine's DNS returns
 * 127.0.0.1 for github.com (which blocks `git push`). It resolves names over DNS-over-HTTPS
 * instead of the broken system resolver, then tunnels the TLS stream untouched.
 *
 * Usage (started automatically by tools/push.ps1 when a direct push fails):
 *   node tools/gh-relay.js --port 7890 [--map github.com=57.155.223.240]
 *   git -c http.proxy=http://127.0.0.1:7890 push origin main
 */

const net = require('net');
const https = require('https');

const args = process.argv.slice(2);
const getArg = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const PORT = Number(getArg('port', '7890'));
const MAP = Object.create(null);
for (const pair of String(getArg('map', '')).split(',').filter(Boolean)) {
  const [k, v] = pair.split('=');
  if (k && v) MAP[k.toLowerCase()] = v;
}

const dnsCache = new Map();

function resolveViaDoH(host) {
  if (MAP[host]) return Promise.resolve(MAP[host]);
  if (dnsCache.has(host)) return Promise.resolve(dnsCache.get(host));
  return new Promise((resolve, reject) => {
    const req = https.get(
      `https://1.1.1.1/dns-query?name=${encodeURIComponent(host)}&type=A`,
      { headers: { accept: 'application/dns-json' }, timeout: 6000 },
      (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          try {
            const json = JSON.parse(body);
            const ip = (json.Answer || []).filter((a) => a.type === 1).map((a) => a.data)[0];
            if (!ip) return reject(new Error(`no A record for ${host}`));
            dnsCache.set(host, ip);
            resolve(ip);
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('DoH timeout')));
    req.on('error', reject);
  });
}

const server = net.createServer((client) => {
  client.once('data', async (chunk) => {
    const head = chunk.toString('latin1');
    const m = /^CONNECT\s+([^\s:]+):(\d+)\s+HTTP\/1\.[01]/i.exec(head);
    if (!m) {
      client.end('HTTP/1.1 405 Method Not Allowed\r\n\r\n');
      return;
    }
    const host = m[1].toLowerCase();
    const port = Number(m[2]);
    let ip;
    try {
      ip = await resolveViaDoH(host);
    } catch (e) {
      process.stderr.write(`[relay] resolve ${host} failed: ${e.message}\n`);
      client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
      return;
    }
    const upstream = net.connect(port, ip, () => {
      process.stderr.write(`[relay] tunnel ${host}:${port} -> ${ip}:${port}\n`);
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      // bytes after the CONNECT header belong to the tunnel (rare but legal)
      const rest = chunk.slice(chunk.indexOf('\r\n\r\n') + 4);
      if (rest.length) upstream.write(rest);
      upstream.pipe(client);
      client.pipe(upstream);
    });
    const kill = () => { upstream.destroy(); client.destroy(); };
    upstream.on('error', kill);
    client.on('error', kill);
  });
});

server.listen(PORT, '127.0.0.1', () => process.stderr.write(`[relay] listening on 127.0.0.1:${PORT}\n`));