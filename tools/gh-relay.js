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
const dgram = require('dgram');
const os = require('os');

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

/** Minimal DNS A query over UDP — used because the system resolver on this machine is poisoned. */
function udpQueryA(host, server, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const id = (Math.random() * 0xffff) | 0;
    const labels = host.split('.').filter(Boolean);
    const parts = [Buffer.from([id >> 8, id & 0xff, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0])];
    for (const l of labels) parts.push(Buffer.from([l.length]), Buffer.from(l, 'ascii'));
    parts.push(Buffer.from([0, 0, 1, 0, 1]));
    const packet = Buffer.concat(parts);
    const sock = dgram.createSocket('udp4');
    let done = false;
    const finish = (ip) => {
      if (done) return;
      done = true;
      try { sock.close(); } catch { /* ignore */ }
      resolve(ip);
    };
    sock.on('message', (msg) => {
      try {
        let p = 12 + qNameLen(msg, 12); // skip question section
        const ancount = msg.readUInt16BE(6);
        for (let i = 0; i < ancount; i++) {
          if ((msg[p] & 0xc0) === 0xc0) p += 2;
          else {
            while (p < msg.length && msg[p] !== 0) p += msg[p] + 1;
            p += 1;
          }
          const type = msg.readUInt16BE(p); p += 8;
          const rdlen = msg.readUInt16BE(p); p += 2;
          if (type === 1 && rdlen === 4) return finish([...msg.slice(p, p + 4)].join('.'));
          p += rdlen;
        }
        finish(undefined);
      } catch {
        finish(undefined);
      }
    });
    sock.on('error', () => finish(undefined));
    setTimeout(() => finish(undefined), timeoutMs);
    sock.send(packet, 53, server);
  });
}

function qNameLen(msg, offset) {
  let p = offset;
  for (;;) {
    if (p >= msg.length) return 0;
    const l = msg[p];
    if (l === 0) return p - offset + 1;
    if ((l & 0xc0) === 0xc0) return p - offset + 2;
    p += l + 1;
  }
}

function resolveViaDoH(host) {
  if (MAP[host]) return Promise.resolve(MAP[host]);
  if (dnsCache.has(host)) return Promise.resolve(dnsCache.get(host));
  return new Promise((resolve, reject) => {
    const servers = ['223.5.5.5', '119.29.29.29', '114.114.114.114'];
    (async () => {
      for (const s of servers) {
        const ip = await udpQueryA(host, s);
        if (ip) { dnsCache.set(host, ip); return ip; }
      }
      // last resort: DoH (some networks allow it, some do not)
      return await new Promise((res2, rej2) => {
        const req = https.get(
          `https://1.1.1.1/dns-query?name=${encodeURIComponent(host)}&type=A`,
          { headers: { accept: 'application/dns-json' }, timeout: 6000 },
          (resp) => {
            let body = '';
            resp.on('data', (c) => (body += c));
            resp.on('end', () => {
              try {
                const json = JSON.parse(body);
                const ip = (json.Answer || []).filter((a) => a.type === 1).map((a) => a.data)[0];
                if (!ip) return rej2(new Error(`no A record for ${host}`));
                res2(ip);
              } catch (e) { rej2(e); }
            });
          },
        );
        req.on('timeout', () => req.destroy(new Error('DoH timeout')));
        req.on('error', rej2);
      });
    })().then((ip) => { dnsCache.set(host, ip); resolve(ip); }).catch(reject);
  });
}

function createServer() {
return net.createServer((client) => {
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

}

if (require.main === module) {
  createServer().listen(PORT, '127.0.0.1', () => process.stderr.write(`[relay] listening on 127.0.0.1:${PORT}\n`));
}

module.exports = { resolveViaDoH, createServer, MAP };