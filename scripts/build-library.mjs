import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const lib = join(root, 'library');
const ORIGINS = ['bundled', 'installed', 'own', 'unknown'];
const STATES = ['enabled', 'disabled', 'idle'];
const SCOPES = ['global', 'project', 'plugin', 'connector'];
const TRANSPORTS = ['stdio', 'http', 'sse', 'connector', 'unknown'];

const fail = msg => { console.error(`library build failed: ${msg}`); process.exit(1); };
const readJson = (p, fallback) => {
  if (!existsSync(p)) { if (fallback !== undefined) return fallback; fail(`missing ${p}`); }
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { fail(`${p} is not valid JSON (${e.message})`); }
};
const dirs = p => existsSync(p) ? readdirSync(p, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort() : [];
const oneOf = (file, field, value, allowed) => { if (!allowed.includes(value)) fail(`${file}: "${field}" must be one of ${allowed.join('|')}, got ${JSON.stringify(value)}`); };
const text = (file, field, value) => { if (typeof value !== 'string' || !value) fail(`${file}: "${field}" must be a non-empty string`); };

const tools = readJson(join(lib, 'tools.json'));
const categories = readJson(join(lib, 'categories.json'));
for (const [name, list] of [['tools.json', tools], ['categories.json', categories]]) {
  if (!Array.isArray(list)) fail(`${name} must be an array`);
  list.forEach(e => { text(name, 'id', e?.id); text(name, 'name', e?.name); });
}
const usage = readJson(join(lib, 'usage.json'), { items: {} });
const toolIds = tools.map(t => t.id);
const items = [];

for (const tool of dirs(join(lib, 'skills'))) {
  if (!toolIds.includes(tool)) fail(`library/skills/${tool} is not listed in tools.json`);
  for (const name of dirs(join(lib, 'skills', tool))) {
    const dir = join(lib, 'skills', tool, name), file = `library/skills/${tool}/${name}/meta.json`;
    if (!existsSync(join(dir, 'SKILL.md'))) fail(`library/skills/${tool}/${name} has no SKILL.md`);
    const m = readJson(join(dir, 'meta.json'));
    text(file, 'description', m.description); text(file, 'category', m.category);
    oneOf(file, 'origin', m.origin, ORIGINS); oneOf(file, 'state', m.state, STATES.slice(0, 2));
    if (m.source !== null && typeof m.source !== 'string') fail(`${file}: "source" must be a URL string or null`);
    if (!Array.isArray(m.legacyPaths ?? [])) fail(`${file}: "legacyPaths" must be an array`);
    items.push({ id: `${tool}/skills/${name}`, tool, kind: 'skill', name, category: m.category, description: m.description, origin: m.origin, state: m.state, source: m.source, legacyPaths: m.legacyPaths ?? [] });
  }
}
for (const tool of dirs(join(lib, 'mcps'))) {
  if (!toolIds.includes(tool)) fail(`library/mcps/${tool} is not listed in tools.json`);
  for (const f of readdirSync(join(lib, 'mcps', tool)).filter(f => f.endsWith('.json')).sort()) {
    const file = `library/mcps/${tool}/${f}`, m = readJson(join(lib, 'mcps', tool, f)), name = f.slice(0, -5);
    if (m.name !== name) fail(`${file}: "name" must equal the file name "${name}"`);
    text(file, 'description', m.description); text(file, 'category', m.category);
    oneOf(file, 'scope', m.scope, SCOPES); oneOf(file, 'transport', m.transport, TRANSPORTS);
    oneOf(file, 'state', m.state, STATES); oneOf(file, 'origin', m.origin, ORIGINS);
    items.push({ id: `${tool}/mcps/${name}`, tool, kind: 'mcp', name, category: m.category, description: m.description, origin: m.origin, state: m.state, source: null, scope: m.scope, transport: m.transport, legacyPaths: [] });
  }
}

const known = new Set(categories.map(c => c.id));
const outCategories = [...categories];
if (items.some(i => !known.has(i.category))) {
  items.forEach(i => { if (!known.has(i.category)) i.category = 'uncategorised'; });
  if (!known.has('uncategorised')) outCategories.push({ id: 'uncategorised', name: 'Uncategorised' });
}
const catOrder = outCategories.map(c => c.id);
const byName = {};
for (const i of items) (byName[`${i.kind}/${i.name}`] ??= new Set()).add(i.tool);
for (const i of items) {
  i.alsoIn = toolIds.filter(t => t !== i.tool && byName[`${i.kind}/${i.name}`].has(t));
  i.usage = usage.items?.[i.id] ?? null;
}
items.sort((a, b) => toolIds.indexOf(a.tool) - toolIds.indexOf(b.tool) || a.kind.localeCompare(b.kind) || catOrder.indexOf(a.category) - catOrder.indexOf(b.category) || a.name.localeCompare(b.name));

const outFile = join(root, 'public/skills/data/library.json');
mkdirSync(join(root, 'public/skills/data'), { recursive: true });
const generated = (existsSync(outFile) && (() => { try { return JSON.parse(readFileSync(outFile, 'utf8')) } catch {} })()) || {};
const body = { tools, categories: outCategories, usageSpan: usage.span ?? null, items };
const same = JSON.stringify({ ...generated, generated: undefined }) === JSON.stringify({ ...body, generated: undefined });
const next = JSON.stringify({ generated: same && generated.generated ? generated.generated : new Date().toISOString(), ...body }, null, 2) + '\n';
if (!same || !existsSync(outFile)) writeFileSync(outFile, next);
console.log(`library.json: ${items.length} items (${items.filter(i => i.kind === 'skill').length} skills, ${items.filter(i => i.kind === 'mcp').length} MCPs)${same ? ' (unchanged)' : ''}`);
