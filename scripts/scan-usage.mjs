import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';

const root = resolve(import.meta.dirname, '..');
const lib = join(root, 'library');
const dirs = p => existsSync(p) ? readdirSync(p, { withFileTypes: true }) : [];
const jsonl = d => dirs(d).flatMap(e => e.isDirectory() ? jsonl(join(d, e.name)) : e.name.endsWith('.jsonl') ? [join(d, e.name)] : []);

const ids = new Set();
for (const t of dirs(join(lib, 'skills'))) for (const s of dirs(join(lib, 'skills', t.name))) ids.add(`${t.name}/skills/${s.name}`);
for (const t of dirs(join(lib, 'mcps'))) for (const f of dirs(join(lib, 'mcps', t.name))) ids.add(`${t.name}/mcps/${f.name.replace(/\.json$/, '')}`);

const counts = { claude: {}, codex: {} }; // source -> "skills/<name>" | "mcps/<name>" -> {count, sessions:Set, first, last}
const span = [];
const hit = (src, key, ts, sid) => {
  const e = counts[src][key] ??= { count: 0, sessions: new Set(), first: null, last: null };
  e.count++; e.sessions.add(sid);
  const d = (ts || '').slice(0, 10);
  if (d) { if (!e.first || d < e.first) e.first = d; if (!e.last || d > e.last) e.last = d; span.push(d); }
};
const mcpName = s => s.replace(/^claude_ai_/, '').replace(/^_+|_+$/g, '').toLowerCase().replace(/_/g, '-');
const skipped = [];
const read = f => { try { return readFileSync(f, 'utf8').split('\n'); } catch (e) { skipped.push(`${f} (${e.code})`); return []; } };
const parse = l => { try { return JSON.parse(l); } catch { return null; } };

const claudeFiles = jsonl(join(homedir(), '.claude/projects')), codexFiles = jsonl(join(homedir(), '.codex/sessions'));
for (const f of claudeFiles) for (const l of read(f)) {
  if (!l.includes('"tool_use"')) continue;
  const o = parse(l); const c = o?.message?.content;
  if (!Array.isArray(c)) continue;
  for (const b of c) {
    if (b?.type !== 'tool_use') continue;
    const sid = o.sessionId || f;
    if (b.name === 'Skill' && b.input?.skill) hit('claude', `skills/${String(b.input.skill).split(':').pop()}`, o.timestamp, sid);
    else if (b.name?.startsWith('mcp__')) hit('claude', `mcps/${mcpName(b.name.split('__')[1])}`, o.timestamp, sid);
  }
}
for (const f of codexFiles) for (const l of read(f)) {
  if (!l.includes('"function_call"') && !l.includes('"custom_tool_call"')) continue;
  const p = parse(l)?.payload;
  if (!['function_call', 'custom_tool_call'].includes(p?.type)) continue;
  const ts = parse(l).timestamp, name = p.name || '';
  if (name.startsWith('mcp__')) hit('codex', `mcps/${mcpName(name.split('__')[1])}`, ts, f);
  else if ((p.namespace || '').startsWith('mcp__')) hit('codex', `mcps/${mcpName(p.namespace.slice(5))}`, ts, f);
  for (const s of new Set(String(p.arguments || p.input || '').matchAll(/skills\/([\w.:-]+)\/SKILL\.md/g))) hit('codex', `skills/${s[1]}`, ts, f);
}

const merge = es => es.length ? { count: es.reduce((n, e) => n + e.count, 0), sessions: es.reduce((n, e) => n + e.sessions.size, 0), firstSeen: es.map(e => e.first).filter(Boolean).sort()[0], lastUsed: es.map(e => e.last).filter(Boolean).sort().pop() } : null;
const items = {};
for (const id of [...ids].sort()) {
  const [tool, kind, name] = id.split('/');
  const srcs = tool === 'claude' ? ['claude'] : tool === 'codex' ? ['codex'] : kind === 'skills' && ['shared', 'project'].includes(tool) ? ['claude', 'codex'] : [];
  const u = merge(srcs.map(s => counts[s][`${kind}/${name}`]).filter(Boolean));
  if (u) items[id] = u;
}
span.sort();
const out = { generated: new Date().toISOString(), span: { from: span[0] ?? null, to: span.at(-1) ?? null }, items };
writeFileSync(join(lib, 'usage.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`Scanned ${claudeFiles.length} Claude and ${codexFiles.length} Codex transcripts; ${Object.keys(items).length} library items have recorded use.`);
console.log(skipped.length ? `Could not read ${skipped.length} file(s):\n  ${skipped.join('\n  ')}` : 'Every file was readable.');
if (!claudeFiles.length && !codexFiles.length) console.log('No transcripts found under ~/.claude/projects or ~/.codex/sessions. Tools without transcripts (e.g. Manus) stay unmeasured.');
console.log('Run "npm run library:build" to merge it into library.json.');
