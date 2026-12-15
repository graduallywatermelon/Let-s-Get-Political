// Runs a public https tunnel to the java api on this machine and writes the address
// into public/config.js, so the deployed site knows where to get its data from.
//
//   node scripts/tunnel.mjs           start the tunnel and update config.js
//   node scripts/tunnel.mjs --push    the same, then commit and push config.js so the site redeploys
//
// ctrl-c stops the tunnel. The api has to be running first (run.bat).

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TMP = path.join(ROOT, '.tmp');
const EXE = path.join(TMP, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
const CONFIG = path.join(ROOT, 'public', 'config.js');
const PORT = process.env.API_PORT || '8080';
const LOCAL = `http://127.0.0.1:${PORT}`;
const DOWNLOAD =
  'https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/cloudflared-windows-amd64.exe';
const FOUND = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

async function apiIsUp() {
  try {
    const r = await fetch(`${LOCAL}/api/health`, { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

async function needBinary() {
  if (fs.existsSync(EXE)) return;
  console.log('downloading cloudflared once...');
  fs.mkdirSync(TMP, { recursive: true });
  const res = await fetch(DOWNLOAD, { redirect: 'follow' });
  if (!res.ok) throw new Error(`could not download cloudflared: ${res.status}`);
  fs.writeFileSync(EXE, Buffer.from(await res.arrayBuffer()));
}

function writeConfig(url) {
  fs.writeFileSync(
    CONFIG,
    '// Where the site gets its data from.\n' +
      '// Empty means the same site it was served from (/api), which is how it runs on this machine.\n' +
      '// When the api is reached through a tunnel, tunnel.bat writes the public https url in here.\n' +
      `window.__API_BASE__ = '${url}';\n`,
  );
  console.log(`\napi address written into public/config.js:\n  ${url}`);
}

function push() {
  const run = (args) => {
    const r = spawn('git', args, { cwd: ROOT, stdio: 'inherit' });
    return new Promise((done) => r.on('exit', (code) => done(code)));
  };
  return (async () => {
    if ((await run(['add', 'public/config.js'])) !== 0) return;
    const dirty = spawn('git', ['diff', '--cached', '--quiet'], { cwd: ROOT });
    dirty.on('exit', async (code) => {
      if (code === 0) return console.log('config.js already up to date, nothing to push');
      await run(['commit', '-m', 'chore: point the site at the current tunnel']);
      await run(['push']);
      console.log('pushed, the site will redeploy in a few seconds');
    });
  })();
}

const up = await apiIsUp();
if (!up) {
  console.log(`the api is not answering on ${LOCAL}. start it first (run.bat), then try again.`);
  process.exit(1);
}
await needBinary();

console.log('opening the tunnel...');
const tunnel = spawn(EXE, ['tunnel', '--url', LOCAL, '--no-autoupdate'], { stdio: ['ignore', 'ignore', 'pipe'] });
let done = false;
tunnel.stderr.on('data', async (chunk) => {
  const hit = chunk.toString().match(FOUND);
  if (!hit || done) return;
  done = true;
  writeConfig(hit[0]);
  if (process.argv.includes('--push')) await push();
  console.log('\nkeep this window open while the site needs the api. ctrl-c to stop.');
});
tunnel.on('exit', (code) => {
  if (!done) console.log(`cloudflared stopped (code ${code}) before giving a url`);
  process.exit(0);
});
process.on('SIGINT', () => {
  tunnel.kill();
  process.exit(0);
});
