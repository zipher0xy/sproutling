'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { analyze, moodFor, caption, DEFAULTS } = require('../action/mood');
const { render, applyBlock } = require('../action/update');

const today = '2026-12-14';
const c = (...d) => Object.fromEntries(d.map((x) => [x, 1]));

test('fed today is happy, with a streak', () => {
  const i = analyze(c('2026-12-14', '2026-12-13', '2026-12-12'), today);
  assert.deepStrictEqual(i, { daysIdle: 0, streak: 3 });
  assert.strictEqual(moodFor(i.daysIdle), 'happy');
});
test('streak survives a day that has not ended yet', () => {
  const i = analyze(c('2026-12-13', '2026-12-12'), today);
  assert.deepStrictEqual(i, { daysIdle: 1, streak: 2 });
  assert.strictEqual(moodFor(i.daysIdle), 'idle');
});
test('mood thresholds', () => {
  const m = (n) => moodFor(n);
  assert.deepStrictEqual([0, 1, 2, 3, 9, 10, 13, 14, 60, Infinity].map(m),
    ['happy', 'idle', 'idle', 'sad', 'sad', 'scared', 'scared', 'dead', 'dead', 'dead']);
});
test('no activity at all means dead, and a later commit revives it', () => {
  assert.strictEqual(moodFor(analyze({}, today).daysIdle), 'dead');
  assert.strictEqual(moodFor(analyze(c('2026-12-14'), today).daysIdle), 'happy');
});
test('future-dated or zero counts are ignored', () => {
  assert.strictEqual(analyze({ '2026-12-20': 5, '2026-12-14': 0 }, today).daysIdle, Infinity);
});
test('captions', () => {
  assert.match(caption('scared', { daysIdle: 13, streak: 0 }, 'Sprout'), /within 1 day or/);
  assert.match(caption('dead', { daysIdle: 20, streak: 0 }, 'Sprout'), /RIP Sprout/);
});

const base = { mood: 'happy', info: { daysIdle: 0, streak: 4 }, name: 'Sprout', username: 'alice', repo: 'bob/sproutling', ref: 'main', today };
test('render points to the right gif and page', () => {
  const b = render(base);
  assert.match(b, /raw\.githubusercontent\.com\/bob\/sproutling\/main\/assets\/gifs\/happy\.gif/);
  assert.match(b, /https:\/\/bob\.github\.io\/sproutling\/\?mood=happy&from=alice/);
});
test('applyBlock appends when markers are missing, replaces when present', () => {
  const a = applyBlock('# Hi\n', render(base), today);
  assert.ok(a.added && a.content.includes('<!--sproutling:start-->'));
  const b = applyBlock(a.content, render({ ...base, mood: 'sad', info: { daysIdle: 5, streak: 0 } }), today);
  assert.ok(b.changed && b.content.includes('sad.gif') && !b.content.includes('happy.gif'));
  assert.strictEqual((b.content.match(/sproutling:start/g) || []).length, 1);
});
test('no commit noise: same content within a week is left alone, refreshed after a week', () => {
  const first = applyBlock('# Hi\n', render(base), today).content;
  assert.strictEqual(applyBlock(first, render({ ...base, today: '2026-12-18' }), '2026-12-18').changed, false);
  assert.strictEqual(applyBlock(first, render({ ...base, today: '2026-12-22' }), '2026-12-22').changed, true);
});
test('dollar signs in a README do not corrupt the replacement', () => {
  const r = applyBlock('cost $& $1\n', render(base), today);
  assert.ok(r.content.includes('cost $& $1'));
});
