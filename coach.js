// The coach: turns a checklist into plain-language feedback — what you're doing,
// how to fix it, and why it matters — and spots when your hand matches a
// different letter. Pure functions (no DOM).

import {evaluate} from "./handshape.js";

// result = evaluate(shape, m). Returns up to `max` fixes, defining features first.
export function fixes(result, max = 3) {
  if (!result?.checks) return [];
  const failing = result.checks.filter(c => c.ok === false);
  const ordered = [...failing.filter(c => c.core), ...failing.filter(c => !c.core)];
  return ordered.slice(0, max).map(c => ({
    id: c.id, finger: c.finger ?? null, core: c.core,
    what: c.what || `${c.label}: not quite there yet.`,
    how: c.how,
    why: c.why,
  }));
}

// Which other letter does this hand currently make? Only letters that fully
// pass count, and the best-scoring one wins.
export function lookalike(m, targetId, letters) {
  let best = null;
  for (const [id, shape] of Object.entries(letters)) {
    if (id === targetId || shape.motion) continue;
    const r = evaluate(shape, m);
    if (r.passed && (!best || r.score > best.score)) best = {id, score: r.score};
  }
  return best?.id ?? null;
}

// Everything the coach panel shows for one frame.
//   name: "B" or "THANK YOU"; struggling: true after a few seconds without success
export function advise({name, result, looksLike, motionHint, struggling}) {
  const items = fixes(result, struggling ? 3 : 1);
  if (!result) return {tone: "idle", headline: "Show one hand to the camera.", items: []};
  if (result.passed) {
    return {tone: "good", headline: motionHint || "That's the shape — hold it steady…", items: [], looksLike: null};
  }
  const headline = looksLike
    ? `That looks like ${looksLike}, not ${name}.`
    : items[0]?.core ? `Almost — one thing to fix.` : "Close! A small adjustment:";
  return {tone: looksLike ? "warn" : "fix", headline, items, looksLike};
}
