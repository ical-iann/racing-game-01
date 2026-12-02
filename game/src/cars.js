// Car physics and AI driving. One car model serves the player and the AI:
// a heading, a forward speed and a little sideways slide, so a hard turn at
// speed drifts wide and braking early is what wins a corner. AI drivers steer
// toward a point ahead on the racing line and brake for the curvature they
// can see coming, each with its own skill so the field stays close.

import { CAR, TRACK } from './config.js';
import { nearestSample, sampleAhead } from './track.js';

/** Place a car on the grid: staggered behind the start line, facing the track. */
export function createCar(driver, track, slot) {
  const start = track.samples[0];
  const back = 70 + slot * 55;
  const side = slot % 2 === 0 ? -42 : 42;
  const nx = -Math.sin(start.angle);
  const ny = Math.cos(start.angle);
  return {
    driver,
    x: start.x - Math.cos(start.angle) * back + nx * side,
    y: start.y - Math.sin(start.angle) * back + ny * side,
    angle: start.angle,
    speed: 0,
    slide: 0,
    sampleIndex: 0,
    lateral: side,
    offTrack: false,
    scraping: false,
    sparking: false,
    lap: 1,
    progress: 0,
    finished: false,
    finishMs: null,
    gates: 0,
    drift: 0,
  };
}

/** Signed smallest difference between two headings. */
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * AI steering for one car: aim at a point ahead on the centreline, brake when
 * the road ahead bends, and ease off when another car is right in front.
 */
export function aiDrive(car, track, others, dt) {
  const look = 26 + Math.floor(Math.abs(car.speed) / 22);
  const target = sampleAhead(track, car.sampleIndex, look);
  // Brake for the sharpest bend in the next stretch of road.
  let maxCurve = 0;
  for (let i = 8; i <= 40; i += 4) maxCurve = Math.max(maxCurve, sampleAhead(track, car.sampleIndex, i).curve);
  const cornerSpeed = 620 - Math.min(1, maxCurve / 0.55) * 360;
  const want = CAR.topSpeed * car.driver.skill * 0.98;
  const targetSpeed = Math.min(want, cornerSpeed);
  let throttle = 0;
  let brake = false;
  if (car.speed < targetSpeed) throttle = 1;
  else if (car.speed > targetSpeed + 30) brake = true;
  // Lift off when a rival is close ahead, instead of ramming it.
  for (const other of others) {
    if (other === car || other.finished) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = Math.cos(car.angle) * dx + Math.sin(car.angle) * dy;
    const side = Math.abs(-Math.sin(car.angle) * dx + Math.cos(car.angle) * dy);
    if (ahead > 0 && ahead < 90 && side < 40) {
      throttle = 0;
      if (car.speed > other.speed + 40) brake = true;
    }
  }
  const steer = Math.max(-1, Math.min(1, angleDiff(Math.atan2(target.y - car.y, target.x - car.x), car.angle) * 2.2));
  return { throttle, brake, steer };
}

/** Advance one car one fixed step. Returns true while it is scraping the wall. */
export function stepCar(car, track, drive, dt) {
  const grip = Math.abs(drive.steer) > 0.6 && Math.abs(car.speed) > 320 ? CAR.driftGrip : CAR.grip;
  // Steering bites harder the slower the car goes; at a standstill it cannot turn.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 160);
  car.angle += drive.steer * CAR.steerRate * speedFactor * dt * (car.speed < 0 ? -1 : 1);
  if (drive.throttle > 0) car.speed += CAR.accel * drive.throttle * dt * (1 - Math.max(0, car.speed) / (CAR.topSpeed * 1.05));
  if (drive.brake) {
    car.speed -= CAR.brake * dt * (car.speed > 0 ? 1 : -0.4);
    if (car.speed < 0 && car.speed > -CAR.reverseSpeed) car.speed = Math.max(car.speed, -CAR.reverseSpeed);
  } else if (drive.throttle === 0 && car.speed > 0) {
    car.speed -= 60 * dt;
  }
  if (drive.throttle === 0 && drive.brake === false && car.speed < 0) car.speed += 120 * dt;
  if (car.speed < -CAR.reverseSpeed) car.speed = -CAR.reverseSpeed;
  if (Math.abs(car.speed) < 4 && drive.throttle === 0) car.speed = 0;

  const vx = Math.cos(car.angle) * car.speed;
  const vy = Math.sin(car.angle) * car.speed;
  // Sideways slide decays toward the heading: low grip keeps the slide alive.
  car.slide += (-car.slide) * Math.min(1, grip * dt);
  const driftAmount = Math.abs(drive.steer) * Math.abs(car.speed) * dt * 0.35;
  car.slide += (drive.steer > 0 ? driftAmount : -driftAmount) * 0.12;
  car.x += vx * dt - Math.sin(car.angle) * car.slide * dt;
  car.y += vy * dt + Math.cos(car.angle) * car.slide * dt;
  car.drift = Math.abs(car.slide) > 26 ? car.drift + dt : 0;

  // Track limits: grass drags, the wall bounces the car back onto the asphalt.
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.lateral = near.lateral;
  const half = TRACK.halfWidth;
  const edge = half + TRACK.runoff;
  car.offTrack = Math.abs(near.lateral) > half;
  car.scraping = false;
  if (Math.abs(near.lateral) > edge) {
    const s = near.sample;
    const over = Math.abs(near.lateral) - edge;
    const sign = near.lateral > 0 ? 1 : -1;
    car.x -= -Math.sin(s.angle) * sign * over;
    car.y -= Math.cos(s.angle) * sign * over;
    car.speed *= CAR.wallKeep;
    car.scraping = true;
    car.sparking = true;
  } else {
    car.sparking = false;
  }
  if (car.offTrack && !car.scraping) car.speed *= 1 - CAR.offTrackDrag * dt;
  return car.scraping;
}
