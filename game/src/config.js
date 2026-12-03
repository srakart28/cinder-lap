// Every tuning number and colour for Cinder Lap in one place. The world is a fixed
// 2400x1600 island; the camera shows a 1280x720 window into it, so no rule below
// depends on the screen size.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** px per second -> the km/h the speedometer shows. */
export const KMH = 0.42;

export const TRACK = {
  /** Half the road's width: the asphalt runs this far either side of the centreline. */
  halfWidth: 58,
  /** How far past the asphalt a car may roam before the rock barrier stops it. */
  runoff: 92,
  /** Centreline samples are spaced this many px apart. */
  sampleSpacing: 10,
};

export const CAR = {
  length: 46,
  width: 23,
  /** Collision circle radius (the cars are a little forgiving about body contact). */
  radius: 17,
  accel: 400,
  brake: 720,
  reverseMax: 130,
  drag: 0.32,
  ashDrag: 1.5,
  gripRoad: 9.5,
  gripAsh: 3.1,
  steerRate: 2.45,
};

export const RACE = {
  laps: 3,
  racers: 4,
  countdownSeconds: 3.2,
  /** The three sector boundaries, as fractions of a lap. */
  sectorFractions: [1 / 3, 2 / 3],
};

export const PALETTE = {
  sea: '#0d3742',
  seaDeep: '#092a33',
  sand: '#c9b18a',
  ash: '#8d8578',
  ashDark: '#6f695e',
  basalt: '#4c463f',
  asphalt: '#33363c',
  asphaltEdge: '#e8e4da',
  kerb: '#c8402a',
  lava: '#ff6a00',
  lavaHot: '#ffb03a',
  lavaCrust: '#7a2408',
  rock: '#3a352e',
  panel: 'rgba(10, 12, 18, 0.72)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f2f0e9',
  muted: '#a9a294',
  accent: '#ffb03a',
  good: '#7dd069',
  bad: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the player's best total time is kept between visits (this browser only). */
export const BEST_KEY = 'cinder-lap.best';
