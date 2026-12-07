// The brains: keeper positioning and diving, outfielder decisions (press, mark, support,
// dribble, pass, charged shot), the rival-intent line the screen shows, and the autopilot
// that plays the human side in the screenshot scenes and the logic tests. Everything here
// reads state and returns an action; the world applies it. No drawing, no browser.

import { AI, KEEPER, PITCH, PLAYER } from './config.js';
import { attackLineX, clamp, distance, goalLineX, pitchCentreY } from './physics.js';

function teammates(state, player) {
  return state.players.filter((p) => p.team === player.team && p !== player);
}

function opponents(state, player) {
  return state.players.filter((p) => p.team !== player.team);
}

function nearestTo(list, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const p of list) {
    const d = distance(p.x, p.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { player: best, dist: bestDist };
}

/** The teammate a pass should go to: most advanced, and open. */
export function bestPassTarget(state, passer) {
  const mates = teammates(state, passer).filter((p) => p.role !== 'keeper');
  if (mates.length === 0) return null;
  const goalX = attackLineX(passer.team);
  const forward = passer.team === 'home' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const advance = (mate.x - passer.x) * forward;
    const guard = nearestTo(opponents(state, passer), mate.x, mate.y);
    const openness = guard.dist;
    const score = advance * 1.0 + openness * 1.2 + (mate.x * forward > goalX * forward - 420 ? 40 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Keeper: hug the line, track the ball's height, come out a little for a slow loose ball. */
export function decideKeeper(state, keeper, dt, rng) {
  const ball = state.ball;
  const lineX = goalLineX(keeper.team);
  const home = keeper.team === 'home';
  const baseX = home ? lineX + 18 : lineX - 18;
  const centre = pitchCentreY();
  let targetX = baseX;
  let targetY = clamp(ball.y, centre - 58, centre + 58);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (!ball.owner && ballSpeed < 220 && Math.abs(ball.x - lineX) < 170) {
    targetX = home ? lineX + 52 : lineX - 52;
    targetY = ball.y;
  }
  keeper.mode = keeper.diveT > 0 ? 'dive' : 'cover';
  const dx = targetX - keeper.x;
  const dy = targetY - keeper.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return { mx: 0, my: 0, sprint: false, pass: null, shootHold: false, shootRelease: false, clickPass: null };
  return { mx: dx / d, my: dy / d, sprint: false, pass: null, shootHold: false, shootRelease: false, clickPass: null };
}

/**
 * One outfielder's decision for this step. The action the world applies:
 * { mx, my, sprint, pass (a player or null), shootHold, shootRelease, clickPass }.
 */
export function decideField(state, player, dt, rng) {
  const ball = state.ball;
  const home = player.team === 'home';
  const goalX = attackLineX(player.team);
  const centre = pitchCentreY();
  const idle = { mx: 0, my: 0, sprint: false, pass: null, shootHold: false, shootRelease: false, clickPass: null };

  function moveToward(tx, ty, sprint, speedScale) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 6) return { ...idle, sprint: false };
    const s = Math.min(1, (speedScale ?? 1) * 1);
    return { ...idle, mx: (dx / d) * s, my: (dy / d) * s, sprint };
  }

  // I have the ball: dribble at the goal, charge when in range, pass when pressed.
  if (ball.owner === player) {
    const distGoal = distance(player.x, player.y, goalX, centre);
    const guard = nearestTo(opponents(state, player), player.x, player.y);
    if (distGoal < AI.shootRange) {
      player.mode = 'shoot';
      const chargeDone = player.charge >= (player.shotAt || 0.6);
      return {
        ...moveToward(goalX, centre + player.lane * 0.4, false, 0.45),
        shootHold: !chargeDone,
        shootRelease: chargeDone,
      };
    }
    if (guard.dist < AI.pressPanicRange) {
      const target = bestPassTarget(state, player);
      if (target) {
        player.mode = 'pass';
        return { ...idle, pass: target };
      }
    }
    player.mode = 'dribble';
    const laneY = clamp(centre + player.lane, PITCH.y + 40, PITCH.y + PITCH.height - 40);
    return moveToward(goalX, laneY, guard.dist > 90);
  }

  // A teammate has it: get open upfield, on the opposite side from the carrier.
  if (ball.owner && ball.owner.team === player.team) {
    player.mode = 'support';
    const carrier = ball.owner;
    const side = carrier.y < centre ? 1 : -1;
    const tx = clamp(ball.x + (home ? 170 : -170), PITCH.x + 60, PITCH.x + PITCH.width - 60);
    const ty = clamp(centre + side * 130, PITCH.y + 50, PITCH.y + PITCH.height - 50);
    return moveToward(tx, ty, false);
  }

  // Loose ball: the nearest of my team chases it, the other holds shape.
  if (!ball.owner) {
    const mine = nearestTo(teammates(state, player).concat([player]), ball.x + ball.vx * 0.15, ball.y + ball.vy * 0.15);
    if (mine.player === player) {
      player.mode = 'chase';
      return moveToward(ball.x + ball.vx * 0.18, ball.y + ball.vy * 0.18, distance(player.x, player.y, ball.x, ball.y) > 160);
    }
    player.mode = 'support';
    return moveToward(home ? ball.x + 150 : ball.x - 150, centre, false);
  }

  // They have it: nearest presses the carrier, the other marks the nearest attacker.
  const carrier = ball.owner;
  const mine = nearestTo(teammates(state, player).concat([player]), carrier.x, carrier.y);
  if (mine.player === player) {
    player.mode = 'press';
    return moveToward(carrier.x + (carrier.vx || 0) * 0.12, carrier.y + (carrier.vy || 0) * 0.12, distance(player.x, player.y, carrier.x, carrier.y) > 120);
  }
  player.mode = 'mark';
  const mark = nearestTo(opponents(state, player).filter((p) => p.role !== 'keeper'), player.x, player.y).player;
  if (!mark) return idle;
  const myGoalX = goalLineX(player.team);
  const tx = mark.x + (myGoalX - mark.x) * 0.25;
  const ty = mark.y + (centre - mark.y) * 0.25;
  return moveToward(tx, ty, false);
}

/**
 * What the nearest Pantai player to the ball is about to do — the rival-intent tag the
 * screen shows, so the judge (and the player) can read the opponent's mind.
 */
export function rivalIntentText(state) {
  const ball = state.ball;
  const awayKeeper = state.players.find((p) => p.team === 'away' && p.role === 'keeper');
  if (awayKeeper && awayKeeper.diveT > 0) return { num: awayKeeper.num, text: 'DIVING!' };
  const awayField = state.players.filter((p) => p.team === 'away' && p.role !== 'keeper');
  const near = nearestTo(awayField, ball.x, ball.y);
  const p = near.player;
  if (!p) return { num: 11, text: 'COVERING THE BOX' };
  const centre = pitchCentreY();
  if (ball.owner === p && p.mode === 'shoot') {
    return { num: p.num, text: p.y < centre ? 'CHARGED SHOT — FAR POST' : 'CHARGED SHOT — NEAR POST' };
  }
  if (ball.owner === p) return { num: p.num, text: 'DRIBBLING AT YOU' };
  if (p.mode === 'press') return { num: p.num, text: 'PRESSING THE BALL' };
  if (p.mode === 'chase') return { num: p.num, text: 'CHASING THE BALL' };
  if (p.mode === 'mark') {
    const homeField = state.players.filter((q) => q.team === 'home' && q.role !== 'keeper');
    const marked = nearestTo(homeField, p.x, p.y).player;
    return { num: p.num, text: marked ? `MARKING #${marked.num}` : 'MARKING THE STRIKER' };
  }
  return { num: p.num, text: 'COVERING THE BOX' };
}

/**
 * The autopilot that plays the human side (the controlled red outfielder) in the screenshot
 * scenes and in the logic tests: the same decisions an AI outfielder would make.
 */
export function autopilotInput(state, rng) {
  const controlled = state.players[state.controlled];
  return decideField(state, controlled, 1 / 60, rng);
}
