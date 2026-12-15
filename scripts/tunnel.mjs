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
// the site builds off this branch; main is kept as the history of the project itself
const BRANCH = process.env.DEPLOY_BRANCH || 'deploy';
const PORT = process.env.API_PORT || '8080';
const LOCAL = `http://127.0.0.1:${PORT}`;
const DOWNLOAD =
  'https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/cloudflared-windows-amd64.exe';
const FOUND = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

async function fetchJson(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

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
  return spawn('git', ['rev-parse', 'origin/' + BRANCH], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] });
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
  if ((await run('git', ['push', 'origin', BRANCH])) !== 0) return;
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

let running = null;
process.on('SIGINT', () => {
  if (running) running.kill();
  process.exit(0);
});

// cloudflare only lends a quick tunnel address for a while and then drops it, and every new
// address means the site has to be repointed, so this just keeps going around by itself
for (let attempt = 1; ; attempt++) {
  const open = await openTunnel();
  if (!open.url) {
    if (attempt < 4) {
      console.log(`cloudflared stopped (code ${open.code}) before giving an address, trying again in 5 seconds...`);
      await sleep(5000);
      continue;
    }
    console.log('cloudflared would not start, giving up for now');
    process.exit(1);
  }
  writeConfig(open.url);
  if (process.argv.includes('--push')) await pushAndDeploy();
  console.log('\nkeep this window open while the site needs the api, ctrl-c to stop.');
  const dropped = await watch(open);
  console.log(dropped ? 'the tunnel stopped carrying traffic' : 'the tunnel ended');
  await sleep(5000);
}

function openTunnel() {
  console.log('opening the tunnel...');
  const proc = spawn(EXE, ['tunnel', '--url', LOCAL, '--no-autoupdate'], { stdio: ['ignore', 'ignore', 'pipe'] });
  running = proc;
  let give;
  const addressIn = new Promise((res) => (give = res));
  let seen = null;
  proc.stderr.on('data', (chunk) => {
    if (seen) return;
    const hit = chunk.toString().match(FOUND);
    if (hit) {
      seen = hit[0];
      give(seen);
    }
  });
  const gone = new Promise((res) => proc.on('exit', (code) => res(code)));
  return Promise.race([
    addressIn.then((url) => ({ url, proc, gone })),
    gone.then((code) => ({ url: null, code, proc, gone })),
  ]);
}

// resolves true if we had to pull the tunnel, false if cloudflared ended by itself
function watch(open) {
  let misses = 0;
  let settle;
  const ended = new Promise((res) => (settle = res));
  const beat = setInterval(async () => {
    if (await fetchJson(open.url + '/api/health')) {
      misses = 0;
      return;
    }
    misses++;
    if (misses < 3) return;
    if (!(await apiIsUp())) {
      misses = 0;
      console.log('the api stopped answering locally, the tunnel is left alone');
      return;
    }
    clearInterval(beat);
    open.proc.kill();
    settle(true);
  }, 45000);
  open.gone.then(() => {
    clearInterval(beat);
    settle(false);
  });
  return ended;
}

function sleep(ms) {
  return new Promise((res) => setTimeout(res, ms));
}
