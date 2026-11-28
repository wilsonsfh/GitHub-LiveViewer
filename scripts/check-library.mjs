import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const root = fileURLToPath(new URL('..', import.meta.url));
const library = option('--library') || join(root, 'library');
const out = option('--out') || join(root, 'public/skills/data/drift.json');
const prevFile = option('--file') || out;
const limit = Number(option('--limit')) || Infinity;
const onlyTool = option('--tool');
const dryRun = args.includes('--dry-run');
const own = (process.env.GITHUB_REPOSITORY_OWNER || '').toLowerCase();
const MAX = 200 * 1024;

const readJson = path => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; } };
const dirs = path => { try { return readdirSync(path, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort(); } catch { return []; } };
const normalise = text => text.replace(/\r\n/g, '\n').replace(/\s+$/, '');
const sha = text => createHash('sha256').update(text).digest('hex');
const cap = text => Buffer.byteLength(text) > MAX ? { text: Buffer.from(text).subarray(0, MAX).toString(), truncated: true } : { text };

const items = [];
for (const tool of dirs(join(library, 'skills'))) {
  if (onlyTool && tool !== onlyTool) continue;
  for (const name of dirs(join(library, 'skills', tool))) {
    const dir = join(library, 'skills', tool, name);
    if (!existsSync(join(dir, 'SKILL.md'))) { console.warn(`skip ${tool}/skills/${name}: no SKILL.md`); continue; }
    const meta = readJson(join(dir, 'meta.json')) || {};
    items.push({ id: `${tool}/skills/${name}`, name, source: meta.source || null, local: normalise(readFileSync(join(dir, 'SKILL.md'), 'utf8')) });
  }
}
if (!items.length) { console.log('No library skills to check.'); process.exit(0); }
items.length = Math.min(items.length, limit);

let halted = null;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function api(path, raw) {
  const headers = { 'User-Agent': 'github-liveviewer-library-check', Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (halted) return { status: 0 };
    let res;
    try { res = await fetch(`https://api.github.com${path}`, { headers, signal: AbortSignal.timeout(20000) }); }
    catch { if (attempt === 0) await sleep(2000); continue; }
    const left = res.headers.get('x-ratelimit-remaining'), reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
    const wait = Number(res.headers.get('retry-after')) * 1000;
    if ((res.status === 403 || res.status === 429) && (left === '0' || wait)) {
      if (wait && wait <= 10000 && attempt === 0) { await sleep(wait); continue; }
      halted = `rate limit reached${reset ? `, resets ${new Date(reset).toISOString()}` : ''}`;
      return { status: 0 };
    }
    if (left === '0') halted = `rate limit exhausted${reset ? `, resets ${new Date(reset).toISOString()}` : ''}`;
    if ((res.status === 429 || res.status >= 500) && attempt === 0) { await sleep(2000); continue; }
    return { status: res.status, body: res.ok ? (raw ? await res.text() : await res.json()) : null };
  }
  return { status: 0 };
}

function parseSource(source) {
  try {
    const url = new URL(source);
    const [owner, repo] = url.pathname.split('/').filter(Boolean);
    if (!/^(www\.)?github\.com$/.test(url.hostname) || !owner || !repo) return null;
    return { owner, repo: repo.replace(/\.git$/, '') };
  } catch { return null; }
}

const trees = new Map();
function tree({ owner, repo }) {
  const key = `${owner}/${repo}`.toLowerCase();
  if (!trees.has(key)) trees.set(key, (async () => {
    const r = await api(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/HEAD?recursive=1`);
    if (r.status === 404 || r.status === 410) return { status: owner.toLowerCase() === own ? 'unverified' : 'dead' };
    if (r.status === 409) return { status: 'nomatch' };
    if (r.status !== 200 || r.body.truncated) return { status: r.status === 200 ? 'nomatch' : 'unverified' };
    return { files: r.body.tree.filter(t => t.type === 'blob' && /(^|\/)SKILL\.md$/.test(t.path)) };
  })());
  return trees.get(key);
}

const now = new Date().toISOString();
async function check(item) {
  const entry = { status: 'unverified', upstream: null, localSha: sha(item.local), upstreamSha: null, checkedAt: now };
  if (!item.source) return { ...entry, status: 'nosource' };
  const src = parseSource(item.source);
  if (!src) return entry;
  const t = await tree(src);
  if (!t.files) return { ...entry, status: t.status };
  const hits = t.files.filter(f => {
    const parts = f.path.split('/');
    return parts.length > 1 ? parts.at(-2) === item.name : src.repo === item.name;
  });
  if (hits.length !== 1) return { ...entry, status: 'nomatch' };
  const file = hits[0];
  entry.upstream = { repo: `${src.owner}/${src.repo}`, path: file.path, url: `https://github.com/${src.owner}/${src.repo}/blob/HEAD/${file.path.split('/').map(encodeURIComponent).join('/')}` };
  const r = await api(`/repos/${encodeURIComponent(src.owner)}/${encodeURIComponent(src.repo)}/git/blobs/${file.sha}`, true);
  if (r.status !== 200) return { ...entry, upstream: null };
  const upstream = normalise(r.body);
  entry.upstreamSha = sha(upstream);
  if (entry.upstreamSha === entry.localSha) return { ...entry, status: 'same' };
  const up = cap(upstream), loc = cap(item.local);
  return { ...entry, status: 'changed', upstreamText: up.text, localText: loc.text, ...(up.truncated || loc.truncated ? { truncated: true } : {}) };
}

const results = {}, queue = [...items];
await Promise.all(Array.from({ length: 5 }, async () => {
  while (queue.length) { const item = queue.shift(); results[item.id] = await check(item); }
}));

const tally = {}, changedIds = [];
for (const [id, r] of Object.entries(results)) { tally[r.status] = (tally[r.status] || 0) + 1; if (r.status === 'changed') changedIds.push(id); }
const lines = [`Skills checked: ${items.length}`, '', '| Status | Count |', '|---|---|', ...Object.entries(tally).sort().map(([s, n]) => `| ${s} | ${n} |`)];
if (changedIds.length) lines.push('', 'Changed upstream:', ...changedIds.map(id => `- ${id}`));
if (halted) lines.push('', `Stopped early: ${halted}. Remaining skills are marked unverified.`);
const summary = lines.join('\n');
console.log(summary);
if (option('--summary') && !dryRun) writeFileSync(option('--summary'), summary + '\n');
if (dryRun) { console.log('\n--dry-run: nothing written.'); process.exit(0); }

const strip = items => JSON.stringify(Object.fromEntries(Object.entries(items).sort(([a], [b]) => a < b ? -1 : 1).map(([id, { checkedAt, ...rest }]) => [id, rest])));
const prev = readJson(prevFile)?.items || {};
const merged = (onlyTool || limit < Infinity) ? { ...prev, ...results } : results;
const next = Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a < b ? -1 : 1));
if (strip(prev) === strip(next)) { console.log('No change in drift data; file untouched.'); process.exit(0); }
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ checked: now, items: next }));
console.log(`Wrote ${out}`);
