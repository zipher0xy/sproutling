'use strict';
const fs = require('fs');
const { analyze, moodFor, caption, DEFAULTS } = require('./mood');
const { getActivity } = require('./github');

const START = '<!--sproutling:start-->';
const END = '<!--sproutling:end-->';
const STAMP = /<!--sproutling:state mood=(\w+) checked=(\d{4}-\d{2}-\d{2})-->/;
const DEFAULT_REPO = 'YOUR_USERNAME/sproutling'; // used only if GitHub doesn't tell us where the action lives

function render({ mood, info, name, username, repo, ref, today }) {
  const [owner, repoName] = repo.split('/');
  const gif = `https://raw.githubusercontent.com/${repo}/${ref}/assets/gifs/${mood}.gif`;
  const page = `https://${owner}.github.io/${repoName}/?mood=${mood}&from=${encodeURIComponent(username)}`;
  const text = caption(mood, info, name);
  return [
    START,
    `<!--sproutling:state mood=${mood} checked=${today}-->`,
    '<p align="center">',
    `  <a href="${page}"><img src="${gif}" width="180" alt="${name} the sproutling is ${mood}"></a><br>`,
    `  <sub>${text} · <a href="${page}">pet ${name}</a></sub>`,
    '</p>',
    END,
  ].join('\n');
}

// Replaces the block between the markers (or appends one if the README has none).
// If nothing visible changed, it only rewrites once a week, as a heartbeat.
function applyBlock(readme, block, today) {
  const re = new RegExp(`${START}[\\s\\S]*?${END}`);
  const m = readme.match(re);
  if (!m) return { content: readme.replace(/\s*$/, '\n\n') + block + '\n', changed: true, added: true };
  const old = m[0];
  const om = old.match(STAMP);
  const same = old.replace(STAMP, '') === block.replace(STAMP, '');
  const age = om ? (Date.parse(today) - Date.parse(om[2])) / 864e5 : Infinity;
  if (same && age < 7) return { content: readme, changed: false };
  return { content: readme.replace(re, () => block), changed: true };
}

async function main() {
  const e = process.env;
  const username = e.INPUT_USERNAME;
  if (!username) throw new Error('No username given');
  const today = e.TODAY || new Date().toISOString().slice(0, 10);
  const name = e.INPUT_PET_NAME || 'Sprout';
  const repo = e.ACTION_REPO || DEFAULT_REPO;
  const ref = e.ACTION_REF || 'main';

  const { counts, source } = await getActivity(username, e.INPUT_TOKEN, today);
  const info = analyze(counts, today);
  const mood = moodFor(info.daysIdle, DEFAULTS);
  console.log(`[sproutling] ${username}: ${mood} (idle ${info.daysIdle} days, streak ${info.streak}, source: ${source})`);

  const block = render({ mood, info, name, username, repo, ref, today });
  if (e.DRY_RUN) { console.log(block); return; }

  const file = e.INPUT_README || 'README.md';
  const readme = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const res = applyBlock(readme, block, today);
  if (res.added) console.log(`[sproutling] No markers found, added the pet at the end of ${file}. Move the block wherever you like.`);
  if (res.changed) { fs.writeFileSync(file, res.content); console.log(`[sproutling] Updated ${file}`); }
  else console.log('[sproutling] Nothing to change');
}

module.exports = { render, applyBlock };
if (require.main === module) main().catch((err) => { console.error('[sproutling] ' + err.message); process.exit(1); });
