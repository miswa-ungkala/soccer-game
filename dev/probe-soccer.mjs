// Probe: AI-vs-AI balance. The "human" player is driven by decideAI too,
// so this measures whether both teams can attack and score on their own.
globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} } };
const { createRandom } = await import('/home/hatch/workspace/makefun/soccer-game-2/game/src/random.js');
const W = await import('/home/hatch/workspace/makefun/soccer-game-2/game/src/world.js');
const { decideAI } = await import('/home/hatch/workspace/makefun/soccer-game-2/game/src/ai.js');
const STEP = 1 / 60;

function runAI(seed) {
  const world = W.createWorld(createRandom(seed));
  W.startMatch(world);
  let steps = 0;
  let shots = { home: 0, away: 0 };
  let prevOwner = null;
  while (world.screen !== W.SCREEN_FULLTIME && steps < 60 * 200) {
    const human = world.controlled;
    const d = decideAI(human, world, world.random);
    const input = { moveX: d.vx / 178, moveY: d.vy / 178, sprint: false, pass: false, shoot: false, shootRelease: false, click: null };
    if (d.action === 'pass' && world.ball.owner === human) input.pass = true;
    if (d.action === 'shoot' && world.ball.owner === human) {
      input.shoot = true; input.shootRelease = true; // instant shot, no charge hold
    }
    // Count a shot when the ball leaves an owner's feet fast toward a goal.
    const ev = W.stepWorld(world, input, STEP);
    if (world.ball.owner === null && prevOwner !== null) {
      const s = Math.hypot(world.ball.vx, world.ball.vy);
      if (s > 400) shots[prevOwner.team.key]++;
    }
    prevOwner = world.ball.owner;
    steps++;
  }
  return { score: { ...world.score }, steps, shots };
}

for (const seed of [1, 2, 3, 4, 5]) {
  const m = runAI(seed);
  console.log(`seed ${seed}: ${m.score.home}-${m.score.away}  shots home ${m.shots.home} away ${m.shots.away}  steps ${m.steps}`);
}
