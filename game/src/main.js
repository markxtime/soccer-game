// Boot and the one loop: input is read every frame, the match advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between three screens: title, play and
// full time, with a pause card over play.
//
// ?seed=N fixes the crowd and the match's random draws. ?shot=title|play|goal|end
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot. window.__match exposes the live
// state for play-testing.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createSoundBoard } from './audio.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { EVENT_FULL, EVENT_GOAL, EVENT_HALF, EVENT_SAVE, EVENT_TACKLE, PHASE_FULL, PHASE_GOAL, PHASE_HALF, PHASE_TITLE, createMatch } from './match.js';
import { createRenderer, SCREEN_FULL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(seed);
const renderer = createRenderer(canvas, createRandom(seed + 7));
const sounds = createSoundBoard();

/** Test hook: the live match state, read by the play-test driver. */
window.__match = match;

/** The scale from CSS pixels on the canvas to the 1280x720 logical pitch. */
function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX / rect.width) * 1280,
    y: (clientY / rect.height) * 720,
  };
}

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen, match.clockText(), match.halfText(), false, scene.now);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, toLogical);
  let screen = SCREEN_TITLE;
  let paused = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function react(events) {
    if (events & EVENT_GOAL) {
      sounds.playCheer();
      announce(`Goal! ${match.state.home.goals} - ${match.state.away.goals}.`);
    }
    if (events & EVENT_HALF) {
      sounds.playWhistle('half');
      announce(`Half time. ${match.state.home.goals} - ${match.state.away.goals}.`);
    }
    if (events & EVENT_FULL) {
      sounds.playWhistle('full');
      screen = SCREEN_FULL;
      announce(`Full time. Azure ${match.state.home.goals}, Crimson ${match.state.away.goals}. Press R to play again.`);
    }
    if (events & EVENT_SAVE) announce('Saved by the keeper!');
    if (events & EVENT_TACKLE) sounds.playKick(0.35);
  }

  function startMatch() {
    match.startMatch();
    screen = SCREEN_PLAY;
    paused = false;
    accumulator = 0;
    sounds.unlock();
    sounds.playWhistle('kickoff');
    announce('Kick off! Azure against Crimson. Two minutes, two halves.');
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = sounds.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) sounds.unlock();
    if (actions & ACTION_RESTART && screen === SCREEN_FULL) {
      startMatch();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      startMatch();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      paused = !paused;
      announce(paused ? 'Paused.' : 'Playing.');
    }
  }

  function step(actions) {
    const click = input.takeClick();
    const frameInput = {
      move: input.direction(),
      sprint: input.sprinting(),
      // Space is both "confirm" on the title screen and "pass" in play.
      pass: screen === SCREEN_PLAY && (actions & ACTION_PASS) !== 0,
      shoot: (actions & ACTION_SHOOT) !== 0,
      click,
    };
    const events = match.step(STEP, frameInput);
    react(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Actions are read once a frame and spent on the first step only.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_PLAY && !paused) {
      let first = true;
      while (accumulator >= STEP) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match, screen, match.clockText(), match.halfText(), paused, now);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      paused = true;
      announce('Paused.');
    }
  });

  announce('Kickoff Clash. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
