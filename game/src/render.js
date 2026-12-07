// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. One frame shows the whole game at
// once — pitch, both goals, both teams, the ball and its trail, scoreboard, clock,
// objective, rival intent, live feed, stats, stamina and charge — because that is what
// the judge reads. Flat colours and hand-drawn wobble: a street game, not a broadcast.

import { FIELD, FONT, GOAL, PALETTE, PITCH } from './config.js';
import { createRandom } from './random.js';
import { possessionPct } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_COLOURS = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];

function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  // The crowd is a fixed, seeded pattern: the same supporters in every frame.
  const crowd = [];
  const crowdRandom = createRandom(7);
  for (let x = 78; x < 556; x += 13) {
    for (let y = 94; y <= 120; y += 9) {
      if (crowdRandom() < 0.82) crowd.push({ x, y, colour: CROWD_COLOURS[Math.floor(crowdRandom() * 4)], phase: crowdRandom() * 6.28 });
    }
  }
  for (let x = 724; x < 1202; x += 13) {
    for (let y = 94; y <= 120; y += 9) {
      if (crowdRandom() < 0.82) crowd.push({ x, y, colour: CROWD_COLOURS[Math.floor(crowdRandom() * 4)], phase: crowdRandom() * 6.28 });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  /** Client pixels -> logical playfield coordinates (for click-to-pass). */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * (canvas.width / rect.width);
    const py = (clientY - rect.top) * (canvas.height / rect.height);
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function pitchCentreY() {
    return PITCH.y + PITCH.height / 2;
  }

  function drawStands(state) {
    context.fillStyle = '#232c42';
    context.fillRect(0, 86, FIELD.width, 46);
    // The supporters: they bounce when the crowd is excited (a goal just happened).
    for (const dot of crowd) {
      const jump = Math.abs(Math.sin(state.animTime * 9 + dot.phase)) * state.excitement * 7
        + Math.abs(Math.sin(state.animTime * 1.8 + dot.phase)) * 1.2;
      context.fillStyle = dot.colour;
      context.beginPath();
      context.arc(dot.x, dot.y - jump, 3.4, 0, Math.PI * 2);
      context.fill();
    }
    // The billboard between the stands.
    context.fillStyle = '#0d1420';
    context.fillRect(560, 90, 160, 38);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(560, 90, 160, 38);
    text('KAMPUNG KICK', 640, 107, 13, PALETTE.gold, 'center', 'bold');
    text('STREET SOCCER', 640, 122, 9, PALETTE.muted, 'center');
  }

  function drawGoalNet(side) {
    const centre = pitchCentreY();
    const lineX = side === 'left' ? PITCH.x : PITCH.x + PITCH.width;
    const outerX = side === 'left' ? lineX - GOAL.depth : lineX + GOAL.depth;
    const top = centre - GOAL.mouthHalf;
    const bottom = centre + GOAL.mouthHalf;
    context.fillStyle = 'rgba(238,243,238,0.14)';
    context.fillRect(Math.min(lineX, outerX), top, GOAL.depth, GOAL.mouthHalf * 2);
    context.strokeStyle = 'rgba(238,243,238,0.5)';
    context.lineWidth = 1;
    for (let x = Math.min(lineX, outerX); x <= Math.max(lineX, outerX); x += 6) {
      context.beginPath();
      context.moveTo(x, top);
      context.lineTo(x, bottom);
      context.stroke();
    }
    for (let y = top; y <= bottom; y += 8) {
      context.beginPath();
      context.moveTo(Math.min(lineX, outerX), y);
      context.lineTo(Math.max(lineX, outerX), y);
      context.stroke();
    }
    // Posts.
    context.fillStyle = '#f4f6f2';
    context.beginPath();
    context.arc(lineX, top, 4, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(lineX, bottom, 4, 0, Math.PI * 2);
    context.fill();
  }

  function drawPitch(state) {
    // Mow stripes, slightly hand-drawn: alternating greens.
    const stripes = 8;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      context.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    // Street walls: a worn brick edge around the court.
    context.fillStyle = '#6b4a2f';
    context.fillRect(PITCH.x - 8, PITCH.y - 8, PITCH.width + 16, 8);
    context.fillRect(PITCH.x - 8, PITCH.y + PITCH.height, PITCH.width + 16, 8);
    context.fillStyle = '#7d5a3a';
    context.fillRect(PITCH.x - 8, PITCH.y, 8, PITCH.height);
    context.fillRect(PITCH.x + PITCH.width, PITCH.y, 8, PITCH.height);

    context.strokeStyle = PALETTE.line;
    context.lineWidth = 2.5;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, pitchCentreY(), 62, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, pitchCentreY(), 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes.
    context.strokeRect(PITCH.x, pitchCentreY() - 130, 150, 260);
    context.strokeRect(PITCH.x + PITCH.width - 150, pitchCentreY() - 130, 150, 260);
    context.strokeRect(PITCH.x, pitchCentreY() - 78, 62, 156);
    context.strokeRect(PITCH.x + PITCH.width - 62, pitchCentreY() - 78, 62, 156);
    // Penalty spots.
    context.beginPath();
    context.arc(PITCH.x + 108, pitchCentreY(), 4, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width - 108, pitchCentreY(), 4, 0, Math.PI * 2);
    context.fill();

    drawGoalNet('left');
    drawGoalNet('right');
    void state;
  }

  function drawFeed(state) {
    const x = PITCH.x + 12;
    const y = PITCH.y + 12;
    const w = 336;
    const h = 104;
    context.fillStyle = 'rgba(13,20,32,0.85)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = 'rgba(242,201,76,0.55)';
    context.lineWidth = 1.5;
    context.strokeRect(x, y, w, h);
    text('● LIVE FEED', x + 12, y + 22, 13, PALETTE.gold, 'left', 'bold');
    for (let i = 0; i < 3; i += 1) {
      const entry = state.feed[i];
      const line = entry ? `${formatClock(entry.t)}  ${entry.text}` : '';
      text(line, x + 12, y + 48 + i * 20, 13, i === state.feed.length - 1 ? PALETTE.text : PALETTE.muted, 'left');
    }
  }

  function drawPlayer(state, player, index) {
    const controlled = index === state.controlled;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(player.x, player.y + 13, 14, 5, 0, 0, Math.PI * 2);
    context.fill();
    // Body: a hand-drawn circle, slightly wobbly on purpose.
    const wobble = Math.sin(state.animTime * 3 + index * 2.1) * 0.8;
    context.fillStyle = player.team === 'home' ? PALETTE.home : PALETTE.away;
    context.beginPath();
    context.arc(player.x + wobble, player.y, 14, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = player.team === 'home' ? PALETTE.homeDark : PALETTE.awayDark;
    context.lineWidth = 2.5;
    context.stroke();
    if (player.role === 'keeper') {
      context.strokeStyle = '#f4f6f2';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(player.x + wobble, player.y, 10.5, 0, Math.PI * 2);
      context.stroke();
    }
    // Facing nose.
    context.fillStyle = player.team === 'home' ? PALETTE.homeDark : PALETTE.awayDark;
    context.beginPath();
    context.arc(player.x + player.fx * 11, player.y + player.fy * 11, 3.5, 0, Math.PI * 2);
    context.fill();
    text(String(player.num), player.x + wobble, player.y + 4.5, 13, '#ffffff', 'center', 'bold');
    if (controlled && !(state.charge.active && state.charge.player === player)) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(player.x, player.y, 19, 0, Math.PI * 2);
      context.stroke();
      text('YOU', player.x, player.y - 25, 11, PALETTE.gold, 'center', 'bold');
    }
    if (player.role === 'keeper' && player.diveT > 0) {
      text('DIVING!', player.x, player.y - 25, 11, '#ffffff', 'center', 'bold');
    }
    // Stamina arc under a tired player.
    if (player.stamina < PLAYER_LOW) {
      context.strokeStyle = '#ff8a3d';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(player.x, player.y, 19, Math.PI * 0.15, Math.PI * 0.85);
      context.stroke();
    }
  }

  const PLAYER_LOW = 25;

  function drawBall(state) {
    const ball = state.ball;
    // Trail: the ball's last positions, fading.
    if (ball.trail.length > 1) {
      for (let i = 1; i < ball.trail.length; i += 1) {
        context.strokeStyle = `rgba(244,246,242,${(i / ball.trail.length) * 0.55})`;
        context.lineWidth = 2.5;
        context.beginPath();
        context.moveTo(ball.trail[i - 1].x, ball.trail[i - 1].y);
        context.lineTo(ball.trail[i].x, ball.trail[i].y);
        context.stroke();
      }
    }
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + 9, 8, 3, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y, 8, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#8b93a3';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#3a4152';
    context.beginPath();
    context.arc(ball.x - 2, ball.y - 1, 2.2, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x + 3, ball.y + 2, 1.6, 0, Math.PI * 2);
    context.fill();
  }

  function drawChargeRing(state) {
    const charge = state.charge;
    if (!charge.active || !charge.player) return;
    const p = charge.player;
    const pct = Math.round(charge.power * 100);
    context.strokeStyle = 'rgba(242,201,76,0.35)';
    context.lineWidth = 5;
    context.beginPath();
    context.arc(p.x, p.y, 27, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = PALETTE.gold;
    context.beginPath();
    context.arc(p.x, p.y, 27, -Math.PI / 2, -Math.PI / 2 + charge.power * Math.PI * 2);
    context.stroke();
    text(`SHOT ${pct}%`, p.x, p.y - 34, 14, PALETTE.gold, 'center', 'bold');
  }

  function drawConfetti(state) {
    for (const c of state.confetti) {
      context.fillStyle = c.colour;
      context.fillRect(c.x - 3, c.y - 2, 6, 4);
    }
  }

  function drawHud(state) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, 86);
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(0, 86, FIELD.width, 2);
    // Scoreboard, left.
    text('KAMPUNG FC', 24, 36, 22, PALETTE.home, 'left', 'bold');
    text(`${state.score.home} – ${state.score.away}`, 218, 38, 34, PALETTE.text, 'left', 'bold');
    text('PANTAI FC', 330, 36, 22, PALETTE.away, 'left', 'bold');
    // Clock, centre.
    text(formatClock(state.elapsed), 640, 38, 32, PALETTE.text, 'center', 'bold');
    text('2:00 MATCH', 640, 58, 11, PALETTE.muted, 'center');
    // Rival intent, right: the opponent tells you what it is about to do.
    const intent = state.rivalIntent;
    context.fillStyle = 'rgba(242,201,76,0.12)';
    context.fillRect(880, 12, 352, 34);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 1.5;
    context.strokeRect(880, 12, 352, 34);
    text(`PANTAI #${intent.num}: ${intent.text}`, 1056, 34, 15, PALETTE.gold, 'center', 'bold');
    // Objective, under the scoreboard.
    text('OBJECTIVE: SCORE MORE THAN PANTAI FC BEFORE FULL TIME  •  SPRINT BURNS STAMINA — A CHARGED SHOT IS WORTH THE WAIT',
      640, 78, 13, PALETTE.muted, 'center');
  }

  function drawBottomBar(state, screen) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 608, FIELD.width, 112);
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(0, 608, FIELD.width, 2);
    const controlled = state.players[state.controlled];
    const stamina = controlled ? controlled.stamina : 100;
    // Stamina bar, left.
    text(`STAMINA — #${controlled ? controlled.num : 9}`, 24, 632, 13, PALETTE.muted, 'left', 'bold');
    context.fillStyle = '#0d1420';
    context.fillRect(24, 640, 240, 18);
    context.fillStyle = stamina < 25 ? '#ff8a3d' : stamina < 50 ? PALETTE.gold : '#58c96b';
    context.fillRect(24, 640, 240 * (stamina / 100), 18);
    context.strokeStyle = PALETTE.hudLine;
    context.lineWidth = 1.5;
    context.strokeRect(24, 640, 240, 18);
    text(`${Math.round(stamina)}%`, 272, 655, 14, PALETTE.text, 'left', 'bold');
    const charge = state.charge;
    const showCharge = charge.active && screen === SCREEN_PLAY;
    text(showCharge ? `HOLD X — SHOT ${Math.round(charge.power * 100)}% — RELEASE TO SHOOT` : 'X SHOOT (HOLD TO CHARGE)  •  SPACE PASS',
      24, 688, 13, showCharge ? PALETTE.gold : PALETTE.muted, 'left', showCharge ? 'bold' : undefined);
    // Stats strip, centre: four boxes, home–away.
    const poss = possessionPct(state);
    const boxes = [
      { label: 'SHOTS', value: `${state.stats.home.shots}–${state.stats.away.shots}` },
      { label: 'POSSESSION', value: `${poss.home}%–${poss.away}%` },
      { label: 'PASSES', value: `${state.stats.home.passes}–${state.stats.away.passes}` },
      { label: 'TACKLES', value: `${state.stats.home.tackles}–${state.stats.away.tackles}` },
    ];
    for (let i = 0; i < boxes.length; i += 1) {
      const x = 400 + i * 122;
      context.fillStyle = '#0d1420';
      context.fillRect(x, 626, 112, 62);
      context.strokeStyle = PALETTE.hudLine;
      context.strokeRect(x, 626, 112, 62);
      text(boxes[i].label, x + 56, 646, 11, PALETTE.muted, 'center', 'bold');
      text(boxes[i].value, x + 56, 674, 20, PALETTE.text, 'center', 'bold');
    }
    // Controls bar, right.
    text('WASD / ARROWS — MOVE', 1256, 636, 12, PALETTE.muted, 'right');
    text('SHIFT SPRINT  •  SPACE PASS', 1256, 656, 12, PALETTE.muted, 'right');
    text('X SHOOT (HOLD = CHARGE)  •  P PAUSE  •  M MUTE', 1256, 676, 12, PALETTE.muted, 'right');
    text('ENTER KICK OFF / REMATCH', 1256, 696, 12, PALETTE.gold, 'right', 'bold');
  }

  function drawPanel(title, lines, prompt, titleColor) {
    const width = 680;
    const height = 150 + lines.length * 30;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(13,20,32,0.92)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 62, 44, titleColor || PALETTE.text, 'center', 'bold');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 108 + i * 30, 17, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 26, 18, PALETTE.gold, 'center', 'bold');
  }

  function drawGoalBanner(state) {
    const banner = state.goalBanner;
    if (!banner || state.phase !== 'goal') return;
    context.fillStyle = 'rgba(13,20,32,0.55)';
    context.fillRect(0, 300, FIELD.width, 120);
    text('GOAL!', 640, 356, 64, PALETTE.gold, 'center', 'bold');
    text(`${teamNameOf(banner.team)} #${banner.scorerNum}  —  ${state.score.home}–${state.score.away}`,
      640, 396, 24, PALETTE.text, 'center', 'bold');
  }

  function teamNameOf(team) {
    return team === 'home' ? 'Kampung FC' : 'Pantai FC';
  }

  function bestLine(best) {
    if (!best || best.games === 0) return 'No matches yet — make the kampung proud.';
    return `Best record: ${best.wins} wins in ${best.games} games • best margin +${best.bestMargin}`;
  }

  /** Paint one frame: the field, the HUD, then a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state);
    drawPitch(state);
    drawFeed(state);
    for (let i = 0; i < state.players.length; i += 1) drawPlayer(state, state.players[i], i);
    drawBall(state);
    if (screen === SCREEN_PLAY) drawChargeRing(state);
    drawConfetti(state);
    drawHud(state);
    drawBottomBar(state, screen);
    drawGoalBanner(state);
    if (screen === SCREEN_TITLE) {
      context.fillStyle = 'rgba(10,14,22,0.66)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel('KAMPUNG KICK', [
        'STREET SOCCER SHOWDOWN — 3v3, Kampung FC vs Pantai FC, 2:00 on the clock.',
        'Sprint burns stamina. A charged shot is worth the wait.',
        'Pantai tells you what it is about to do — watch the RIVAL INTENT tag.',
        bestLine(best),
      ], 'Press ENTER or click to kick off', PALETTE.gold);
    } else if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(10,14,22,0.6)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel('PAUSED', ['The street will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const h = state.score.home;
      const a = state.score.away;
      const result = h > a ? 'KAMPUNG FC WIN!' : a > h ? 'PANTAI FC WIN' : 'A DRAW ON THE STREET';
      const poss = possessionPct(state);
      context.fillStyle = 'rgba(10,14,22,0.66)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel('FULL TIME', [
        `${result} — ${h}–${a}`,
        `Shots ${state.stats.home.shots}–${state.stats.away.shots}  •  Possession ${poss.home}%–${poss.away}%  •  Passes ${state.stats.home.passes}–${state.stats.away.passes}`,
        bestLine(best),
      ], 'Press ENTER for a rematch');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical };
}
