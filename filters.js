// Smoothing and timing helpers. Pure functions (no DOM).

// One Euro filter (Casiez et al., 2012): heavy smoothing when the hand is
// still, almost none when it moves fast — less jitter without lag.
function lowPass() {
  let y = null;
  return {filter(x, a) { y = y === null ? x : a * x + (1 - a) * y; return y; }, reset() { y = null; }};
}
const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));

export function makeOneEuro({minCutoff = 1.2, beta = 0.02, dCutoff = 1} = {}) {
  const x = lowPass(), dx = lowPass();
  let prev = null, prevT = null;
  return {
    reset() { x.reset(); dx.reset(); prev = prevT = null; },
    filter(value, tMs) {
      if (prevT === null) { prev = value; prevT = tMs; dx.filter(0, 1); return x.filter(value, 1); }
      const dt = Math.max(1e-3, (tMs - prevT) / 1000);
      const speed = dx.filter((value - prev) / dt, alpha(dCutoff, dt));
      prev = value; prevT = tMs;
      return x.filter(value, alpha(minCutoff + beta * Math.abs(speed), dt));
    },
  };
}

// One Euro filter for a whole set of landmarks ({x, y, z} points).
export function makeLandmarkFilter(options) {
  let filters = null;
  return {
    reset() { filters = null; },
    filter(points, tMs) {
      filters ??= points.map(() => [makeOneEuro(options), makeOneEuro(options), makeOneEuro(options)]);
      return points.map((p, i) => ({
        x: filters[i][0].filter(p.x, tMs),
        y: filters[i][1].filter(p.y, tMs),
        z: filters[i][2].filter(p.z, tMs),
      }));
    },
  };
}

// Time-based lock-in: the shape must be held (passing) for `holdMs`. A brief
// wobble drains the meter instead of resetting it; frame rate doesn't matter.
export function makeHold({holdMs = 800, drain = 1.5, lostDrain = 2} = {}) {
  let held = 0, scores = [], locked = false;
  const snapshot = () => ({
    progress: Math.min(1, held / holdMs),
    locked,
    avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
  });
  return {
    reset() { held = 0; scores = []; locked = false; },
    // result = evaluate(...) output, or null when no hand is visible
    update(dt, result) {
      if (locked) return snapshot();
      dt = Math.max(0, Math.min(dt, 100));
      if (result && result.passed) {
        held += dt;
        scores.push(result.score);
        if (scores.length > 90) scores.shift();
      } else {
        held = Math.max(0, held - dt * (result ? drain : lostDrain));
        if (held === 0) scores = [];
      }
      if (held >= holdMs) locked = true;
      return snapshot();
    },
  };
}
