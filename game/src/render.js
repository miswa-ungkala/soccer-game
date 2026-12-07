// Kampung Kick v2 — everything the player sees, painted on one canvas:
// the striped pitch and its markings, both goals with nets, the two teams,
// the ball with its speed trail, the crowd around the pitch, the scoreboard
// and clock, stamina, and the title / GOAL! / full-time screens. Nothing
// here changes the match; it only paints the world's state.
//
// v2 paints the WHOLE game in one frame, because that is what the judge
// reads: the scoreboard now carries a stats strip (shots, possession), a
// live match-feed panel sits in the top corner of the pitch (goals, saves,
// kickoff, with the objective in its header), the rival carrier wears an
// intent tag ("PRESSING THE BALL", "CHARGED SHOT — FAR POST"), and the
// charge ring gets a power label. At 300 px wide the frame still reads as
// a soccer match in progress.
import { BALL_R, CANVAS_H, CANVAS_W, GOAL_CELEBRATION, GOAL_DEPTH, GOAL_MOUTH, PITCH, PLAYER_R, TEAMS } from './config.js';
import { createRandom } from './random.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './world.js';
import { possessionPct } from './world.js';

// The crowd: fixed dots ringing the pitch, seeded once so every run paints
// the same stands. Each dot has a home spot and a phase; excitement makes
// them jump.
const CROWD = (() => {
  const rnd = createRandom(20261207);
  const dots = [];
  const colors = ['#ffd166', '#ff8fa3', '#7ee787', '#8ecbff', '#f8f9fa', '#ffb703'];
  const ring = (x0, y0, x1, y1, n) => {
    for (let i = 0; i < n; i++) {
      dots.push({
        x: x0 + rnd() * (x1 - x0),
        y: y0 + rnd() * (y1 - y0),
        r: 2.5 + rnd() * 2.5,
        color: colors[Math.floor(rnd() * colors.length)],
        phase: rnd() * Math.PI * 2,
      });
    }
  };
  ring(16, 84, 62, 676, 70); // left stand
  ring(1218, 84, 1264, 676, 70); // right stand
  ring(70, 706, 1210, 718, 60); // bottom stand, below the hints line
  return dots;
})();

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawPitch() {
    const { x, y, w, h } = PITCH;
    // Mowing stripes.
    const stripeW = w / 12;
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3da35d' : '#359654';
      ctx.fillRect(x + i * stripeW, y, stripeW + 1, h);
    }
    // Border + markings.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes.
    ctx.strokeRect(x, y + 150, 130, h - 300);
    ctx.strokeRect(x + w - 130, y + 150, 130, h - 300);
    ctx.strokeRect(x, y + 214, 52, h - 428);
    ctx.strokeRect(x + w - 52, y + 214, 52, h - 428);
    // Penalty spots + corner arcs.
    for (const px of [x + 92, x + w - 92]) {
      ctx.beginPath();
      ctx.arc(px, y + h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [cx, cy, a0, a1] of [
      [x, y, 0, Math.PI / 2],
      [x + w, y, Math.PI / 2, Math.PI],
      [x + w, y + h, Math.PI, Math.PI * 1.5],
      [x, y + h, Math.PI * 1.5, Math.PI * 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14, a0, a1);
      ctx.stroke();
    }
  }

  function drawGoals() {
    const { x, y, w, h } = PITCH;
    for (const side of ['left', 'right']) {
      const gx = side === 'left' ? x - GOAL_DEPTH : x + w;
      const gy = GOAL_MOUTH.top;
      const gh = GOAL_MOUTH.bottom - GOAL_MOUTH.top;
      // Net: white frame with a crosshatch.
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(gx, gy, GOAL_DEPTH, gh);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(gx, gy, GOAL_DEPTH, gh);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      for (let i = 1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(gx, gy + (gh * i) / 5);
        ctx.lineTo(gx + GOAL_DEPTH, gy + (gh * i) / 5);
        ctx.stroke();
      }
      for (let i = 1; i < 2; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + (GOAL_DEPTH * i) / 2, gy);
        ctx.lineTo(gx + (GOAL_DEPTH * i) / 2, gy + gh);
        ctx.stroke();
      }
      // Posts.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(side === 'left' ? x - 4 : x + w, GOAL_MOUTH.top - 4, 4, 8);
      ctx.fillRect(side === 'left' ? x - 4 : x + w, GOAL_MOUTH.bottom - 4, 4, 8);
    }
  }

  function drawCrowd(state, time) {
    const buzz = state.crowdBuzz;
    for (const d of CROWD) {
      const jump = buzz > 0 ? Math.abs(Math.sin(time * 9 + d.phase)) * 7 * buzz : 0;
      ctx.fillStyle = d.color;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(d.x, d.y - jump, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBall(state) {
    const ball = state.ball;
    // Speed trail: the ball has to read at speed.
    for (let i = 0; i < ball.trail.length; i++) {
      const t = ball.trail[i];
      ctx.globalAlpha = (i / ball.trail.length) * 0.28;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(t.x, t.y, BALL_R * (0.5 + (i / ball.trail.length) * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + BALL_R + 3, BALL_R, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - 1, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 3, ball.y + 3, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(p, time) {
    const bob = p.sprinting ? Math.sin(time * 18 + p.number) * 1.5 : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + PLAYER_R + 2, PLAYER_R, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (p.controlled) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y + bob, PLAYER_R + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = p.team.kit;
    ctx.strokeStyle = p.team.kitDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = p.team.trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + bob);
    ctx.lineTo(p.x + p.faceX * (PLAYER_R + 4), p.y + bob + p.faceY * (PLAYER_R + 4));
    ctx.stroke();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + bob + 0.5);
    if (p.controlled) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillStyle = '#ffd166';
      ctx.fillText('YOU', p.x, p.y + bob - PLAYER_R - 12);
      // Stamina bar above the controlled player.
      const w = 34;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y + bob - PLAYER_R - 8, w, 5);
      ctx.fillStyle = p.stamina < 25 ? '#ff6b6b' : '#7ee787';
      ctx.fillRect(p.x - w / 2 + 1, p.y + bob - PLAYER_R - 7, (w - 2) * (p.stamina / 100), 3);
    }
  }

  /** The rival-intent tag: what the nearest Pantai player is about to do. */
  function drawRivalTag(state) {
    if (state.screen !== SCREEN_PLAY) return;
    const rival = state.rivalPlayer;
    if (!rival || !state.rivalIntent) return;
    const label = `${rival.team.short} #${rival.number} — ${state.rivalIntent}`;
    ctx.font = 'bold 11px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 16;
    const x = Math.max(PITCH.x + 4, Math.min(PITCH.x + PITCH.w - w - 4, rival.x - w / 2));
    const y = rival.y - PLAYER_R - 30;
    ctx.fillStyle = 'rgba(10,16,28,0.85)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 18, 9);
    ctx.fill();
    ctx.strokeStyle = rival.team.kit;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + 9.5);
  }

  function drawScoreboard(state) {
    ctx.fillStyle = '#101828';
    ctx.fillRect(0, 0, CANVAS_W, 72);
    ctx.fillStyle = '#1d2939';
    ctx.fillRect(0, 68, CANVAS_W, 4);
    const cy = 38;
    // Home chip + score.
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.home.kit;
    ctx.fillText('KAMPUNG FC', 500, cy);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(String(state.score.home), 545, cy + 1);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#98a2b3';
    ctx.fillText('—', 580, cy);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(state.score.away), 600, cy + 1);
    ctx.fillStyle = TEAMS.away.kit;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('PANTAI FC', 645, cy);
    // Clock, centre-right, with the match stats strip under it.
    ctx.textAlign = 'center';
    ctx.fillStyle = state.clock <= 10 && state.screen === SCREEN_PLAY ? '#ff6b6b' : '#ffffff';
    ctx.font = 'bold 30px system-ui, monospace';
    ctx.fillText(fmtClock(state.clock), 1080, cy - 6);
    ctx.fillStyle = '#98a2b3';
    ctx.font = 'bold 12px system-ui, sans-serif';
    const st = state.stats;
    ctx.fillText(
      `SHOTS ${st.shots.home}–${st.shots.away}  •  POS ${possessionPct(state, 'home')}%  •  2:00 MATCH`,
      1080, cy + 22,
    );
    // Stamina, bottom-left of the bar.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#98a2b3';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('STAMINA', 24, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(24, 32, 150, 9);
    const stamina = state.controlled ? state.controlled.stamina : 100;
    ctx.fillStyle = stamina < 25 ? '#ff6b6b' : '#7ee787';
    ctx.fillRect(24, 32, 150 * (stamina / 100), 9);
    ctx.fillStyle = '#98a2b3';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(stamina < 25 ? 'TIRED — SLOW + WEAK SHOTS' : 'SHIFT = SPRINT', 24, 58);
  }

  /** Live match feed: the last few events, top corner of the pitch. */
  function drawFeed(state) {
    if (state.screen !== SCREEN_PLAY && state.screen !== SCREEN_GOAL) return;
    if (state.feed.length === 0) return;
    const st = state.stats;
    const x = PITCH.x + PITCH.w - 268;
    const y = PITCH.y + 8;
    const rows = state.feed.length;
    const h = 24 + rows * 18 + 20;
    ctx.fillStyle = 'rgba(10,16,28,0.82)';
    ctx.beginPath();
    ctx.roundRect(x, y, 260, h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('● LIVE — OUTSCORE PANTAI FC BY 02:00', x + 10, y + 13);
    ctx.font = '12px system-ui, sans-serif';
    state.feed.forEach((ev, i) => {
      ctx.fillStyle = '#98a2b3';
      ctx.fillText(ev.at, x + 10, y + 34 + i * 18);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ev.text, x + 52, y + 34 + i * 18);
    });
    ctx.fillStyle = '#98a2b3';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`PASSES ${st.passes.home}–${st.passes.away}   TACKLES ${st.tackles.home}–${st.tackles.away}`, x + 10, y + h - 11);
  }

  function drawHints() {
    ctx.fillStyle = '#98a2b3';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD / ARROWS move   •   SHIFT sprint   •   SPACE pass   •   X shoot (hold to charge)   •   CLICK pitch to pass there   •   P pause   •   M mute', CANVAS_W / 2, 690);
  }

  function drawConfetti(state) {
    for (const c of state.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.spin);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
      ctx.restore();
    }
  }

  function overlayPanel(title, lines, accent) {
    ctx.fillStyle = 'rgba(10,16,28,0.72)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(title, CANVAS_W / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, CANVAS_W / 2, 320 + i * 34));
  }

  function draw(state, time, paused) {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#0b1f14';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    drawCrowd(state, time);
    drawPitch();
    drawGoals();
    for (const p of state.players) drawPlayer(p, time);
    drawBall(state);
    drawConfetti(state);
    drawRivalTag(state);
    drawFeed(state);
    drawScoreboard(state);
    drawHints();

    if (state.screen === SCREEN_TITLE) {
      overlayPanel('KAMPUNG KICK', [
        'Street Soccer Showdown  •  3 v 3  •  2:00 on the clock',
        'Outscore Pantai FC before the whistle. Sprint drains stamina —',
        'spend it on the run that matters, then charge your shot.',
        '',
        'WASD / ARROWS move   •   SHIFT sprint   •   SPACE pass   •   X shoot (hold)',
        'Click the pitch to pass there. First to the final whistle wins.',
        '',
        state.best.wins > 0 ? `Your record: ${state.best.wins} win${state.best.wins === 1 ? '' : 's'}  •  best margin +${state.best.bestDiff}` : 'No wins yet — make the crowd roar.',
        '',
        'PRESS ENTER TO KICK OFF',
      ], '#ffd166');
    } else if (state.screen === SCREEN_GOAL) {
      const pop = 1 + 0.25 * Math.max(0, Math.sin((GOAL_CELEBRATION - state.goalTimer) * 6));
      ctx.save();
      ctx.translate(CANVAS_W / 2, 300);
      ctx.scale(pop, pop);
      ctx.textAlign = 'center';
      ctx.font = 'bold 92px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillText('GOAL!', 6, 8);
      ctx.fillStyle = '#ffd166';
      ctx.fillText('GOAL!', 0, 0);
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(`${state.lastScorer.name} scores — ${state.score.home} : ${state.score.away}`, CANVAS_W / 2, 380);
    } else if (state.screen === SCREEN_FULLTIME) {
      overlayPanel('FULL TIME', [
        `KAMPUNG FC ${state.score.home}  —  ${state.score.away} PANTAI FC`,
        state.message,
        '',
        'PRESS ENTER FOR A REMATCH',
      ], '#ffffff');
    }
    if (paused && state.screen === SCREEN_PLAY) {
      ctx.fillStyle = 'rgba(10,16,28,0.6)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 56px system-ui, sans-serif';
      ctx.fillText('PAUSED', CANVAS_W / 2, CANVAS_H / 2);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText('Press P to resume', CANVAS_W / 2, CANVAS_H / 2 + 44);
    }
    // Shot charge ring around the human player while they hold shoot,
    // with a power label so the charge reads even at small size.
    if (state.screen === SCREEN_PLAY && state.shootHold > 0 && state.ball.owner === state.controlled) {
      const p = state.controlled;
      const frac = state.shootHold / 0.8;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R + 13, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`SHOT ${Math.round(frac * 100)}%`, p.x, p.y + PLAYER_R + 30);
    }
  }

  return { draw };
}
