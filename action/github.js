'use strict';
// Fetches recent activity. Returns { counts: {YYYY-MM-DD: n}, source }.
const HEADERS = { 'User-Agent': 'sproutling-action', Accept: 'application/vnd.github+json' };

async function viaGraphQL(login, token, today, windowDays = 60) {
  const to = new Date(Date.parse(today + 'T23:59:59Z'));
  const from = new Date(to.getTime() - windowDays * 864e5);
  const query = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...HEADERS, Authorization: `bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login, from: from.toISOString(), to: to.toISOString() } }),
  });
  if (!res.ok) throw new Error(`GraphQL HTTP ${res.status}`);
  const j = await res.json();
  if (j.errors) throw new Error(j.errors.map((e) => e.message).join('; '));
  if (!j.data || !j.data.user) throw new Error(`user "${login}" not found`);
  const counts = {};
  for (const w of j.data.user.contributionsCollection.contributionCalendar.weeks)
    for (const d of w.contributionDays) counts[d.date] = d.contributionCount;
  return { counts, source: 'graphql' };
}

// Fallback: public events (last ~90 days, max 300 events, no token needed).
async function viaEvents(login, token) {
  const counts = {};
  const headers = token ? { ...HEADERS, Authorization: `bearer ${token}` } : HEADERS;
  for (let page = 1; page <= 3; page++) {
    const res = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}/events/public?per_page=100&page=${page}`, { headers });
    if (res.status === 404) throw new Error(`user "${login}" not found`);
    if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0')
      throw new Error('GitHub API rate limit reached (pass a token to raise it)');
    if (!res.ok) throw new Error(`Events HTTP ${res.status}`);
    const events = await res.json();
    if (!events.length) break;
    for (const ev of events) {
      const day = ev.created_at.slice(0, 10);
      const p = ev.payload || {};
      let n = 0;
      if (ev.type === 'PushEvent') n = p.size || p.distinct_size || 1;
      else if (ev.type === 'PullRequestEvent' && p.action === 'opened') n = 1;
      else if (ev.type === 'IssuesEvent' && p.action === 'opened') n = 1;
      else if (ev.type === 'PullRequestReviewEvent') n = 1;
      if (n) counts[day] = (counts[day] || 0) + n;
    }
  }
  return { counts, source: 'events' };
}

async function getActivity(login, token, today) {
  if (token) {
    try { return await viaGraphQL(login, token, today); }
    catch (e) { console.warn(`[sproutling] GraphQL failed (${e.message}), falling back to public events`); }
  }
  return viaEvents(login, token);
}

module.exports = { getActivity, viaGraphQL, viaEvents };
