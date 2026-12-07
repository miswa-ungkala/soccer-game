// Kampung Kick v2 — ball physics only: friction, wall bounces, goal
// detection, dribble follow and the nearest-player search. No match state
// lives here; the world calls these helpers and decides what a goal or a
// steal means.
import { BALL_FRICTION, BALL_R, GOAL_DEPTH, GOAL_MOUTH, PITCH, PLAYER_R } from './config.js';

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Move a loose ball one step: friction, then walls. Returns 'goal-home' | 'goal-away' | null. */
export function stepLooseBall(ball, dt) {
  const keep = Math.pow(BALL_FRICTION, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  return bounceWalls(ball);
}

/**
 * Keep the ball inside the pitch. The top and bottom walls always bounce;
 * the end walls bounce too, except inside a goal mouth — crossing there is
 * a goal. Returns which goal was scored in, or null.
 */
export function bounceWalls(ball) {
  if (ball.y - BALL_R < PITCH.y) {
    ball.y = PITCH.y + BALL_R;
    ball.vy = Math.abs(ball.vy);
  }
  if (ball.y + BALL_R > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h - BALL_R;
    ball.vy = -Math.abs(ball.vy);
  }
  const inMouth = ball.y > GOAL_MOUTH.top && ball.y < GOAL_MOUTH.bottom;
  if (ball.x - BALL_R < PITCH.x) {
    // Left goal: away (blue) attacks left, so a ball crossing here is away's goal.
    if (inMouth) return 'goal-away';
    ball.x = PITCH.x + BALL_R;
    ball.vx = Math.abs(ball.vx);
  }
  if (ball.x + BALL_R > PITCH.x + PITCH.w) {
    if (inMouth) return 'goal-home';
    ball.x = PITCH.x + PITCH.w - BALL_R;
    ball.vx = -Math.abs(ball.vx);
  }
  return null;
}

/** Where the ball sits at a carrier's feet, a step ahead in their facing. */
export function dribbleSpot(player) {
  const fx = player.faceX || 1;
  const fy = player.faceY || 0;
  return { x: player.x + fx * (PLAYER_R + BALL_R + 2), y: player.y + fy * (PLAYER_R + BALL_R + 2) };
}

/** The nearest player to a point, optionally within a max range. */
export function nearestPlayer(players, x, y, maxRange) {
  let best = null;
  let bestD = maxRange === undefined ? Infinity : maxRange;
  for (const p of players) {
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Clamp a player inside the pitch (players never leave it). */
export function clampToPitch(player) {
  player.x = Math.max(PITCH.x + PLAYER_R, Math.min(PITCH.x + PITCH.w - PLAYER_R, player.x));
  player.y = Math.max(PITCH.y + PLAYER_R, Math.min(PITCH.y + PITCH.h - PLAYER_R, player.y));
}

/** Goal mouth centre, for aiming shots and goal kicks. */
export function goalMouthCenter(side) {
  const x = side === 'left' ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w + GOAL_DEPTH;
  return { x, y: (GOAL_MOUTH.top + GOAL_MOUTH.bottom) / 2 };
}
