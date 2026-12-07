// The match rules and state, with no drawing and no browser in it: the players, the ball,
// kickoff, goals, tackles, keeper saves, stamina, the clock, possession, stats and the live
// feed. step() advances one fixed step and returns what happened as bit flags, so the caller
// can react (sound, announcements) without the world knowing about screens. Every random
// choice comes from the seeded generator, so the same seed replays the same match.

import { AI, BALL, GOAL, KEEPER, MATCH_SECONDS, PITCH, PLAYER } from './config.js';
import { bestPassTarget, decideField, decideKeeper, rivalIntentText } from './ai.js';
import {
  attackLineX, clamp, distance, goalLineX, pitchCentreY, shotPower, shotSpeed, stepBall,
} from './physics.js';

export const PHASE_TITLE = 'title';
export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OVER = 'over';

export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_TACKLE = 4;
export const EVENT_FULLTIME = 8;

export function teamName(team) {
  return team === 'home' ? 'Kampung FC' : 'Pantai FC';
}

function formation(kicking) {
  const c = pitchCentreY();
  const homeKick = kicking === 'home';
  return [
    { x: PITCH.x + 40, y: c },
    { x: 470, y: c - 90 },
    { x: homeKick ? 606 : 560, y: c + 6 },
    { x: PITCH.x + PITCH.width - 40, y: c },
    { x: 800, y: c - 80 },
    { x: homeKick ? 690 : 674, y: c + 70 },
  ];
}

export function createWorld(random) {
  const players = [
    { team: 'home', num: 1, role: 'keeper', x: 0, y: 0, vx: 0, vy: 0, fx: 1, fy: 0, stamina: 100, charge: 0, shotAt: 0, lane: 0, tackleCd: 0, stumble: 0, diveT: 0, diveTX: 0, diveTY: 0, mode: 'cover' },
    { team: 'home', num: 7, role: 'field', x: 0, y: 0, vx: 0, vy: 0, fx: 1, fy: 0, stamina: 100, charge: 0, shotAt: 0, lane: 0, tackleCd: 0, stumble: 0, diveT: 0, diveTX: 0, diveTY: 0, mode: 'support' },
    { team: 'home', num: 9, role: 'field', x: 0, y: 0, vx: 0, vy: 0, fx: 1, fy: 0, stamina: 100, charge: 0, shotAt: 0, lane: 0, tackleCd: 0, stumble: 0, diveT: 0, diveTX: 0, diveTY: 0, mode: 'dribble' },
    { team: 'away', num: 1, role: 'keeper', x: 0, y: 0, vx: 0, vy: 0, fx: -1, fy: 0, stamina: 100, charge: 0, shotAt: 0, lane: 0, tackleCd: 0, stumble: 0, diveT: 0, diveTX: 0, diveTY: 0, mode: 'cover' },
    { team: 'away', num: 8, role: 'field', x: 0, y: 0, vx: 0, vy: 0, fx: -1, fy: 0, stamina: 100, charge: 0, shotAt: 0, lane: 0, tackleCd: 0, stumble: 0, diveT: 0, diveTX: 0, diveTY: 0, mode: 'support' },
    { team: 'away', num: 11, role: 'field', x: 0, y: 0, vx: 0, vy: 0, fx: -1, fy: 0, stamina: 100, charge: 0, shotAt: 0, lane: 0, tackleCd: 0, stumble: 0, diveT: 0, diveTX: 0, diveTY: 0, mode: 'dribble' },
  ];
  const ball = {
    x: PITCH.x + PITCH.width / 2, y: pitchCentreY(), vx: 0, vy: 0,
    owner: null, receiver: null, lastTouch: null, trail: [],
    // The player who just passed or shot cannot instantly reclaim their own ball.
    noPickup: null, noPickupT: 0,
    // True while the ball is a live shot: only then can the keeper make a save.
    shot: false,
  };
  const state = {
    players, ball,
    score: { home: 0, away: 0 },
    elapsed: 0, animTime: 0,
    phase: PHASE_TITLE, phaseT: 0,
    possession: { home: 0, away: 0 },
    stats: {
      home: { shots: 0, passes: 0, tackles: 0, saves: 0 },
      away: { shots: 0, passes: 0, tackles: 0, saves: 0 },
    },
    feed: [],
    rivalIntent: { num: 11, text: 'PRESSING THE BALL' },
    charge: { active: false, power: 0, player: null },
    confetti: [],
    excitement: 0,
    goalBanner: null,
    controlled: 2,
  };

  function placeFormation(kicking) {
    const spots = formation(kicking);
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      p.x = spots[i].x;
      p.y = spots[i].y;
      p.vx = 0;
      p.vy = 0;
      p.fx = p.team === 'home' ? 1 : -1;
      p.fy = 0;
      p.stamina = 100;
      p.charge = 0;
      p.tackleCd = 0;
      p.stumble = 0;
      p.diveT = 0;
    }
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = pitchCentreY();
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = null;
    ball.receiver = null;
    ball.noPickup = null;
    ball.noPickupT = 0;
    ball.shot = false;
    ball.trail.length = 0;
  }

  function reset() {
    placeFormation('home');
    state.score.home = 0;
    state.score.away = 0;
    state.elapsed = 0;
    state.animTime = 0;
    state.phase = PHASE_TITLE;
    state.phaseT = 0;
    state.possession.home = 0;
    state.possession.away = 0;
    state.stats.home.shots = 0;
    state.stats.home.passes = 0;
    state.stats.home.tackles = 0;
    state.stats.home.saves = 0;
    state.stats.away.shots = 0;
    state.stats.away.passes = 0;
    state.stats.away.tackles = 0;
    state.stats.away.saves = 0;
    state.feed.length = 0;
    state.confetti.length = 0;
    state.excitement = 0;
    state.goalBanner = null;
    state.charge.active = false;
    state.charge.power = 0;
    state.charge.player = null;
    state.rivalIntent = { num: 11, text: 'PRESSING THE BALL' };
    state.controlled = 2;
  }

  function pushFeed(text) {
    state.feed.push({ t: state.elapsed, text });
    while (state.feed.length > 3) state.feed.shift();
  }

  function setPhase(phase) {
    state.phase = phase;
    state.phaseT = 0;
  }

  function startMatch() {
    reset();
    placeFormation('home');
    ball.owner = players[2];
    players[2].lane = 0;
    ball.lastTouch = { team: 'home', num: 9 };
    setPhase(PHASE_KICKOFF);
    pushFeed('KICK OFF — Kampung FC vs Pantai FC');
  }

  function resetKickoff(kicking) {
    placeFormation(kicking);
    const striker = kicking === 'home' ? players[2] : players[5];
    ball.owner = striker;
    striker.lane = 0;
    ball.lastTouch = { team: kicking, num: striker.num };
    state.charge.active = false;
    state.goalBanner = null;
    setPhase(PHASE_KICKOFF);
    pushFeed(`KICK OFF — ${teamName(kicking)} restart`);
  }

  function spawnConfetti(team) {
    const lineX = team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
    const dir = team === 'home' ? -1 : 1;
    const colours = ['#f2c94c', '#e23b3b', '#2f7fe0', '#f4f6f2', '#ff8a3d'];
    for (let i = 0; i < 70; i += 1) {
      state.confetti.push({
        x: lineX + (random() - 0.5) * 30,
        y: pitchCentreY() + (random() - 0.5) * 120,
        vx: dir * (120 + random() * 200),
        vy: -(100 + random() * 240),
        colour: colours[Math.floor(random() * colours.length)],
        life: 1.6 + random() * 0.8,
      });
    }
  }

  function scoreGoal(team, scorerNum) {
    state.score[team] += 1;
    pushFeed(`GOAL! ${teamName(team)} #${scorerNum} scores — ${state.score.home}–${state.score.away}`);
    state.goalBanner = { team, scorerNum };
    state.excitement = 1;
    spawnConfetti(team);
    ball.owner = null;
    ball.receiver = null;
    setPhase(PHASE_GOAL);
  }

  function fullTime() {
    const h = state.score.home;
    const a = state.score.away;
    const result = h > a ? `Kampung FC win ${h}–${a}` : a > h ? `Pantai FC win ${a}–${h}` : `level at ${h}–${a}`;
    pushFeed(`FULL TIME — ${result}`);
    setPhase(PHASE_OVER);
  }

  function doPass(player, target) {
    const isPoint = target !== null && typeof target.num !== 'number';
    const tx = isPoint ? target.x : target.x + target.vx * AI.passLead;
    const ty = isPoint ? target.y : target.y + target.vy * AI.passLead;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / d) * BALL.passSpeed;
    ball.vy = (dy / d) * BALL.passSpeed;
    ball.owner = null;
    ball.receiver = isPoint ? null : target;
    ball.noPickup = player;
    ball.noPickupT = 0.35;
    ball.shot = false;
    ball.lastTouch = { team: player.team, num: player.num };
    state.stats[player.team].passes += 1;
    player.charge = 0;
    state.charge.active = false;
    if (!isPoint && target.team === 'home' && target.role !== 'keeper') {
      state.controlled = players.indexOf(target);
    }
  }

  function doShoot(player) {
    const power = shotPower(player.charge);
    const low = player.stamina < PLAYER.lowStamina;
    const speed = shotSpeed(power, low);
    const goalX = attackLineX(player.team);
    const centre = pitchCentreY();
    const aimY = centre + (random() * 2 - 1) * (30 + (1 - power) * 80);
    const dx = goalX - ball.x;
    const dy = aimY - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.owner = null;
    ball.receiver = null;
    ball.noPickup = player;
    ball.noPickupT = 0.35;
    ball.shot = true;
    ball.lastTouch = { team: player.team, num: player.num };
    state.stats[player.team].shots += 1;
    player.charge = 0;
    player.shotAt = 0;
    state.charge.active = false;
    // A real shot makes the defending keeper dive for the intercept point.
    const keeper = players.find((p) => p.team !== player.team && p.role === 'keeper');
    if (keeper && distance(keeper.x, keeper.y, ball.x, ball.y) < KEEPER.diveTriggerRange) {
      const t = (goalX - ball.x) / ball.vx;
      const yAt = ball.y + ball.vy * t;
      keeper.diveT = KEEPER.diveSeconds;
      keeper.diveTX = player.team === 'home' ? goalX - 12 : goalX + 12;
      keeper.diveTY = clamp(yAt, centre - GOAL.mouthHalf + 8, centre + GOAL.mouthHalf - 8);
    }
  }

  function applyAction(player, action, dt) {
    if (player.tackleCd > 0) player.tackleCd -= dt;
    if (player.stumble > 0) player.stumble -= dt;

    // Keeper dive overrides steering: burst toward the intercept point.
    if (player.role === 'keeper' && player.diveT > 0) {
      player.diveT -= dt;
      const dx = player.diveTX - player.x;
      const dy = player.diveTY - player.y;
      const d = Math.hypot(dx, dy);
      if (d > 2) {
        player.vx = (dx / d) * KEEPER.diveSpeed;
        player.vy = (dy / d) * KEEPER.diveSpeed;
      } else {
        player.vx = 0;
        player.vy = 0;
      }
      player.x = clamp(player.x + player.vx * dt, PITCH.x + 6, PITCH.x + PITCH.width - 6);
      player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
      return;
    }

    let mx = action.mx || 0;
    let my = action.my || 0;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }
    const moving = mag > 0.1;
    const sprinting = action.sprint && moving && player.stamina > 0;
    let speed = PLAYER.speed * (sprinting ? PLAYER.sprintMult : 1);
    if (player.stamina < PLAYER.lowStamina) speed *= PLAYER.lowSpeedMult;
    if (player.stumble > 0) speed *= 0.5;
    player.vx = mx * speed;
    player.vy = my * speed;
    if (moving) {
      player.fx = mx / (mag || 1);
      player.fy = my / (mag || 1);
    }
    if (sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    else player.stamina = Math.min(100, player.stamina + (moving ? PLAYER.staminaRegenMove : PLAYER.staminaRegenIdle) * dt);

    player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    if (player.role === 'keeper') {
      const lineX = goalLineX(player.team);
      if (player.team === 'home') player.x = clamp(player.x, PITCH.x + 6, PITCH.x + 130);
      else player.x = clamp(player.x, PITCH.x + PITCH.width - 130, PITCH.x + PITCH.width - 6);
      void lineX;
    }

    // Shooting and passing only work while this player has the ball.
    if (ball.owner === player) {
      if (action.shootHold) {
        if (player.charge === 0) player.shotAt = 0.5 + random() * 0.3;
        player.charge = Math.min(player.charge + dt, BALL.chargeMax);
        state.charge.active = true;
        state.charge.power = shotPower(player.charge);
        state.charge.player = player;
      } else if (action.shootRelease && player.charge > 0) {
        doShoot(player);
      } else if (action.pass) {
        // The human's pass is a bare "pass" press: pick the best teammate. AI passes
        // already carry their target player.
        const target = action.pass === true ? bestPassTarget(state, player) : action.pass;
        if (target) doPass(player, target);
      } else if (action.clickPass) {
        doPass(player, action.clickPass);
      }
    } else {
      player.charge = 0;
    }
  }

  function tryTackles() {
    const owner = ball.owner;
    if (!owner) return 0;
    for (const p of players) {
      if (p.team === owner.team || p.tackleCd > 0) continue;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed < 50) continue;
      if (distance(p.x, p.y, owner.x, owner.y) >= PLAYER.tackleRange) continue;
      ball.owner = null;
      ball.receiver = null;
      ball.vx = p.fx * 170 + (random() * 2 - 1) * 190;
      ball.vy = p.fy * 170 + (random() * 2 - 1) * 190;
      owner.stumble = PLAYER.stumbleSeconds;
      p.tackleCd = PLAYER.tackleCooldown;
      state.stats[p.team].tackles += 1;
      pushFeed(`TACKLE! ${teamName(p.team)} #${p.num} wins it back`);
      return EVENT_TACKLE;
    }
    return 0;
  }

  function tryPickup() {
    if (ball.owner) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    let best = null;
    let bestDist = Infinity;
    for (const p of players) {
      // Keepers stay on their line: they dive and save, they never pick the ball up and dribble.
      if (p.role === 'keeper') continue;
      // The passer/shooter cannot reclaim their own ball until it has travelled.
      if (ball.noPickup === p && ball.noPickupT > 0) continue;
      const range = ball.receiver === p ? 30 : PLAYER.pickupRange;
      const d = distance(p.x, p.y, ball.x, ball.y);
      if (d < range && d < bestDist && speed < 700) {
        best = p;
        bestDist = d;
      }
    }
    if (!best) return;
    ball.owner = best;
    ball.receiver = null;
    ball.shot = false;
    ball.vx = best.vx;
    ball.vy = best.vy;
    best.lane = (random() * 2 - 1) * 70;
    best.charge = 0;
    ball.lastTouch = { team: best.team, num: best.num };
    if (best.team === 'home' && best.role !== 'keeper') state.controlled = players.indexOf(best);
  }

  /**
   * The keeper collects any ball that reaches the goalmouth fast — a shot, a pass that
   * overshoots its man, a loose ball. Only a real shot counts as a save in the stats
   * and the feed; a collected pass is just good keeping, not a highlight.
   */
  function trySave() {
    if (ball.owner) return 0;
    const wasShot = ball.shot;
    const rightGoal = ball.vx > 150;
    const leftGoal = ball.vx < -150;
    if (!rightGoal && !leftGoal) return 0;
    const lineX = rightGoal ? PITCH.x + PITCH.width : PITCH.x;
    if (Math.abs(ball.x - lineX) > 70) return 0;
    const keeper = players.find((p) => p.role === 'keeper' && ((rightGoal && p.team === 'away') || (leftGoal && p.team === 'home')));
    if (!keeper) return 0;
    if (distance(keeper.x, keeper.y, ball.x, ball.y) > KEEPER.saveRange) return 0;
    ball.vx = (rightGoal ? -1 : 1) * (420 + random() * 60);
    ball.vy = (random() * 2 - 1) * 320;
    ball.shot = false;
    ball.lastTouch = { team: keeper.team, num: 1 };
    keeper.diveT = 0;
    if (!wasShot) return 0;
    state.stats[keeper.team].saves += 1;
    state.excitement = Math.min(1, state.excitement + 0.4);
    pushFeed(`SAVE! ${teamName(keeper.team)} #1 denies the shot`);
    return EVENT_SAVE;
  }

  function simulate(dt, input) {
    let events = 0;
    state.elapsed += dt;
    if (ball.noPickupT > 0) ball.noPickupT -= dt;

    const controlled = players[state.controlled];
    const human = input || { mx: 0, my: 0, sprint: false, pass: null, shootHold: false, shootRelease: false, clickPass: null };
    applyAction(controlled, human, dt);
    for (let i = 0; i < players.length; i += 1) {
      if (i === state.controlled) continue;
      const p = players[i];
      const action = p.role === 'keeper' ? decideKeeper(state, p, dt, random) : decideField(state, p, dt, random);
      applyAction(p, action, dt);
    }

    events |= tryTackles();

    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.fx * 22;
      ball.y = o.y + o.fy * 22;
      ball.vx = o.vx;
      ball.vy = o.vy;
      state.possession[o.team] += dt;
    } else {
      const scored = stepBall(ball, dt);
      if (scored) {
        const scorer = ball.lastTouch;
        scoreGoal(scored, scorer ? scorer.num : 9);
        events |= EVENT_GOAL;
      } else {
        // A shot that dies before the line is no longer a live shot.
        if (Math.hypot(ball.vx, ball.vy) < 300) ball.shot = false;
        events |= trySave();
        tryPickup();
      }
    }

    ball.trail.push({ x: ball.x, y: ball.y });
    while (ball.trail.length > 14) ball.trail.shift();

    // Control follows the ball: the nearest red outfielder takes over, with hysteresis.
    if (ball.owner && ball.owner.team === 'home' && ball.owner.role !== 'keeper') {
      const ownerIndex = players.indexOf(ball.owner);
      if (ownerIndex !== state.controlled) {
        const cur = players[state.controlled];
        const dCur = distance(cur.x, cur.y, ball.x, ball.y);
        const dNew = distance(ball.owner.x, ball.owner.y, ball.x, ball.y);
        if (dCur - dNew > 40) state.controlled = ownerIndex;
      }
    }

    state.rivalIntent = rivalIntentText(state);

    if (state.elapsed >= MATCH_SECONDS) {
      fullTime();
      events |= EVENT_FULLTIME;
    }
    return events;
  }

  function updateConfetti(dt) {
    for (let i = state.confetti.length - 1; i >= 0; i -= 1) {
      const c = state.confetti[i];
      c.vy += 320 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.life -= dt;
      if (c.life <= 0 || c.y > PITCH.y + PITCH.height) state.confetti.splice(i, 1);
    }
    if (state.excitement > 0) state.excitement = Math.max(0, state.excitement - 0.25 * dt);
  }

  function step(dt, input) {
    state.animTime += dt;
    state.phaseT += dt;
    updateConfetti(dt);
    if (state.phase === PHASE_TITLE) {
      const spots = formation('home');
      for (let i = 0; i < players.length; i += 1) {
        players[i].x = spots[i].x;
        players[i].y = spots[i].y + Math.sin(state.animTime * 1.5 + i * 1.7) * 3;
      }
      ball.x = PITCH.x + PITCH.width / 2;
      ball.y = pitchCentreY();
      return 0;
    }
    if (state.phase === PHASE_KICKOFF) {
      if (state.phaseT >= 1.0) setPhase(PHASE_PLAY);
      return 0;
    }
    if (state.phase === PHASE_PLAY) return simulate(dt, input);
    if (state.phase === PHASE_GOAL) {
      if (state.phaseT >= 2.4) {
        const conceding = state.goalBanner && state.goalBanner.team === 'home' ? 'away' : 'home';
        resetKickoff(conceding);
      }
      return 0;
    }
    return 0;
  }

  reset();
  return { state, reset, startMatch, step, scoreGoal, pushFeed };
}

/** Possession split in percent; totals 100 when anyone has held the ball. */
export function possessionPct(state) {
  const total = state.possession.home + state.possession.away;
  if (total <= 0) return { home: 50, away: 50 };
  const home = Math.round((state.possession.home / total) * 100);
  return { home, away: 100 - home };
}
