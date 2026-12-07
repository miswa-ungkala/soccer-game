// Kampung Kick — Street Soccer Showdown: every tuning number, size and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the screen size. Home (Kampung FC, red) attacks the right-hand goal.
export const FIELD = { width: 1280, height: 720 };

// The pitch sits between the top HUD/stands and the bottom stats bar.
export const PITCH = { x: 64, y: 132, width: 1152, height: 468 };
export const GOAL = { mouthHalf: 64, depth: 26 };

// A match lasts two minutes of playing time; the simulation steps at a fixed 60 Hz.
export const MATCH_SECONDS = 120;
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 14,
  speed: 265,
  sprintMult: 1.55,
  staminaMax: 100,
  // Sprinting burns about 22 stamina a second: 100 -> ~78 after one second of sprinting.
  staminaDrain: 22,
  staminaRegenMove: 13,
  staminaRegenIdle: 20,
  lowStamina: 25,
  lowSpeedMult: 0.8,
  lowShotMult: 0.75,
  tackleRange: 26,
  tackleCooldown: 0.9,
  pickupRange: 24,
  stumbleSeconds: 0.4,
};

export const BALL = {
  radius: 8,
  // Rolling friction: velocity keeps about e^-1.1 per second while the ball rolls free.
  friction: 1.1,
  wallBounce: 0.62,
  passSpeed: 560,
  // Shot speed: 380 + 480 * power. A tap (power 0.35) is ~548; a full charge is 860.
  shotBase: 380,
  shotExtra: 480,
  chargeMax: 0.8,
  tapPower: 0.35,
};

export const KEEPER = {
  diveSpeed: 600,
  diveSeconds: 0.45,
  saveRange: 30,
  // A shot only triggers a dive when the keeper is this close to the ball.
  diveTriggerRange: 460,
};

export const AI = {
  // How close the ball carrier must be to the goal before the AI starts charging a shot.
  shootRange: 330,
  // How close a presser must be before the carrier looks for a pass instead.
  pressPanicRange: 46,
  // How far ahead the AI aims its passes (seconds of the receiver's motion).
  passLead: 0.25,
};

export const PALETTE = {
  backdrop: '#101623',
  hud: '#161d2e',
  hudLine: '#2b3550',
  pitchA: '#3f9e4d',
  pitchB: '#379146',
  line: '#eef3ee',
  home: '#e23b3b',
  homeDark: '#a82323',
  away: '#2f7fe0',
  awayDark: '#1d5cb0',
  ball: '#f4f6f2',
  gold: '#f2c94c',
  text: '#eef1f5',
  muted: '#9aa5b8',
  feed: '#0d1420',
  panel: '#1a2233',
  crowdA: '#f2c94c',
  crowdB: '#eef1f5',
  crowdC: '#e23b3b',
  crowdD: '#2f7fe0',
  confetti: ['#f2c94c', '#e23b3b', '#2f7fe0', '#f4f6f2', '#ff8a3d'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best record (wins, best margin, games) is kept between visits, this browser only. */
export const BEST_KEY = 'kampung-kick.best';
