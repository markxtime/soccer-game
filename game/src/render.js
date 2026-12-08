// Everything the eye sees, drawn on one canvas: the striped pitch with its markings,
// the goals and nets, the crowd in the stands, the two teams in readable kits, the
// ball with its shadow, the scoreboard, and the title, goal, half-time and full-time
// overlays. The renderer only reads match state; it never changes it.

import { CROWD, FONT, GOAL, PALETTE, PITCH, PITCH_CENTER, PLAYER, VIEW } from './config.js';
import { PHASE_GOAL, PHASE_HALF, PHASE_TITLE } from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_FULL = 'full';

const CROWD_COLOURS = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0', '#a78bfa', '#fb923c'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  // The crowd is seeded once: the same seat always wears the same colour.
  const crowd = [];
  for (let row = 0; row < CROWD.rowsTop; row += 1) {
    for (let col = 0; col < CROWD.cols; col += 1) {
      crowd.push({
        x: 60 + col * ((VIEW.width - 120) / CROWD.cols) + random() * 8,
        y: 30 + row * 18,
        colour: CROWD_COLOURS[Math.floor(random() * CROWD_COLOURS.length)],
        phase: random() * Math.PI * 2,
      });
    }
  }
  for (let row = 0; row < CROWD.rowsBottom; row += 1) {
    for (let col = 0; col < CROWD.cols; col += 1) {
      crowd.push({
        x: 60 + col * ((VIEW.width - 120) / CROWD.cols) + random() * 8,
        y: VIEW.height - 34 - row * 18,
        colour: CROWD_COLOURS[Math.floor(random() * CROWD_COLOURS.length)],
        phase: random() * Math.PI * 2,
      });
    }
  }

  function drawCrowd(state, now) {
    const jump = state.excitement;
    for (const fan of crowd) {
      const bounce = jump > 0.05 ? Math.abs(Math.sin(now * 0.012 + fan.phase)) * 12 * jump : 0;
      ctx.fillStyle = fan.colour;
      ctx.beginPath();
      ctx.arc(fan.x, fan.y - bounce, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawConfetti(now) {
    for (let i = 0; i < 90; i += 1) {
      const t = (now / 900 + i * 0.37) % 1;
      ctx.fillStyle = CROWD_COLOURS[i % CROWD_COLOURS.length];
      ctx.fillRect(120 + ((i * 137) % 1040), 120 + t * 420, 6, 4);
    }
  }

  function drawPitch() {
    ctx.fillStyle = PALETTE.grassA;
    ctx.fillRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Mowing stripes.
    ctx.fillStyle = PALETTE.grassB;
    const stripeW = (PITCH.right - PITCH.left) / 12;
    for (let i = 0; i < 12; i += 2) {
      ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW, PITCH.bottom - PITCH.top);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH_CENTER.x, PITCH.top);
    ctx.lineTo(PITCH_CENTER.x, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_CENTER.x, PITCH_CENTER.y, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH_CENTER.x, PITCH_CENTER.y, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [1, -1]) {
      const gx = side === 1 ? PITCH.left : PITCH.right;
      const dir = side === 1 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), PITCH_CENTER.y - 130, 150, 260);
      ctx.strokeRect(Math.min(gx, gx + dir * 60), PITCH_CENTER.y - 78, 60, 156);
      ctx.beginPath();
      ctx.arc(gx + dir * 150, PITCH_CENTER.y, 78, side === 1 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 1 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [PITCH.top, PITCH.bottom]) {
        ctx.beginPath();
        ctx.arc(gx, cy, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [1, -1]) {
      const gx = side === 1 ? PITCH.left : PITCH.right;
      const outer = side === 1 ? gx - GOAL.depth : gx + GOAL.depth;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(Math.min(gx, outer), PITCH_CENTER.y - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let y = PITCH_CENTER.y - GOAL.halfHeight; y <= PITCH_CENTER.y + GOAL.halfHeight; y += 12) {
        ctx.beginPath();
        ctx.moveTo(Math.min(gx, outer), y);
        ctx.lineTo(Math.max(gx, outer), y);
        ctx.stroke();
      }
      for (let x = Math.min(gx, outer); x <= Math.max(gx, outer); x += 10) {
        ctx.beginPath();
        ctx.moveTo(x, PITCH_CENTER.y - GOAL.halfHeight);
        ctx.lineTo(x, PITCH_CENTER.y + GOAL.halfHeight);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = PALETTE.post;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, PITCH_CENTER.y - GOAL.halfHeight);
      ctx.lineTo(gx, PITCH_CENTER.y + GOAL.halfHeight);
      ctx.stroke();
    }
  }

  function drawPlayer(player, isControlled, now) {
    const team = player.team === 'home' ? '#2563eb' : '#dc2626';
    const dark = player.team === 'home' ? '#1e40af' : '#991b1b';
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + PLAYER.radius * 0.85, PLAYER.radius * 0.9, PLAYER.radius * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled player's ring and direction tick.
    if (isControlled) {
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(player.x + player.faceX * (PLAYER.radius + 2), player.y + player.faceY * (PLAYER.radius + 2));
      ctx.lineTo(player.x + player.faceX * (PLAYER.radius + 12), player.y + player.faceY * (PLAYER.radius + 12));
      ctx.stroke();
    }
    // Body: shirt with sleeves, head, number.
    const bob = Math.hypot(player.vx, player.vy) > 30 ? Math.sin(now * 0.03 + player.index) * 1.5 : 0;
    ctx.fillStyle = team;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob, PLAYER.radius, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = player.skin;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob - 4, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + bob + 6);
    // Stamina bar under the controlled player.
    if (isControlled) {
      const w = 44;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, player.x - w / 2, player.y + PLAYER.radius + 10, w, 6, 3);
      ctx.fill();
      ctx.fillStyle = player.stamina > 30 ? '#4ade80' : '#f87171';
      roundRect(ctx, player.x - w / 2 + 1, player.y + PLAYER.radius + 11, (w - 2) * (player.stamina / 100), 4, 2);
      ctx.fill();
    }
  }

  function drawBall(ball) {
    const shadowScale = Math.max(0.35, 1 - ball.z / 220);
    const shadowAlpha = 0.35 * shadowScale;
    ctx.fillStyle = `rgba(0,0,0,${shadowAlpha})`;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, 9 * shadowScale + 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, by, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Pentagon patches so the ball still reads at speed.
    ctx.fillStyle = PALETTE.ballPatch;
    ctx.beginPath();
    ctx.arc(ball.x - 2, by - 2, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 3.5, by + 2.5, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 1, by - 4.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(match, clockText, halfText) {
    const state = match.state;
    const w = 430;
    const h = 64;
    const x = (VIEW.width - w) / 2;
    const y = 8;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#93c5fd';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('AZURE', x + 78, y + h / 2);
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('CRIMSON', x + w - 78, y + h / 2);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(`${state.home.goals}  -  ${state.away.goals}`, x + w / 2, y + h / 2 - 8);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(`${clockText}   ${halfText}`, x + w / 2, y + h - 15);
  }

  function drawHints() {
    ctx.fillStyle = 'rgba(10,16,30,0.72)';
    roundRect(ctx, 12, VIEW.height - 34, 560, 24, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD / arrows move   •   Space pass   •   K shoot   •   Shift sprint   •   Click: pass / switch   •   P pause   •   M mute', 22, VIEW.height - 22);
  }

  function drawDeadBallLabel(state) {
    if (state.deadBall <= 0 || !state.deadBallLabel) return;
    ctx.fillStyle = 'rgba(10,16,30,0.8)';
    roundRect(ctx, VIEW.width / 2 - 90, 92, 180, 34, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.deadBallLabel, VIEW.width / 2, 110);
  }

  function drawGoalBanner(state, now) {
    const scoring = state.scorer === 'home' ? state.home : state.away;
    ctx.fillStyle = 'rgba(10,16,30,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawConfetti(now);
    ctx.fillStyle = PALETTE.banner;
    roundRect(ctx, VIEW.width / 2 - 260, 250, 520, 110, 16);
    ctx.fill();
    ctx.fillStyle = PALETTE.bannerText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('GOAL!', VIEW.width / 2, 292);
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText(`${scoring.info.fullName}  ${state.home.goals} - ${state.away.goals}`, VIEW.width / 2, 336);
  }

  function drawHalfBanner(state, clockText) {
    ctx.fillStyle = 'rgba(10,16,30,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, VIEW.width / 2 - 280, 250, 560, 120, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, VIEW.width / 2 - 280, 250, 560, 120, 16);
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText('HALF TIME', VIEW.width / 2, 292);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(`Azure ${state.home.goals}  -  ${state.away.goals} Crimson`, VIEW.width / 2, 338);
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(8,12,24,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 72px ${FONT}`;
    ctx.fillText('KICKOFF CLASH', VIEW.width / 2, 210);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText('Azure FC  vs  Crimson Rovers  •  2-minute match', VIEW.width / 2, 268);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `19px ${FONT}`;
    ctx.fillText('You play in blue. Move with WASD or the arrow keys, pass with Space,', VIEW.width / 2, 330);
    ctx.fillText('shoot with K, sprint with Shift. Click the pitch to pass there, or click', VIEW.width / 2, 358);
    ctx.fillText('a teammate to pass to them. Outplay the reds before the whistle.', VIEW.width / 2, 386);
    ctx.fillStyle = PALETTE.banner;
    roundRect(ctx, VIEW.width / 2 - 220, 420, 440, 56, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.bannerText;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('Press SPACE or CLICK to kick off', VIEW.width / 2, 449);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('Passing, pressing, shooting and stamina all matter — build the move, don\'t chase the ball.', VIEW.width / 2, 510);
  }

  function drawFullTime(state) {
    ctx.fillStyle = 'rgba(8,12,24,0.68)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const home = state.home.goals;
    const away = state.away.goals;
    const verdict = home > away ? 'AZURE WIN!' : home < away ? 'CRIMSON WIN!' : 'IT\'S A DRAW!';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 58px ${FONT}`;
    ctx.fillText('FULL TIME', VIEW.width / 2, 180);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 76px ${FONT}`;
    ctx.fillText(`${home}  -  ${away}`, VIEW.width / 2, 262);
    ctx.fillStyle = home === away ? PALETTE.text : PALETTE.banner;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(verdict, VIEW.width / 2, 322);
    const s = state.stats;
    const possTotal = Math.max(1, state.possession.home + state.possession.away);
    const possHome = Math.round((state.possession.home / possTotal) * 100);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(`Shots   Azure ${s.home.shots}  •  Crimson ${s.away.shots}`, VIEW.width / 2, 388);
    ctx.fillText(`Passes   Azure ${s.home.passesDone}/${s.home.passes}  •  Crimson ${s.away.passesDone}/${s.away.passes}`, VIEW.width / 2, 420);
    ctx.fillText(`Tackles   Azure ${s.home.tackles}  •  Crimson ${s.away.tackles}        Possession   ${possHome}% - ${100 - possHome}%`, VIEW.width / 2, 452);
    ctx.fillStyle = PALETTE.banner;
    roundRect(ctx, VIEW.width / 2 - 150, 490, 300, 52, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.bannerText;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press R to play again', VIEW.width / 2, 517);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,24,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 40);
  }

  /** Paint one frame. `screen` is title, play or full; `paused` overlays the pause card. */
  function draw(match, screen, clockText, halfText, paused, now) {
    const state = match.state;
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawCrowd(state, now);
    drawPitch();
    drawGoals();
    for (const player of state.away.players) drawPlayer(player, false, now);
    for (const player of state.home.players) drawPlayer(player, player === state.controlled && screen === SCREEN_PLAY, now);
    drawBall(state.ball);
    if (screen === SCREEN_PLAY) {
      drawHints();
      drawDeadBallLabel(state);
    }
    if (state.phase === PHASE_GOAL && screen === SCREEN_PLAY) drawGoalBanner(state, now);
    if (state.phase === PHASE_HALF && screen === SCREEN_PLAY) drawHalfBanner(state, clockText);
    if (screen === SCREEN_TITLE) drawTitle(state);
    if (screen === SCREEN_FULL) drawFullTime(state);
    if (paused) drawPaused();
    // The scoreboard stays bright and on top of every overlay.
    drawScoreboard(match, clockText, halfText);
  }

  return { draw };
}
