// Ember Coast Grand Prix — every tuning number and colour in one place.
// A top-down 2D arcade racer: 3 laps of a twisty coastal circuit against 3 AI
// rivals, keyboard (arrows / WASD) and mouse (click the buttons on the menus).
// The canvas is a fixed 1280x720 logical area; the renderer scales it to the
// window, and the camera follows the player's car around the circuit.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** A 3-lap race; the countdown lasts this long before GO. */
export const RACE = { laps: 3, countdownSeconds: 3, maxRaceSeconds: 600 };

export const TRACK = {
  /** Half the drivable asphalt width, in world units. */
  halfWidth: 92,
  /** Soft edge beyond the asphalt: grass slows the car, the wall stops it. */
  runoff: 46,
  /** Control points of the closed circuit (world units, clockwise). The shape
   *  has a fast opening sweeper, an S-curve, a hairpin, a chicane and a long
   *  final straight, so no two corners ask for the same braking point. */
  points: [
    [420, 430], [880, 300], [1380, 330], [1820, 270], [2160, 460],
    [2280, 820], [2060, 1080], [1720, 1180], [1560, 960], [1260, 1060],
    [1180, 1330], [840, 1420], [540, 1330], [330, 1040], [300, 700],
  ],
  /** How many samples the spline is cut into (also the minimap resolution). */
  samples: 720,
};

export const CAR = {
  length: 46,
  width: 24,
  /** Top speed in world units per second (shown to the player as km/h). */
  topSpeed: 620,
  accel: 430,
  brake: 760,
  reverseSpeed: 150,
  /** Steering rate at full lock, radians per second, scaled by speed. */
  steerRate: 2.6,
  /** Grip: 1 keeps the car on its heading, 0 lets it slide sideways. */
  grip: 7.5,
  driftGrip: 3.2,
  /** Grass drag and the speed kept after scraping the wall. */
  offTrackDrag: 0.55,
  wallKeep: 0.45,
};

/** The four cars: the player (ember red) and three AI rivals. */
export const DRIVERS = [
  { name: 'YOU', color: '#e8483f', dark: '#8f1d16', skill: 1.0, ai: false },
  { name: 'MIRA', color: '#2f9eeb', dark: '#14567f', skill: 0.97, ai: true },
  { name: 'KOBO', color: '#f2c94c', dark: '#8a6d12', skill: 0.94, ai: true },
  { name: 'SABLE', color: '#7ee081', dark: '#2c6b31', skill: 0.9, ai: true },
];

export const PALETTE = {
  grass: '#3d7a3a',
  grassDark: '#356b33',
  sand: '#c9a86a',
  asphalt: '#3a3f47',
  asphaltEdge: '#2c3038',
  kerbRed: '#d8443a',
  kerbWhite: '#f2f0e6',
  line: '#e8e6da',
  water: '#2e6f8e',
  text: '#f4f6f8',
  muted: '#b9c2cc',
  panel: 'rgba(12, 16, 22, 0.78)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-coast-gp.best-ms';
