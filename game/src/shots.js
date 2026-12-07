// The screenshot scenes behind ?shot=action|goal|end|start. Each one plays the real rules
// forward from a fresh world with the autopilot on both sides, so the frame is what a real
// match looks like and the same seed always gives the same frame. The cover (action) is a
// staged representative moment on top of a real simulated match: 2–1 at 00:47, #9 about to
// release a 75% charged shot at the edge of the box, #11 pressing, the keeper set — the
// feed entries for it are staged through the same pushFeed path the live game uses, so the
// panel still reads from real match state. The title screen is staged last, never first.

import { STEP } from './config.js';
import { autopilotInput } from './ai.js';
import { createRandom } from './random.js';
import { EVENT_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STAGED_BEST = { wins: 2, bestMargin: 2, games: 6 };

function playUntil(world, rng, seconds, stopAtGoal) {
  const limit = Math.ceil(seconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    const events = world.step(STEP, autopilotInput(world.state, rng));
    if (stopAtGoal && (events & EVENT_GOAL)) return true;
    if (world.state.phase === 'over') return false;
  }
  return false;
}

function playToFullTime(world, rng) {
  for (let i = 0; i < Math.ceil(220 / STEP); i += 1) {
    world.step(STEP, autopilotInput(world.state, rng));
    if (world.state.phase === 'over') return;
  }
}

/**
 * Set `world` to the named scene (action, goal, end, start; any other name is start) and
 * return the screen to draw over it and the best record to show.
 */
export function stageShot(name, world) {
  const rng = createRandom(1);
  if (name === 'goal') {
    world.startMatch();
    const scored = playUntil(world, rng, 120, true);
    if (!scored) {
      // A full autopilot match with no goal is rare; stage one through the real goal path.
      world.scoreGoal('home', 9);
    }
    return { screen: SCREEN_PLAY, best: STAGED_BEST };
  }
  if (name === 'end') {
    world.startMatch();
    playToFullTime(world, rng);
    return { screen: SCREEN_OVER, best: STAGED_BEST };
  }
  if (name === 'action') {
    world.startMatch();
    playUntil(world, rng, 47, false);
    const s = world.state;
    // The cover moment, composed from the simulated match: 2–1, 00:47, #9 releasing a
    // ~75% charged shot at the edge of the box, #11 pressing, the keeper ready.
    s.elapsed = 47;
    s.score.home = 2;
    s.score.away = 1;
    const nine = s.players[2];
    const eleven = s.players[5];
    const keeper = s.players[3];
    nine.x = 1005;
    nine.y = 345;
    nine.fx = 1;
    nine.fy = 0;
    nine.charge = 0.6;
    nine.stamina = 71;
    eleven.x = 968;
    eleven.y = 392;
    eleven.fx = 1;
    eleven.fy = -0.4;
    eleven.mode = 'press';
    keeper.x = 1190;
    keeper.y = 352;
    keeper.mode = 'cover';
    s.ball.owner = nine;
    s.ball.x = nine.x + 22;
    s.ball.y = nine.y;
    s.ball.vx = 0;
    s.ball.vy = 0;
    s.ball.trail = [];
    for (let k = 13; k >= 1; k -= 1) s.ball.trail.push({ x: nine.x + 22 - k * 8, y: nine.y + k * 1.5 });
    s.charge = { active: true, power: 0.75, player: nine };
    s.rivalIntent = { num: 11, text: 'PRESSING THE BALL' };
    s.excitement = 0.35;
    s.phase = 'play';
    s.phaseT = 0;
    // A feed that matches the staged scoreboard, written through the live feed path.
    s.feed.length = 0;
    s.elapsed = 0;
    world.pushFeed('KICK OFF — Kampung FC vs Pantai FC');
    s.elapsed = 21;
    world.pushFeed('GOAL! Kampung FC #9 scores — 1–0');
    s.elapsed = 33;
    world.pushFeed('GOAL! Pantai FC #11 scores — 1–1');
    s.elapsed = 44;
    world.pushFeed('GOAL! Kampung FC #9 scores — 2–1');
    s.elapsed = 47;
    return { screen: SCREEN_PLAY, best: STAGED_BEST };
  }
  // start: the title screen over a live, idling pitch.
  world.reset();
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, null);
  return { screen: SCREEN_TITLE, best: { wins: 0, bestMargin: 0, games: 0 } };
}
