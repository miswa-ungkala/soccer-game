// Kampung Kick balance probe: AI-vs-AI over 5 seeds. Both teams should attack and score,
// with no blowouts. Run with: node dev/probe-soccer.mjs
import { createRandom } from '../game/src/random.js';
import { createWorld } from '../game/src/world.js';
import { autopilotInput } from '../game/src/ai.js';
import { STEP } from '../game/src/config.js';

let homeGoals = 0;
let awayGoals = 0;
let worstMargin = 0;
let failures = 0;
for (let seed = 1; seed <= 5; seed += 1) {
  const world = createWorld(createRandom(seed));
  const rng = createRandom(seed);
  world.startMatch();
  for (let i = 0; i < Math.ceil(240 / STEP); i += 1) {
    world.step(STEP, autopilotInput(world.state, rng));
    if (world.state.phase === 'over') break;
  }
  const s = world.state;
  const margin = Math.abs(s.score.home - s.score.away);
  worstMargin = Math.max(worstMargin, margin);
  homeGoals += s.score.home;
  awayGoals += s.score.away;
  const possTotal = s.possession.home + s.possession.away;
  const homePoss = possTotal > 0 ? Math.round((s.possession.home / possTotal) * 100) : 50;
  console.log(`seed ${seed}: ${s.score.home}–${s.score.away}  shots ${s.stats.home.shots}–${s.stats.away.shots}  `
    + `possession ${homePoss}%–${100 - homePoss}%  passes ${s.stats.home.passes}–${s.stats.away.passes}  `
    + `tackles ${s.stats.home.tackles}–${s.stats.away.tackles}  saves ${s.stats.home.saves}–${s.stats.away.saves}`);
}
console.log(`\nTotals over 5 seeds: Kampung ${homeGoals} – Pantai ${awayGoals}, worst margin ${worstMargin}`);
if (homeGoals === 0 || awayGoals === 0) {
  console.log('FAIL: one side never scored');
  failures += 1;
}
if (worstMargin > 4) {
  console.log('FAIL: a blowout (margin over 4)');
  failures += 1;
}
console.log(failures === 0 ? 'Balance probe passed: both sides attack and score, no blowouts.' : 'Balance probe FAILED.');
process.exit(failures === 0 ? 0 : 1);
