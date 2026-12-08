// The screenshot scenes behind ?shot=title|play|goal|end. Each one plays the real
// rules forward from a fresh match for a fixed stretch, steered by a simple autopilot
// (chase the ball, dribble up the pitch, pass when pressed, shoot when close), so
// the frame is what a real game looks like and the same seed always gives the
// same frame. The goal scene waits for a real goal; the end scene plays to the
// full-time whistle.

import { STEP } from './config.js';
import { EVENT_GOAL, PHASE_FULL, PHASE_GOAL, PHASE_PLAY } from './match.js';
import { attackGoal } from './players.js';
import { SCREEN_FULL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 38;
/** The longest a staged scene simulates, in match seconds. */
const SIM_LIMIT_SECONDS = 180;

/** The autopilot's input for one step: chase, dribble, pass under pressure, shoot. */
function autopilot(match) {
  const state = match.state;
  const controlled = state.controlled;
  const ball = state.ball;
  const input = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, click: null };
  if (!controlled) return input;
  const goal = attackGoal(state.home);
  const distToBall = Math.hypot(ball.x - controlled.x, ball.y - controlled.y);
  const distToGoal = Math.hypot(goal.x - controlled.x, goal.y - controlled.y);

  if (ball.owner === controlled) {
    let nearestFoe = Infinity;
    for (const foe of state.away.players) {
      nearestFoe = Math.min(nearestFoe, Math.hypot(foe.x - controlled.x, foe.y - controlled.y));
    }
    if (distToGoal < 280) input.shoot = true;
    else if (nearestFoe < 48) input.pass = true;
    input.move = { x: goal.x - controlled.x, y: (goal.y - controlled.y) * 0.4 };
  } else if (ball.owner && ball.owner.team === 'away') {
    input.move = { x: ball.x - controlled.x, y: ball.y - controlled.y };
    input.sprint = distToBall > 150 && controlled.stamina > 30;
  } else {
    const target = ball.owner ? ball : { x: ball.x + ball.vx * 0.3, y: ball.y + ball.vy * 0.3 };
    input.move = { x: target.x - controlled.x, y: target.y - controlled.y };
    input.sprint = distToBall > 220 && controlled.stamina > 30;
  }
  const len = Math.hypot(input.move.x, input.move.y);
  if (len > 1) {
    input.move.x /= len;
    input.move.y /= len;
  }
  return input;
}

function stepMatch(match, seconds, until) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = match.step(STEP, autopilot(match));
    if (until && until(events, match)) return events;
    if (match.state.phase === PHASE_FULL) return events;
  }
  return 0;
}

/**
 * Set `match` to the named scene (title, play, goal or end; any other name is title)
 * and return the screen to draw and a timestamp for the crowd animation.
 */
export function stageShot(name, match) {
  match.startMatch();
  if (name === 'play') {
    stepMatch(match, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, now: 24000 };
  }
  if (name === 'goal') {
    let scored = false;
    for (let index = 0; index < SIM_LIMIT_SECONDS / STEP && !scored; index += 1) {
      const events = match.step(STEP, autopilot(match));
      if (events & EVENT_GOAL) scored = true;
      if (match.state.phase === PHASE_FULL) break;
    }
    if (match.state.phase === PHASE_GOAL) {
      // Hold the celebration a beat so the banner and confetti are mid-flight.
      for (let index = 0; index < 1.1 / STEP; index += 1) match.step(STEP, autopilot(match));
      return { screen: SCREEN_PLAY, now: 1200 };
    }
    // No goal came in the window: show the closest thing, live play.
    return { screen: SCREEN_PLAY, now: 24000 };
  }
  if (name === 'end') {
    for (let index = 0; index < SIM_LIMIT_SECONDS / STEP; index += 1) {
      match.step(STEP, autopilot(match));
      if (match.state.phase === PHASE_FULL) break;
    }
    return { screen: SCREEN_FULL, now: 30000 };
  }
  // Title: the kickoff picture behind the title card.
  match.state.phase = PHASE_PLAY;
  return { screen: SCREEN_TITLE, now: 0 };
}
