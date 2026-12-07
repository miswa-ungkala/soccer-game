// CDP screenshot driver for Kampung Kick v2: launches headless Chrome,
// waits for window.__shotReady, captures a JPEG screenshot.
// Usage: node dev/cdp-shot.mjs <url> <out.jpg>
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const [url, outPath] = process.argv.slice(2);
if (!url || !outPath) {
  console.error('usage: node dev/cdp-shot.mjs <url> <out.jpg>');
  process.exit(2);
}
const policySha = execSync('sha256sum /tmp/webgl-policy.txt').toString().split(' ')[0];
const PORT = 9223 + Math.floor(Math.random() * 100);
const chrome = spawn('/opt/meta-chromium/chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--allow-file-access-from-files',
  '--hatch-webgl-allowed-domains-file=/tmp/webgl-policy.txt',
  `--hatch-webgl-allowed-domains-sha256=${policySha}`,
  `--remote-debugging-port=${PORT}`,
  '--window-size=1280,720',
  '--hide-scrollbars',
  url,
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets = null;
for (let i = 0; i < 50; i++) {
  await sleep(300);
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    targets = await res.json();
    const page = targets.find((t) => t.type === 'page');
    if (page) break;
  } catch { /* not up yet */ }
}
const page = (targets || []).find((t) => t.type === 'page');
if (!page) {
  console.error('no page target');
  chrome.kill();
  process.exit(1);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let nextId = 1;
const pending = new Map();
const consoleErrors = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push('EXCEPTION: ' + JSON.stringify(msg.params.exceptionDetails).slice(0, 500));
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push('CONSOLE: ' + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  }
};
function send(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(new Error('timeout ' + method));
      }
    }, 20000);
  });
}
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
let ready = false;
for (let i = 0; i < 100; i++) {
  await sleep(200);
  try {
    const r = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
    if (r.result && r.result.value === true) { ready = true; break; }
  } catch { /* keep waiting */ }
}
if (!ready) {
  const state = await send('Runtime.evaluate', { expression: 'document.title + " | body: " + document.body.innerHTML.slice(0,200)', returnByValue: true }).catch(() => null);
  console.error('shot never became ready;', JSON.stringify(state));
  console.error('console errors:', JSON.stringify(consoleErrors));
  ws.close();
  chrome.kill();
  process.exit(1);
}
const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
console.log(`saved ${outPath}`);
if (consoleErrors.length) console.error('console errors:', JSON.stringify(consoleErrors));
ws.close();
chrome.kill();
process.exit(0);
