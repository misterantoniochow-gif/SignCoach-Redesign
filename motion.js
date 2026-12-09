// Movement recognition: J and Z drawn in the air, and the movements of phrase
// signs (touch-and-move-away, circles, nods, snaps, holds at a body location).
// Pure functions, no DOM. Positions are pixels; distances are compared in
// "units" (palm lengths, or face heights for body locations) so they don't
// depend on how close you are to the camera.

const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const avg = pts => ({x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length});

// ---------- where on the hand / body ----------
export function anchorPoint(p, anchor) {
  switch (anchor) {
    case "fingertips": return avg([p[8], p[12]]);
    case "index": return p[8];
    case "thumb": return p[4];
    case "knuckles": return avg([p[5], p[9], p[13], p[17]]);
    case "pinky": return p[20];
    default: return avg([p[0], p[5], p[9], p[13], p[17]]); // palm
  }
}

// face = {box: {x, y, w, h}, eyes: {x, y}, nose: {x, y}, mouth: {x, y}} in pixels
export function faceZones(face) {
  if (!face) return null;
  const h = face.box.h;
  return {
    unit: h,
    forehead: {x: face.eyes.x, y: face.eyes.y - 0.4 * h, r: 0.6 * h},
    chin: {x: face.mouth.x, y: face.mouth.y + 0.25 * h, r: 0.45 * h},
    chest: {x: face.nose.x, y: face.mouth.y + 1.5 * h, r: 0.85 * h},
  };
}
export const inZone = (pt, zone) => hyp(pt, zone) <= zone.r;

// ---------- recent path of a point ----------
export function makeTrail(windowMs = 2200) {
  let pts = [];
  return {
    push(t, p, unit) {
      pts.push({t, x: p.x / unit, y: p.y / unit, px: p.x, py: p.y});
      while (pts.length && t - pts[0].t > windowMs) pts.shift();
    },
    points: () => pts,
    clear() { pts = []; },
  };
}

// J: the pinky moves down, then hooks sideways (either direction, so it works
// for left and right hands). Returns stage 0 (nothing), 1 (moved down), 2 (done).
export function detectJ(pts, {drop = 0.45, hook = 0.3} = {}) {
  let stage = 0;
  for (let j = 1; j < pts.length; j++) {
    let top = j;
    for (let i = j - 1; i >= 0 && pts[j].t - pts[i].t <= 1500; i--) if (pts[i].y < pts[top].y) top = i;
    if (pts[j].y - pts[top].y < drop) continue;
    stage = 1;
    for (let k = j + 1; k < pts.length && pts[k].t - pts[j].t <= 1000; k++) {
      if (Math.abs(pts[k].x - pts[j].x) >= hook && pts[k].y - pts[j].y <= 0.2) return {stage: 2, done: true};
    }
  }
  return {stage, done: false};
}

// Ramer–Douglas–Peucker line simplification (keeps the corners of a drawn shape).
export function simplify(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const L = hyp(a, b) || 1e-9;
  let far = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b.y - a.y) * pts[i].x - (b.x - a.x) * pts[i].y + b.x * a.y - b.y * a.x) / L;
    if (d > far) { far = d; idx = i; }
  }
  if (far <= eps) return [a, b];
  return [...simplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...simplify(pts.slice(idx), eps)];
}

// Z: across, diagonally down and back, across again (same direction as the
// first stroke). Mirror images count, for left-handed signers.
export function detectZ(pts, {eps = 0.12, stroke = 0.3} = {}) {
  const v = simplify(pts, eps);
  const segs = v.slice(1).map((p, i) => ({dx: p.x - v[i].x, dy: p.y - v[i].y}));
  const across = s => Math.abs(s.dx) >= stroke && Math.abs(s.dy) <= 0.7 * Math.abs(s.dx);
  let best = 0;
  for (let i = 0; i < segs.length; i++) {
    const [s1, s2, s3] = [segs[i], segs[i + 1], segs[i + 2]];
    if (!across(s1)) continue;
    best = Math.max(best, 1);
    if (!s2 || !(s2.dy >= 0.3 && Math.sign(s2.dx) === -Math.sign(s1.dx) && Math.abs(s2.dx) >= 0.15)) continue;
    best = Math.max(best, 2);
    if (s3 && across(s3) && Math.sign(s3.dx) === Math.sign(s1.dx)) return {stage: 3, done: true};
  }
  return {stage: best, done: false};
}

// ---------- letters drawn in the air ----------
// Tracks the fingertip while the handshape is right; brief slips are tolerated.
export function makeLetterMotion(kind) {
  const trail = makeTrail(2400);
  const tipIndex = kind === "J" ? 20 : 8;
  let offMs = 0;
  return {
    reset() { trail.clear(); offMs = 0; },
    trail: () => trail.points(),
    update({t, dt, pts, palm, shapeOk}) {
      if (!pts) { offMs += dt; if (offMs > 400) trail.clear(); return {progress: 0, done: false}; }
      if (!shapeOk) { offMs += dt; if (offMs > 300) trail.clear(); }
      else { offMs = 0; trail.push(t, pts[tipIndex], palm); }
      const r = kind === "J" ? detectJ(trail.points()) : detectZ(trail.points());
      const steps = kind === "J" ? 2 : 3;
      const hint = !shapeOk ? null
        : kind === "J" ? (r.stage === 0 ? "Now draw the J: move your pinky straight down…" : "…then curve it around to finish the J.")
        : ["Now draw the Z: move your finger across…", "…then diagonally down and back…", "…then across again."][Math.min(r.stage, 2)];
      return {progress: r.stage / steps, done: r.done, hint};
    },
  };
}

// ---------- phrase signs ----------
const LOCATION_NAMES = {forehead: "forehead", chin: "chin", chest: "chest"};
const ANCHOR_NAMES = {fingertips: "fingertips", palm: "hand", index: "index finger", thumb: "thumb", knuckles: "fist"};

// sign: entry from SIGNS (signs.js). Each update gets:
//   {t, dt, pts, palm (px), m (measure), shapeOk, zones (faceZones or null), faceTracking (bool)}
export function makeSignTracker(sign) {
  const s = {held: 0, phase: "touch", touchMs: 0, origin: null, moveStart: 0, buf: [], outMs: 0,
             dir: 0, ext: null, flips: [], snaps: 0, open: false, firstSnap: 0};
  const reset = () => Object.assign(s, {held: 0, phase: "touch", touchMs: 0, origin: null, buf: [], outMs: 0,
                                        dir: 0, ext: null, flips: [], snaps: 0, open: false});
  return {
    reset,
    update(f) {
      if (!f.pts) { s.held = Math.max(0, s.held - f.dt * 2); return {progress: 0, done: false, hint: "Show your hand to the camera."}; }
      const anchor = anchorPoint(f.pts, sign.anchor);
      const zone = sign.location && f.zones ? f.zones[sign.location] : null;
      const needFace = sign.location && f.faceTracking && !f.zones;
      if (needFace) return {progress: 0, done: false, hint: "Keep your face in the camera view — this sign is made on your body."};
      const inLoc = !sign.location || !zone || inZone(anchor, zone);   // no face tracking → location not checked
      const unit = f.zones ? f.zones.unit : f.palm * 1.6;
      const where = `Bring your ${ANCHOR_NAMES[sign.anchor]} to your ${LOCATION_NAMES[sign.location]}.`;
      switch (sign.motion) {
        case "hold": {
          s.held = f.shapeOk && inLoc ? s.held + f.dt : Math.max(0, s.held - f.dt * 1.5);
          return {progress: Math.min(1, s.held / 600), done: s.held >= 600,
                  hint: !f.shapeOk ? null : !inLoc ? where : "Hold it there…", anchor, zone};
        }
        case "away": {
          if (s.phase === "touch") {
            s.touchMs = f.shapeOk && inLoc ? s.touchMs + f.dt : 0;
            if (s.touchMs >= 150) { s.phase = "move"; s.origin = anchor; s.moveStart = f.t; }
            return {progress: Math.min(0.4, s.touchMs / 375), done: false,
                    hint: !f.shapeOk ? null : inLoc ? "Good — hold there a moment…" : where.replace("Bring", "Touch"), anchor, zone};
          }
          const d = hyp(anchor, s.origin) / unit;
          if (d >= 1.0) return {progress: 1, done: true, hint: "", anchor, zone};
          if (f.t - s.moveStart > 1600) { s.phase = "touch"; s.touchMs = 0; }
          return {progress: 0.5 + 0.5 * Math.min(1, d), done: false,
                  hint: sign.location === "chin" ? "Now move your hand forward and down, away from your chin." : "Now move your hand out and away.", anchor, zone};
        }
        case "circle": {
          if (!(f.shapeOk && inLoc)) {
            s.outMs += f.dt;
            if (s.outMs > 500) s.buf = [];
            return {progress: 0, done: false, hint: !f.shapeOk ? null : where.replace("Bring your hand to", "Put your hand on"), anchor, zone};
          }
          s.outMs = 0;
          s.buf.push({t: f.t, x: anchor.x / unit, y: anchor.y / unit});
          while (s.buf.length && f.t - s.buf[0].t > 2500) s.buf.shift();
          const turn = circleTurn(s.buf);
          return {progress: Math.min(1, Math.abs(turn) / 300), done: Math.abs(turn) >= 300,
                  hint: "Rub your hand in a circle on your chest.", anchor, zone};
        }
        case "nod": {
          if (!f.shapeOk) { s.dir = 0; s.ext = null; return {progress: 0, done: false, hint: null, anchor}; }
          const y = anchor.y / f.palm, H = 0.12;
          if (s.ext === null) s.ext = y;
          if (s.dir === 0) { if (y > s.ext + H) { s.dir = 1; s.ext = y; } else if (y < s.ext - H) { s.dir = -1; s.ext = y; } }
          else if (s.dir === 1) { if (y > s.ext) s.ext = y; else if (y < s.ext - H) { s.dir = -1; s.ext = y; s.flips.push(f.t); } }
          else { if (y < s.ext) s.ext = y; else if (y > s.ext + H) { s.dir = 1; s.ext = y; s.flips.push(f.t); } }
          s.flips = s.flips.filter(t => f.t - t < 2500);
          const moved = s.dir !== 0 ? 1 : 0;
          return {progress: Math.min(1, (moved + s.flips.length) / 3), done: s.flips.length >= 2,
                  hint: "Nod your fist up and down at the wrist.", anchor};
        }
        case "snap": {
          const fi = f.m.fingers;
          const isOpen = fi[0].bend < 50 && fi[1].bend < 50 && f.m.thumb.toIndex > 0.55;
          const isClosed = f.m.thumb.toIndex < 0.38;
          if (!f.shapeOk) return {progress: s.snaps / 2, done: false, hint: null, anchor};
          if (isOpen) s.open = true;
          else if (isClosed && s.open) { s.open = false; s.snaps++; if (s.snaps === 1) s.firstSnap = f.t; }
          if (s.snaps === 1 && f.t - s.firstSnap > 3000) s.snaps = 0;
          return {progress: (s.snaps + (s.open ? 0.5 : 0)) / 2, done: s.snaps >= 2,
                  hint: !s.open && s.snaps === 0 ? "Hold your index and middle fingers out, thumb open."
                        : s.open ? "Snap them closed onto your thumb." : "Once more — open, then snap closed.", anchor};
        }
      }
      return {progress: 0, done: false, hint: null};
    },
  };
}

// Total angle (degrees) swept around the path's center, ignoring tiny jitter.
export function circleTurn(buf, minRadius = 0.05) {
  if (buf.length < 8) return 0;
  const c = avg(buf);
  let total = 0, prev = null;
  for (const p of buf) {
    if (hyp(p, c) < minRadius) continue;
    const a = Math.atan2(p.y - c.y, p.x - c.x);
    if (prev !== null) {
      let d = a - prev;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      total += d;
    }
    prev = a;
  }
  return (total * 180) / Math.PI;
}

// Double letters (the two Os in BOOK): after one locks in, the next one counts
// once the hand slides a little or the shape is briefly released.
export function makeRearm(slide = 0.3) {
  let origin = null, armed = true, offMs = 0;
  return {
    disarm(at) { origin = at; armed = false; offMs = 0; },
    armed: () => armed,
    update(at, palm, passed, dt) {
      if (armed) return true;
      offMs = passed ? 0 : offMs + dt;
      if (offMs >= 150 || (origin && hyp(at, origin) / palm >= slide)) armed = true;
      return armed;
    },
  };
}
