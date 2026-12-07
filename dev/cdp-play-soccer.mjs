// CDP interactive smoke test: starts a real match in headless Chrome,
// drives the keyboard, and checks the game runs without exceptions.
import { spawn } from 'node:child_process';
import { execSync } from 'node:child_process';

const policySha = execSync('sha256sum /tmp/webgl-policy.txt').toString().split(' ')[0];
const PORT = 9333;
const url = 'file:///home/hatch/workspace/makefun/soccer-game-2/game/index.html?seed=5';
const chrome = spawn('/opt/meta-chromium/chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--allow-file-access-from-files',
  '--hatch-webgl-allowed-domains-file=/tmp/webgl-policy.txt',
  `--hatch-webgl-allowed-domains-sha256=${policySha}`,
  `--remote-debugging-port=${PORT}`,
  '--window-size=1280,720',
  url,
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets = null;
for (let i = 0; i < 50; i++) {
  await sleep(300);
  try {
    targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    if (targets.find((t) => t.type === 'page')) break;
  } catch { /* not up yet */ }
}
const page = (targets || []).find((t) => t.type === 'page');
if (!page) { console.error('no page target'); chrome.kill(); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 1;
const pending = new Map();
const errors = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
  }
  if (msg.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 400));
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? '').join(' ').slice(0, 200));
};
function send(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('timeout ' + method)); } }, 15000);
  });
}
const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
const key = async (type, k, code, keyCode) => send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
const tap = async (k, code, keyCode) => { await key('keyDown', k, code, keyCode); await sleep(60); await key('keyUp', k, code, keyCode); };
await send('Page.enable');
await send('Runtime.enable');
await sleep(1500);
console.log('title screen status:', JSON.stringify(await evalJs('document.getElementById("status").textContent')));
await tap('Enter', 'Enter', 13); // kick off
await sleep(500);
console.log('after Enter:', JSON.stringify(await evalJs('document.getElementById("status").textContent')));
// Dribble around: hold ArrowRight + ArrowUp, sprint, then shoot.
await key('keyDown', 'ArrowRight', 'ArrowRight', 39);
await key('keyDown', 'ArrowUp', 'ArrowUp', 38);
await key('keyDown', 'Shift', 'ShiftLeft', 16);
await sleep(3000);
await key('keyUp', 'Shift', 'ShiftLeft', 16);
await key('keyUp', 'ArrowRight', 'ArrowRight', 39);
await key('keyUp', 'ArrowUp', 'ArrowUp', 38);
await tap(' ', 'Space', 32); // pass
await sleep(1500);
await tap('x', 'KeyX', 88); // shoot
await sleep(1500);
await tap('p', 'KeyP', 80); // pause
await sleep(400);
console.log('paused overlay visible:', await evalJs(`(() => { const c = document.getElementById('game'); return c ? 'canvas ok' : 'no canvas'; })()`));
await tap('p', 'KeyP', 80); // resume
await tap('m', 'KeyM', 77); // mute toggle
await sleep(6000); // let the match run a bit more
console.log('status after play:', JSON.stringify(await evalJs('document.getElementById("status").textContent')));
const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
const { writeFileSync } = await import('node:fs');
writeFileSync('/tmp/shot-live.jpg', Buffer.from(shot.data, 'base64'));
console.log('live screenshot saved');
console.log(errors.length === 0 ? 'NO JS ERRORS' : 'ERRORS:\n' + errors.join('\n'));
ws.close();
chrome.kill();
process.exit(errors.length === 0 ? 0 : 1);
