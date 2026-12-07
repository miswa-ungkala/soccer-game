// Ball physics only: rolling friction, bounces off the street walls, and the goal line.
// The pitch is a walled street court, so there are no throw-ins: the ball bounces off the
// top and bottom walls and off the left and right walls everywhere except inside a goal
// mouth, where it may cross the line and score. Nothing here knows about teams or screens.

import { BALL, GOAL, PITCH } from './config.js';

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

export function pitchCentreY() {
  return PITCH.y + PITCH.height / 2;
}

/** True when (x, y) is inside a goal mouth's vertical span. */
export function inMouth(y) {
  const centre = pitchCentreY();
  return y > centre - GOAL.mouthHalf && y < centre + GOAL.mouthHalf;
}

export function goalLineX(team) {
  // 'home' defends the left line and attacks the right one.
  return team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
}

export function attackLineX(team) {
  return team === 'home' ? PITCH.x + PITCH.width : PITCH.x;
}

/**
 * Move a loose ball one step. Returns 'home' when the ball crossed the right line inside the
 * mouth (a Kampung goal), 'away' when it crossed the left line, or null. The ball may travel
 * into the net (up to GOAL.depth past the line) and is then held there by the net.
 */
export function stepBall(ball, dt) {
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Top and bottom street walls: always a bounce.
  if (ball.y < PITCH.y + BALL.radius) {
    ball.y = PITCH.y + BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
  } else if (ball.y > PITCH.y + PITCH.height - BALL.radius) {
    ball.y = PITCH.y + PITCH.height - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
  }

  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  if (ball.x < left + BALL.radius) {
    if (inMouth(ball.y)) {
      if (ball.x < left - GOAL.depth) {
        ball.x = left - GOAL.depth;
        ball.vx = 0;
        ball.vy *= 0.5;
      }
      if (ball.x + BALL.radius < left) return 'away';
    } else {
      ball.x = left + BALL.radius;
      ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
    }
  } else if (ball.x > right - BALL.radius) {
    if (inMouth(ball.y)) {
      if (ball.x > right + GOAL.depth) {
        ball.x = right + GOAL.depth;
        ball.vx = 0;
        ball.vy *= 0.5;
      }
      if (ball.x - BALL.radius > right) return 'home';
    } else {
      ball.x = right - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
    }
  }
  return null;
}

/** Speed of a shot from a charge time in seconds (0..BALL.chargeMax). */
export function shotPower(chargeSeconds) {
  if (chargeSeconds <= 0.02) return BALL.tapPower;
  const held = Math.min(chargeSeconds, BALL.chargeMax) / BALL.chargeMax;
  return BALL.tapPower + (1 - BALL.tapPower) * held;
}

export function shotSpeed(power, lowStamina) {
  const speed = BALL.shotBase + BALL.shotExtra * power;
  return lowStamina ? speed * 0.75 : speed;
}
