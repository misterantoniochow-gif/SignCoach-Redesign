// Example 3-D hand poses built with simple forward kinematics.
//
// Used two ways:
//   1. The "shape guide" drawing that shows how each letter/sign looks.
//   2. Unit tests: every pose must pass its own letter and no other.
//
// Coordinates are pixel-like units as a camera would see a RIGHT hand with the
// palm facing the camera: x → right (thumb side), y ↓ down, z → away from the
// camera (negative z = toward the camera). Fingers bend toward the camera.
// These are simplified shapes, not motion-captured hands.

const MCP = {5: [25, -90, 0], 9: [5, -95, 0], 13: [-15, -90, 0], 17: [-33, -80, 0]};
const BONES = {5: [38, 24, 20], 9: [42, 27, 21], 13: [40, 25, 20], 17: [30, 19, 17]};
const CMC = [22, -20, -5], THUMB_MCP = [40, -40, -10];
const TOWARD_PALM = [0, 0, -1];

const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const mul = (a, k) => a.map(v => v * k);
const unit = a => mul(a, 1 / Math.hypot(...a));
const rad = d => (d * Math.PI) / 180;
const mix = (a, b, t) => add(a, mul(sub(b, a), t));

// Finger presets: k = knuckle (MCP) bend, p = middle joint (PIP), d = top joint (DIP), ab = sideways lean.
export const F = {
  up: {k: 0, p: 0, d: 0},
  fist: {k: 85, p: 100, d: 60},
  hook: {k: 10, p: 95, d: 70},
  curve: {k: 30, p: 60, d: 30},
  ocurve: {k: 45, p: 60, d: 35},
  ebend: {k: 20, p: 100, d: 75},
};

function fingerChain(base, {k = 0, p = 0, d = 0, ab = 0}) {
  const [x, y] = unit(MCP[base]);
  const t = rad(ab);
  const d0 = [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), 0];
  const dir = angle => add(mul(d0, Math.cos(rad(angle))), mul(TOWARD_PALM, Math.sin(rad(angle))));
  const [l1, l2, l3] = BONES[base];
  const pip = add(MCP[base], mul(dir(k), l1));
  const dip = add(pip, mul(dir(k + p), l2));
  const tip = add(dip, mul(dir(k + p + d), l3));
  return [pip, dip, tip];
}

// spec = {fingers: [index, middle, ring, pinky] presets (with optional overrides),
//         thumb: (pts) => [ip, tip] in raw arrays, pitch/roll/yaw: whole-hand rotation in degrees}
export function buildPose(spec) {
  const pts = Array(21);
  pts[0] = [0, 0, 0];
  pts[1] = CMC;
  pts[2] = THUMB_MCP;
  [5, 9, 13, 17].forEach((base, i) => {
    pts[base] = MCP[base];
    const [pip, dip, tip] = fingerChain(base, spec.fingers[i]);
    pts[base + 1] = pip;
    pts[base + 2] = dip;
    pts[base + 3] = tip;
  });
  const [ip, tip] = spec.thumb(pts);
  pts[3] = ip;
  pts[4] = tip;
  let out = pts;
  if (spec.pitch) out = out.map(q => rotX(q, spec.pitch));
  if (spec.roll) out = out.map(q => rotZ(q, spec.roll));
  if (spec.yaw) out = out.map(q => rotY(q, spec.yaw));
  return out.map(([x, y, z]) => ({x, y, z}));
}

function rotX([x, y, z], deg) { const t = rad(deg); return [x, y * Math.cos(t) - z * Math.sin(t), y * Math.sin(t) + z * Math.cos(t)]; }
function rotY([x, y, z], deg) { const t = rad(deg); return [x * Math.cos(t) + z * Math.sin(t), y, -x * Math.sin(t) + z * Math.cos(t)]; }
function rotZ([x, y, z], deg) { const t = rad(deg); return [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t), z]; }

// ---- thumb placements ----
const T = {
  out: () => [[62, -50, -5], [88, -55, -5]],                 // stretched out to the side (L, Y)
  alongside: () => [[45, -62, -12], [42, -88, -14]],         // A: against the side of the fist
  acrossPalm: () => [[30, -55, -18], [5, -62, -22]],         // B: folded across the palm, low
  front: () => [[30, -70, -48], [0, -88, -60]],              // S: across the front of the fingers
  overRing: () => [[30, -62, -30], [-12, -75, -44]],         // U/V/H: holding ring + pinky down
  overPinky: () => [[25, -60, -30], [-25, -72, -44]],        // W: holding the pinky down
  overMiddle: () => [[30, -66, -36], [2, -82, -50]],         // X, Z/1: resting on the middle finger
  under: x => () => [[25, -62, -20], [x, -90, -18]],         // T/N/M: tucked under the fingers
  touch: tipIndex => pts => {                                // meeting a fingertip (D, F, O)
    const tip = add(pts[tipIndex], [2, 3, -2]);
    return [add(mix(pts[2], tip, 0.5), [8, 2, -8]), tip];
  },
  midBase: pts => {                                          // K/P: between index + middle, on the middle finger
    const tip = add(mix(pts[9], pts[10], 0.55), [8, 0, -8]);
    return [add(mix(pts[2], tip, 0.5), [10, 0, -6]), tip];
  },
  cOpen: pts => {                                            // C: curved, opposite the fingertips with a gap
    const tip = add(pts[8], [6, 52, 4]);
    return [add(mix(pts[2], tip, 0.5), [14, 0, -10]), tip];
  },
  underTips: () => [[28, -50, -30], [-8, -58, -36]],         // E: across the palm under the fingertips
  parallel: () => [[46, -72, -16], [48, -104, -18]],         // G/Q: alongside the index, same direction
};

const up = (ab = 0) => ({...F.up, ab});
const fist = {...F.fist};

// Static handshapes. Letters J and Z use the I and "1" shapes plus motion.
export const SHAPES = {
  A: {fingers: [fist, fist, fist, fist], thumb: T.alongside},
  B: {fingers: [up(-12), up(-2), up(7), up(16)], thumb: T.acrossPalm},
  C: {fingers: [{...F.curve, ab: -12}, {...F.curve, ab: -2}, {...F.curve, ab: 7}, {...F.curve, ab: 14}], thumb: T.cOpen},
  D: {fingers: [up(), {k: 40, p: 70, d: 40}, {k: 45, p: 75, d: 40}, {k: 50, p: 80, d: 40}], thumb: T.touch(12)},
  E: {fingers: [{...F.ebend, ab: -8}, {...F.ebend}, {...F.ebend, ab: 6}, {...F.ebend, ab: 12}], thumb: T.underTips},
  F: {fingers: [{...F.ocurve}, up(4), up(0), up(-4)], thumb: T.touch(8)},
  G: {fingers: [up(), fist, fist, fist], thumb: T.parallel, roll: 90, yaw: 35},
  H: {fingers: [up(-12), up(-2), fist, fist], thumb: T.overRing, roll: 90, yaw: 35},
  I: {fingers: [fist, fist, fist, up(-5)], thumb: T.front},
  K: {fingers: [up(-4), {k: 35, p: 0, d: 0, ab: -10}, fist, fist], thumb: T.midBase},
  L: {fingers: [up(), fist, fist, fist], thumb: T.out},
  M: {fingers: [fist, fist, fist, fist], thumb: T.under(-24)},
  N: {fingers: [fist, fist, fist, fist], thumb: T.under(-5)},
  O: {fingers: [{...F.ocurve, ab: -10}, {...F.ocurve, ab: 0}, {k: 50, p: 62, d: 30, ab: 8}, {k: 55, p: 65, d: 30, ab: 16}], thumb: T.touch(8)},
  P: {fingers: [up(-4), {k: 35, p: 0, d: 0, ab: -10}, fist, fist], thumb: T.midBase, pitch: 115},
  Q: {fingers: [up(), fist, fist, fist], thumb: T.parallel, pitch: 160},
  R: {fingers: [up(-20), {k: 8, p: 0, d: 0, ab: 14}, fist, fist], thumb: T.overRing},
  S: {fingers: [fist, fist, fist, fist], thumb: T.front},
  T: {fingers: [fist, fist, fist, fist], thumb: T.under(15)},
  U: {fingers: [up(-12), up(-2), fist, fist], thumb: T.overRing},
  V: {fingers: [up(4), up(-8), fist, fist], thumb: T.overRing},
  W: {fingers: [up(5), up(0), up(-6), fist], thumb: T.overPinky},
  X: {fingers: [{...F.hook}, fist, fist, fist], thumb: T.overMiddle},
  Y: {fingers: [fist, fist, fist, up(-10)], thumb: T.out},
  // shapes used by phrase signs and motion letters
  ONE: {fingers: [up(), fist, fist, fist], thumb: T.overMiddle},
  FLAT: {fingers: [up(-12), up(-2), up(7), up(16)], thumb: T.alongside},
  FIVE: {fingers: [up(8), up(0), up(-6), up(-12)], thumb: T.out},
  ILY: {fingers: [up(), fist, fist, up(-10)], thumb: T.out},
  NO_OPEN: {fingers: [up(-10), up(-2), fist, fist], thumb: T.out, pitch: 50},
  NO_CLOSED: {fingers: [{k: 35, p: 55, d: 30, ab: -6}, {k: 35, p: 55, d: 30, ab: 2}, fist, fist], thumb: T.touch(8), pitch: 50},
};

export const POSES = Object.fromEntries(Object.entries(SHAPES).map(([k, s]) => [k, buildPose(s)]));
POSES.J = POSES.I;
POSES.Z = POSES.ONE;

// ---- helpers for tests and drawings ----
export const transform = (pts, fn) => pts.map(p => fn({...p}));
export const scale = (pts, k) => transform(pts, p => ({x: p.x * k, y: p.y * k, z: p.z * k}));
export const translate = (pts, dx, dy) => transform(pts, p => ({x: p.x + dx, y: p.y + dy, z: p.z}));
export const roll = (pts, deg) => pts.map(p => { const [x, y, z] = rotZ([p.x, p.y, p.z], deg); return {x, y, z}; });
export const yaw = (pts, deg) => pts.map(p => { const [x, y, z] = rotY([p.x, p.y, p.z], deg); return {x, y, z}; });
export const mirror = pts => transform(pts, p => ({x: -p.x, y: p.y, z: p.z}));

// Pixel-space points → MediaPipe-style normalized landmarks.
export function toNormalized(pts, width = 640, height = 480, cx = 320, cy = 400) {
  return pts.map(p => ({x: (p.x + cx) / width, y: (p.y + cy) / height, z: p.z / width}));
}
