'use strict';
const assert = require('assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const root = path.resolve(__dirname, '..');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'asinat-v9-'));
const port = 31000 + Math.floor(Math.random() * 20000);
const base = `http://127.0.0.1:${port}`;
let child;
function start() {
  child = spawn(process.execPath, [path.join(root, 'server.js')], {
    cwd: root, env: { ...process.env, PORT: String(port), DATA_DIR: data },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server start timeout')), 6000);
    child.stdout.on('data', chunk => {
      if (String(chunk).includes('ASINAT V10 server')) { clearTimeout(timer); resolve(); }
    });
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`server exited early: ${code}`)); });
  });
}
function stop() {
  return new Promise((resolve, reject) => {
    if (!child || child.exitCode !== null) return resolve();
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('server stop timeout')); }, 7000);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    child.kill('SIGTERM');
  });
}
async function request(route, method='GET', body) {
  const response = await fetch(base + route, {
    method, headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  return { status: response.status, data };
}
(async () => {
  try {
    await start();
    const health = await request('/api/health');
    assert.equal(health.data.version, '10.0.0');
    const created = await request('/api/rooms/create', 'POST', { name: 'Tester A' });
    assert.equal(created.status, 200);
    const joined = await request('/api/rooms/join', 'POST', { code: created.data.code, name: 'Tester B' });
    assert.equal(joined.status, 200);
    assert.notEqual(created.data.team, joined.data.team);
    const before = await request(`/api/rooms/state?code=${created.data.code}&token=${created.data.token}`);
    assert.equal(before.status, 200);
    await stop();
    await start();
    const after = await request(`/api/rooms/state?code=${created.data.code}&token=${created.data.token}`);
    assert.equal(after.status, 200);
    assert.equal(after.data.players.length, 2);
    const health2 = await request('/api/health');
    assert.equal(health2.data.activeRooms, 1);
    console.log('V10 smoke test: PASS (create, join, team balance, persistence, restart, health)');
  } catch (e) {
    console.error('V10 smoke test: FAIL', e);
    process.exitCode = 1;
  } finally {
    try { await stop(); } catch {}
    fs.rmSync(data, { recursive: true, force: true });
  }
})();
