'use strict';
// Mocked API responses shaped like GitHub's real ones, so the parsing is covered without network.
const test = require('node:test');
const assert = require('node:assert');
const { getActivity } = require('../action/github');

const json = (body, status = 200, headers = {}) =>
  ({ ok: status < 400, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => body });

test('GraphQL: flattens the contribution calendar', async () => {
  global.fetch = async () => json({ data: { user: { contributionsCollection: { contributionCalendar: { weeks: [
    { contributionDays: [{ date: '2026-12-12', contributionCount: 2 }, { date: '2026-12-13', contributionCount: 0 }] },
    { contributionDays: [{ date: '2026-12-14', contributionCount: 5 }] }] } } } } });
  const r = await getActivity('alice', 'tok', '2026-12-14');
  assert.strictEqual(r.source, 'graphql');
  assert.deepStrictEqual(r.counts, { '2026-12-12': 2, '2026-12-13': 0, '2026-12-14': 5 });
});

test('GraphQL failure falls back to public events', async () => {
  let n = 0;
  global.fetch = async (url) => {
    n++;
    if (url.includes('/graphql')) return json({ errors: [{ message: 'Bad credentials' }] });
    return json(n === 2 ? [
      { type: 'PushEvent', created_at: '2026-12-13T10:00:00Z', payload: { size: 3 } },
      { type: 'PullRequestEvent', created_at: '2026-12-13T11:00:00Z', payload: { action: 'opened' } },
      { type: 'PullRequestEvent', created_at: '2026-12-12T11:00:00Z', payload: { action: 'closed' } },
      { type: 'WatchEvent', created_at: '2026-12-12T09:00:00Z', payload: {} }] : []);
  };
  const r = await getActivity('alice', 'tok', '2026-12-14');
  assert.strictEqual(r.source, 'events');
  assert.deepStrictEqual(r.counts, { '2026-12-13': 4 });   // push(3) + opened PR(1); closed PR and stars ignored
});

test('unknown user gives a clear error', async () => {
  global.fetch = async () => json({}, 404);
  await assert.rejects(getActivity('nobody', '', '2026-12-14'), /not found/);
});

test('rate limit gives a clear error', async () => {
  global.fetch = async () => json({}, 403, { 'x-ratelimit-remaining': '0' });
  await assert.rejects(getActivity('alice', '', '2026-12-14'), /rate limit/);
});
