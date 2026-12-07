// Take one Kampung Kick screenshot through Chrome headless + CDP.
// Usage: node dev/cdp-shot.mjs "?shot=action&seed=1" screenshots/1-action.jpg
// The game is loaded from file:// (Chrome blocks localhost navigation from CDP here);
// the entry itself is still served over HTTP by serve.ts for real players.
import { statSync, writeFileSync } from 'node:fs';
import { connectPage, evalJs, launchChrome, setViewport, sleep, waitForCondition } from './cdp-lib.mjs';

const query = process.argv[2];
const outPath = process.argv[3];
if (!query || !outPath) {
  console.error('usage: node dev/cdp-shot.mjs "?shot=action&seed=1" screenshots/1-action.jpg');
  process.exit(2);
}

const GAME_URL = `file:///home/hatch/workspace/makefun/soccer-game-3/game/index.html${query}`;
const chrome = launchChrome(9333, '/tmp/chrome-shot-profile');
const errors = [];
let code = 0;
try {
  const { send, onEvent } = await connectPage(9333);
  onEvent((msg) => {
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 500));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(`console.error: ${JSON.stringify(msg.params.args).slice(0, 300)}`);
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await setViewport(send);
  await send('Page.navigate', { url: GAME_URL });
  await waitForCondition(send, 'window.__shotReady === true', 45000, '__shotReady');
  await sleep(300);
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
  writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
  const size = statSync(outPath).size;
  console.log(`wrote ${outPath} (${size} bytes, ${size <= 262144 ? 'under' : 'OVER'} the 256 KiB cap)`);
  if (errors.length > 0) {
    console.log('JS ERRORS during shot:');
    for (const e of errors) console.log(`  ${e}`);
    code = 1;
  } else {
    console.log('no JS errors');
  }
} catch (err) {
  console.error(`shot failed: ${err.message}`);
  code = 1;
} finally {
  chrome.kill('SIGKILL');
}
process.exit(code);
