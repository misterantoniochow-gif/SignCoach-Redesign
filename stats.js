// Progress statistics and practice planning. Pure functions (no DOM).
// History records: letters {letter, score, ms, mode, at}; phrase signs {sign, score, ms, at}.
// (Records from SignCoach V5 have no `ms`; everything here tolerates that.)

const RECENT = 5; // attempts per letter that count toward "recent" average

const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function letterStats(history) {
  const by = {};
  for (const r of history) if (r.letter) (by[r.letter] ??= []).push(r);
  const out = {};
  for (const [letter, rs] of Object.entries(by)) {
    const recent = rs.slice(-RECENT);
    const times = recent.map(r => r.ms).filter(Number.isFinite);
    out[letter] = {
      attempts: rs.length,
      recentAvg: Math.round(mean(recent.map(r => r.score))),
      best: Math.max(...rs.map(r => r.score)),
      avgMs: times.length ? Math.round(mean(times)) : null,
    };
  }
  return out;
}

// Mastery level shown on each letter tile.
export function level(stat) {
  if (!stat) return "new";
  if (stat.attempts < 3) return "learning";
  return stat.recentAvg >= 90 ? "strong" : "practice";
}

export function overall(history) {
  const times = history.slice(-20).map(r => r.ms).filter(Number.isFinite);
  const stats = letterStats(history);
  const ranked = Object.entries(stats).sort((a, b) => b[1].recentAvg - a[1].recentAvg);
  return {
    attempts: history.length,
    avgScore: history.length ? Math.round(mean(history.map(r => r.score))) : null,
    avgMs: times.length ? Math.round(mean(times)) : null,
    strongest: ranked.length ? {letter: ranked[0][0], score: ranked[0][1].recentAvg} : null,
  };
}

function shuffle(xs, rand) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Smart session: the `focus` weakest letters (never-practiced letters count as
// weakest), plus random others for variety, in shuffled order.
export function pickSession(history, letters, size = 5, focus = 3, rand = Math.random) {
  const stats = letterStats(history);
  const ranked = letters
    .map(k => ({k, key: stats[k] ? stats[k].recentAvg : -1, r: rand()}))
    .sort((a, b) => a.key - b.key || a.r - b.r)
    .map(x => x.k);
  const weakest = ranked.slice(0, focus);
  const others = shuffle(ranked.slice(focus), rand).slice(0, size - weakest.length);
  return shuffle([...weakest, ...others], rand);
}

export function summarize(results) {
  // Best = highest match; ties go to the faster sign (so "practice next" is the slower one).
  const sorted = [...results].sort((a, b) => b.score - a.score || (a.ms ?? 0) - (b.ms ?? 0));
  const times = results.map(r => r.ms).filter(Number.isFinite);
  return {
    avgScore: Math.round(mean(results.map(r => r.score))),
    avgMs: times.length ? Math.round(mean(times)) : null,
    totalMs: times.length ? times.reduce((a, b) => a + b, 0) : null,
    best: sorted[0],
    weakest: sorted[sorted.length - 1],
  };
}

export const formatSeconds = ms => (ms == null ? "—" : (ms / 1000).toFixed(1) + " s");
