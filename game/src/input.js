// Keyboard and mouse input, read once a frame. Movement is WASD or the arrow keys;
// Space passes, K (or J) shoots, Shift sprints, P pauses, M mutes, R restarts after
// full time. Clicking the pitch passes towards that spot; clicking a teammate passes
// to them; clicking anywhere while defending switches control to the nearest teammate.

export const ACTION_CONFIRM = 1;
export const ACTION_PASS = 2;
export const ACTION_SHOOT = 4;
export const ACTION_PAUSE = 8;
export const ACTION_RESTART = 16;
export const ACTION_MUTE = 32;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas, toLogical) {
  const held = new Set();
  let actions = 0;
  let click = null;
  let mouse = { x: 640, y: 360 };

  function keyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM | ACTION_PASS;
      event.preventDefault();
    } else if (event.code === 'KeyK' || event.code === 'KeyJ') {
      actions |= ACTION_SHOOT;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    }
    if (event.code.startsWith('Arrow')) event.preventDefault();
  }

  function keyUp(event) {
    held.delete(event.code);
  }

  function pointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = toLogical(event.clientX - rect.left, event.clientY - rect.top);
  }

  function pointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    const point = toLogical(event.clientX - rect.left, event.clientY - rect.top);
    click = point;
    mouse = point;
    if (event.button === 0) actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerdown', pointerDown);

  function direction() {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const move = MOVE_KEYS[code];
      if (move) {
        x += move[0];
        y += move[1];
      }
    }
    if (x === 0 && y === 0) return { x: 0, y: 0 };
    const len = Math.hypot(x, y);
    return { x: x / len, y: y / len };
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  function takeClick() {
    const taken = click;
    click = null;
    return taken;
  }

  function sprinting() {
    return held.has('ShiftLeft') || held.has('ShiftRight');
  }

  function mousePoint() {
    return mouse;
  }

  return { direction, takeActions, takeClick, sprinting, mousePoint };
}
