// The circuit: a closed Catmull-Rom spline through the control points, cut
// into evenly spaced samples. Every sample knows its position, its heading and
// how far along the lap it sits, so cars, the minimap and lap timing all read
// the same track. Lap progress is measured by the nearest sample index.

/** Catmull-Rom interpolation between four points, t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline from control points (closed loop). */
export function buildTrack(points, sampleCount) {
  const n = points.length;
  const dense = [];
  const perSegment = 40;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < perSegment; s += 1) dense.push(catmullRom(p0, p1, p2, p3, s / perSegment));
  }
  // Resample to even spacing so "distance along track" is uniform.
  const cum = [0];
  for (let i = 1; i <= dense.length; i += 1) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[dense.length];
  const step = total / sampleCount;
  const samples = [];
  let j = 0;
  for (let i = 0; i < sampleCount; i += 1) {
    const target = i * step;
    while (j < dense.length - 1 && cum[j + 1] < target) j += 1;
    const a = dense[j];
    const b = dense[(j + 1) % dense.length];
    const seg = cum[j + 1] - cum[j] || 1;
    const f = Math.min(1, Math.max(0, (target - cum[j]) / seg));
    const x = a[0] + (b[0] - a[0]) * f;
    const y = a[1] + (b[1] - a[1]) * f;
    const nx = dense[(j + 2) % dense.length];
    const px = dense[(j - 1 + dense.length) % dense.length];
    samples.push({ x, y, angle: Math.atan2(nx[1] - px[1], nx[0] - px[0]), dist: target });
  }
  // Curvature at each sample: how sharply the heading turns, for AI braking.
  for (let i = 0; i < sampleCount; i += 1) {
    const prev = samples[(i - 4 + sampleCount) % sampleCount];
    const next = samples[(i + 4) % sampleCount];
    let turn = next.angle - prev.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    samples[i].curve = Math.abs(turn);
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  return { samples, length: total, bounds: { minX, minY, maxX, maxY } };
}

/**
 * Nearest centreline sample to (x, y). `hint` is the caller's last index: the
 * search starts there and walks outward, so it stays cheap and never jumps to
 * the far side of the circuit when two stretches run close together.
 */
export function nearestSample(track, x, y, hint) {
  const n = track.samples.length;
  let best = hint;
  let bestD = Infinity;
  const window = 60;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % n) + n) % n;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the hint was stale (a reset, or a big jump), fall back to a full scan.
  if (bestD > 400 * 400) {
    for (let i = 0; i < n; i += 1) {
      const s = track.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  const s = track.samples[best];
  // Signed sideways offset from the centreline: negative is left of travel.
  const dx = x - s.x;
  const dy = y - s.y;
  const lateral = -Math.sin(s.angle) * dx + Math.cos(s.angle) * dy;
  return { index: best, dist: Math.sqrt(bestD), lateral, sample: s };
}

/** The sample `ahead` samples past `index` (wrapping around the lap). */
export function sampleAhead(track, index, ahead) {
  const n = track.samples.length;
  return track.samples[(((index + ahead) % n) + n) % n];
}
