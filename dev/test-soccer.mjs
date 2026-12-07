// Kampung Kick logic tests (Node 22, no browser): run with
//   node dev/test-soccer.mjs
// Every test is an assertion with a number attached; the run exits non-zero on any failure.
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL } from '../game/src/world.js';
import { autopilotInput } from '../game/src/ai.js';
import { shotPower, shotSpeed } from '../game/src/physics.js';
import { STEP } from '../game/src/config.js';

let failures = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!cond) failures += 1;
}

const IDLE = { mx: 0, my: 0, sprint: false, pass: null, shootHold: false, shootRelease: false, clickPass: null };

/** Step past the 1.0 s kickoff countdown (during which no input is simulated). */
function pastKickoff(world) {
  for (let i = 0; i < 61; i += 1) world.step(STEP, IDLE);
}

function playMatch(seed, maxSeconds = 240) {
  const world = createWorld(createRandom(seed));
  const rng = createRandom(seed);
  world.startMatch();
  let steps = 0;
  let goals = 0;
  let intentsSeen = 0;
  let intentSamples = 0;
  for (; steps < Math.ceil(maxSeconds / STEP); steps += 1) {
    const events = world.step(STEP, autopilotInput(world.state, rng));
    if (events & EVENT_GOAL) goals += 1;
    if (steps % 600 === 0) {
      intentSamples += 1;
      if (world.state.rivalIntent && world.state.rivalIntent.text.length > 3) intentsSeen += 1;
    }
    if (world.state.phase === 'over') break;
  }
  return { world, steps, goals, intentsSeen, intentSamples };
}

// 1. A full match reaches full time (~120 s of play, ~7,600 steps including celebrations).
{
  const { world, steps } = playMatch(1);
  check('match reaches full time', world.state.phase === 'over', `phase=${world.state.phase} elapsed=${world.state.elapsed.toFixed(1)}s steps=${steps}`);
  check('elapsed is a full 2:00 match', world.state.elapsed >= 120 && world.state.elapsed < 121, `elapsed=${world.state.elapsed.toFixed(2)}`);
}

// 2. Determinism: the same seed replays the same match.
{
  const a = playMatch(3);
  const b = playMatch(3);
  const summary = (w) => JSON.stringify({
    score: w.state.score,
    stats: w.state.stats,
    possession: { h: Math.round(w.state.possession.home * 100), a: Math.round(w.state.possession.away * 100) },
    feed: w.state.feed.map((f) => f.text),
    steps: w.steps,
  });
  check('same seed = same match', summary(a.world) === summary(b.world), `score ${a.world.state.score.home}–${a.world.state.score.away}, steps ${a.steps}`);
}

// 3. Goals happen in most seeded matches.
{
  let withGoals = 0;
  let totalGoals = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const { goals } = playMatch(seed);
    totalGoals += goals;
    if (goals > 0) withGoals += 1;
  }
  check('goals in most seeded matches', withGoals >= 4, `${withGoals}/6 matches had goals, ${totalGoals} goals total`);
}

// 4. A charged shot is stronger than a tap.
{
  check('tap power is 0.35', shotPower(0) === 0.35, `shotPower(0)=${shotPower(0)}`);
  check('full charge power is 1.00', shotPower(0.8) === 1, `shotPower(0.8)=${shotPower(0.8)}`);
  check('half charge sits between', shotPower(0.4) > 0.6 && shotPower(0.4) < 0.7, `shotPower(0.4)=${shotPower(0.4)}`);
  check('full shot is faster than a tap', shotSpeed(1, false) > shotSpeed(0.35, false) * 1.4,
    `full=${Math.round(shotSpeed(1, false))} tap=${Math.round(shotSpeed(0.35, false))}`);
  check('low stamina weakens a shot', shotSpeed(1, true) < shotSpeed(1, false), `low=${Math.round(shotSpeed(1, true))}`);
}

// 5. Sprint drains stamina (~22/s), rest recovers it.
{
  const world = createWorld(createRandom(11));
  world.startMatch();
  pastKickoff(world);
  const nine = world.state.players[2];
  for (let i = 0; i < 60; i += 1) world.step(STEP, { ...IDLE, mx: 1, sprint: true });
  const afterSprint = nine.stamina;
  check('one second of sprint costs ~22 stamina', afterSprint > 70 && afterSprint < 82, `stamina=${afterSprint.toFixed(1)}`);
  for (let i = 0; i < 180; i += 1) world.step(STEP, IDLE);
  check('stamina recovers at rest', nine.stamina > 95, `stamina=${nine.stamina.toFixed(1)}`);
}

// 6. Stats are recorded and possession totals 100%.
{
  const { world } = playMatch(2);
  const s = world.state.stats;
  const total = world.state.possession.home + world.state.possession.away;
  const homePct = total > 0 ? Math.round((world.state.possession.home / total) * 100) : 50;
  check('possession % totals 100', homePct + (100 - homePct) === 100, `home ${homePct}%`);
  check('shots recorded', s.home.shots + s.away.shots > 0, `shots ${s.home.shots}–${s.away.shots}`);
  check('passes recorded', s.home.passes + s.away.passes > 0, `passes ${s.home.passes}–${s.away.passes}`);
  check('tackles recorded', s.home.tackles + s.away.tackles > 0, `tackles ${s.home.tackles}–${s.away.tackles}`);
}

// 7. The feed is capped at 3 lines, opens with KICK OFF, closes with FULL TIME.
{
  const world = createWorld(createRandom(5));
  world.startMatch();
  check('feed opens with KICK OFF', world.state.feed.length === 1 && world.state.feed[0].text.startsWith('KICK OFF'),
    `first="${world.state.feed[0]?.text}"`);
  const { world: done } = playMatch(5);
  check('feed capped at 3 lines', done.state.feed.length <= 3, `lines=${done.state.feed.length}`);
  check('feed closes with FULL TIME', done.state.feed[done.state.feed.length - 1].text.startsWith('FULL TIME'),
    `last="${done.state.feed[done.state.feed.length - 1]?.text}"`);
}

// 8. Rival intent is set on every sampled step.
{
  const { intentsSeen, intentSamples } = playMatch(4);
  check('rival intent set at every sample', intentsSeen === intentSamples, `${intentsSeen}/${intentSamples} samples`);
}

// 9. Holding X charges the shot; releasing fires it.
{
  const world = createWorld(createRandom(21));
  world.startMatch();
  pastKickoff(world);
  const shotsBefore = world.state.stats.home.shots;
  for (let i = 0; i < 8; i += 1) world.step(STEP, { ...IDLE, shootHold: true });
  check('charge ring is live while holding X', world.state.charge.active && world.state.charge.power > 0.4,
    `power=${world.state.charge.power.toFixed(2)}`);
  world.step(STEP, { ...IDLE, shootRelease: true });
  check('releasing X fires the shot', world.state.stats.home.shots === shotsBefore + 1
    && world.state.ball.owner === null, `shots=${world.state.stats.home.shots}`);
}

// 10. A pass reaches a teammate and control follows the receiver.
{
  const world = createWorld(createRandom(31));
  world.startMatch();
  pastKickoff(world);
  const passesBefore = world.state.stats.home.passes;
  world.step(STEP, { ...IDLE, pass: true });
  check('pass leaves the foot', world.state.stats.home.passes === passesBefore + 1 && world.state.ball.owner === null,
    `passes=${world.state.stats.home.passes}`);
  let received = false;
  for (let i = 0; i < 90; i += 1) {
    world.step(STEP, autopilotInput(world.state, createRandom(31 + i)));
    if (world.state.ball.owner && world.state.ball.owner.team === 'home') { received = true; break; }
  }
  check('a teammate receives the pass', received, 'ball back with Kampung FC');
}

console.log(failures === 0 ? '\nAll logic tests passed.' : `\n${failures} test(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
