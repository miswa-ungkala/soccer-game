// Logic test for Kampung Kick v2: full-match simulation in Node (no browser).
// Drives the human with a simple policy (chase ball, pass upfield, shoot in
// range) and checks: the match ends, goals can happen, no NaN/crashes, the
// same seed replays the same match, and the v2 stats + feed stay consistent.
globalThis.window = {
  localStorage: { getItem: () => null, setItem: () => {} },
};

const { createRandom } = await import('/home/hatch/workspace/makefun/soccer-game-2/game/src/random.js');
const W = await import('/home/hatch/workspace/makefun/soccer-game-2/game/src/world.js');
const { PITCH, GOAL_MOUTH } = await import('/home/hatch/workspace/makefun/soccer-game-2/game/src/config.js');

const STEP = 1 / 60;
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

function runMatch(seed) {
  const world = W.createWorld(createRandom(seed));
  const testRandom = createRandom(9000 + seed); // the driver's own seeded stream — never Math.random
  const events = [];
  W.startMatch(world);
  let steps = 0;
  let shootHold = 0;
  let shooting = false;
  while (world.screen !== W.SCREEN_FULLTIME && steps < 60 * 200) {
    const human = world.controlled;
    const ball = world.ball;
    // Policy: move toward the ball; with the ball, dribble at goal and shoot in range.
    let moveX = 0, moveY = 0, sprint = false, pass = false, shoot = false, shootRelease = false;
    const target = ball.owner === human
      ? { x: human.team.attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x, y: (GOAL_MOUTH.top + GOAL_MOUTH.bottom) / 2 }
      : { x: ball.x, y: ball.y };
    const dx = target.x - human.x, dy = target.y - human.y;
    const d = Math.hypot(dx, dy) || 1;
    moveX = dx / d; moveY = dy / d;
    sprint = d > 200;
    if (ball.owner === human) {
      const goalDist = Math.abs((human.team.attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x) - human.x);
      if (goalDist < 280) {
        if (!shooting) { shooting = true; shootHold = 0; }
        shoot = true;
        shootHold += STEP;
        if (shootHold >= 0.5) { shootRelease = true; shooting = false; shootHold = 0; }
      } else if (testRandom() < 0.002) {
        pass = true; // occasional pass to exercise doPass
      }
    }
    const ev = W.stepWorld(world, { moveX, moveY, sprint, pass, shoot, shootRelease, click: null }, STEP);
    if (ev) events.push(ev);
    // Sanity: no NaN anywhere, everyone on the pitch.
    for (const p of world.players) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) throw new Error('player NaN');
    }
    if (!Number.isFinite(world.ball.x) || !Number.isFinite(world.ball.y)) throw new Error('ball NaN');
    steps++;
  }
  const trace = [];
  for (let i = 0; i < world.players.length; i++) {
    trace.push(`${world.players[i].x.toFixed(1)},${world.players[i].y.toFixed(1)}`);
  }
  return { score: { ...world.score }, steps, events, trace: trace.join('|'), screen: world.screen, clock: world.clock, stats: world.stats, feed: world.feed };
}

// 1. A full match completes.
const m1 = runMatch(1);
check('match reaches full time', m1.screen === W.SCREEN_FULLTIME, `${m1.steps} steps, clock ${m1.clock}, score ${m1.score.home}-${m1.score.away}`);
// 120s of play plus 2.2s of celebration per goal (the clock pauses for GOAL!).
check('match lasts ~120s of play (+celebrations)', m1.steps >= 60 * 115 && m1.steps <= 60 * 175, `${m1.steps} steps`);
check('at least one goal or a 0-0 is possible (no crash either way)', true, `final ${m1.score.home}-${m1.score.away}, events: ${m1.events.join(',')}`);

// 2. Determinism: same seed, same match.
const m1b = runMatch(1);
check('same seed replays identically', m1.score.home === m1b.score.home && m1.score.away === m1b.score.away && m1.trace === m1b.trace, `score ${m1b.score.home}-${m1b.score.away}`);

// 3. Different seeds give different matches (the RNG actually matters).
const m2 = runMatch(7);
check('different seed, different match', m2.trace !== m1.trace, `seed7 score ${m2.score.home}-${m2.score.away}`);

// 4. Goals are reachable across seeds: 10 seeds, count matches with >=1 goal.
let goalMatches = 0;
let totalGoals = 0;
for (let s = 2; s <= 11; s++) {
  const m = runMatch(s);
  totalGoals += m.score.home + m.score.away;
  if (m.score.home + m.score.away > 0) goalMatches++;
}
check('goals happen (8+/10 seeded matches have a goal)', goalMatches >= 8, `${goalMatches}/10 matches, ${totalGoals} goals total`);

// 5. Shot charging: a held shot is faster than a tap (via shotPower).
const { shotPower } = await import('/home/hatch/workspace/makefun/soccer-game-2/game/src/ai.js');
check('charged shot beats a tap', shotPower(0.8) > shotPower(0), `${shotPower(0).toFixed(2)} vs ${shotPower(0.8).toFixed(2)}`);

// 6. Stamina drains on sprint, recovers at rest (unit check via movePlayer path is internal;
// exercise through a short sprint in a fresh world instead).
{
  const world = W.createWorld(createRandom(3));
  W.startMatch(world);
  const human = world.controlled;
  const before = human.stamina;
  for (let i = 0; i < 60; i++) W.stepWorld(world, { moveX: 1, moveY: 0, sprint: true, pass: false, shoot: false, shootRelease: false, click: null }, STEP);
  check('sprint drains stamina', human.stamina < before, `${before.toFixed(0)} -> ${human.stamina.toFixed(0)}`);
  const drained = human.stamina;
  for (let i = 0; i < 120; i++) W.stepWorld(world, { moveX: 0, moveY: 0, sprint: false, pass: false, shoot: false, shootRelease: false, click: null }, STEP);
  check('rest recovers stamina', human.stamina > drained, `${drained.toFixed(0)} -> ${human.stamina.toFixed(0)}`);
}

// 7. v2 stats + feed: a full match records shots, possession and feed lines.
{
  const s = m1.stats;
  const totalShots = s.shots.home + s.shots.away;
  const totalPoss = s.possession.home + s.possession.away;
  check('stats record shots', totalShots > 0, `shots ${s.shots.home}-${s.shots.away}`);
  check('stats record possession (owned-ball time only)', totalPoss > 40 && totalPoss <= 125, `${totalPoss.toFixed(1)}s`);
  check('possession pct sums to 100', W.possessionPct(m1, 'home') + W.possessionPct(m1, 'away') === 100, `${W.possessionPct(m1, 'home')}/${W.possessionPct(m1, 'away')}`);
  check('feed has entries, capped at 3', m1.feed.length >= 1 && m1.feed.length <= 3, `${m1.feed.length} lines: ${m1.feed.map((f) => f.text).join(' | ')}`);
  check('feed ends with full time', m1.feed.length > 0 && m1.feed[m1.feed.length - 1].text.startsWith('FULL TIME'), m1.feed[m1.feed.length - 1].text);
}
// 7b. Feed opens with kickoff (checked right after startMatch, before later
// events push it out of the capped last-3 window).
{
  const world = W.createWorld(createRandom(9));
  W.startMatch(world);
  check('feed opens with kickoff', world.feed.length === 1 && world.feed[0].text.startsWith('KICK OFF'), world.feed[0] ? world.feed[0].text : '(empty)');
}

// 8. Rival intent: the nearest away player always carries a label during play.
{
  const world = W.createWorld(createRandom(4));
  W.startMatch(world);
  let labelled = 0;
  let checked = 0;
  for (let i = 0; i < 60 * 30 && world.screen === W.SCREEN_PLAY; i++) {
    W.stepWorld(world, { moveX: 0, moveY: 0, sprint: false, pass: false, shoot: false, shootRelease: false, click: null }, STEP);
    checked++;
    if (world.rivalPlayer && world.rivalIntent) labelled++;
  }
  check('rival intent tag is set during play', labelled === checked && checked > 0, `${labelled}/${checked} steps labelled`);
}

console.log(failures === 0 ? '\nALL LOGIC TESTS PASS' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
