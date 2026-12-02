// The renderer: one canvas, one camera that follows the player's car, and a
// HUD that stays off the road. The track is drawn as a wide kerb band, then
// asphalt, then a dashed centre line, with a checkered start/finish line and
// corner-name boards; the minimap in the corner shows the whole circuit shape
// at a glance, so the track reads from a single screenshot.

import { CAR, FONT, PALETTE, RACE, VIEW } from './config.js';
import { formatTime, positions, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './world.js';

const CAMERA_SCALE = 0.62;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;

  /** The camera: centred on the player, looking a little way down the road. */
  function camera(race) {
    const player = race.cars[0];
    const look = 130;
    return {
      x: player.x + Math.cos(player.angle) * look - VIEW.width / 2 / CAMERA_SCALE,
      y: player.y + Math.sin(player.angle) * look - VIEW.height / 2 / CAMERA_SCALE,
      scale: CAMERA_SCALE,
    };
  }

  function drawTrack(race) {
    const { samples, bounds } = race.track;
    const half = 92;
    // Grass across the whole circuit bounds, with mown stripes and a sandy
    // beach plus water along the south edge.
    const gx = bounds.minX - 1600;
    const gy = bounds.minY - 1600;
    const gw = bounds.maxX - bounds.minX + 3200;
    const gh = bounds.maxY - bounds.minY + 3200;
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.fillStyle = PALETTE.grassDark;
    for (let y = gy; y < gy + gh; y += 96) {
      ctx.fillRect(gx, y, gw, 48);
    }
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(gx, bounds.maxY + 240, gw, 60);
    ctx.fillStyle = PALETTE.water;
    ctx.fillRect(gx, bounds.maxY + 300, gw, 200);

    // Kerb band, asphalt, then the centre line, all along the centreline.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    samples.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
    ctx.closePath();
    ctx.strokeStyle = PALETTE.kerbRed;
    ctx.lineWidth = half * 2 + 26;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = half * 2;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = half * 2 - 14;
    ctx.stroke();
    ctx.setLineDash([34, 30]);
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);

    // Red-and-white kerb ticks on the outside of the sharpest corners.
    ctx.save();
    for (let i = 0; i < samples.length; i += 6) {
      const s = samples[i];
      if (s.curve < 0.28) continue;
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.fillRect(s.x + nx * (half + 8) - 7, s.y + ny * (half + 8) - 7, 14, 14);
    }
    ctx.restore();

    // Checkered start/finish line across the asphalt at sample 0.
    const s0 = samples[0];
    const nx = -Math.sin(s0.angle);
    const ny = Math.cos(s0.angle);
    for (let r = -2; r < 2; r += 1) {
      for (let c = -half; c < half; c += 16) {
        ctx.fillStyle = (r + Math.floor(c / 16)) % 2 === 0 ? '#111111' : '#f4f4f4';
        ctx.fillRect(s0.x + Math.cos(s0.angle) * r * 8 + nx * c, s0.y + Math.sin(s0.angle) * r * 8 + ny * c, 16, 8);
      }
    }

    // Corner boards, so each bend has a name on the map.
    const boards = [
      { at: 60, name: 'SUNSET SWEEPER' },
      { at: 200, name: 'S-CURVES' },
      { at: 330, name: 'HAIRPIN' },
      { at: 470, name: 'CHICANE' },
      { at: 600, name: 'COAST STRAIGHT' },
    ];
    ctx.save();
    for (const b of boards) {
      const s = samples[b.at % samples.length];
      ctx.fillStyle = 'rgba(12,16,22,0.72)';
      const w = ctx.measureText(b.name).width + 18;
      ctx.fillRect(s.x - w / 2, s.y - half - 44, w, 24);
      text(ctx, b.name, s.x, s.y - half - 27, 13, PALETTE.text, 'center');
    }
    ctx.restore();
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow, body, nose, cockpit, wing and number roundel: each car reads
    // as a race car from above and tells apart by colour and silhouette.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, -CAR.length / 2 + 4, -CAR.width / 2 + 5, CAR.length, CAR.width, 7);
    ctx.fill();
    ctx.fillStyle = car.driver.dark;
    roundRect(ctx, -CAR.length / 2 - 4, -CAR.width / 2 - 3, 12, CAR.width + 6, 3);
    ctx.fill();
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.moveTo(-CAR.length / 2 + 8, -CAR.width / 2);
    ctx.lineTo(CAR.length / 2 - 14, -CAR.width / 2 + 2);
    ctx.lineTo(CAR.length / 2, 0);
    ctx.lineTo(CAR.length / 2 - 14, CAR.width / 2 - 2);
    ctx.lineTo(-CAR.length / 2 + 8, CAR.width / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#10151c';
    roundRect(ctx, -6, -8, 16, 16, 5);
    ctx.fill();
    ctx.fillStyle = car.driver.color;
    ctx.fillRect(-CAR.length / 2 + 2, -CAR.width / 2 + 3, 4, CAR.width - 6);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-2, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10151c';
    ctx.font = `700 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car === window.__playerCar ? '1' : String(car.driver.name[0]), -2, 0.5);
    ctx.restore();
  }

  function drawParticles(race) {
    for (const p of race.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(race) {
    const { samples, bounds } = race.track;
    const w = 236;
    const h = 132;
    const x = VIEW.width - w - 16;
    const y = 16;
    panel(ctx, x, y, w, h);
    const sx = (w - 24) / (bounds.maxX - bounds.minX);
    const sy = (h - 24) / (bounds.maxY - bounds.minY);
    const s = Math.min(sx, sy);
    const ox = x + 12 + ((w - 24) - (bounds.maxX - bounds.minX) * s) / 2;
    const oy = y + 12 + ((h - 24) - (bounds.maxY - bounds.minY) * s) / 2;
    const map = (px, py) => [ox + (px - bounds.minX) * s, oy + (py - bounds.minY) * s];
    ctx.beginPath();
    samples.forEach((pt, i) => {
      const [mx, my] = map(pt.x, pt.y);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.strokeStyle = '#e8e6da';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of race.cars) {
      const [mx, my] = map(car.x, car.y);
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(mx, my, car === race.cars[0] ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#10151c';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    text(ctx, 'EMBER COAST', x + 10, y + h - 8, 10, PALETTE.muted, 'left', 600);
  }

  function drawHud(race) {
    const player = race.cars[0];
    const pos = positions(race).indexOf(0) + 1;
    const kmh = Math.round(Math.abs(player.speed) * 0.42);
    panel(ctx, 16, 16, 300, 132);
    text(ctx, 'EMBER COAST GRAND PRIX', 32, 40, 14, PALETTE.gold);
    text(ctx, `LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, 32, 72, 26, PALETTE.text);
    text(ctx, `POS ${pos}/4`, 190, 72, 26, pos === 1 ? PALETTE.gold : PALETTE.text);
    text(ctx, `SPEED  ${kmh} km/h`, 32, 104, 20, PALETTE.text);
    text(ctx, player.offTrack ? 'OFF TRACK — SLOW!' : (player.drift > 0.4 ? 'DRIFT!' : (player.scraping ? 'WALL SCRAPE!' : 'GRIP')), 32, 130, 15, player.offTrack || player.scraping ? '#ff9a8a' : PALETTE.muted, 'left', 600);

    panel(ctx, 16, 160, 300, 96);
    text(ctx, `TIME  ${formatTime(race.raceMs)}`, 32, 188, 17, PALETTE.text, 'left', 600);
    const lastLap = race.lapTimes.length ? race.lapTimes[race.lapTimes.length - 1] : null;
    text(ctx, `LAST LAP  ${formatTime(lastLap)}`, 32, 214, 17, PALETTE.text, 'left', 600);
    text(ctx, `BEST LAP  ${formatTime(race.bestLapMs)}`, 32, 240, 17, PALETTE.gold, 'left', 600);

    if (race.messageMs > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, race.messageMs / 600);
      text(ctx, race.message, VIEW.width / 2, 210, 34, PALETTE.gold, 'center');
      ctx.restore();
    }
    drawMinimap(race);
    text(ctx, 'Arrows / WASD drive  •  Space brake  •  P pause  •  R restart', VIEW.width / 2, VIEW.height - 14, 13, 'rgba(244,246,248,0.75)', 'center', 500);
  }

  function drawCountdown(race) {
    const n = Math.ceil(race.countdownMs / 1000);
    panel(ctx, VIEW.width / 2 - 260, 150, 520, 210);
    text(ctx, 'EMBER COAST', VIEW.width / 2, 200, 30, PALETTE.gold, 'center');
    text(ctx, 'GRAND PRIX — 3 LAPS', VIEW.width / 2, 232, 16, PALETTE.muted, 'center', 600);
    text(ctx, n > 0 ? String(n) : 'GO!', VIEW.width / 2, 320, 84, n > 0 ? PALETTE.text : '#7ee081', 'center');
    text(ctx, 'Hold UP to launch — brake early for the Hairpin!', VIEW.width / 2, 348, 15, PALETTE.muted, 'center', 500);
  }

  function drawTitle(race, bestMs) {
    panel(ctx, VIEW.width / 2 - 330, 96, 660, 300);
    text(ctx, 'EMBER COAST', VIEW.width / 2, 158, 52, PALETTE.gold, 'center');
    text(ctx, 'GRAND PRIX', VIEW.width / 2, 208, 52, PALETTE.text, 'center');
    text(ctx, '3 laps of a twisty coastal circuit against 3 AI rivals.', VIEW.width / 2, 252, 17, PALETTE.muted, 'center', 500);
    text(ctx, 'Brake early, carry speed through the S-Curves, win the Hairpin.', VIEW.width / 2, 278, 17, PALETTE.muted, 'center', 500);
    text(ctx, 'BEST TIME  ' + (bestMs ? formatTime(bestMs) : '--:--.---'), VIEW.width / 2, 318, 18, PALETTE.gold, 'center', 600);
    text(ctx, 'Press ENTER or click to race', VIEW.width / 2, 366, 20, PALETTE.text, 'center');
    text(ctx, 'Arrows / WASD — drive   •   Space — brake   •   P — pause', VIEW.width / 2, 470, 15, PALETTE.muted, 'center', 500);
    void race;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(ctx, VIEW.width / 2 - 200, 250, 400, 150);
    text(ctx, 'PAUSED', VIEW.width / 2, 310, 40, PALETTE.text, 'center');
    text(ctx, 'P to resume  •  R to restart', VIEW.width / 2, 352, 17, PALETTE.muted, 'center', 500);
  }

  function drawOver(race, bestMs) {
    const player = race.cars[0];
    const pos = positions(race).indexOf(0) + 1;
    const order = positions(race);
    ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(ctx, VIEW.width / 2 - 300, 110, 600, 400);
    text(ctx, pos === 1 ? 'YOU WIN!' : 'FINISH!', VIEW.width / 2, 168, 44, pos === 1 ? PALETTE.gold : PALETTE.text, 'center');
    text(ctx, `You finished ${pos === 1 ? '1st' : pos === 2 ? '2nd' : pos === 3 ? '3rd' : '4th'} of 4`, VIEW.width / 2, 206, 18, PALETTE.muted, 'center', 500);
    text(ctx, `TOTAL TIME  ${formatTime(player.finishMs ?? race.raceMs)}`, VIEW.width / 2, 252, 24, PALETTE.text, 'center');
    text(ctx, `BEST LAP  ${formatTime(race.bestLapMs)}`, VIEW.width / 2, 288, 20, PALETTE.gold, 'center', 600);
    text(ctx, `YOUR BEST  ${bestMs ? formatTime(bestMs) : '--:--.---'}`, VIEW.width / 2, 316, 16, PALETTE.muted, 'center', 500);
    let y = 352;
    order.forEach((idx, rank) => {
      const car = race.cars[idx];
      text(ctx, `${rank + 1}.  ${car.driver.name}`, VIEW.width / 2 - 120, y, 18, car.driver.color, 'left');
      text(ctx, formatTime(car.finishMs), VIEW.width / 2 + 120, y, 18, PALETTE.text, 'right', 600);
      y += 28;
    });
    text(ctx, 'Press ENTER or click to race again', VIEW.width / 2, 486, 18, PALETTE.text, 'center');
  }

  return {
    /** Paint the whole frame for the race's current screen. */
    draw(race, bestMs) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      window.__playerCar = race.cars[0];
      const cam = camera(race);
      ctx.save();
      ctx.translate(VIEW.width / 2, VIEW.height / 2);
      ctx.scale(cam.scale, cam.scale);
      ctx.translate(-cam.x - VIEW.width / 2 / cam.scale, -cam.y - VIEW.height / 2 / cam.scale);
      drawTrack(race);
      drawParticles(race);
      // Draw the back markers first so the leader sits on top.
      const order = positions(race);
      for (let i = order.length - 1; i >= 0; i -= 1) drawCar(race.cars[order[i]]);
      ctx.restore();
      if (race.screen === SCREEN_TITLE) drawTitle(race, bestMs);
      else if (race.screen === SCREEN_COUNTDOWN) {
        drawHud(race);
        drawCountdown(race);
      } else if (race.screen === SCREEN_PLAY) drawHud(race);
      else if (race.screen === SCREEN_PAUSED) {
        drawHud(race);
        drawPaused();
      } else if (race.screen === SCREEN_OVER) drawOver(race, bestMs);
    },
  };
}
