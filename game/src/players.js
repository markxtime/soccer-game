// The two squads: creation, kickoff formation, running with stamina, and tackling.
// A player is a point with a velocity, a role, a shirt number and a stamina bar; the
// match owns the ball, this module owns the legs.

import { FORMATION, GOAL, PITCH, PITCH_CENTER, PLAYER, TEAMS } from './config.js';

function clampToPitch(player) {
  player.x = Math.min(PITCH.right - PLAYER.radius, Math.max(PITCH.left + PLAYER.radius, player.x));
  player.y = Math.min(PITCH.bottom - PLAYER.radius, Math.max(PITCH.top + PLAYER.radius, player.y));
}

/** Formation spot for a player, mirrored when the team attacks to the left. */
export function formationSpot(team, index) {
  const spot = FORMATION[index];
  const fx = team.attacksRight ? spot.fx : 1 - spot.fx;
  return {
    x: PITCH.left + fx * (PITCH.right - PITCH.left),
    y: PITCH.top + spot.fy * (PITCH.bottom - PITCH.top),
  };
}

export function createTeam(id, attacksRight, random) {
  const info = TEAMS[id];
  const players = FORMATION.map((spot, index) => {
    const at = formationSpot({ attacksRight }, index);
    return {
      team: id,
      index,
      role: spot.role,
      number: index + 1,
      x: at.x,
      y: at.y,
      vx: 0,
      vy: 0,
      faceX: attacksRight ? 1 : -1,
      faceY: 0,
      stamina: PLAYER.staminaMax,
      tackleHold: 0,
      tackleCooldown: 0,
      passTimer: 0,
      pendingPass: null,
      skin: info.skin[Math.floor(random() * info.skin.length)],
    };
  });
  return { id, info, players, attacksRight, goals: 0 };
}

/** Place both teams for a kickoff; the kicking team's forward stands by the ball. */
export function placeForKickoff(home, away, kickingTeamId) {
  for (const team of [home, away]) {
    team.players.forEach((player, index) => {
      const at = formationSpot(team, index);
      player.x = at.x;
      player.y = at.y;
      player.vx = 0;
      player.vy = 0;
      player.faceX = team.attacksRight ? 1 : -1;
      player.faceY = 0;
      player.tackleHold = 0;
      player.tackleCooldown = 0;
    });
  }
  const kicking = kickingTeamId === 'home' ? home : away;
  const forward = kicking.players[4];
  forward.x = PITCH_CENTER.x - (kicking.attacksRight ? 26 : -26);
  forward.y = PITCH_CENTER.y;
  const otherForward = (kickingTeamId === 'home' ? away : home).players[4];
  otherForward.x = PITCH_CENTER.x + (kicking.attacksRight ? 90 : -90);
  otherForward.y = PITCH_CENTER.y + 40;
}

/** The goal a team attacks, as a point on the pitch edge. */
export function attackGoal(team) {
  return team.attacksRight
    ? { x: PITCH.right, y: PITCH_CENTER.y }
    : { x: PITCH.left, y: PITCH_CENTER.y };
}

/** The goal a team defends. */
export function ownGoal(team) {
  return team.attacksRight
    ? { x: PITCH.left, y: PITCH_CENTER.y }
    : { x: PITCH.right, y: PITCH_CENTER.y };
}

/** Steer a player towards `target` at up to `speed`, with smooth acceleration. */
export function movePlayer(player, target, speed, dt) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) {
    player.vx *= Math.max(0, 1 - 10 * dt);
    player.vy *= Math.max(0, 1 - 10 * dt);
  } else {
    const wantX = (dx / dist) * speed;
    const wantY = (dy / dist) * speed;
    player.vx += Math.max(-PLAYER.accel * dt, Math.min(PLAYER.accel * dt, wantX - player.vx));
    player.vy += Math.max(-PLAYER.accel * dt, Math.min(PLAYER.accel * dt, wantY - player.vy));
    player.faceX = dx / dist;
    player.faceY = dy / dist;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  clampToPitch(player);
}

/** How fast a player runs: tired legs are slower, sprinting is faster while it lasts. */
export function runSpeed(player, sprinting) {
  const tired = 0.74 + 0.26 * (player.stamina / PLAYER.staminaMax);
  if (sprinting && player.stamina > PLAYER.staminaSprintMin) return PLAYER.sprintSpeed * tired;
  return PLAYER.walkSpeed * tired;
}

/** Drain stamina while sprinting, recover it while jogging; returns true if sprinting. */
export function spendStamina(player, sprinting, moving, dt) {
  const sprint = sprinting && moving && player.stamina > PLAYER.staminaSprintMin;
  if (sprint) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
  else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
  return sprint;
}

export function tickCooldowns(player, dt) {
  if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
}

/**
 * A defender leaning on the ball carrier: hold contact for PLAYER.tackleHold seconds
 * and the ball is won. Returns true on a successful tackle.
 */
export function tryTackle(defender, carrier, dt) {
  if (defender.tackleCooldown > 0 || defender.team === carrier.team) return false;
  const dist = Math.hypot(defender.x - carrier.x, defender.y - carrier.y);
  if (dist > PLAYER.tackleRadius + PLAYER.radius) {
    defender.tackleHold = 0;
    return false;
  }
  defender.tackleHold += dt;
  if (defender.tackleHold >= PLAYER.tackleHold) {
    defender.tackleHold = 0;
    defender.tackleCooldown = PLAYER.tackleCooldown;
    return true;
  }
  return false;
}

/** The outfield player of `team` nearest to a point (goalkeepers excluded). */
export function nearestOutfield(team, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of team.players) {
    if (player.role === 'GK') continue;
    const dist = Math.hypot(player.x - x, player.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = player;
    }
  }
  return best;
}

/** The player of `team` nearest to a point, goalkeeper included. */
export function nearestPlayer(team, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of team.players) {
    const dist = Math.hypot(player.x - x, player.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = player;
    }
  }
  return best;
}

/** Keep the goalkeeper on the line between the posts, shading towards the ball.
 *  A fast ball heading for the goal it defends makes the keeper dive for the
 *  intercept point instead of shuffling along the line. */
export function guardGoal(keeper, team, ball, dt) {
  const ownGoalX = team.attacksRight ? PITCH.left : PITCH.right;
  const lineX = team.attacksRight ? PITCH.left + 26 : PITCH.right - 26;
  const ballY = Math.min(PITCH_CENTER.y + GOAL.halfHeight - 10, Math.max(PITCH_CENTER.y - GOAL.halfHeight + 10, ball.y));
  const distToBall = Math.hypot(ball.x - keeper.x, ball.y - keeper.y);
  const distToGoalLine = Math.abs(ball.x - ownGoalX);
  // A fast ball heading for the goal makes the keeper dive — but keepers guess:
  // they dive at where the ball is now, not a perfect intercept, and only react
  // once the shot is close enough to read.
  const flyingAtGoal = !ball.owner && ball.z < 30 && distToGoalLine < 320
    && ((ownGoalX < PITCH_CENTER.x && ball.vx < -300) || (ownGoalX > PITCH_CENTER.x && ball.vx > 300));
  // Rush out only for a loose ball threatening the goal: never chase one across
  // the pitch and leave the net empty.
  const looseNearGoal = !ball.owner && ball.z < 30 && Math.abs(ball.x - ownGoalX) < 220 && distToBall < 130;
  if (flyingAtGoal) {
    const diveY = Math.min(PITCH_CENTER.y + GOAL.halfHeight, Math.max(PITCH_CENTER.y - GOAL.halfHeight, ball.y));
    movePlayer(keeper, { x: ownGoalX, y: diveY }, PLAYER.sprintSpeed, dt);
  } else if (looseNearGoal) {
    movePlayer(keeper, { x: ball.x, y: ball.y }, PLAYER.sprintSpeed, dt);
  } else {
    movePlayer(keeper, { x: lineX, y: ballY }, PLAYER.walkSpeed * 0.85, dt);
  }
}
