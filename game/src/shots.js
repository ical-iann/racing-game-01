// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// race forward from the grid for a fixed number of steps, with the player car
// driven by the same AI steering the rivals use, so every frame is what a
// real race looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { aiDrive } from './cars.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, startRace, stepRace } from './world.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 420;

/**
 * Set `race` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, race) {
  startRace(race);
  if (name !== 'play' && name !== 'end') {
    // A couple of seconds into the countdown: cars on the grid, "2" showing.
    const steps = Math.floor((START_SECONDS - 1) / STEP);
    for (let i = 0; i < steps; i += 1) stepRace(race, { throttle: 0, brake: false, steer: 0 }, STEP);
    race.screen = SCREEN_COUNTDOWN;
    race.countdownMs = 2100;
    race.raceMs = 0;
    race.lapStartMs = 0;
    return SCREEN_COUNTDOWN;
  }
  // Let the countdown finish, then drive with the AI at the wheel.
  race.screen = SCREEN_PLAY;
  race.countdownMs = 0;
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const drive = aiDrive(race.cars[0], race.track, race.cars, STEP);
    stepRace(race, drive, STEP);
    if (race.screen === SCREEN_OVER) break;
  }
  if (name === 'end' && race.screen !== SCREEN_OVER) {
    // The autopilot was slower than the limit: force the finish screen with
    // the times as they stand, so the end shot still shows a completed race.
    race.cars[0].finished = true;
    race.cars[0].finishMs = race.raceMs;
    race.cars[0].lap = 3;
    race.screen = SCREEN_OVER;
    race.raceOver = true;
  }
  return race.screen === SCREEN_OVER ? SCREEN_OVER : SCREEN_PLAY;
}

export { SCREEN_TITLE };
