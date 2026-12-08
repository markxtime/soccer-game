// The ball: a point with height. It rolls with friction, flies with gravity, bounces,
// and is owned by a player, trapped by one, or free. Shots rise; passes travel flat
// and lead their receiver; a goal counts only under the crossbar inside the posts.

import { BALL, GOAL, PITCH, PITCH_CENTER, PLAYER } from './config.js';

export function createBall() {
  return {
    x: PITCH_CENTER.x,
    y: PITCH_CENTER.y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null,
    lastTouch: null,
    shot: false,
    intended: null,
    moving: false,
  };
}

export function placeBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.moving = false;
  ball.shot = false;
  ball.intended = null;
}

/** Stick the ball to its owner's feet, a step ahead of where they run. */
export function carryBall(ball, owner) {
  ball.x = owner.x + owner.faceX * 16;
  ball.y = owner.y + owner.faceY * 16;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = owner;
  ball.moving = false;
}

/** Give the ball to `player` and note who touched it last. */
export function giveBall(ball, player) {
  ball.owner = player;
  ball.lastTouch = player.team;
  ball.intended = null;
  carryBall(ball, player);
}

/** A pass: flat, fast, aimed a little ahead of the receiver's run. */
export function passBall(ball, from, target, receiver) {
  const aimX = receiver ? target.x + receiver.vx * BALL.passLead : target.x;
  const aimY = receiver ? target.y + receiver.vy * BALL.passLead : target.y;
  const dx = aimX - ball.x;
  const dy = aimY - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.lastTouch = from.team;
  ball.shot = false;
  ball.intended = receiver || null;
  ball.vx = (dx / dist) * BALL.passSpeed;
  ball.vy = (dy / dist) * BALL.passSpeed;
  ball.vz = 0;
  ball.moving = true;
}

/** A shot: hard, rising, aimed at a corner of the goal, with a spread that grows
 *  with distance and pressure — close shots are deadly, long ones can miss. */
export function shootBall(ball, from, targetX, targetY, power, spread, random) {
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = BALL.shotSpeed * (0.75 + 0.25 * power);
  const miss = spread ? (random() * 2 - 1) * spread : 0;
  ball.owner = null;
  ball.lastTouch = from.team;
  ball.shot = true;
  ball.intended = null;
  ball.vx = (dx / dist) * speed;
  ball.vy = ((dy + miss) / dist) * speed;
  ball.vz = BALL.shotLift * power;
  ball.moving = true;
}

/** A soft nudge to restart play from a dead ball. */
export function nudgeBall(ball, from, dirX, dirY) {
  ball.owner = null;
  ball.lastTouch = from.team;
  ball.shot = false;
  ball.intended = null;
  ball.vx = dirX * BALL.kickoffNudge;
  ball.vy = dirY * BALL.kickoffNudge;
  ball.vz = 0;
  ball.moving = true;
}

export const OUT_NONE = 0;
export const OUT_GOAL_LEFT = 1;
export const OUT_GOAL_RIGHT = 2;
export const OUT_THROW = 3;
export const OUT_BEHIND_LEFT = 4;
export const OUT_BEHIND_RIGHT = 5;

/**
 * Advance a free ball one step. Returns what happened when it leaves the pitch:
 * a goal in the left or right net, a throw-in, or the ball going behind a goal
 * (the match decides goal kick or corner from who touched it last). Posts bounce
 * the ball back in.
 */
export function updateBall(ball, dt, onBounce) {
  if (ball.owner) return OUT_NONE;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 4 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
    ball.moving = false;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 180 && onBounce) onBounce();
      ball.vz = -ball.vz * BALL.bounce;
      if (Math.abs(ball.vz) < 60) ball.vz = 0;
    }
  }
  const drag = ball.z > 0 ? BALL.airDrag : BALL.rollFriction;
  const damp = Math.exp(-drag * dt);
  ball.vx *= damp;
  ball.vy *= damp;

  const inMouth = Math.abs(ball.y - PITCH_CENTER.y) < GOAL.halfHeight;
  const underBar = ball.z < GOAL.crossbar;

  // Goal lines: inside the mouth and under the bar is a goal; the posts bounce it out.
  if (ball.x < PITCH.left) {
    if (inMouth && underBar) return OUT_GOAL_LEFT;
    if (inMouth && !underBar) return OUT_BEHIND_LEFT;
    if (Math.abs(ball.y - (PITCH_CENTER.y - GOAL.halfHeight)) < 8 || Math.abs(ball.y - (PITCH_CENTER.y + GOAL.halfHeight)) < 8) {
      ball.x = PITCH.left;
      ball.vx = Math.abs(ball.vx) * 0.6;
      return OUT_NONE;
    }
    return OUT_BEHIND_LEFT;
  }
  if (ball.x > PITCH.right) {
    if (inMouth && underBar) return OUT_GOAL_RIGHT;
    if (inMouth && !underBar) return OUT_BEHIND_RIGHT;
    if (Math.abs(ball.y - (PITCH_CENTER.y - GOAL.halfHeight)) < 8 || Math.abs(ball.y - (PITCH_CENTER.y + GOAL.halfHeight)) < 8) {
      ball.x = PITCH.right;
      ball.vx = -Math.abs(ball.vx) * 0.6;
      return OUT_NONE;
    }
    return OUT_BEHIND_RIGHT;
  }
  // Touchlines: throw-ins.
  if (ball.y < PITCH.top) {
    ball.y = PITCH.top;
    return OUT_THROW;
  }
  if (ball.y > PITCH.bottom) {
    ball.y = PITCH.bottom;
    return OUT_THROW;
  }
  return OUT_NONE;
}

/** Can `player` trap the free ball right now? Only when it is slow and low. */
export function canTrap(ball, player) {
  if (ball.owner) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxTrapSpeed || ball.z > 26) return false;
  return Math.hypot(player.x - ball.x, player.y - ball.y) < PLAYER.trapRadius + PLAYER.radius;
}
