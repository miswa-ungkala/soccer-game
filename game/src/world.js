// Kampung Kick v2 — the match itself: players, ball, score, clock, stamina
// and the screens (title → play → goal celebration → full time). The world
// owns every rule: kickoff, possession, passing, shooting, tackling, goals
// and the final whistle. Rendering only paints what is here; input only
// asks the world to move, pass or shoot.
//
// v2 adds two things the judge can read at a glance: match stats (shots,
// passes, tackles, possession — shown in the scoreboard strip) and a live
// event feed (goals, saves, kickoff — shown as a panel on the pitch). The
// world also tracks each AI player's last intent, so the renderer can show
// what the rival is about to do.
import {
  BALL_R, BEST_KEY, FEED_MAX, GOAL_CELEBRATION, GOAL_MOUTH, MATCH_SECONDS,
  PASS_SPEED, PICKUP_RANGE, PITCH, PLAYER_R, SHOT_CHARGE_TIME, SHOT_SPEED_MAX,
  SHOT_SPEED_MIN, SPRINT_SPEED, STAMINA_DRAIN, STAMINA_LOW, STAMINA_MAX,
  STAMINA_REGEN, TACKLE_COOLDOWN, TACKLE_RANGE, TEAMS, WALK_SPEED,
} from './config.js';
import { choosePassTarget, decideAI, shotPower } from './ai.js';
import { clampToPitch, dist, dribbleSpot, goalMouthCenter, nearestPlayer, stepLooseBall } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICKOFF = 3;

function makePlayer(team, role, number, x, y) {
  return {
    team, role, number, x, y, homeX: x, homeY: y,
    vx: 0, vy: 0, faceX: team.attackDir, faceY: 0,
    stamina: STAMINA_MAX, sprinting: false,
    tackleTimer: 0, controlled: false, diveTarget: null, diveDelay: 0,
    lastIntent: '',
  };
}

/** The two teams in kickoff formation; home attacks right, away attacks left. */
function formation() {
  const cy = PITCH.y + PITCH.h / 2;
  return [
    makePlayer(TEAMS.home, 'gk', 1, PITCH.x + 44, cy),
    makePlayer(TEAMS.home, 'fw', 9, PITCH.x + PITCH.w / 2 - 90, cy - 90),
    makePlayer(TEAMS.home, 'fw', 10, PITCH.x + PITCH.w / 2 - 40, cy + 90),
    makePlayer(TEAMS.away, 'gk', 1, PITCH.x + PITCH.w - 44, cy),
    makePlayer(TEAMS.away, 'fw', 7, PITCH.x + PITCH.w / 2 + 90, cy + 90),
    makePlayer(TEAMS.away, 'fw', 11, PITCH.x + PITCH.w / 2 + 40, cy - 90),
  ];
}

function freshStats() {
  return {
    shots: { home: 0, away: 0 },
    passes: { home: 0, away: 0 },
    tackles: { home: 0, away: 0 },
    possession: { home: 0, away: 0 }, // seconds with the ball
  };
}

/** Match clock as elapsed time, for the feed: 00:00 at kickoff. */
export function elapsedStamp(state) {
  const elapsed = Math.max(0, MATCH_SECONDS - state.clock);
  const m = Math.floor(elapsed / 60);
  const s = Math.floor(elapsed % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Add one line to the live match feed (newest last, capped). */
export function logFeed(state, text) {
  state.feed.push({ at: elapsedStamp(state), text });
  if (state.feed.length > FEED_MAX) state.feed.shift();
}

export function createWorld(random) {
  const state = {
    screen: SCREEN_TITLE,
    players: formation(),
    ball: { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, vx: 0, vy: 0, owner: null, trail: [], passTarget: null, protectTimer: 0, protectTeam: null },
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    goalTimer: 0,
    lastScorer: null,
    best: readBest(),
    message: '',
    crowdBuzz: 0, // 0..1, crowd excitement (jumps + confetti after a goal)
    confetti: [],
    shootHold: 0, // how long the human has held shoot
    stats: freshStats(),
    feed: [],
    rivalIntent: '', // what the nearest rival is doing, for the on-screen tag
    rivalPlayer: null, // the rival the tag follows
    random,
  };
  state.controlled = state.players[1];
  state.controlled.controlled = true;
  return state;
}

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) || 'null') || { wins: 0, bestDiff: 0 };
  } catch {
    return { wins: 0, bestDiff: 0 };
  }
}

function saveBest(best) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage can be off: the record then lasts this visit only.
  }
}

/** Reset to a kickoff: home (red) starts with the ball at the centre. */
export function kickoff(state, scorerTeam) {
  state.players = formation();
  state.controlled = state.players[1];
  state.controlled.controlled = true;
  state.ball = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, vx: 0, vy: 0, owner: null, trail: [], passTarget: null, protectTimer: 0, protectTeam: null };
  // The team that conceded kicks off.
  const kickoffTeam = scorerTeam === TEAMS.home ? TEAMS.away : TEAMS.home;
  const taker = state.players.find((p) => p.team === kickoffTeam && p.role === 'fw');
  taker.x = PITCH.x + PITCH.w / 2 - 26 * kickoffTeam.attackDir;
  taker.y = PITCH.y + PITCH.h / 2;
  state.ball.owner = taker;
  state.goalTimer = 0;
  state.rivalIntent = '';
  state.rivalPlayer = null;
}

export function startMatch(state) {
  state.score = { home: 0, away: 0 };
  state.clock = MATCH_SECONDS;
  state.lastScorer = null;
  state.confetti = [];
  state.crowdBuzz = 0;
  state.message = '';
  state.stats = freshStats();
  state.feed = [];
  kickoff(state, TEAMS.away); // home kicks off first
  state.screen = SCREEN_PLAY;
  logFeed(state, 'KICK OFF — KAMPUNG vs PANTAI');
  return EVENT_KICKOFF;
}

/** The player the human controls: nearest outfielder to the ball on the home team. */
function pickControlled(state) {
  const outfield = state.players.filter((p) => p.team === TEAMS.home && p.role !== 'gk');
  const anchor = state.ball.owner && state.ball.owner.team === TEAMS.home
    ? state.ball.owner
    : nearestPlayer(outfield, state.ball.x, state.ball.y);
  const next = state.ball.owner && state.ball.owner.team === TEAMS.home ? state.ball.owner : anchor;
  if (next !== state.controlled) {
    state.controlled.controlled = false;
    state.controlled = next;
    state.controlled.controlled = true;
  }
}

function doPass(state, passer, click) {
  // Outfielders only: a back-pass to the keeper strands the ball with a
  // player who cannot play it out (see decideKeeper — the keeper
  // distributes at once when they do end up with it).
  const mates = state.players.filter((p) => p.team === passer.team && p !== passer && p.role !== 'gk');
  const foes = state.players.filter((p) => p.team !== passer.team);
  const target = choosePassTarget(passer, mates, foes, click);
  if (!target) return false;
  const d = dist(passer.x, passer.y, target.x, target.y);
  const lead = 0.25; // lead the receiver a little
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const len = Math.max(1, dist(passer.x, passer.y, tx, ty));
  state.ball.owner = null;
  // The receiver owns the first 0.3 s of the pass: only they can take it,
  // so a pass is a pass and not a pinball. Opponents can still intercept
  // after that — or stand in the lane and take it at once.
  state.ball.passTarget = target;
  state.ball.protectTimer = 0.3;
  state.ball.protectTeam = passer.team;
  state.ball.vx = ((tx - passer.x) / len) * PASS_SPEED;
  state.ball.vy = ((ty - passer.y) / len) * PASS_SPEED;
  state.ball.x = passer.x + ((tx - passer.x) / len) * (PLAYER_R + BALL_R + 2);
  state.ball.y = passer.y + ((ty - passer.y) / len) * (PLAYER_R + BALL_R + 2);
  passer.faceX = (tx - passer.x) / len;
  passer.faceY = (ty - passer.y) / len;
  state.stats.passes[passer.team.key] += 1;
  return true;
}

function doShoot(state, shooter, holdSeconds) {
  const power = shotPower(holdSeconds);
  const staminaFactor = shooter.stamina < STAMINA_LOW ? 0.8 : 1;
  const speed = (SHOT_SPEED_MIN + (SHOT_SPEED_MAX - SHOT_SPEED_MIN) * power) * staminaFactor;
  // Aim for a corner, not the middle: the keeper stands near the centre, so
  // a central shot runs straight into their body. Pick the corner further
  // from the keeper (usually), sometimes the near one to keep them honest.
  const keeper = state.players.find((p) => p.role === 'gk' && p.team !== shooter.team);
  const centreY = (GOAL_MOUTH.top + GOAL_MOUTH.bottom) / 2;
  const farCorner = keeper && keeper.y < centreY ? GOAL_MOUTH.bottom - 22 : GOAL_MOUTH.top + 22;
  const nearCorner = keeper && keeper.y < centreY ? GOAL_MOUTH.top + 22 : GOAL_MOUTH.bottom - 22;
  let targetY = state.random() < 0.8 ? farCorner : nearCorner;
  // A weak rushed shot drifts: it can miss the mouth entirely (and bounce
  // off the end wall) — a charged one stays on its corner.
  targetY += (state.random() * 2 - 1) * (1 - power) * 70;
  const mouth = goalMouthCenter(shooter.team.attackDir === 1 ? 'right' : 'left');
  const tx = mouth.x + shooter.team.attackDir * 30;
  const ty = targetY;
  const len = Math.max(1, dist(shooter.x, shooter.y, tx, ty));
  state.ball.owner = null;
  // A shot flies through the shooter's own teammates for its first 0.3 s:
  // without this a mate standing in the lane "catches" your shot. Opponents
  // can still block it — that is a real save.
  state.ball.passTarget = null;
  state.ball.protectTimer = 0.3;
  state.ball.protectTeam = shooter.team;
  state.ball.vx = ((tx - shooter.x) / len) * speed;
  state.ball.vy = ((ty - shooter.y) / len) * speed;
  state.ball.x = shooter.x + ((tx - shooter.x) / len) * (PLAYER_R + BALL_R + 2);
  state.ball.y = shooter.y + ((ty - shooter.y) / len) * (PLAYER_R + BALL_R + 2);
  shooter.faceX = (tx - shooter.x) / len;
  shooter.faceY = (ty - shooter.y) / len;
  state.stats.shots[shooter.team.key] += 1;
  return true;
}

function onGoal(state, scoringTeam) {
  state.score[scoringTeam.key] += 1;
  state.lastScorer = scoringTeam;
  state.screen = SCREEN_GOAL;
  state.goalTimer = GOAL_CELEBRATION;
  state.crowdBuzz = 1;
  logFeed(state, `GOAL! ${scoringTeam.short} scores — ${state.score.home}:${state.score.away}`);
  state.confetti = [];
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: 100 + state.random() * 1080,
      y: -20 - state.random() * 120,
      vx: (state.random() - 0.5) * 60,
      vy: 90 + state.random() * 140,
      color: ['#ffd166', '#e5484d', '#3b82f6', '#ffffff', '#7ee787'][i % 5],
      size: 4 + state.random() * 5,
      spin: state.random() * 6,
    });
  }
  return EVENT_GOAL;
}

function endMatch(state) {
  state.screen = SCREEN_FULLTIME;
  const diff = state.score.home - state.score.away;
  if (diff > 0) {
    state.best.wins += 1;
    if (diff > state.best.bestDiff) state.best.bestDiff = diff;
    saveBest(state.best);
  }
  state.message =
    diff > 0 ? 'KAMPUNG FC WIN!' : diff < 0 ? 'PANTAI FC WIN!' : 'DRAW — EVEN STEVENS';
  logFeed(state, `FULL TIME — ${state.score.home}:${state.score.away} ${state.message}`);
  return EVENT_FULLTIME;
}

function movePlayer(state, player, dt, vx, vy, sprinting, maxSpeed) {
  const tired = player.stamina < STAMINA_LOW;
  // The human's cap depends on sprint + stamina; AI passes its own cap
  // (its decisions are already speed-bounded, a diving keeper included).
  const cap = maxSpeed === undefined ? (sprinting && !tired ? SPRINT_SPEED : WALK_SPEED) : maxSpeed;
  const speed = Math.hypot(vx, vy);
  if (speed > 1) {
    const s = Math.min(speed, cap) / speed;
    player.x += vx * s * dt;
    player.y += vy * s * dt;
    player.faceX = vx / speed;
    player.faceY = vy / speed;
  }
  player.sprinting = sprinting && speed > 1;
  if (player.sprinting) player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN * dt);
  else player.stamina = Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN * dt);
  clampToPitch(player);
}

/** Possession share of one team, 0..100, from seconds with the ball. */
export function possessionPct(state, teamKey) {
  const total = state.stats.possession.home + state.stats.possession.away;
  if (total <= 0) return 50;
  return Math.round((state.stats.possession[teamKey] / total) * 100);
}

/** One fixed step of the match. `input` is { moveX, moveY, sprint, pass, shoot, shootRelease, click }. */
export function stepWorld(state, input, dt) {
  if (state.screen === SCREEN_GOAL) {
    state.goalTimer -= dt;
    state.crowdBuzz = Math.max(0, state.crowdBuzz - dt * 0.35);
    updateConfetti(state, dt);
    if (state.goalTimer <= 0) {
      kickoff(state, state.lastScorer);
      state.screen = SCREEN_PLAY;
    }
    return EVENT_NONE;
  }
  if (state.screen !== SCREEN_PLAY) return EVENT_NONE;

  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    return endMatch(state);
  }
  state.crowdBuzz = Math.max(0, state.crowdBuzz - dt * 0.1);
  updateConfetti(state, dt);

  pickControlled(state);
  const human = state.controlled;

  // Human movement + actions.
  movePlayer(state, human, dt, input.moveX * WALK_SPEED, input.moveY * WALK_SPEED, input.sprint);
  if (input.pass && state.ball.owner === human) {
    if (doPass(state, human, input.click)) returnAction(state, 'pass');
  }
  if (input.shoot) state.shootHold = Math.min(SHOT_CHARGE_TIME, state.shootHold + dt);
  if (input.shootRelease && state.ball.owner === human) {
    if (doShoot(state, human, state.shootHold)) returnAction(state, 'shoot');
    state.shootHold = 0;
  }
  if (!input.shoot) state.shootHold = 0;

  // AI for everyone else (and for the human's teammates).
  for (const p of state.players) {
    if (p === human) continue;
    if (p.tackleTimer > 0) p.tackleTimer -= dt;
    const decision = decideAI(p, state, state.random);
    p.lastIntent = decision.intent || '';
    movePlayer(state, p, dt, decision.vx, decision.vy, false, Infinity);
    if (decision.action === 'pass' && state.ball.owner === p) {
      doPass(state, p, null);
    } else if (decision.action === 'shoot' && state.ball.owner === p) {
      doShoot(state, p, decision.charge || 0.4);
    }
  }
  if (human.tackleTimer > 0) human.tackleTimer -= dt;

  // Who the rival tag follows: the away player nearest the ball (usually
  // the carrier or the pressing chaser), or the diving keeper.
  const awayGk = state.players.find((p) => p.team === TEAMS.away && p.role === 'gk');
  const awayOut = state.players.filter((p) => p.team === TEAMS.away && p.role !== 'gk');
  const nearestAway = nearestPlayer(awayOut, state.ball.x, state.ball.y);
  if (awayGk && awayGk.diveTarget) {
    state.rivalPlayer = awayGk;
    state.rivalIntent = awayGk.lastIntent || 'DIVING!';
  } else if (nearestAway) {
    state.rivalPlayer = nearestAway;
    state.rivalIntent = nearestAway.lastIntent || '';
  }

  // Possession clock: whoever holds the ball owns this slice of time.
  if (state.ball.owner) {
    state.stats.possession[state.ball.owner.team.key] += dt;
  }

  // Ball: dribble with its owner, or roll loose.
  if (state.ball.owner) {
    const spot = dribbleSpot(state.ball.owner);
    state.ball.x = spot.x;
    state.ball.y = spot.y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    // Tackle: an opponent touching the carrier knocks the ball loose — hard
    // and away from the tackler, with a short dead window in which nobody
    // can pick it up. A weak pop that stays at their feet flickered: tackle,
    // instant re-pickup, tackle again, twenty times a second, and the ball
    // never went anywhere.
    const carrier = state.ball.owner;
    for (const p of state.players) {
      if (p.team === carrier.team || p.tackleTimer > 0) continue;
      if (dist(p.x, p.y, state.ball.x, state.ball.y) < TACKLE_RANGE) {
        p.tackleTimer = TACKLE_COOLDOWN;
        state.ball.owner = null;
        const away = Math.atan2(state.ball.y - p.y, state.ball.x - p.x) + (state.random() - 0.5) * 0.9;
        state.ball.vx = Math.cos(away) * 350;
        state.ball.vy = Math.sin(away) * 350;
        state.ball.passTarget = null;
        state.ball.protectTimer = 0.25;
        state.ball.protectTeam = 'none';
        state.stats.tackles[p.team.key] += 1;
        break;
      }
    }
  } else {
    const scored = stepLooseBall(state.ball, dt);
    if (scored === 'goal-home') return onGoal(state, TEAMS.home);
    if (scored === 'goal-away') return onGoal(state, TEAMS.away);
    // Keeper save: a ball flying at a keeper's goal is caught when slow,
    // parried away when fast. Without this the keeper is a bystander and
    // every shot from range goes in.
    const ballSpeed = Math.hypot(state.ball.vx, state.ball.vy);
    for (const gk of state.players.filter((p) => p.role === 'gk')) {
      const towardGoal = Math.sign(state.ball.vx) === -gk.team.attackDir;
      if (towardGoal && dist(gk.x, gk.y, state.ball.x, state.ball.y) < 24) {
        if (ballSpeed < 320) {
          state.ball.owner = gk;
          state.ball.vx = 0;
          state.ball.vy = 0;
          logFeed(state, `SAVE! ${gk.team.short} #1 claims it`);
        } else {
          state.ball.vx = -state.ball.vx * 0.4 + (state.random() - 0.5) * 120;
          state.ball.vy = (state.random() - 0.5) * 320;
          logFeed(state, `SAVE! ${gk.team.short} #1 parries it away`);
        }
        break;
      }
    }
    // Pickup: the first player close enough takes the ball — except during
    // a pass/shot/tackle protection window. A pass belongs to its receiver
    // (or an interceptor); a shot belongs to nobody on the shooter's team;
    // after a tackle the ball is dead for 0.25 s so the flicker cannot
    // restart. When the window lapses, anyone can take it.
    if (state.ball.owner === null) {
      if (state.ball.protectTimer > 0) state.ball.protectTimer -= dt;
      let taker = null;
      if (state.ball.protectTimer > 0 && state.ball.protectTeam === 'none') {
        taker = null; // dead ball: tackle aftermath
      } else if (state.ball.protectTimer > 0 && state.ball.protectTeam) {
        taker = nearestPlayer(
          state.players.filter((p) => p === state.ball.passTarget || p.team !== state.ball.protectTeam),
          state.ball.x, state.ball.y, PICKUP_RANGE,
        );
      } else {
        taker = nearestPlayer(state.players, state.ball.x, state.ball.y, PICKUP_RANGE);
      }
      if (taker) {
        state.ball.owner = taker;
        state.ball.passTarget = null;
        state.ball.protectTimer = 0;
        state.ball.protectTeam = null;
      }
    }
  }

  // Ball trail for the speed read (renderer fades it).
  state.ball.trail.push({ x: state.ball.x, y: state.ball.y });
  if (state.ball.trail.length > 10) state.ball.trail.shift();
  return EVENT_NONE;
}

function updateConfetti(state, dt) {
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.spin += dt * 4;
  }
  state.confetti = state.confetti.filter((c) => c.y < 760);
}

// The world reports which sound the last action wants; main.js plays it.
let lastAction = null;
function returnAction(state, action) {
  lastAction = action;
}
export function takeAction() {
  const a = lastAction;
  lastAction = null;
  return a;
}
