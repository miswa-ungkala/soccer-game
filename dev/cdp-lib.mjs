// Shared Chrome DevTools Protocol helpers for the Kampung Kick dev drivers: launch the
// workspace Chromium headless, connect to its page target over WebSocket (built into
// Node 22), send CDP commands and evaluate JavaScript in the page. No dependencies.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

export const CHROME = '/opt/meta-chromium/chrome';

/** The WebGL-allowed-domains policy file this Chromium build requires. */
export function webglPolicy() {
  const content = 'hatch-webgl-allowed-domains-v1\nexample.com\n';
  const path = '/tmp/hatch-webgl-policy.txt';
  writeFileSync(path, content);
  const sha = createHash('sha256').update(content).digest('hex');
  return { path, sha };
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForJson(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
    } catch {
      // Not up yet.
    }
    await sleep(200);
  }
  throw new Error(`timeout waiting for ${url}`);
}

export function launchChrome(port, profileDir) {
  const policy = webglPolicy();
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    '--window-size=1280,720',
    '--allow-file-access-from-files',
    `--hatch-webgl-allowed-domains-file=${policy.path}`,
    `--hatch-webgl-allowed-domains-sha256=${policy.sha}`,
    'about:blank',
  ];
  return spawn(CHROME, args, { stdio: 'ignore' });
}

/** Connect to the page target's DevTools WebSocket. Returns { ws, send, onEvent }. */
export async function connectPage(port) {
  const targets = await waitForJson(`http://127.0.0.1:${port}/json/list`);
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('no page target from Chrome');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let nextId = 1;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners) fn(msg);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId;
    nextId += 1;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  return { ws, send, onEvent: (fn) => listeners.push(fn) };
}

export async function evalJs(send, expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (result.exceptionDetails) {
    throw new Error(`evaluate failed: ${JSON.stringify(result.exceptionDetails).slice(0, 400)}`);
  }
  return result.result.value;
}

export async function waitForCondition(send, expression, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      if (await evalJs(send, expression)) return true;
    } catch {
      // Page not ready yet.
    }
    await sleep(250);
  }
  throw new Error(`timeout waiting for ${label}`);
}

/** Force the headless viewport to exactly 1280x720 (window-size alone leaves it short). */
export async function setViewport(send) {
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
}

/** Press and release a key by its code (e.g. 'Enter', 'KeyD'), holding it for holdMs. */
export async function pressKey(send, code, key, vk, holdMs = 60) {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk });
  if (holdMs > 0) await sleep(holdMs);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk });
}

export async function clickAt(send, x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
