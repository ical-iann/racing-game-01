// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, countdown,
// play, paused and race over.
//
// ?shot=start|play|end (with &seed=N, ignored — the race is deterministic)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, DRIVERS, STEP } from './config.js';
import { createRace, formatTime, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, startRace, stepRace } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(DRIVERS);
const renderer = createRenderer(canvas);
const input = createInput();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

/** A short countdown beep, and a higher one at GO, made with WebAudio. */
let audio = null;
function beep(freq, when) {
  try {
    audio = audio ?? new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, audio.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + when + 0.18);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(audio.currentTime + when);
    osc.stop(audio.currentTime + when + 0.2);
  } catch {
    // No audio on this browser: the race plays silent.
  }
}

function announce() {
  const player = race.cars[0];
  const lapText = race.screen === SCREEN_PLAY || race.screen === SCREEN_COUNTDOWN
    ? `Lap ${player.lap} of 3, ${Math.round(Math.abs(player.speed) * 0.42)} kilometres per hour`
    : race.screen === SCREEN_OVER
      ? `Race over. Total time ${formatTime(player.finishMs ?? race.raceMs)}`
      : 'Ember Coast Grand Prix. Press Enter to race.';
  status.textContent = lapText;
}

function confirm() {
  if (race.screen === SCREEN_TITLE || race.screen === SCREEN_OVER) {
    startRace(race);
    beep(440, 0);
    beep(440, 1);
    beep(880, 2);
  }
}

input.setConfirmHandler(confirm);
input.setClickHandler((x, y) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = 1280 / rect.width;
  const scaleY = 720 / rect.height;
  const lx = x * scaleX;
  const ly = y * scaleY;
  void lx;
  void ly;
  confirm();
});

function readDrive() {
  return {
    throttle: input.isHeld('up') ? 1 : 0,
    brake: input.isHeld('brake') || input.isHeld('down'),
    steer: (input.isHeld('left') ? -1 : 0) + (input.isHeld('right') ? 1 : 0),
  };
}

function frame(now) {
  const dt = Math.min(MAX_FRAME, (now - frame.last) / 1000 || 0);
  frame.last = now;
  let remaining = dt;
  while (remaining > 0) {
    const step = Math.min(STEP, remaining);
    if (input.wasPressed(ACTION_PAUSE)) {
      if (race.screen === SCREEN_PLAY) race.screen = SCREEN_PAUSED;
      else if (race.screen === SCREEN_PAUSED) race.screen = SCREEN_PLAY;
    }
    if (input.wasPressed('restart') && (race.screen === SCREEN_PLAY || race.screen === SCREEN_PAUSED || race.screen === SCREEN_OVER)) {
      startRace(race);
    }
    if (race.screen === SCREEN_COUNTDOWN && race.countdownMs > 0 && race.countdownMs - step * 1000 <= 0) beep(880, 0);
    stepRace(race, readDrive(), step);
    input.endStep();
    remaining -= step;
  }
  const player = race.cars[0];
  if (race.screen === SCREEN_OVER && player.finishMs !== null) {
    const best = readBest();
    if (best === 0 || player.finishMs < best) saveBest(player.finishMs);
  }
  renderer.draw(race, readBest());
  announce();
  requestAnimationFrame(frame);
}
frame.last = performance.now();

if (shot) {
  stageShot(shot, race);
  renderer.draw(race, readBest());
  renderer.draw(race, readBest());
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}
