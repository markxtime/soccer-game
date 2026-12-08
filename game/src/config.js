// Every tuning number, colour and name in one place. The pitch is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// Two original clubs: Azure FC (blue, the player's team) and Crimson Rovers (red).

export const VIEW = { width: 1280, height: 720 };

/** The pitch rectangle, in logical pixels. Goals sit on its left and right edges. */
export const PITCH = { left: 70, top: 96, right: 1210, bottom: 624 };
export const PITCH_CENTER = { x: 640, y: 360 };
export const GOAL = { halfHeight: 75, depth: 26, crossbar: 42 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A 2-minute match: two 60-second halves, then the full-time whistle. */
export const MATCH = {
  halfSeconds: 60,
  halves: 2,
  goalCelebration: 2.6,
  halfTimeBreak: 3.0,
  deadBallPause: 0.9,
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'AZURE',
    fullName: 'Azure FC',
    shirt: '#2563eb',
    shirtDark: '#1e40af',
    shorts: '#f8fafc',
    socks: '#2563eb',
    skin: ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'],
  },
  away: {
    id: 'away',
    name: 'CRIMSON',
    fullName: 'Crimson Rovers',
    shirt: '#dc2626',
    shirtDark: '#991b1b',
    shorts: '#111827',
    socks: '#dc2626',
    skin: ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'],
  },
};

/** Formation spots as fractions of the pitch, measured from the team's own goal
 *  (fx = 0 at its own goal line, 1 at the goal it attacks) and across (fy = 0 top). */
export const FORMATION = [
  { role: 'GK', fx: 0.045, fy: 0.5 },
  { role: 'DF', fx: 0.24, fy: 0.24 },
  { role: 'DF', fx: 0.24, fy: 0.76 },
  { role: 'MF', fx: 0.46, fy: 0.5 },
  { role: 'FW', fx: 0.66, fy: 0.38 },
];

export const PLAYER = {
  radius: 13,
  walkSpeed: 205,
  sprintSpeed: 298,
  accel: 1500,
  staminaMax: 100,
  staminaDrain: 24,
  staminaRegen: 13,
  staminaSprintMin: 6,
  trapRadius: 17,
  tackleRadius: 24,
  tackleHold: 0.5,
  tackleCooldown: 0.7,
};

export const BALL = {
  radius: 8,
  rollFriction: 1.05,
  airDrag: 0.12,
  gravity: 950,
  bounce: 0.45,
  passSpeed: 540,
  passLead: 0.2,
  shotSpeed: 790,
  shotLift: 260,
  maxTrapSpeed: 300,
  kickoffNudge: 120,
};

export const AI = {
  shootRange: 300,
  shootAngle: 0.62,
  passUnderPressure: 85,
  passWindup: 0.25,
  dribbleLane: 90,
  pressDistance: 150,
  supportDistance: 170,
};

export const CROWD = { rowsTop: 3, rowsBottom: 3, cols: 46, excitementDecay: 0.25 };

export const PALETTE = {
  backdrop: '#0b1220',
  stand: '#1c2436',
  standEdge: '#2c3752',
  grassA: '#3aa655',
  grassB: '#35994e',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  post: '#f8fafc',
  ball: '#f8fafc',
  ballPatch: '#111827',
  panel: 'rgba(10,16,30,0.88)',
  panelEdge: '#334155',
  text: '#f8fafc',
  muted: '#cbd5e1',
  accent: '#facc15',
  banner: '#facc15',
  bannerText: '#111827',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
