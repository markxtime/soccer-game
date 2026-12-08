// The brains of the team nobody controls: pressing, covering, supporting runs,
// dribbling up the pitch, picking a pass and shooting when the goal is there.
// One function per job, so the same code drives the red team and the blue team's
// off-ball players; the controlled player is simply skipped.

import { AI, GOAL, PITCH, PITCH_CENTER, PLAYER } from './config.js';
import { attackGoal, formationSpot, guardGoal, movePlayer, nearestOutfield, runSpeed, spendStamina } from './players.js';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** The teammate most open for a pass from `carrier`: ahead of the ball, unmarked,
 *  far enough away for the pass to be worth making, near enough to reach. */
export function bestPassTarget(team, carrier, opponents, maxDist = Infinity) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === carrier || mate.role === 'GK') continue;
    const forward = attackGoal(team).x > PITCH_CENTER.x ? 1 : -1;
    const progress = (mate.x - carrier.x) * forward;
    if (progress <= 0) continue;
    const dist = Math.hypot(mate.x - carrier.x, mate.y - carrier.y);
    if (dist < 70 || dist > maxDist) continue;
    let nearestFoe = Infinity;
    for (const foe of opponents.players) {
      nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - mate.x, foe.y - mate.y));
    }
    const score = progress * 0.5 + nearestFoe - dist * 0.8;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Pick where to shoot: the far corner from the goalkeeper, low. */
export function pickShotTarget(team, keeper) {
  const goal = attackGoal(team);
  const top = PITCH_CENTER.y - GOAL.halfHeight + 14;
  const bottom = PITCH_CENTER.y + GOAL.halfHeight - 14;
  const farCorner = keeper.y > PITCH_CENTER.y ? top : bottom;
  return { x: goal.x, y: farCorner };
}

/** The ball carrier's decision: shoot, pass or dribble. Returns 'shoot', 'pass' or null. */
export function carrierDecision(team, carrier, opponents, ball) {
  const goal = attackGoal(team);
  const distToGoal = Math.hypot(goal.x - carrier.x, goal.y - carrier.y);
  const angle = Math.abs(Math.atan2(goal.y - carrier.y, goal.x - carrier.x) - Math.atan2(carrier.faceY, carrier.faceX));
  let nearestFoe = Infinity;
  for (const foe of opponents.players) {
    nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - carrier.x, foe.y - carrier.y));
  }
  // Close in, take the snap shot; from further out shoot when the angle is
  // there. Only a defender right on top of the carrier vetoes the shot.
  if (distToGoal < 190 && nearestFoe > 8) return 'shoot';
  if (distToGoal < 260 && angle < AI.shootAngle && nearestFoe > 8) return 'shoot';
  if (distToGoal < AI.shootRange && angle < AI.shootAngle && nearestFoe > 20) return 'shoot';
  if (nearestFoe < AI.passUnderPressure) return 'pass';
  if (distToGoal < AI.shootRange * 0.7 && nearestFoe > 40) return 'shoot';
  return null;
}

/**
 * Drive one team for a step. `controlled` is the player's own footballer (or null
 * for the red team): it is left alone. `orders` collects pass/shoot requests the
 * match turns into ball actions.
 */
export function decideTeam(team, opponents, ball, dt, controlled, orders) {
  const goal = attackGoal(team);
  const carrier = ball.owner && ball.owner.team === team.id ? ball.owner : null;

  for (const player of team.players) {
    if (player === controlled) continue;
    // A wind-up pass dies with the ball: no stale pass fires later.
    if (ball.owner !== player) {
      player.passTimer = 0;
      player.pendingPass = null;
    }
    const speed = runSpeed(player, false);
    spendStamina(player, false, true, dt);

    if (player.role === 'GK') {
      // A goalkeeper who smothers the ball distributes it short, never holds it
      // and never launches it across the press.
      if (carrier === player) {
        const target = bestPassTarget(team, player, opponents, 320);
        if (target) orders.push({ type: 'pass', player, target });
      }
      guardGoal(player, team, ball, dt);
      continue;
    }

    if (carrier === player) {
      if (player.passTimer > 0) {
        // Winding up a pass: slower, and a tackle now kills the pass.
        player.passTimer -= dt;
        if (player.passTimer <= 0 && player.pendingPass) {
          orders.push({ type: 'pass', player, target: player.pendingPass });
          player.pendingPass = null;
        }
      } else {
        const decision = carrierDecision(team, player, opponents, ball);
        if (decision === 'shoot') {
          orders.push({ type: 'shoot', player });
        } else if (decision === 'pass') {
          const target = bestPassTarget(team, player, opponents);
          if (target) {
            player.passTimer = AI.passWindup;
            player.pendingPass = target;
          }
        }
      }
      // Dribble up the pitch, steering around the nearest defender.
      let nearestFoe = null;
      let nearestDist = Infinity;
      for (const foe of opponents.players) {
        const d = Math.hypot(foe.x - player.x, foe.y - player.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestFoe = foe;
        }
      }
      let tx = goal.x;
      let ty = goal.y + (player.y < PITCH_CENTER.y ? 60 : -60);
      if (nearestFoe && nearestDist < AI.dribbleLane) {
        const away = player.y < nearestFoe.y ? -1 : 1;
        ty = clamp(player.y + away * 120, PITCH.top + 30, PITCH.bottom - 30);
        tx = player.x + (goal.x > PITCH_CENTER.x ? 80 : -80);
      }
      movePlayer(player, { x: tx, y: ty }, speed * (player.passTimer > 0 ? 0.55 : 1), dt);
      continue;
    }

    if (carrier) {
      // Our team has the ball: make a supporting run ahead of the carrier.
      const spot = formationSpot(team, player.index);
      const forward = goal.x > PITCH_CENTER.x ? 1 : -1;
      const target = {
        x: clamp(spot.x + forward * 60, PITCH.left + 40, PITCH.right - 40),
        y: clamp(carrier.y + (spot.y - PITCH_CENTER.y) * 0.6, PITCH.top + 30, PITCH.bottom - 30),
      };
      movePlayer(player, target, speed * 0.9, dt);
      continue;
    }

    if (ball.owner) {
      // They have the ball: the nearest outfield player presses, the rest cover.
      const presser = nearestOutfield(team, ball.x, ball.y);
      if (player === presser) {
        movePlayer(player, { x: ball.x, y: ball.y }, PLAYER.sprintSpeed * 0.92, dt);
      } else {
        const spot = formationSpot(team, player.index);
        const between = {
          x: (spot.x + ball.x) / 2,
          y: (spot.y + ball.y) / 2,
        };
        movePlayer(player, between, speed * 0.85, dt);
      }
      continue;
    }

    // Loose ball: the intended receiver runs onto the pass, the nearest
    // outfield player chases anything else, the rest hold shape.
    const chaser = ball.intended && ball.intended.team === team.id
      ? ball.intended
      : nearestOutfield(team, ball.x, ball.y);
    if (player === chaser) {
      const target = ball.intended === player
        ? { x: ball.x + ball.vx * 0.25, y: ball.y + ball.vy * 0.25 }
        : { x: ball.x, y: ball.y };
      movePlayer(player, target, PLAYER.sprintSpeed * 0.95, dt);
    } else {
      const spot = formationSpot(team, player.index);
      movePlayer(player, spot, speed * 0.8, dt);
    }
  }
}
