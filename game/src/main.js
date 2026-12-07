// Kampung Kick v2 — boot and the one loop: input is read every frame, the
// world advances in fixed 1/60 s steps (several in a slow frame, none in a
// fast one), and the renderer paints what is there. The game moves between
// four screens: title, play, goal celebration and full time.
//
// ?seed=N fixes the match's random stream. ?shot=start|action|goal|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICKOFF, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE, startMatch, stepWorld, takeAction } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
let paused = false;

function announce(text) {
  status.textContent = text;
}

function onEvent(event) {
  if (event === EVENT_GOAL) {
    audio.goal();
    announce(`Goal! ${world.score.home} - ${world.score.away}`);
  } else if (event === EVENT_FULLTIME) {
    audio.whistle(true);
    announce(`Full time: Kampung FC ${world.score.home}, Pantai FC ${world.score.away}. ${world.message}`);
  } else if (event === EVENT_KICKOFF) {
    audio.whistle(false);
    announce('Kick off! Kampung FC vs Pantai FC.');
  }
}

function runShot(name) {
  stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, 1.234, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot) {
  runShot(shot);
} else {
  const input = createInput(canvas, {
    onConfirm() {
      audio.unlock();
      if (world.screen === SCREEN_TITLE || world.screen === SCREEN_FULLTIME) {
        onEvent(startMatch(world));
      }
    },
    onPause() {
      if (world.screen === SCREEN_PLAY) paused = !paused;
    },
    onMute() {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    },
    onPointer(click) {
      audio.unlock();
      if (world.screen === SCREEN_TITLE || world.screen === SCREEN_FULLTIME) {
        // A click anywhere on the menu screens kicks off too.
        onEvent(startMatch(world));
      }
      void click;
    },
  });

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (!paused) {
      acc += elapsed;
      while (acc >= STEP) {
        const read = input.read();
        const event = stepWorld(world, read, STEP);
        if (event) onEvent(event);
        const action = takeAction();
        if (action === 'pass') audio.pass();
        else if (action === 'shoot') audio.kick();
        acc -= STEP;
      }
    }
    renderer.draw(world, now / 1000, paused);
  }
  announce('Kampung Kick. Press Enter to kick off.');
  requestAnimationFrame(frame);
}
