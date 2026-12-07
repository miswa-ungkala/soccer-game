// Interactive play test through Chrome headless + CDP: load the game, press Enter to kick
// off, drive it with real key/mouse events for ~20 s, and assert the match advances with
// no JavaScript errors. Run with: node dev/cdp-play-soccer.mjs
import { writeFileSync } from 'node:fs';
import { clickAt, connectPage, evalJs, launchChrome, pressKey, setViewport, sleep, waitForCondition } from './cdp-lib.mjs';

const GAME_URL = 'file:///home/hatch/workspace/makefun/soccer-game-3/game/index.html';
const chrome = launchChrome(9334, '/tmp/chrome-play-profile');
const errors = [];
let failures = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!cond) failures += 1;
}

async function sample(send) {
  return evalJs(send, `(() => {
    const k = window.__kampung;
    if (!k) return null;
    const s = k.state;
    return { screen: k.screen, elapsed: Math.round(s.elapsed * 10) / 10, phase: s.phase,
      score: s.score.home + '-' + s.score.away, feed: s.feed.length,
      feedLast: s.feed.length ? s.feed[s.feed.length - 1].text : '',
      shots: s.stats.home.shots + '-' + s.stats.away.shots,
      charge: s.charge.active, stamina: Math.round(s.players[s.controlled].stamina) };
  })()`);
}

try {
  const { send, onEvent } = await connectPage(9334);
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
  await waitForCondition(send, 'window.__kampung !== undefined', 30000, '__kampung');

  let s = await sample(send);
  check('title screen loads', s && s.screen === 'title', `screen=${s?.screen}`);

  // Kick off with Enter.
  await pressKey(send, 'Enter', 'Enter', 13);
  await sleep(1200);
  s = await sample(send);
  check('Enter starts the match', s.screen === 'play' && s.phase === 'play', `screen=${s.screen} phase=${s.phase}`);
  check('clock runs after kickoff', s.elapsed > 0, `elapsed=${s.elapsed}s`);

  // Drive: run right, run up, pass, charge a shot, click-pass to a point.
  await pressKey(send, 'KeyD', 'd', 68, 1200);
  await pressKey(send, 'KeyW', 'w', 87, 800);
  await pressKey(send, 'Space', ' ', 32);
  await pressKey(send, 'KeyX', 'x', 88, 700);
  await clickAt(send, 700, 400);
  await sleep(500);
  s = await sample(send);
  check('feed is live after play', s.feed >= 1, `feed lines=${s.feed}, last="${s.feedLast}"`);

  // Pause and resume with P.
  await pressKey(send, 'KeyP', 'p', 80);
  await sleep(300);
  s = await sample(send);
  check('P pauses', s.screen === 'paused', `screen=${s.screen}`);
  const pausedElapsed = s.elapsed;
  await sleep(800);
  s = await sample(send);
  check('clock frozen while paused', s.elapsed === pausedElapsed, `elapsed=${s.elapsed}`);
  await pressKey(send, 'KeyP', 'p', 80);
  await sleep(300);
  s = await sample(send);
  check('P resumes', s.screen === 'play', `screen=${s.screen}`);

  // Sprint check: hold Shift + D, stamina must drain in the real browser.
  const staminaBefore = (await sample(send)).stamina;
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'ShiftLeft', key: 'Shift', windowsVirtualKeyCode: 16, modifiers: 8 });
  await pressKey(send, 'KeyD', 'd', 68, 1200);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ShiftLeft', key: 'Shift', windowsVirtualKeyCode: 16 });
  s = await sample(send);
  check('sprint drains stamina in the browser', s.stamina < staminaBefore, `stamina ${staminaBefore}% -> ${s.stamina}%`);

  // Let the match run: sprint, shoot, pass in a loop while sampling.
  const keys = [['KeyA', 'a', 65], ['KeyS', 's', 83], ['KeyD', 'd', 68], ['KeyW', 'w', 87]];
  let sawGoal = false;
  for (let round = 0; round < 8; round += 1) {
    const [code, key, vk] = keys[round % keys.length];
    await pressKey(send, code, key, vk, 900);
    if (round % 2 === 0) await pressKey(send, 'Space', ' ', 32);
    if (round % 3 === 1) await pressKey(send, 'KeyX', 'x', 88, 650);
    s = await sample(send);
    if (s.feedLast.startsWith('GOAL!')) sawGoal = true;
    console.log(`  t=${s.elapsed}s score=${s.score} feed="${s.feedLast}" stamina=${s.stamina}%`);
  }
  s = await sample(send);
  check('match keeps advancing', s.elapsed > 10, `elapsed=${s.elapsed}s`);
  check('screen still in play', s.screen === 'play' || s.screen === 'over', `screen=${s.screen}`);
  console.log(`  note: goal seen during play test: ${sawGoal ? 'yes' : 'no (goals are covered by the logic tests)'}`);

  // A final frame for a visual check.
  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
  writeFileSync('/tmp/play-final.jpg', Buffer.from(shot.data, 'base64'));
  console.log('wrote /tmp/play-final.jpg');

  if (errors.length > 0) {
    console.log('JS ERRORS during play test:');
    for (const e of errors) console.log(`  ${e}`);
    failures += 1;
  } else {
    console.log('no JS errors');
  }
} catch (err) {
  console.error(`play test failed: ${err.message}`);
  failures += 1;
} finally {
  chrome.kill('SIGKILL');
}
console.log(failures === 0 ? '\nPlay test passed.' : `\nPlay test FAILED (${failures}).`);
process.exit(failures === 0 ? 0 : 1);
