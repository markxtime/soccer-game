// The match itself: clock, halves, kickoffs, goals, throw-ins, corners, tackles,
// traps and the score. No drawing and no browser in here: step() advances one
// fixed step and returns what happened as bit flags, so the caller can whistle,
// cheer and announce without the match knowing about screens or sound.

import { MATCH, PITCH, PITCH_CENTER } from './config.js';
import { createRandom } from './random.js';
import {
  OUT_BEHIND_LEFT,
  OUT_BEHIND_RIGHT,
  OUT_GOAL_LEFT,
  OUT_GOAL_RIGHT,
  OUT_NONE,
  OUT_THROW,
  canTrap,
  carryBall,
  createBall,
  giveBall,
  nudgeBall,
  passBall,
  placeBall,
  shootBall,
  updateBall,
} from './ball.js';
import { bestPassTarget, decideTeam, pickShotTarget } from './ai.js';
import {
  createTeam,
  movePlayer,
  nearestOutfield,
  ownGoal,
  placeForKickoff,
  runSpeed,
  spendStamina,
  tickCooldowns,
  tryTackle,
} from './players.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALF = 'half';
export const PHASE_FULL = 'full';

export const EVENT_GOAL = 1;
export const EVENT_HALF = 2;
export const EVENT_FULL = 4;
export const EVENT_KICK = 8;
export const EVENT_SAVE = 16;
export const EVENT_RESTART = 32;
export const EVENT_TACKLE = 64;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createMatch(seed) {
  const random = createRandom(seed);
  const home = createTeam('home', true, random);
  const away = createTeam('away', false, random);
  const ball = createBall();
  const state = {
    home,
    away,
    ball,
    phase: PHASE_TITLE,
    half: 1,
    clock: MATCH.halfSeconds,
    controlled: null,
    goalTimer: 0,
    halfTimer: 0,
    deadBall: 0,
    deadBallLabel: '',
    scorer: null,
    excitement: 0,
    kickoffTeam: 'home',
    stats: {
      home: { goals: 0, shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0 },
      away: { goals: 0, shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0 },
    },
    possession: { home: 0, away: 0 },
  };

  placeForKickoff(home, away, 'home');
  placeBall(ball, PITCH_CENTER.x, PITCH_CENTER.y);
  state.controlled = home.players[4];

  /** Put the ball at a spot and hand it to the nearest player of `teamId`. */
  function restartWith(teamId, x, y, label) {
    const team = teamId === 'home' ? home : away;
    const taker = nearestOutfield(team, x, y);
    taker.x = clamp(x, PITCH.left + 20, PITCH.right - 20);
    taker.y = clamp(y, PITCH.top + 20, PITCH.bottom - 20);
    taker.vx = 0;
    taker.vy = 0;
    placeBall(ball, taker.x, taker.y);
    giveBall(ball, taker);
    state.deadBall = MATCH.deadBallPause;
    state.deadBallLabel = label;
    if (teamId === 'home') state.controlled = taker;
    return EVENT_RESTART;
  }

  function kickOff(teamId) {
    state.kickoffTeam = teamId;
    placeForKickoff(home, away, teamId);
    const kicking = teamId === 'home' ? home : away;
    placeBall(ball, PITCH_CENTER.x, PITCH_CENTER.y);
    giveBall(ball, kicking.players[4]);
    state.deadBall = 0;
    state.deadBallLabel = '';
    if (teamId === 'home') state.controlled = kicking.players[4];
    else state.controlled = nearestOutfield(home, ball.x, ball.y);
  }

  function scoreGoal(scoringTeamId) {
    const scoring = scoringTeamId === 'home' ? home : away;
    scoring.goals += 1;
    state.stats[scoringTeamId].goals += 1;
    state.scorer = scoringTeamId;
    state.phase = PHASE_GOAL;
    state.goalTimer = MATCH.goalCelebration;
    state.excitement = 1;
    // Park the ball in the net while the crowd celebrates.
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return EVENT_GOAL;
  }

  function endHalf() {
    if (state.half === 1) {
      state.half = 2;
      state.phase = PHASE_HALF;
      state.halfTimer = MATCH.halfTimeBreak;
      home.attacksRight = !home.attacksRight;
      away.attacksRight = !away.attacksRight;
      return EVENT_HALF;
    }
    state.phase = PHASE_FULL;
    return EVENT_FULL;
  }

  function handleOutOfBounds(out) {
    const lastTouch = ball.lastTouch || 'home';
    const other = lastTouch === 'home' ? 'away' : 'home';
    if (out === OUT_THROW) {
      const x = clamp(ball.x, PITCH.left + 30, PITCH.right - 30);
      const y = ball.y <= PITCH_CENTER.y ? PITCH.top + 2 : PITCH.bottom - 2;
      return restartWith(other, x, y, 'THROW-IN');
    }
    // Behind a goal: the team defending that end takes a goal kick unless the
    // other side touched it last, in which case it is a corner.
    const leftEnd = out === OUT_BEHIND_LEFT;
    const defending = (leftEnd && home.attacksRight) || (!leftEnd && !home.attacksRight) ? 'home' : 'away';
    const attacking = defending === 'home' ? 'away' : 'home';
    const goalX = leftEnd ? PITCH.left : PITCH.right;
    if (lastTouch === attacking) {
      const cornerY = ball.y <= PITCH_CENTER.y ? PITCH.top + 14 : PITCH.bottom - 14;
      const cornerX = leftEnd ? PITCH.left + 14 : PITCH.right - 14;
      return restartWith(attacking, cornerX, cornerY, 'CORNER');
    }
    const kickX = leftEnd ? PITCH.left + 120 : PITCH.right - 120;
    return restartWith(defending, kickX, PITCH_CENTER.y, 'GOAL KICK');
  }

  function userPass(clickPoint) {
    const carrier = state.controlled;
    if (!carrier || ball.owner !== carrier) return;
    const team = home;
    let target = null;
    if (clickPoint) {
      let best = null;
      let bestDist = 130;
      for (const mate of team.players) {
        if (mate === carrier || mate.role === 'GK') continue;
        const d = Math.hypot(mate.x - clickPoint.x, mate.y - clickPoint.y);
        if (d < bestDist) {
          bestDist = d;
          best = mate;
        }
      }
      if (best) target = best;
    }
    if (!target) target = bestPassTarget(team, carrier, away);
    if (target) {
      state.stats.home.passes += 1;
      passBall(ball, carrier, target, target);
      state.controlled = target;
    } else if (clickPoint) {
      state.stats.home.passes += 1;
      passBall(ball, carrier, clickPoint, null);
    }
  }

  function userShoot() {
    const carrier = state.controlled;
    if (!carrier || ball.owner !== carrier) return;
    const keeper = away.players[0];
    const target = pickShotTarget(home, keeper);
    const dist = Math.hypot(target.x - carrier.x, target.y - carrier.y);
    const power = clamp(1 - dist / 900, 0.35, 1);
    let nearestFoe = Infinity;
    for (const foe of away.players) nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - carrier.x, foe.y - carrier.y));
    const spread = dist * 0.12 + (nearestFoe < 60 ? 25 : 0);
    state.stats.home.shots += 1;
    shootBall(ball, carrier, target.x, target.y, power, spread, random);
  }

  function applyOrders(orders) {
    for (const order of orders) {
      const player = order.player;
      if (ball.owner !== player) continue;
      const team = player.team === 'home' ? home : away;
      const foes = player.team === 'home' ? away : home;
      if (order.type === 'shoot') {
        const keeper = foes.players[0];
        const target = pickShotTarget(team, keeper);
        const dist = Math.hypot(target.x - player.x, target.y - player.y);
        let nearestFoe = Infinity;
        for (const foe of foes.players) nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - player.x, foe.y - player.y));
        const spread = dist * 0.12 + (nearestFoe < 60 ? 25 : 0);
        state.stats[player.team].shots += 1;
        shootBall(ball, player, target.x, target.y, clamp(1 - dist / 900, 0.35, 1), spread, random);
      } else if (order.type === 'pass' && order.target) {
        state.stats[player.team].passes += 1;
        passBall(ball, player, order.target, order.target);
      }
    }
  }

  function switchControlIfNeeded() {
    if (ball.owner && ball.owner.team === 'home' && ball.owner.role !== 'GK') {
      state.controlled = ball.owner;
      return;
    }
    if (!ball.owner) {
      const near = nearestOutfield(home, ball.x, ball.y);
      if (near && (!state.controlled || Math.hypot(state.controlled.x - ball.x, state.controlled.y - ball.y) > 260)) {
        state.controlled = near;
      }
    }
  }

  function stepPlay(dt, input) {
    let events = 0;
    state.clock = Math.max(0, state.clock - dt);
    state.excitement = Math.max(0, state.excitement - 0.22 * dt);

    if (state.deadBall > 0) {
      state.deadBall -= dt;
      if (ball.owner) carryBall(ball, ball.owner);
      return events;
    }

    // The player's own footballer.
    const controlled = state.controlled;
    if (controlled) {
      const sprint = spendStamina(controlled, input.sprint, input.move.x !== 0 || input.move.y !== 0, dt);
      const speed = runSpeed(controlled, sprint);
      if (input.move.x !== 0 || input.move.y !== 0) {
        movePlayer(controlled, { x: controlled.x + input.move.x * 100, y: controlled.y + input.move.y * 100 }, speed, dt);
      } else {
        controlled.vx *= Math.max(0, 1 - 10 * dt);
        controlled.vy *= Math.max(0, 1 - 10 * dt);
        controlled.x += controlled.vx * dt;
        controlled.y += controlled.vy * dt;
      }
      if (input.click) {
        const clicked = nearestOutfield(home, input.click.x, input.click.y);
        if (ball.owner === controlled) userPass(input.click);
        else if (clicked && Math.hypot(clicked.x - input.click.x, clicked.y - input.click.y) < 60) state.controlled = clicked;
      } else if (input.pass) {
        userPass(null);
      }
      if (input.shoot) userShoot();
    }

    // Both teams' brains, then the ball.
    const orders = [];
    decideTeam(home, away, ball, dt, controlled, orders);
    decideTeam(away, home, ball, dt, null, orders);
    applyOrders(orders);

    if (ball.owner) {
      carryBall(ball, ball.owner);
      state.possession[ball.owner.team] += dt;
      // Tackles: an opponent leaning on the carrier wins it back.
      const carrier = ball.owner;
      const foes = carrier.team === 'home' ? away : home;
      for (const foe of foes.players) {
        if (foe.role === 'GK') continue;
        if (tryTackle(foe, carrier, dt)) {
          state.stats[foe.team].tackles += 1;
          giveBall(ball, foe);
          events |= EVENT_TACKLE;
          break;
        }
      }
    } else {
      const out = updateBall(ball, dt, null);
      if (out === OUT_GOAL_LEFT || out === OUT_GOAL_RIGHT) {
        const scorer = (out === OUT_GOAL_LEFT) === home.attacksRight ? 'away' : 'home';
        state.stats[scorer].onTarget += 1;
        return events | scoreGoal(scorer);
      }
      if (out !== OUT_NONE) {
        events |= handleOutOfBounds(out);
      } else {
        // Traps and saves on a loose ball.
        for (const team of [home, away]) {
          for (const player of team.players) {
            if (canTrap(ball, player)) {
              const prevOwner = ball.lastTouch;
              giveBall(ball, player);
              if (prevOwner && prevOwner === player.team) {
                state.stats[player.team].passesDone += 1;
              }
              events |= EVENT_KICK;
              break;
            }
            // A goalkeeper smothers a fast shot on the goal it defends.
            if (player.role === 'GK' && ball.z < 30) {
              const goal = ownGoal(team);
              const headingToGoal = (goal.x > PITCH_CENTER.x && ball.vx > 200) || (goal.x < PITCH_CENTER.x && ball.vx < -200);
              const dist = Math.hypot(player.x - ball.x, player.y - ball.y);
              if (headingToGoal && dist < 46) {
                const wasShot = ball.shot;
                const shooter = ball.lastTouch;
                giveBall(ball, player);
                if (wasShot) {
                  events |= EVENT_SAVE;
                  if (shooter) state.stats[shooter].onTarget += 1;
                }
                break;
              }
            }
          }
          if (ball.owner) break;
        }
      }
    }

    for (const team of [home, away]) {
      for (const player of team.players) tickCooldowns(player, dt);
    }

    switchControlIfNeeded();
    if (state.clock <= 0) events |= endHalf();
    return events;
  }

  /**
   * One fixed step. `input` is { move: {x, y}, sprint, pass, shoot, click } and is
   * only read while the ball is live. Returns bit flags of what happened.
   */
  function step(dt, input) {
    if (state.phase === PHASE_GOAL) {
      state.goalTimer -= dt;
      state.excitement = Math.max(0.4, state.excitement - 0.12 * dt);
      if (state.goalTimer <= 0) {
        if (state.clock <= 0) return endHalf();
        kickOff(state.scorer === 'home' ? 'away' : 'home');
        state.phase = PHASE_PLAY;
      }
      return 0;
    }
    if (state.phase === PHASE_HALF) {
      state.halfTimer -= dt;
      if (state.halfTimer <= 0) {
        state.clock = MATCH.halfSeconds;
        kickOff('away');
        state.phase = PHASE_PLAY;
      }
      return 0;
    }
    if (state.phase !== PHASE_PLAY) return 0;
    return stepPlay(dt, input || { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, click: null });
  }

  function startMatch() {
    state.phase = PHASE_PLAY;
    state.half = 1;
    state.clock = MATCH.halfSeconds;
    state.excitement = 0;
    home.goals = 0;
    away.goals = 0;
    home.attacksRight = true;
    away.attacksRight = false;
    for (const team of [home, away]) {
      for (const key of Object.keys(state.stats[team.id])) state.stats[team.id][key] = 0;
    }
    state.possession.home = 0;
    state.possession.away = 0;
    kickOff('home');
  }

  function clockText() {
    const total = Math.ceil(state.clock);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  function halfText() {
    if (state.phase === PHASE_FULL) return 'FULL TIME';
    return state.half === 1 ? '1ST HALF' : '2ND HALF';
  }

  return {
    state,
    step,
    startMatch,
    kickOff,
    clockText,
    halfText,
    userPass,
    userShoot,
  };
}
