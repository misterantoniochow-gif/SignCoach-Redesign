// SignCoach — UI, camera loop, and practice flow.
//   signs.js    letters, phrase signs, phrases, words
//   handshape.js measurements + checklist      motion.js J/Z + sign movements
//   coach.js    feedback text                   reference.js shape-guide drawing
//   filters.js  smoothing + hold timer          tracker.js MediaPipe (background thread)

import {LETTERS, ALPHABET, SIGN_SHAPES, SIGNS, PHRASES, WORDS} from "./signs.js";
import {toPoints, measure, evaluate, SKELETON, TUNING, FINGERS} from "./handshape.js";
import {makeLandmarkFilter, makeHold} from "./filters.js";
import {makeLetterMotion, makeSignTracker, faceZones, makeRearm, anchorPoint} from "./motion.js";
import {advise, lookalike} from "./coach.js";
import {drawReference} from "./reference.js";
import {letterStats, level, overall, pickSession, summarize, formatSeconds} from "./stats.js";
import {createTracker} from "./tracker.js";

const STORE_KEY = "signcoach-progress"; // same key as V5/V6/V7, so progress carries over
const PREFS_KEY = "signcoach-prefs";
const HOLD_MS = 800, NEXT_DELAY = 900, FREE_RESET_DELAY = 1400, HAND_LOST_MS = 300;
const STRUGGLE_MS = 3500;  // show the full coach after this long without success
const UI_INTERVAL = 90;    // text/checklist refresh (the canvas updates every frame)

// Colors drawn on the camera view (tuned to read on top of live video).
const INK = {good: "#35c2a5", fix: "#f2a35a", neutral: "rgba(255, 255, 255, 0.78)", joint: "#ffffff",
             label: "rgba(15, 19, 21, 0.86)", font: '"Instrument Sans", system-ui, sans-serif'};

const $ = s => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const video = $("#video"), canvas = $("#canvas"), ctx = canvas.getContext("2d");
const labels = $("#labels"), lctx = labels.getContext("2d");

const SIGN_POSE = {FLAT: "FLAT", FIST: "S", FIVE: "FIVE", ILY: "ILY", ONE: "ONE", W: "W", NO: "NO_OPEN"};
const signLabel = id => ({THANKYOU: "THANK YOU", ILY: "I LOVE YOU"}[id] || id);
const nameOf = t => (t.kind === "letter" ? t.id : signLabel(t.id));
const shapeOf = t => (t.kind === "letter" ? LETTERS[t.id] : SIGN_SHAPES[SIGNS[t.id].shape]);
const sameTarget = (a, b) => a && b && a.kind === b.kind && a.id === b.id;
const capital = s => s[0].toUpperCase() + s.slice(1);

const prefs = loadJSON(PREFS_KEY, {leftHanded: false, wordLevel: "easy", name: ""});
const state = {
  mode: "letters", run: "free",           // run: free | session | word | phrase
  queue: [], index: 0, title: "", phrase: null, pendingPhrase: null,
  target: {kind: "letter", id: "B"},
  results: [], epoch: 0, cooldown: false,
  targetStart: null, handTime: 0, scores: [], progress: 0, motionHint: null,
  rearm: makeRearm(0.3), rearmHint: "",
  cameraOn: false, paused: false, busy: false, pumpId: 0,
  lastFrameTs: 0, lastHandAt: 0, frameNo: 0,
  fps: 0, frames: 0, fpsSince: 0, inferMs: 0,
  faceState: "off", face: null, faceSeenAt: 0,
  lastUi: 0, lookalike: null, lookalikeAt: 0, lastResult: null, lastM: null,
  turn: 0, guideHighlight: null, debug: false, lastWord: "", resetArmed: null,
};
let tracker = null, stream = null, motion = null;
let history = loadHistory();
const filter = makeLandmarkFilter({minCutoff: 1.2, beta: 0.02});
const hold = makeHold({holdMs: HOLD_MS});

// ---------- storage ----------
function loadJSON(key, fallback) {
  try { return {...fallback, ...JSON.parse(localStorage.getItem(key) || "{}")}; } catch { return {...fallback}; }
}
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* private mode */ } }
function loadHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
    return Array.isArray(raw)
      ? raw.filter(r => r && Number.isFinite(r.score) && (LETTERS[r.letter] || SIGNS[r.sign]))
      : [];
  } catch { return []; }
}
function saveHistory() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(history.slice(-2000))); } catch { /* keep in memory */ }
  renderProgress();
}

// ---------- target ----------
function setTarget(target, {rearm = false, rearmHint = ""} = {}) {
  state.target = target;
  state.cooldown = false;
  state.targetStart = null;
  state.handTime = 0;
  state.scores = [];
  state.progress = 0;
  state.motionHint = null;
  state.lookalike = null;
  hold.reset();
  state.rearm = makeRearm(0.3);
  state.rearmHint = rearmHint;
  if (rearm && state.lockPoint) state.rearm.disarm(state.lockPoint);
  motion = target.kind === "sign" ? makeSignTracker(SIGNS[target.id])
    : LETTERS[target.id].motion ? makeLetterMotion(LETTERS[target.id].motion) : null;

  const letter = target.kind === "letter";
  const info = letter ? LETTERS[target.id] : SIGNS[target.id];
  $("#targetEyebrow").textContent = !letter ? "Sign"
    : state.run === "phrase" ? "Fingerspell your name" : state.run === "word" ? `Spelling ${state.title}`
    : state.run === "session" ? "Practice session" : "Fingerspelling";
  $("#targetGlyph").textContent = letter ? target.id : signLabel(target.id);
  $("#targetGlyph").classList.toggle("word", !letter);
  $("#targetGlyph").classList.remove("locked");
  $("#targetName").textContent = letter ? `Letter ${target.id}` : capital(info.english);
  $("#targetSub").textContent = letter
    ? (info.motion ? `Drawn in the air. Make the shape, then trace ${target.id}.` : "Hold the handshape steady.")
    : `${capital(SIGN_SHAPES[info.shape].label)}.`;
  $("#trickyBadge").hidden = !(letter && info.tricky);
  $("#steps").replaceChildren(...info.steps.map(s => el("li", null, s)));
  document.querySelectorAll(".letter").forEach(b => {
    const on = letter && b.dataset.letter === target.id && state.run === "free";
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", on);
  });
  $("#lockedBanner").classList.remove("show");
  $("#lockedBanner").textContent = "";
  renderLock(0, false);
  buildChecklist();
  renderModeBar();
  state.guideHighlight = null;
  drawGuide();
  if (!state.cameraOn) setCoach("idle", "Turn on your camera, then hold one hand inside the frame.", []);
}

function drawGuide() {
  const t = state.target, letter = t.kind === "letter";
  drawReference($("#guideCanvas"), {
    pose: letter ? t.id : SIGN_POSE[SIGNS[t.id].shape],
    leftHanded: prefs.leftHanded,
    highlight: state.guideHighlight,
    motion: letter ? LETTERS[t.id].motion || null : null,
    sign: letter ? null : {location: SIGNS[t.id].location, motion: SIGNS[t.id].motion},
    turn: state.turn,
  });
}

function buildChecklist() {
  const {checks} = evaluate(shapeOf(state.target), null);
  $("#checks").replaceChildren(...checks.map(c => {
    const cell = el("div", "check" + (c.core ? "" : " soft"));
    cell.dataset.id = c.id;
    cell.title = c.core ? "Required for this sign" : "Detail: lowers the match but won't stop you";
    cell.append(el("span", "cLabel", c.label), el("span", "cState"), el("span", "cExpect", capital(c.expect)));
    return cell;
  }));
}

function updateChecklist(result) {
  const cells = $("#checks").children;
  result.checks.forEach((c, i) => {
    const cell = cells[i];
    if (!cell) return;
    cell.classList.toggle("ok", c.ok === true);
    cell.classList.toggle("bad", c.ok === false);
  });
}

// ---------- modes ----------
function setMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".tab").forEach(b => {
    const on = b.dataset.mode === mode;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on);
  });
  for (const m of ["letters", "words", "phrases"]) $("#panel-" + m).hidden = m !== mode;
  closeModal();
  if (mode === "letters") toFree({kind: "letter", id: state.target.kind === "letter" ? state.target.id : "A"});
  if (mode === "words") startWord();
  if (mode === "phrases") { enableFace(); startPhrase(state.phrase || PHRASES[0]); }
}

function startQueue(run, queue, title) {
  state.epoch++;
  state.run = run;
  state.queue = queue;
  state.index = 0;
  state.results = [];
  state.title = title;
  closeModal();
  setTarget(queue[0]);
}

function toFree(target) {
  state.epoch++;
  state.run = "free";
  state.queue = [];
  closeModal();
  setTarget(target);
}

function startSession() {
  startQueue("session", pickSession(history, ALPHABET, 5).map(id => ({kind: "letter", id})), "Practice session");
}

function startWord(word) {
  if (!word) {
    const list = WORDS[prefs.wordLevel].filter(w => w !== state.lastWord);
    word = list[Math.floor(Math.random() * list.length)];
  }
  state.lastWord = word;
  startQueue("word", [...word].map(id => ({kind: "letter", id})), word);
}

function cleanName(raw) { return (raw || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 14); }

function startPhrase(phrase) {
  state.phrase = phrase;
  document.querySelectorAll(".phrase").forEach(b => b.classList.toggle("active", b.dataset.id === phrase.id));
  const name = cleanName(prefs.name);
  if (phrase.needsName && !name) {
    // Ask for the name inline instead of a browser pop-up.
    state.pendingPhrase = phrase;
    $("#phraseNameForm").hidden = false;
    $("#phraseNameInput").focus();
    return;
  }
  $("#phraseNameForm").hidden = true;
  state.pendingPhrase = null;
  const queue = phrase.signs.flatMap(s => (s === "#name"
    ? [...cleanName(prefs.name)].map(id => ({kind: "letter", id}))
    : [{kind: "sign", id: s}]));
  startQueue("phrase", queue, phrase.english.replace("…", capital(cleanName(prefs.name).toLowerCase() || "…")));
}

function renderModeBar() {
  const bar = $("#modeBar");
  if (state.run === "free") { bar.hidden = true; return; }
  bar.hidden = false;
  const n = state.queue.length, at = Math.min(state.index + 1, n);
  const title = {session: "Practice session", word: `Spell ${state.title}`, phrase: `“${state.title}”`}[state.run];
  const head = el("div", "modeHead");
  const left = el("span", null, title);
  const right = el("span", "muted", `${at} of ${n}`);
  const exit = el("button", "linkBtn", "Exit");
  exit.type = "button";
  exit.onclick = () => toFree(state.target.kind === "letter" ? state.target : {kind: "letter", id: "A"});
  const side = el("span", "modeSide");
  side.append(right, exit);
  head.append(left, side);
  const tiles = el("div", "modeTiles");
  tiles.append(...state.queue.map((t, i) => el("span",
    "modeTile" + (t.kind === "sign" ? " sign" : "") + (i < state.index ? " done" : i === state.index ? " current" : ""), nameOf(t))));
  bar.replaceChildren(head, tiles);
}

// ---------- frame loop ----------
// One detection at a time, always on the newest camera frame. Each camera start
// gets its own loop id so a stale loop from before can never run twice.
function startPump() {
  const id = ++state.pumpId;
  const next = () => (video.requestVideoFrameCallback ? video.requestVideoFrameCallback(pump) : requestAnimationFrame(pump));
  async function pump() {
    if (!state.cameraOn || id !== state.pumpId) return;
    next();
    if (state.paused || !tracker || state.busy || video.readyState < 2) return;
    state.busy = true;
    const ts = performance.now();
    const wantFace = state.target.kind === "sign" && state.faceState === "ready" && state.frameNo++ % 3 === 0;
    try {
      const r = await tracker.detect(video, ts, {face: wantFace});
      if (r && state.cameraOn) onResult(r, ts);
    } catch (err) {
      console.error(err);
    } finally {
      state.busy = false;
    }
  }
  next();
}

function onResult(r, ts) {
  const dt = state.lastFrameTs ? Math.min(ts - state.lastFrameTs, 200) : 33;
  state.lastFrameTs = ts;
  trackFps(ts);
  state.inferMs = state.inferMs ? state.inferMs * 0.9 + r.ms * 0.1 : r.ms;
  if (r.face) { state.face = smoothFace(state.face, r.face); state.faceSeenAt = ts; }
  const face = state.face && ts - state.faceSeenAt < 800 ? state.face : null;

  if (!r.hand) return noHand(dt, ts, face);
  if (ts - state.lastHandAt > HAND_LOST_MS) filter.reset();
  state.lastHandAt = ts;
  $("#cameraMessage").hidden = true;

  const pts = filter.filter(toPoints(r.hand.landmarks, video.videoWidth, video.videoHeight), ts);
  const m = measure(pts);
  const result = evaluate(shapeOf(state.target), m);
  state.lastResult = result;
  state.lastM = m;

  if (!state.cooldown) advance(dt, ts, pts, m, result, face);
  draw(pts, result, face);
  if (ts - state.lastUi > UI_INTERVAL) { state.lastUi = ts; renderLive(result, m, ts); }
}

function advance(dt, ts, pts, m, result, face) {
  if (state.targetStart === null) state.targetStart = ts;
  state.handTime += dt;
  const t = state.target;
  const armed = state.rearm.update(anchorPoint(pts, "palm"), m.palm, result.passed, dt);
  let done = false, score = result.score;
  if (t.kind === "letter" && !LETTERS[t.id].motion) {
    const h = hold.update(dt, armed ? result : {...result, passed: false});
    state.progress = h.progress;
    done = h.locked;
    score = h.avg || result.score;
    state.motionHint = armed ? null : state.rearmHint;
  } else {
    if (result.passed) { state.scores.push(result.score); if (state.scores.length > 60) state.scores.shift(); }
    const r = motion.update({t: ts, dt, pts, palm: m.palm, m, shapeOk: result.passed && armed,
                             zones: faceZones(face), faceTracking: state.faceState === "ready"});
    state.progress = r.progress;
    state.motionHint = armed ? r.hint : state.rearmHint;
    state.signZone = r.zone || null;
    done = r.done;
    if (state.scores.length) score = Math.round(state.scores.reduce((a, b) => a + b, 0) / state.scores.length);
  }
  renderLock(state.progress, false);
  if (done) onLocked(score, ts, pts);
}

function noHand(dt, ts, face) {
  sizeCanvases();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  lctx.clearRect(0, 0, labels.width, labels.height);
  if (state.target.kind === "sign" && face) drawZone(face);
  if (!state.cooldown) {
    if (motion) state.progress = motion.update({t: ts, dt, pts: null}).progress;
    else state.progress = hold.update(dt, null).progress;
  }
  if (ts - state.lastUi > UI_INTERVAL) {
    state.lastUi = ts;
    $("#score").textContent = "—";
    renderLock(state.progress, false);
    if (!state.cooldown) setCoach("idle", "Show one hand to the camera.", []);
  }
}

function onLocked(score, ts, pts) {
  state.cooldown = true;
  const epoch = state.epoch, t = state.target;
  const ms = Math.round(ts - (state.targetStart ?? ts));
  const rec = t.kind === "letter"
    ? {letter: t.id, score, ms, mode: state.run, at: Date.now()}
    : {sign: t.id, score, ms, at: Date.now()};
  history.push(rec);
  saveHistory();
  state.lockPoint = anchorPoint(pts, "palm");
  renderLock(1, true);
  $("#targetGlyph").classList.add("locked");
  $("#lockedBanner").textContent = `${nameOf(t)} in ${formatSeconds(ms)}, ${score}% match`;
  $("#lockedBanner").classList.add("show");
  setCoach("good", t.kind === "sign" ? "Nice signing." : "Recognized. Nice work.", []);

  if (state.run === "free") {
    setTimeout(() => {
      if (state.epoch === epoch) setTarget(t, {rearm: true, rearmHint: "Relax your hand, then sign it again."});
    }, FREE_RESET_DELAY);
    return;
  }
  state.results.push(rec);
  state.index++;
  renderModeBar();
  if (state.index >= state.queue.length) {
    setTimeout(() => { if (state.epoch === epoch) showCompletion(); }, 650);
  } else {
    const next = state.queue[state.index];
    setTimeout(() => {
      if (state.epoch !== epoch) return;
      setTarget(next, sameTarget(next, t)
        ? {rearm: true, rearmHint: "Double letter. Slide your hand a little to the side, then sign it again."}
        : {});
    }, NEXT_DELAY);
  }
}

// ---------- live panel ----------
function renderLive(result, m, ts) {
  $("#score").textContent = result.score + "%";
  updateChecklist(result);
  if (state.debug) renderDebug(m, result);
  if (state.cooldown) return;
  const t = state.target;
  if (t.kind === "letter" && !result.passed && ts - state.lookalikeAt > 250) {
    state.lookalike = lookalike(m, t.id, LETTERS);
    state.lookalikeAt = ts;
  } else if (result.passed) state.lookalike = null;
  const struggling = state.handTime > STRUGGLE_MS;
  const a = advise({name: nameOf(t), result, looksLike: t.kind === "letter" ? state.lookalike : null,
                    motionHint: state.motionHint, struggling});
  setCoach(a.tone, a.headline, a.items);
  const hi = a.items[0] ? (a.items[0].finger ?? (a.items[0].id === "thumb" || /^thumb|touch/.test(a.items[0].id) ? "thumb" : null)) : null;
  if (hi !== state.guideHighlight) { state.guideHighlight = hi; drawGuide(); }
}

function setCoach(tone, headline, items) {
  const box = $("#coach");
  box.className = "coach " + tone;
  if ($("#coachHeadline").textContent !== headline) $("#coachHeadline").textContent = headline;
  const sig = items.map(i => i.what + i.how).join("|");
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  $("#coachItems").replaceChildren(...items.map(i => {
    const li = el("li");
    const line = el("span", "line");
    if (i.what) line.append(el("span", "what", i.what), " ");
    line.append(el("span", "how", i.how));
    li.append(line);
    if (i.why) li.append(el("span", "why", i.why));
    return li;
  }));
}

function renderLock(progress, locked) {
  const pct = Math.round(progress * 100);
  $("#lockBar").style.width = pct + "%";
  $("#lockBar").classList.toggle("done", locked);
  $("#lockPct").textContent = locked ? "Done" : pct + "%";
  const moving = state.target.kind === "sign" || LETTERS[state.target.id]?.motion;
  $("#lockLabel").textContent = locked ? `${nameOf(state.target)} recognized`
    : moving ? "Make the sign" : pct > 0 ? "Hold it" : "Hold the shape steady";
}

// ---------- drawing ----------
function sizeCanvases() {
  for (const c of [canvas, labels]) {
    if (c.width !== video.videoWidth || c.height !== video.videoHeight) {
      c.width = video.videoWidth;
      c.height = video.videoHeight;
    }
  }
}

function draw(p, result, face) {
  sizeCanvases();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  lctx.clearRect(0, 0, labels.width, labels.height);
  const k = Math.max(1, canvas.width / 640);
  if (state.target.kind === "sign" && face) drawZone(face);

  const status = {};
  for (const c of result.checks) {
    const key = c.finger != null ? FINGERS[c.finger] : c.label === "Thumb" ? "thumb" : null;
    if (key) status[key] = status[key] === false ? false : c.ok;
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 4 * k;
  for (const [group, bones] of Object.entries(SKELETON)) {
    const ok = status[group];
    ctx.strokeStyle = state.cooldown ? INK.good : ok === undefined ? INK.neutral : ok ? INK.good : INK.fix;
    for (const [a, b] of bones) {
      ctx.beginPath(); ctx.moveTo(p[a].x, p[a].y); ctx.lineTo(p[b].x, p[b].y); ctx.stroke();
    }
  }
  ctx.fillStyle = INK.joint;
  for (const q of p) { ctx.beginPath(); ctx.arc(q.x, q.y, 3.5 * k, 0, Math.PI * 2); ctx.fill(); }

  // trail for J / Z
  const trail = motion?.trail?.();
  if (trail?.length > 1) {
    ctx.lineWidth = 5 * k;
    for (let i = 1; i < trail.length; i++) {
      ctx.strokeStyle = `rgba(53, 194, 165, ${0.15 + 0.85 * (i / trail.length)})`;
      ctx.beginPath(); ctx.moveTo(trail[i - 1].px, trail[i - 1].py); ctx.lineTo(trail[i].px, trail[i].py); ctx.stroke();
    }
  }

  // point at the first thing to fix
  if (!state.cooldown && !result.passed) {
    const first = result.checks.find(c => c.ok === false && c.core) || result.checks.find(c => c.ok === false);
    const tip = first?.finger != null ? [8, 12, 16, 20][first.finger] : first?.label === "Thumb" ? 4 : null;
    if (tip != null) {
      const pulse = 1 + 0.2 * Math.sin(performance.now() / 180);
      ctx.strokeStyle = INK.fix;
      ctx.lineWidth = 2.5 * k;
      ctx.beginPath(); ctx.arc(p[tip].x, p[tip].y, 15 * k * pulse, 0, Math.PI * 2); ctx.stroke();
      // labels canvas isn't mirrored, so flip x to match the mirrored video
      const x = labels.width - p[tip].x, y = p[tip].y - 26 * k;
      const text = `${first.label}: ${first.expect}`;
      lctx.font = `500 ${13 * k}px ${INK.font}`;
      const w = lctx.measureText(text).width + 18 * k;
      lctx.fillStyle = INK.label;
      lctx.beginPath();
      if (lctx.roundRect) lctx.roundRect(x - w / 2, y - 18 * k, w, 26 * k, 13 * k); else lctx.rect(x - w / 2, y - 18 * k, w, 26 * k);
      lctx.fill();
      lctx.fillStyle = "#fff";
      lctx.textAlign = "center";
      lctx.fillText(text, x, y);
    }
  }
}

function drawZone(face) {
  const z = state.signZone || faceZones(face)?.[SIGNS[state.target.id].location];
  if (!z) return;
  const k = Math.max(1, canvas.width / 640);
  ctx.save();
  ctx.setLineDash([7 * k, 6 * k]);
  ctx.lineWidth = 2.5 * k;
  ctx.strokeStyle = "rgba(53, 194, 165, 0.9)";
  ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function smoothFace(prev, f) {
  if (!prev) return f;
  const mix = (a, b) => ({x: a.x * 0.6 + b.x * 0.4, y: a.y * 0.6 + b.y * 0.4});
  return {box: {...f.box, h: prev.box.h * 0.6 + f.box.h * 0.4}, eyes: mix(prev.eyes, f.eyes), nose: mix(prev.nose, f.nose), mouth: mix(prev.mouth, f.mouth)};
}

// ---------- completion ----------
function showCompletion() {
  if (!state.results.length) return;
  const rows = state.results.map(r => ({...r, letter: r.letter || signLabel(r.sign)}));
  const s = summarize(rows);
  const title = {session: "Session complete", word: `You spelled ${state.title}`, phrase: `You signed “${state.title.replace(/[!.?]+$/, "")}”`}[state.run];
  $("#completeTitle").textContent = title;
  $("#summaryLine").textContent = `${rows.length} ${rows.length === 1 ? "sign" : "signs"} in ${formatSeconds(s.totalMs)}.`;
  $("#sessionAvg").textContent = s.avgScore + "%";
  $("#sessionSpeed").textContent = formatSeconds(s.avgMs);
  $("#sessionBest").textContent = `${s.best.letter}, ${s.best.score}%`;
  $("#sessionNeeds").textContent = rows.length > 1 ? `${s.weakest.letter}, ${s.weakest.score}%` : "—";
  $("#sessionResults").replaceChildren(...rows.map(r => {
    const pill = el("span", "resultPill");
    pill.append(el("span", "rName", r.letter), el("span", null, `${r.score}%`), el("span", null, formatSeconds(r.ms)));
    return pill;
  }));
  $("#againBtn").textContent = {session: "Practice again", word: "Next word", phrase: "Next phrase"}[state.run];
  $("#completeModal").classList.add("show");
  $("#againBtn").focus();
}
function closeModal() { $("#completeModal").classList.remove("show"); }

// ---------- progress ----------
function renderProgress() {
  const o = overall(history);
  $("#attempts").textContent = o.attempts;
  $("#accuracy").textContent = o.avgScore == null ? "—" : o.avgScore + "%";
  $("#speed").textContent = formatSeconds(o.avgMs);
  $("#strongest").textContent = o.strongest ? `${o.strongest.letter}, ${o.strongest.score}%` : "—";
  const stats = letterStats(history);
  const names = {new: "Not started", learning: "Learning", practice: "Keep practicing", strong: "Strong"};
  $("#mastery").replaceChildren(...ALPHABET.map(k => {
    const st = stats[k], lv = level(st);
    const tile = el("button", "tile " + lv);
    tile.type = "button";
    tile.append(el("span", "tLetter", k), el("span", "tScore", st ? `${st.recentAvg}%` : "—"));
    tile.title = st ? `${names[lv]}: ${st.attempts} attempts, ${formatSeconds(st.avgMs)} average` : "Not practiced yet";
    tile.setAttribute("aria-label", `Letter ${k}, ${st ? `${names[lv]}, ${st.recentAvg}%` : "not practiced yet"}`);
    tile.onclick = () => { if (state.mode !== "letters") setMode("letters"); toFree({kind: "letter", id: k}); window.scrollTo({top: 0, behavior: "smooth"}); };
    return tile;
  }));
  $("#history").replaceChildren(...(history.length
    ? history.slice(-14).reverse().map(r => {
      const item = el("span", "histItem");
      item.append(el("span", null, r.letter || signLabel(r.sign)), el("span", "hScore", `${r.score}%`));
      return item;
    })
    : [el("p", "muted small", "Signs you complete will show up here.")]));
}

// ---------- tuning view ----------
function renderDebug(m, result) {
  const rows = [
    ["tracker", `${tracker?.kind === "worker" ? "background thread" : "main thread"}, ${tracker?.delegate}, ${state.fps} fps, ${state.inferMs.toFixed(0)} ms/frame`, ""],
    ...result.checks.map(c => [`${c.label} (${c.expect})${c.core ? "" : ", detail"}`, c.value, c.ok ? "pass" : "fail"]),
    ["finger angles", m.fingers.map((f, i) => `${FINGERS[i]} ${f.knuckle.toFixed(0)}/${f.bend.toFixed(0)}`).join("  "), "knuckle/bend°"],
    ["thumb", `column ${m.thumb.column.toFixed(2)}, height ${m.thumb.height.toFixed(2)}, depth ${m.thumb.depth.toFixed(2)}`, ""],
    ["score", `${result.score}%`, `pass ≥ ${TUNING.passScore} + all core checks`],
  ];
  const table = el("table");
  for (const r of rows) {
    const tr = el("tr");
    r.forEach(c => tr.append(el("td", null, c)));
    table.append(tr);
  }
  $("#debug").replaceChildren(el("span", "debugTitle", "Tuning view. Thresholds live in TUNING in handshape.js."), table);
}

function trackFps(now) {
  state.frames++;
  if (now - state.fpsSince >= 1000) {
    state.fps = Math.round((state.frames * 1000) / (now - state.fpsSince || 1));
    state.frames = 0;
    state.fpsSince = now;
  }
}

// ---------- camera ----------
function setCameraButton(text, on) {
  const btn = $("#cameraBtn");
  btn.textContent = text;
  btn.classList.toggle("on", on);
}

async function toggleCamera() {
  if (state.cameraOn) return stopCamera();
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    showCameraMessage("The camera only works on https:// or http://localhost. Run the local server described in the README.");
    return;
  }
  try {
    setCameraButton("Starting camera", false);
    stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: "user", width: {ideal: 640}, height: {ideal: 480}}, audio: false});
    video.srcObject = stream;
    await video.play();
    state.cameraOn = true;
    setCameraButton("Turn off camera", true);
    showCameraMessage(state.target.kind === "sign" ? "Show your hand and face to the camera." : "Show one hand to the camera.");
    setCoach("idle", "Hold up your hand and make the shape.", []);
    startPump();
  } catch (err) {
    console.error(err);
    setCameraButton("Try the camera again", false);
    showCameraMessage({
      NotAllowedError: "Camera access is blocked. Allow it from the camera icon in the address bar, then try again.",
      NotFoundError: "No camera was found on this device.",
      NotReadableError: "Another app is using your camera, such as Zoom, FaceTime or Teams. Close it and try again.",
      OverconstrainedError: "This camera doesn't support the requested settings.",
    }[err.name] || "The camera couldn't start. Reload the page and try again.");
  }
}

function stopCamera() {
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
  video.srcObject = null;
  state.cameraOn = false;
  state.pumpId++;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  lctx.clearRect(0, 0, labels.width, labels.height);
  setCameraButton("Turn on camera", false);
  $("#score").textContent = "—";
  showCameraMessage("Camera is off.");
}

function showCameraMessage(text) {
  const m = $("#cameraMessage");
  m.textContent = text;
  m.hidden = false;
}

// ---------- trackers ----------
function setEngine(text, cls, detail = "") {
  const e = $("#engine");
  e.textContent = text;
  e.className = "status " + cls;
  e.title = detail;
}

async function enableFace() {
  if (!tracker || state.faceState === "ready" || state.faceState === "loading") return;
  state.faceState = "loading";
  renderFaceStatus();
  const ok = await tracker.enableFace();
  state.faceState = ok ? "ready" : "failed";
  renderFaceStatus();
}

function renderFaceStatus() {
  $("#faceStatus").textContent = {
    off: "", loading: "Loading face tracking, which checks where each sign is made.",
    ready: "Face tracking is on. Signs are checked at your forehead, chin or chest.",
    failed: "Face tracking couldn't load, so sign location isn't checked. Handshape and movement still are.",
  }[state.faceState];
}

async function init() {
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  try {
    tracker = await createTracker();
    setEngine("Tracker ready", "ok", `${tracker.delegate}${tracker.kind === "worker" ? ", background thread" : ""}`);
    $("#cameraBtn").disabled = false;
    if (!state.cameraOn) showCameraMessage("Camera is off.");
    if (state.mode === "phrases") enableFace();
  } catch (err) {
    console.error(err);
    setEngine("Tracker unavailable", "bad");
    showCameraMessage("The hand tracker couldn't download. Check your internet connection and reload. Some school networks block cdn.jsdelivr.net or storage.googleapis.com.");
  }
}

// ---------- wiring ----------
for (const k of ALPHABET) {
  const b = el("button", "letter" + (LETTERS[k].motion ? " moving" : ""), k);
  b.type = "button";
  b.dataset.letter = k;
  b.setAttribute("aria-label", `Practice letter ${k}${LETTERS[k].motion ? ", drawn in the air" : ""}`);
  if (LETTERS[k].motion) b.title = "Drawn in the air";
  b.onclick = () => toFree({kind: "letter", id: k});
  $("#letterButtons").append(b);
}
for (const ph of PHRASES) {
  const b = el("button", "phrase");
  b.type = "button";
  b.dataset.id = ph.id;
  b.append(el("span", "phraseName", ph.english),
           el("span", "phraseSigns", ph.signs.map(s => (s === "#name" ? "your name" : signLabel(s))).join(", ")));
  b.onclick = () => startPhrase(ph);
  $("#phraseList").append(b);
}
document.querySelectorAll(".tab").forEach(b => (b.onclick = () => setMode(b.dataset.mode)));
document.querySelectorAll(".level[data-level]").forEach(b => {
  b.classList.toggle("active", b.dataset.level === prefs.wordLevel);
  b.setAttribute("aria-checked", b.dataset.level === prefs.wordLevel);
  b.setAttribute("role", "radio");
  b.onclick = () => {
    prefs.wordLevel = b.dataset.level; savePrefs();
    document.querySelectorAll(".level[data-level]").forEach(c => {
      c.classList.toggle("active", c === b);
      c.setAttribute("aria-checked", c === b);
    });
    startWord();
  };
});
$("#nameInput").value = prefs.name;
$("#phraseNameInput").value = prefs.name;
$("#nameForm").onsubmit = e => {
  e.preventDefault();
  const name = cleanName($("#nameInput").value);
  if (!name) { $("#nameInput").focus(); return; }
  prefs.name = name; savePrefs();
  $("#phraseNameInput").value = name;
  startWord(name);
};
$("#phraseNameForm").onsubmit = e => {
  e.preventDefault();
  const name = cleanName($("#phraseNameInput").value);
  if (!name) { $("#phraseNameInput").focus(); return; }
  prefs.name = name; savePrefs();
  $("#nameInput").value = name;
  startPhrase(state.pendingPhrase || state.phrase || PHRASES[0]);
};
$("#handSelect").value = prefs.leftHanded ? "left" : "right";
$("#handSelect").onchange = e => { prefs.leftHanded = e.target.value === "left"; savePrefs(); drawGuide(); };
$("#turnBtn").onclick = () => {
  const goal = state.turn ? 0 : 60, start = state.turn, t0 = performance.now();
  $("#turnBtn").textContent = goal ? "Front view" : "Side view";
  const step = now => {
    const u = Math.min(1, (now - t0) / 350);
    state.turn = start + (goal - start) * (1 - Math.cos(u * Math.PI)) / 2;
    drawGuide();
    if (u < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};
$("#cameraBtn").onclick = toggleCamera;
$("#practiceBtn").onclick = startSession;
$("#wordBtn").onclick = () => startWord();
$("#againBtn").onclick = () => {
  if (state.run === "session") startSession();
  else if (state.run === "word") startWord();
  else startPhrase(PHRASES[(PHRASES.indexOf(state.phrase) + 1) % PHRASES.length]);
};
$("#doneBtn").onclick = () => toFree(state.target.kind === "letter" ? state.target : {kind: "letter", id: "A"});
// Two-step reset instead of a browser confirm() pop-up.
$("#resetBtn").onclick = () => {
  const btn = $("#resetBtn");
  if (state.resetArmed) {
    clearTimeout(state.resetArmed);
    state.resetArmed = null;
    history = []; saveHistory();
    btn.textContent = "Progress reset";
    btn.classList.remove("danger");
    setTimeout(() => { btn.textContent = "Reset progress"; }, 1800);
    return;
  }
  btn.textContent = "Select again to erase";
  btn.classList.add("danger");
  state.resetArmed = setTimeout(() => {
    state.resetArmed = null;
    btn.textContent = "Reset progress";
    btn.classList.remove("danger");
  }, 4000);
};
$("#debugBtn").onclick = () => {
  state.debug = !state.debug;
  $("#debug").hidden = !state.debug;
  $("#debugBtn").textContent = state.debug ? "Hide tuning view" : "Tuning view";
  if (state.debug) $("#debug").textContent = "Show a hand to see live measurements.";
};
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && $("#completeModal").classList.contains("show")) { $("#doneBtn").click(); return; }
  if (e.target.closest("input, select, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toUpperCase();
  if (state.mode === "letters" && /^[A-Z]$/.test(k)) toFree({kind: "letter", id: k});
});
document.addEventListener("visibilitychange", () => {
  state.paused = document.hidden;
  $("#pausedOverlay").hidden = !state.paused;
  state.lastFrameTs = 0;
  if (state.paused && !state.cooldown) { hold.reset(); motion?.reset(); }
});
window.addEventListener("resize", () => drawGuide());
document.fonts?.ready.then(() => drawGuide());

setTarget(state.target);
renderProgress();
init();
