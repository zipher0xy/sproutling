'use strict';
// Pure logic: turns a {date: contributionCount} map into a mood. No network, easy to test.

const DEFAULTS = { idleFrom: 1, sadFrom: 3, scaredFrom: 10, deadFrom: 14 };

const dayNum = (s) => Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5);
const dayStr = (n) => new Date(n * 864e5).toISOString().slice(0, 10);

function analyze(counts, today) {
  const t = dayNum(today);
  let last = null;
  for (const [d, c] of Object.entries(counts)) {
    if (c > 0) {
      const n = dayNum(d);
      if (n <= t && (last === null || n > last)) last = n;
    }
  }
  const daysIdle = last === null ? Infinity : t - last;
  let streak = 0;
  if (daysIdle <= 1) {
    for (let n = last; (counts[dayStr(n)] || 0) > 0; n--) streak++;
  }
  return { daysIdle, streak };
}

// happy: fed today | idle: 1-2 days | sad: 3-9 | scared: 10-13 (about to die) | dead: 14+
function moodFor(daysIdle, cfg = DEFAULTS) {
  if (daysIdle < cfg.idleFrom) return 'happy';
  if (daysIdle < cfg.sadFrom) return 'idle';
  if (daysIdle < cfg.scaredFrom) return 'sad';
  if (daysIdle < cfg.deadFrom) return 'scared';
  return 'dead';
}

function caption(mood, info, name, cfg = DEFAULTS) {
  const d = info.daysIdle;
  switch (mood) {
    case 'happy':
      return info.streak >= 2 ? `${name} is happy · ${info.streak}-day streak 🔥` : `${name} is happy · fed today`;
    case 'idle':
      return `${name} is waiting for a commit`;
    case 'sad':
      return `${name} is lonely · ${d} days without a commit`;
    case 'scared': {
      const left = cfg.deadFrom - d;
      return `${name} is terrified · commit within ${left} day${left === 1 ? '' : 's'} or it's over`;
    }
    default:
      return isFinite(d)
        ? `RIP ${name} · ${d} days without a commit · commit to bring it back`
        : `RIP ${name} · commit to bring it back`;
  }
}

module.exports = { DEFAULTS, analyze, moodFor, caption, dayNum, dayStr };
