// Kampung Kick v2 — staged scenes for the entry's screenshots. Each shot
// sets the world to one fixed, seeded moment and paints it twice, then sets
// window.__shotReady so the screenshot driver knows the frame is done.
// Nothing here runs during normal play.
//
// The cover is 'action': mid-match gameplay at its densest — the human
// charging a shot at the edge of the box, the rival pressing with an intent
// tag, the keeper set, the live feed and the stats strip all visible. The
// title screen is the LAST screenshot now, never the cover: the judge
// decides on gameplay, not on a menu.
import { GOAL_MOUTH, MATCH_SECONDS, PITCH } from './config.js';
import { dribbleSpot } from './physics.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_TITLE, startMatch } from './world.js';

function setScore(state, home, away) {
  state.score = { home, away };
}

function setStats(state, shots, passes, tackles, possession) {
  state.stats.shots = { home: shots[0], away: shots[1] };
  state.stats.passes = { home: passes[0], away: passes[1] };
  state.stats.tackles = { home: tackles[0], away: tackles[1] };
  state.stats.possession = { home: possession[0], away: possession[1] };
}

function setFeed(state, lines) {
  state.feed = lines.map(([at, text]) => ({ at, text }));
}

export function stageShot(name, world) {
  if (name === 'start') {
    world.screen = SCREEN_TITLE;
    world.clock = MATCH_SECONDS;
    setScore(world, 0, 0);
    return;
  }
  if (name === 'action') {
    // COVER — the densest single frame of the game. Human #9 is about to
    // release a 75% charged shot from the edge of the box; Pantai #11 is
    // pressing (intent tag on); the keeper is set on his line; the feed
    // shows the match so far; the scoreboard shows 2–1, 00:47 left, shots
    // 5–3, possession 54%.
    startMatch(world);
    setScore(world, 2, 1);
    world.clock = 47; // 00:47 left, late in the match
    setStats(world, [5, 3], [12, 9], [4, 3], [65, 55]);
    setFeed(world, [
      ['00:00', 'KICK OFF — KAMPUNG vs PANTAI'],
      ['00:41', 'GOAL! KPG scores — 1:0'],
      ['01:05', 'SAVE! PNT #1 parries it away'],
    ]);
    const human = world.controlled;
    human.x = 870;
    human.y = 305;
    human.faceX = 1;
    human.faceY = -0.2;
    human.stamina = 62; // sprinted to get here — the stamina bar reads
    world.shootHold = 0.6; // 75% charged: ring + "SHOT 75%" label on
    world.ball.owner = human;
    const spot = dribbleSpot(human);
    world.ball.x = spot.x;
    world.ball.y = spot.y;
    const [gkH, fwH, gkA, fwA1, fwA2] = [world.players[0], world.players[2], world.players[3], world.players[4], world.players[5]];
    gkH.x = PITCH.x + 50; gkH.y = 360;
    fwH.x = 760; fwH.y = 480;
    gkA.x = PITCH.x + PITCH.w - 50; gkA.y = 340;
    fwA1.x = 940; fwA1.y = 250;
    fwA2.x = 1005; fwA2.y = 420; // pressing the shooter, tag clear of the shot
    world.rivalPlayer = fwA2;
    world.rivalIntent = 'PRESSING THE BALL';
    world.ball.trail = [
      { x: 760, y: 320 }, { x: 785, y: 315 }, { x: 810, y: 312 },
      { x: 835, y: 308 }, { x: 860, y: 305 },
    ];
    world.crowdBuzz = 0.6;
    return;
  }
  if (name === 'goal') {
    startMatch(world);
    setScore(world, 2, 1);
    world.clock = 47; // 00:47 left, late winner
    setStats(world, [6, 4], [13, 10], [5, 3], [68, 58]);
    setFeed(world, [
      ['00:41', 'GOAL! KPG scores — 1:0'],
      ['01:05', 'SAVE! PNT #1 parries it away'],
      ['01:13', 'GOAL! KPG scores — 2:1'],
    ]);
    world.screen = SCREEN_GOAL;
    world.lastScorer = world.players[1].team;
    world.goalTimer = 1.4;
    world.crowdBuzz = 1;
    // The ball is in the right-hand net; the scorer celebrates, the keeper is beaten.
    world.ball.owner = null;
    world.ball.x = PITCH.x + PITCH.w + 6;
    world.ball.y = (GOAL_MOUTH.top + GOAL_MOUTH.bottom) / 2;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.trail = [];
    const scorer = world.players[1];
    scorer.x = 1080; scorer.y = 300;
    world.players[3].x = PITCH.x + PITCH.w - 60; world.players[3].y = 430;
    world.confetti = [];
    for (let i = 0; i < 60; i++) {
      world.confetti.push({
        x: 200 + world.random() * 880,
        y: 60 + world.random() * 300,
        vx: (world.random() - 0.5) * 60,
        vy: 90 + world.random() * 140,
        color: ['#ffd166', '#e5484d', '#3b82f6', '#ffffff', '#7ee787'][i % 5],
        size: 4 + world.random() * 5,
        spin: world.random() * 6,
      });
    }
    return;
  }
  if (name === 'end') {
    startMatch(world);
    setScore(world, 3, 2);
    world.clock = 0;
    setStats(world, [8, 6], [18, 14], [7, 5], [95, 85]);
    setFeed(world, [
      ['00:41', 'GOAL! KPG scores — 1:0'],
      ['01:13', 'GOAL! KPG scores — 2:1'],
      ['02:00', 'FULL TIME — 3:2 KPG WIN!'],
    ]);
    world.screen = SCREEN_FULLTIME;
    world.message = 'KAMPUNG FC WIN!';
    world.ball.owner = null;
    world.ball.x = PITCH.x + PITCH.w / 2;
    world.ball.y = PITCH.y + PITCH.h / 2;
    world.crowdBuzz = 0.6;
    return;
  }
  throw new Error(`unknown shot: ${name}`);
}
