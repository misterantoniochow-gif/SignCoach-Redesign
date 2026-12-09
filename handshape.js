// SignCoach hand-shape engine. Pure functions, no DOM (unit-tested with Node).
//
// 1. measure(points)  → joint angles, thumb position, finger spacing and hand
//    direction, all independent of hand size and distance from the camera.
// 2. evaluate(shape, m) → a checklist: each check says what it expects, what
//    your hand is doing, how to fix it, and whether it is "core" (defines the
//    letter) or a detail.
//
// MediaPipe landmarks: 0 wrist | thumb 1-4 | index 5-8 | middle 9-12 | ring 13-16 | pinky 17-20

// Every threshold lives here. The in-app Tuning view shows live values next to them.
export const TUNING = {
  // Finger angles in degrees. "knuckle" = bend at the big knuckle; "bend" = angle
  // between the finger's lower segment and the rest of the finger (0 = straight).
  upMaxKnuckle: 40, upMaxBend: 40,         // straight finger
  downMinKnuckle: 50, downMinBend: 95,     // folded into the palm
  hookMaxKnuckle: 45, hookMinBend: 95,     // X / E: base up, tip curled
  curveMinBend: 45, curveMaxBend: 95,      // C / O: rounded
  curveMinKnuckle: 10, curveMaxKnuckle: 75,
  thumbOutColumn: 3.6, thumbOutGap: 0.5,  // thumb out: past the index side of the hand and away from the index knuckle
  touch: 0.36,                             // thumb tip near a fingertip (× palm length)
  together: 13, apart: 18,                 // index/middle angle in degrees
  crossed: -0.04,                          // middle tip past index tip (× palm length)
  frontDepth: -0.12, tuckedDepth: -0.05,   // thumb tip in front of / behind the curled fingers
  pointing: 0.55,                          // direction component needed to count as up/down/sideways
  palmFacing: 0.6,                         // on-screen ÷ real palm width when facing the camera
  passScore: 80,
};

export const FINGERS = ["index", "middle", "ring", "pinky"];
const JOINTS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]; // knuckle, middle joint, tip

export const SKELETON = {
  thumb: [[0, 1], [1, 2], [2, 3], [3, 4]],
  index: [[5, 6], [6, 7], [7, 8]],
  middle: [[9, 10], [10, 11], [11, 12]],
  ring: [[13, 14], [14, 15], [15, 16]],
  pinky: [[17, 18], [18, 19], [19, 20]],
  palm: [[0, 5], [5, 9], [9, 13], [13, 17], [0, 17]],
};

// MediaPipe gives x, y as fractions of the frame and z on roughly the same
// scale as x. Pixels make distances honest on 4:3 and 16:9 cameras.
export function toPoints(landmarks, width = 1, height = 1) {
  return landmarks.map(p => ({x: p.x * width, y: p.y * height, z: (p.z || 0) * width}));
}

// ---------- vector helpers ----------
const v = (a, b) => ({x: b.x - a.x, y: b.y - a.y, z: b.z - a.z});
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = a => Math.hypot(a.x, a.y, a.z);
const norm = a => { const l = len(a) || 1; return {x: a.x / l, y: a.y / l, z: a.z / l}; };
const scl = (a, k) => ({x: a.x * k, y: a.y * k, z: a.z * k});
const minus = (a, b) => ({x: a.x - b.x, y: a.y - b.y, z: a.z - b.z});
const dist = (a, b) => len(v(a, b));
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2});
const angle = (a, b) => (Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))) * 180) / Math.PI;
const dir2 = (a, b) => { const x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y) || 1; return {x: x / l, y: y / l}; };

// ---------- measurements ----------
export function measure(p) {
  const palm = dist(p[0], p[9]) || 1;
  const up = norm(v(p[0], p[9]));
  const rawAcross = v(p[17], p[5]);                       // pinky knuckle → index knuckle
  const across = norm(minus(rawAcross, scl(up, dot(rawAcross, up))));

  const fingers = JOINTS.map(([m, pip, tip]) => {
    // Long segments only (the fingertip bones are short and jittery).
    const knuckle = angle(v(p[0], p[m]), v(p[m], p[pip]));
    const bend = angle(v(p[m], p[pip]), v(p[pip], p[tip]));
    return {knuckle, bend};
  });

  // Thumb tip position in hand coordinates.
  const t = p[4];
  const col = q => dot(v(p[0], q), across);
  const c5 = col(p[5]), c17 = col(p[17]);
  const column = ((col(t) - c17) / ((c5 - c17) || 1)) * 3;   // 0 pinky · 1 ring · 2 middle · 3 index · >3 outside
  const height = dot(v(p[0], t), up) / palm;
  const pipZ = (p[6].z + p[10].z + p[14].z) / 3;
  const depth = (t.z - pipZ) / palm;                          // < 0: in front of the curled fingers
  const tipsHeight = [8, 12, 16, 20].map(i => dot(v(p[0], p[i]), up) / palm);

  const indexDir = dir2(p[5], p[8]);
  const middleDir = dir2(p[9], p[12]);
  const thumbDir = norm(v(p[2], p[4]));
  const indexDir3 = norm(v(p[5], p[8]));

  return {
    palm, fingers,
    spread: angle(v(p[5], p[8]), v(p[9], p[12])),
    cross: (col(p[8]) - col(p[12])) / palm,                   // < 0 when the middle tip is on the index side
    thumb: {
      fromIndexBase: dist(p[4], p[5]) / palm,
      column, height, depth,
      tipsHeight: Math.min(...tipsHeight),
      toIndex: dist(p[4], p[8]) / palm,
      toMiddle: dist(p[4], p[12]) / palm,
      toMiddleBase: dist(p[4], mid(p[9], p[10])) / palm,
      parallel: angle(thumbDir, indexDir3),
    },
    indexDir, middleDir,
    facing: dist2(p[5], p[17]) / (dist(p[5], p[17]) || 1),
  };
}

// ---------- finger states ----------
const T = TUNING;
const thumbIsOut = m => m.thumb.column > T.thumbOutColumn && m.thumb.fromIndexBase > T.thumbOutGap;
export const FINGER_STATES = {
  up:    {expect: "up",       ok: f => f.knuckle <= T.upMaxKnuckle && f.bend <= T.upMaxBend},
  straight: {expect: "straight", ok: f => f.bend <= T.upMaxBend},
  down:  {expect: "folded",   ok: f => f.knuckle >= T.downMinKnuckle && f.bend >= T.downMinBend},
  hook:  {expect: "hooked",   ok: f => f.knuckle <= T.hookMaxKnuckle && f.bend >= T.hookMinBend},
  curve: {expect: "curved",   ok: f => f.bend >= T.curveMinBend && f.bend <= T.curveMaxBend &&
                                       f.knuckle >= T.curveMinKnuckle && f.knuckle <= T.curveMaxKnuckle},
  closed:{expect: "curled in", ok: f => f.bend >= T.curveMinBend && f.knuckle >= T.curveMinKnuckle &&
                                        !(f.knuckle <= T.upMaxKnuckle && f.bend <= T.upMaxBend)},
};

export function describeFinger(f) {
  if (FINGER_STATES.up.ok(f)) return "straight up";
  if (FINGER_STATES.down.ok(f)) return "folded into your palm";
  if (FINGER_STATES.hook.ok(f)) return "bent like a hook";
  if (f.bend < T.curveMinBend && f.knuckle > T.upMaxKnuckle) return "bent forward at the knuckle";
  if (FINGER_STATES.curve.ok(f)) return "curved";
  return f.bend < T.upMaxBend + 15 ? "slightly bent" : "half folded";
}

function fingerHow(state, name, f) {
  switch (state) {
    case "up": return f.bend > T.upMaxBend
      ? `Straighten your ${name} finger all the way — no bend at the middle joint.`
      : `Lift your ${name} finger straight up from the knuckle.`;
    case "down": return f.knuckle < T.downMinKnuckle && f.bend >= T.downMinBend
      ? `Fold your ${name} finger down at the big knuckle too, so it tucks into your palm.`
      : `Fold your ${name} finger down into your palm.`;
    case "hook": return f.knuckle > T.hookMaxKnuckle
      ? `Lift the base of your ${name} finger up and curl only the top part into a hook.`
      : `Bend the top two joints of your ${name} finger down into a hook.`;
    case "curve": return f.bend > T.curveMaxBend || f.knuckle > T.curveMaxKnuckle
      ? `Open your ${name} finger a little — keep it rounded, not tightly curled.`
      : `Curve your ${name} finger more, like you're holding a cup.`;
    case "closed": return `Curl your ${name} finger in toward your thumb.`;
    case "straight": return `Straighten your ${name} finger (it can angle forward a little).`;
  }
  return "";
}

export function describeThumb(m) {
  const t = m.thumb, folded = i => m.fingers[i].knuckle >= T.downMinKnuckle;
  if (!folded(0) && t.toIndex < T.touch) return "touching your index fingertip";
  if (!folded(1) && t.toMiddle < T.touch) return "touching your middle fingertip";
  if (thumbIsOut(m)) return "sticking out to the side";
  if (t.column > 3.2) return "against the side of your index finger";
  if (t.toMiddleBase < 0.35 && t.height > 1.05) return "up between your index and middle fingers";
  if (t.depth < T.frontDepth) return "across the front of your fingers";
  if (t.height < 0.8) return "folded low across your palm";
  return `tucked under your ${columnName(t.column)}`;
}
const columnName = c => c > 2.2 ? "index finger" : c > 1.2 ? "index and middle fingers" : "first three fingers";

// ---------- rules beyond simple finger states ----------
// Each rule: label (checklist), expect (short), ok(m), value(m) for the Tuning view,
// how (what to do), why is added per letter in signs.js.
// Direction = whichever on-screen component dominates (so a tilted hand can't be both "down" and "sideways").
const pointsUp = d => -d.y > Math.abs(d.x) && -d.y > T.pointing;
const pointsDown = d => d.y > Math.abs(d.x) && d.y > T.pointing - 0.15;
const pointsSide = d => Math.abs(d.x) >= Math.abs(d.y) && Math.abs(d.x) > T.pointing - 0.1;
const pointName = d => (pointsUp(d) ? "up" : pointsDown(d) ? "down" : pointsSide(d) ? "sideways" : "toward the camera");

export const RULES = {
  thumbOut: {label: "Thumb", expect: "out", ok: thumbIsOut,
    value: m => `column ${m.thumb.column.toFixed(2)} (> ${T.thumbOutColumn}), gap ${m.thumb.fromIndexBase.toFixed(2)} (> ${T.thumbOutGap})`,
    how: "Stretch your thumb out away from your hand."},
  thumbIn: {label: "Thumb", expect: "tucked in", ok: m => !thumbIsOut(m),
    value: m => `column ${m.thumb.column.toFixed(2)}, gap ${m.thumb.fromIndexBase.toFixed(2)}`,
    how: "Bring your thumb in against your hand."},
  thumbAlongside: {label: "Thumb", expect: "at the side", ok: m => m.thumb.column > 3.2 && m.thumb.height > 0.7 && !thumbIsOut(m),
    value: m => `column ${m.thumb.column.toFixed(2)} (> 3.2), height ${m.thumb.height.toFixed(2)}`,
    how: "Rest your thumb straight up against the side of your index finger."},
  thumbAcrossPalm: {label: "Thumb", expect: "across palm", ok: m => m.thumb.column > 0.3 && m.thumb.column < 3.1 && m.thumb.height < 0.85 && !thumbIsOut(m),
    value: m => `column ${m.thumb.column.toFixed(2)}, height ${m.thumb.height.toFixed(2)} (< 0.85)`,
    how: "Fold your thumb across your palm."},
  thumbFront: {label: "Thumb", expect: "across front", ok: m => m.thumb.depth < T.frontDepth && m.thumb.column > 0.8 && m.thumb.column < 3.2,
    value: m => `depth ${m.thumb.depth.toFixed(2)} (< ${T.frontDepth}), column ${m.thumb.column.toFixed(2)}`,
    how: "Wrap your thumb across the front of your curled fingers."},
  thumbUnderT: underRule(2.0, 3.2, "between index + middle", "Tuck your thumb under your index finger so its tip peeks out between your index and middle fingers."),
  thumbUnderN: underRule(1.0, 2.0, "under 2 fingers", "Tuck your thumb under your index and middle fingers so its tip peeks out between your middle and ring fingers."),
  thumbUnderM: underRule(-0.2, 1.0, "under 3 fingers", "Tuck your thumb under your first three fingers so its tip peeks out between your ring finger and pinky."),
  thumbUnderTips: {label: "Thumb", expect: "under fingertips", ok: m => m.thumb.column > 0.2 && m.thumb.column < 3.1 && m.thumb.height < m.thumb.tipsHeight + 0.05 && !thumbIsOut(m),
    value: m => `height ${m.thumb.height.toFixed(2)} vs fingertips ${m.thumb.tipsHeight.toFixed(2)}`,
    how: "Fold your thumb across your palm, just under your bent fingertips."},
  touchIndex: {label: "Thumb", expect: "touch index tip", ok: m => m.thumb.toIndex < T.touch,
    value: m => `gap ${m.thumb.toIndex.toFixed(2)} (< ${T.touch})`,
    how: "Touch your thumb tip to your index fingertip."},
  touchMiddle: {label: "Thumb", expect: "touch middle tip", ok: m => m.thumb.toMiddle < T.touch,
    value: m => `gap ${m.thumb.toMiddle.toFixed(2)} (< ${T.touch})`,
    how: "Touch your thumb tip to the tip of your middle finger."},
  touchBoth: {label: "Thumb", expect: "touch fingertips", ok: m => m.thumb.toIndex < T.touch && m.thumb.toMiddle < T.touch + 0.1,
    value: m => `gaps ${m.thumb.toIndex.toFixed(2)}, ${m.thumb.toMiddle.toFixed(2)}`,
    how: "Bring your fingertips down to meet your thumb tip, making a round O."},
  thumbGapC: {label: "Thumb", expect: "open gap", ok: m => m.thumb.toIndex > 0.4 && m.thumb.toIndex < 1.3,
    value: m => `gap ${m.thumb.toIndex.toFixed(2)} (0.4–1.3)`,
    how: "Curve your thumb under your fingers, leaving a gap — like holding a can."},
  thumbMidBase: {label: "Thumb", expect: "between fingers", ok: m => m.thumb.toMiddleBase < 0.38,
    value: m => `gap ${m.thumb.toMiddleBase.toFixed(2)} (< 0.38)`,
    how: "Put your thumb tip up between your index and middle fingers, touching your middle finger."},
  thumbNotBetween: {label: "Thumb", expect: "holding fingers down", ok: m => m.thumb.toMiddleBase > 0.42 && !thumbIsOut(m),
    value: m => `gap to middle finger ${m.thumb.toMiddleBase.toFixed(2)} (> 0.42)`,
    how: "Bring your thumb down to hold your ring and pinky fingers."},
  thumbParallel: {label: "Thumb", expect: "beside index", ok: m => m.thumb.parallel < 35 && m.thumb.toIndex < 0.95,
    value: m => `angle to index ${m.thumb.parallel.toFixed(0)}° (< 35)`,
    how: "Point your thumb the same way as your index finger, just below it."},
  together: {label: "Spacing", expect: "together", ok: m => m.spread < T.together,
    value: m => `${m.spread.toFixed(0)}° (< ${T.together})`,
    how: "Press your index and middle fingers together."},
  apart: {label: "Spacing", expect: "apart", ok: m => m.spread > T.apart,
    value: m => `${m.spread.toFixed(0)}° (> ${T.apart})`,
    how: "Spread your index and middle fingers apart."},
  crossed: {label: "Cross", expect: "crossed", ok: m => m.cross < T.crossed,
    value: m => `${m.cross.toFixed(2)} (< ${T.crossed})`,
    how: "Cross your middle finger over the front of your index finger."},
  notCrossed: {label: "Cross", expect: "side by side", ok: m => m.cross >= T.crossed,
    value: m => `${m.cross.toFixed(2)} (≥ ${T.crossed})`,
    how: "Uncross your fingers so they sit side by side."},
  pointUp: {label: "Direction", expect: "up", ok: m => pointsUp(m.indexDir),
    value: m => `index ${pointName(m.indexDir)} (y ${m.indexDir.y.toFixed(2)})`,
    how: "Point your fingers up toward the ceiling."},
  pointSide: {label: "Direction", expect: "sideways", ok: m => pointsSide(m.indexDir),
    value: m => `index ${pointName(m.indexDir)} (x ${m.indexDir.x.toFixed(2)})`,
    how: "Turn your hand so your fingers point sideways, across your body."},
  pointDown: {label: "Direction", expect: "down", ok: m => pointsDown(m.indexDir),
    value: m => `index ${pointName(m.indexDir)} (y ${m.indexDir.y.toFixed(2)})`,
    how: "Turn your hand over so your index finger points down at the floor."},
  middleDown: {label: "Direction", expect: "down", ok: m => m.middleDir.y > 0.35,
    value: m => `middle finger y ${m.middleDir.y.toFixed(2)}`,
    how: "Tip your hand forward so your middle finger points down at the floor."},
  palmForward: {label: "Palm", expect: "to camera", ok: m => m.facing > T.palmFacing,
    value: m => `${m.facing.toFixed(2)} (> ${T.palmFacing})`,
    how: "Turn your palm to face the camera."},
};

function underRule(lo, hi, expect, how) {
  return {
    label: "Thumb", expect,
    ok: m => m.thumb.depth > T.tuckedDepth && m.thumb.column > lo && m.thumb.column < hi && m.thumb.height > 0.7,
    value: m => `column ${m.thumb.column.toFixed(2)} (${lo}–${hi}), depth ${m.thumb.depth.toFixed(2)} (> ${T.tuckedDepth})`,
    how,
  };
}

// ---------- evaluation ----------
// shape: {fingers: [state|null ×4], rules: [ruleId…], soft: [ruleId…], why: {checkId: text}}
// m = null → checklist only (no verdict), used to show expectations before a hand appears.
export function evaluate(shape, m) {
  const has = m != null;
  const checks = [];
  shape.fingers.forEach((state, i) => {
    if (!state) return;
    const name = FINGERS[i], spec = FINGER_STATES[state], f = has ? m.fingers[i] : null;
    const ok = has ? spec.ok(f) : null;
    checks.push({
      id: name, label: name[0].toUpperCase() + name.slice(1), expect: spec.expect, core: true, weight: 17, ok,
      finger: i,
      what: has && !ok ? `Your ${name} finger is ${describeFinger(f)}.` : "",
      how: has ? fingerHow(state, name, f) : "",
      why: shape.why?.[name] || "",
      value: has ? `knuckle ${f.knuckle.toFixed(0)}°, bend ${f.bend.toFixed(0)}°` : "",
    });
  });
  const soft = new Set(shape.soft || []);
  for (const id of [...(shape.rules || []), ...(shape.soft || [])]) {
    const r = RULES[id];
    const ok = has ? r.ok(m) : null;
    checks.push({
      id, label: r.label, expect: r.expect, core: !soft.has(id), weight: soft.has(id) ? 12 : 17, ok,
      what: has && !ok ? ruleWhat(id, m) : "",
      how: r.how, why: shape.why?.[id] || "",
      value: has ? r.value(m) : "",
    });
  }
  if (!has) return {checks, score: null, passed: false};
  const total = checks.reduce((s, c) => s + c.weight, 0);
  const earned = checks.reduce((s, c) => s + (c.ok ? c.weight : 0), 0);
  const score = Math.round((100 * earned) / total);
  const passed = checks.every(c => c.ok || !c.core) && score >= T.passScore;
  return {checks, score, passed};
}

function ruleWhat(id, m) {
  const r = RULES[id];
  if (r.label === "Thumb") return `Your thumb is ${describeThumb(m)}.`;
  if (id === "together") return `Your index and middle fingers are spread ${m.spread.toFixed(0)}° apart.`;
  if (id === "apart") return "Your index and middle fingers are touching.";
  if (id === "crossed") return "Your fingers aren't crossed.";
  if (id === "notCrossed") return "Your fingers are crossed.";
  if (r.label === "Direction") return `Your fingers are pointing ${pointName(id === "middleDown" ? m.middleDir : m.indexDir)}.`;
  if (id === "palmForward") return "Your palm is turned away from the camera.";
  return "";
}
