// Runs a public https tunnel to the java api on this machine and writes the address
// into public/config.js, so the deployed site knows where to get its data from.
//
//   node scripts/tunnel.mjs           start the tunnel and update config.js
//   node scripts/tunnel.mjs --push    the same, then commit, push and redeploy the site on render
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
const SERVICE = process.env.RENDER_SERVICE || 'srv-dcgg6hc9v7es739em13g';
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

function writeConfig(root) {
  const url = root.replace(/\/+$/, '') + '/api';
  fs.writeFileSync(
    CONFIG,
    '// Where the site gets its data from.\n' +
      '// Empty means the same site it was served from (/api), which is how it runs on this machine.\n' +
      '// When the api is reached through a tunnel, tunnel.bat writes the public https url in here.\n' +
      `window.__API_BASE__ = '${url}';\n`,
  );
  console.log(`\napi address written into public/config.js:\n  ${url}`);
}

const RENDER_FALLBACK = path.join(
  process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links',
  process.platform === 'win32' ? 'render.exe' : 'render',
);

function spawnCode(cmd, args) {
  return new Promise((done) => {
    const r = spawn(cmd, args, { cwd: ROOT, stdio: 'inherit' });
    r.on('exit', (code) => done(code === null ? 1 : code));
    r.on('error', () => done(-1));
  });
}

async function run(cmd, args) {
  const code = await spawnCode(cmd, args);
  // the render cli is often installed but not on this shell's path yet
  if (code === -1 && cmd === 'render' && fs.existsSync(RENDER_FALLBACK)) return spawnCode(RENDER_FALLBACK, args);
  return code;
}

function sha() {
  return spawn('git', ['rev-parse', 'origin/main'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] });
}

// auto-deploy is off because the repo is not wired to render's github app, so push and deploy by hand
async function pushAndDeploy() {
  if ((await run('git', ['add', 'public/config.js'])) !== 0) return;
  const dirty = spawn('git', ['diff', '--cached', '--quiet'], { cwd: ROOT });
  if ((await new Promise((done) => dirty.on('exit', done))) === 0) {
    console.log('config.js already up to date, nothing to push');
    return;
  }
  if ((await run('git', ['commit', '-m', 'chore: point the site at the current tunnel'])) !== 0) return;
  if ((await run('git', ['push'])) !== 0) return;
  const out = sha();
  let commit = '';
  out.stdout.on('data', (d) => (commit += d));
  out.on('exit', async () => {
    console.log('redeploying the site...');
    const code = await run('render', ['deploys', 'create', SERVICE, '--commit', commit.trim(), '--confirm', '--wait']);
    if (code === 0) console.log('https://lets-get-political.onrender.com is up to date');
    else console.log('could not redeploy by itself - run: render deploys create ' + SERVICE + ' --commit <sha> --confirm');
  });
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
  if (process.argv.includes('--push')) await pushAndDeploy();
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
