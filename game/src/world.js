// Race state: the countdown, lap and checkpoint timing, positions, the finish,
// and the dust, sparks and speed-line particles that make speed visible.
// A lap counts only after the car has passed all eight checkpoints in order
// and crossed the start/finish line, so cutting a corner cannot skip a lap.

import { RACE, STEP, TRACK } from './config.js';
import { buildTrack } from './track.js';
import { createCar, aiDrive, stepCar } from './cars.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export const EVENT_FINISH = 1;

const GATES = 8;

export function createRace(drivers) {
  const track = buildTrack(TRACK.points, TRACK.samples);
  const cars = drivers.map((driver, i) => createCar(driver, track, i));
  return {
    track,
    cars,
    screen: SCREEN_TITLE,
    countdownMs: RACE.countdownSeconds * 1000,
    raceMs: 0,
    lapStartMs: 0,
    lapTimes: [],
    bestLapMs: null,
    winner: null,
    particles: [],
    message: '',
    messageMs: 0,
    raceOver: false,
  };
}

/** Milliseconds formatted as M:SS.mmm for the HUD and the finish screen. */
export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.round(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Race progress for ranking: completed laps, then distance along the lap. */
function raceProgress(race, car) {
  const n = race.track.samples.length;
  const done = car.finished ? RACE.laps : car.lap - 1;
  return done * race.track.length + car.sampleIndex * (race.track.length / n);
}

/** Current positions, best first, as car indexes. */
export function positions(race) {
  return race.cars
    .map((car, i) => i)
    .sort((a, b) => raceProgress(race, race.cars[b]) - raceProgress(race, race.cars[a]));
}

/** Pass the start line after all gates: lap done, or the race finished. */
function crossLine(race, car, prevIndex) {
  const n = race.track.samples.length;
  if (prevIndex > n * 0.8 && car.sampleIndex < n * 0.2) {
    if (car.gates >= GATES) {
      car.gates = 0;
      if (car.lap >= RACE.laps) {
        car.finished = true;
        car.finishMs = race.raceMs;
        if (car === race.cars[0]) {
          race.raceOver = true;
          race.screen = SCREEN_OVER;
          race.winner = positions(race)[0];
        }
      } else {
        car.lap += 1;
        if (car === race.cars[0]) {
          const lapMs = race.raceMs - race.lapStartMs;
          race.lapTimes.push(lapMs);
          race.lapStartMs = race.raceMs;
          if (race.bestLapMs === null || lapMs < race.bestLapMs) race.bestLapMs = lapMs;
          race.message = `LAP ${car.lap} — ${formatTime(lapMs)}`;
          race.messageMs = 2200;
        }
      }
      return true;
    }
  }
  return false;
}

/** Passing a checkpoint gate in order, so laps cannot be cut short. */
function passGates(race, car, prevIndex) {
  const n = race.track.samples.length;
  const gateSize = Math.floor(n / GATES);
  const expected = car.gates * gateSize;
  const crossed = prevIndex < expected && car.sampleIndex >= expected;
  const wrapped = prevIndex > n - gateSize && expected === 0;
  if ((crossed || wrapped) && car.gates < GATES) car.gates += 1;
}

function spawnParticles(race, car) {
  if (car.scraping && race.particles.length < 240) {
    for (let i = 0; i < 3; i += 1) {
      race.particles.push({
        x: car.x, y: car.y, vx: (Math.sin(car.angle) * 160) + (i - 1) * 60, vy: -(Math.cos(car.angle) * 160),
        life: 0.35, max: 0.35, size: 3, color: '#ffd94d', spark: true,
      });
    }
  }
  if (car.offTrack && Math.abs(car.speed) > 120 && race.particles.length < 240) {
    race.particles.push({
      x: car.x - Math.cos(car.angle) * 18, y: car.y - Math.sin(car.angle) * 18,
      vx: -Math.cos(car.angle) * car.speed * 0.2, vy: -Math.sin(car.angle) * car.speed * 0.2,
      life: 0.6, max: 0.6, size: 7, color: '#c9a86a', spark: false,
    });
  }
  if (Math.abs(car.speed) > 480 && race.particles.length < 240) {
    const side = Math.random() > 0.5 ? 1 : -1;
    race.particles.push({
      x: car.x + Math.cos(car.angle) * 60 + -Math.sin(car.angle) * side * 120,
      y: car.y + Math.sin(car.angle) * 60 + Math.cos(car.angle) * side * 120,
      vx: -Math.cos(car.angle) * car.speed * 0.9, vy: -Math.sin(car.angle) * car.speed * 0.9,
      life: 0.22, max: 0.22, size: 2, color: '#ffffff', spark: true,
    });
  }
}

/**
 * Advance the race one fixed step. `drive` is the player's input; AI cars
 * drive themselves. Returns EVENT_FINISH on the step the player finishes.
 */
export function stepRace(race, drive, dt) {
  if (race.screen === SCREEN_COUNTDOWN) {
    race.countdownMs -= dt * 1000;
    if (race.countdownMs <= 0) {
      race.screen = SCREEN_PLAY;
      race.countdownMs = 0;
    }
    return 0;
  }
  if (race.screen !== SCREEN_PLAY) return 0;
  race.raceMs += dt * 1000;
  if (race.messageMs > 0) race.messageMs -= dt * 1000;
  let event = 0;
  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    if (car.finished) continue;
    const prevIndex = car.sampleIndex;
    const input = car.driver.ai ? aiDrive(car, race.track, race.cars, dt) : drive;
    stepCar(car, race.track, input, dt);
    passGates(race, car, prevIndex);
    if (crossLine(race, car, prevIndex) && car === race.cars[0]) event |= EVENT_FINISH;
    spawnParticles(race, car);
  }
  for (let i = race.particles.length - 1; i >= 0; i -= 1) {
    const p = race.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) race.particles.splice(i, 1);
  }
  if (race.raceMs > RACE.maxRaceSeconds * 1000 && !race.raceOver) {
    race.raceOver = true;
    race.screen = SCREEN_OVER;
    race.winner = positions(race)[0];
  }
  return event;
}

/** Start the race from the title screen: cars to the grid, countdown running. */
export function startRace(race) {
  const fresh = createRace(race.cars.map((c) => c.driver));
  race.track = fresh.track;
  race.cars = fresh.cars;
  race.screen = SCREEN_COUNTDOWN;
  race.countdownMs = RACE.countdownSeconds * 1000;
  race.raceMs = 0;
  race.lapStartMs = 0;
  race.lapTimes = [];
  race.bestLapMs = null;
  race.winner = null;
  race.particles = [];
  race.message = '';
  race.messageMs = 0;
  race.raceOver = false;
}

export { STEP };
