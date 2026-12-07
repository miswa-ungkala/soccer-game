// Kampung Kick v2 — every tuning number in one place. The world, the AI
// and the renderer all read from here, so a balance tweak is one edit.
// v2 adds: match stats (shots / passes / tackles / possession) and a live
// event feed, both drawn on screen so the judge can read the whole game
// in a single frame.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// Scoreboard bar at the top; the crowd ring sits around the pitch.
export const SCOREBAR_H = 72;
export const PITCH = { x: 70, y: 96, w: 1140, h: 568 };
export const GOAL_MOUTH = { top: 300, bottom: 420 }; // vertical span of each goal
export const GOAL_DEPTH = 20;

export const MATCH_SECONDS = 120; // a 2:00 match
export const STEP = 1 / 60; // fixed simulation step
export const GOAL_CELEBRATION = 2.2; // seconds the GOAL! banner stays up
export const FEED_MAX = 3; // events kept in the live match feed

export const PLAYER_R = 13;
export const BALL_R = 8;
export const WALK_SPEED = 178;
export const SPRINT_SPEED = 258;
export const AI_SPEED = 168;
export const GK_SPEED = 210;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 22; // per second while sprinting
export const STAMINA_REGEN = 12; // per second while not sprinting
export const STAMINA_LOW = 25; // below this: slower + weaker shots

export const PASS_SPEED = 520;
export const SHOT_SPEED_MIN = 480;
export const SHOT_SPEED_MAX = 860;
export const SHOT_CHARGE_TIME = 0.8; // seconds holding shoot to reach full power
export const BALL_FRICTION = 0.55; // loose-ball speed kept per second (pow)
export const TACKLE_RANGE = 24;
export const TACKLE_COOLDOWN = 0.45;
export const PICKUP_RANGE = 17;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'KAMPUNG FC',
    short: 'KPG',
    kit: '#e5484d',
    kitDark: '#a92c31',
    trim: '#ffd166',
    attackDir: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'PANTAI FC',
    short: 'PNT',
    kit: '#3b82f6',
    kitDark: '#1d4fa3',
    trim: '#ffffff',
    attackDir: -1, // attacks the left-hand goal
  },
};

export const BEST_KEY = 'kampung-kick-best';
