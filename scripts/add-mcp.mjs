import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const ALLOWED = ['tool', 'name', 'transport', 'description', 'category', 'scope', 'state', 'origin'];
const die = m => { console.error(m); process.exit(1); };

const given = {};
for (let i = 0; i < args.length; i += 2) {
  const key = args[i].replace(/^--/, '');
  if (!args[i].startsWith('--') || !ALLOWED.includes(key)) die(`Rejected "${args[i]}": only ${ALLOWED.map(a => '--' + a).join(' ')} are accepted (secrets, URLs, args and env are never stored).`);
  given[key] = args[i + 1] ?? '';
}
const { tool, name, description } = given;
if (!tool || !name || !description) die('Usage: npm run add:mcp -- --tool <tool id> --name <name> --transport stdio|http|sse|connector|unknown --description "one line"');
const tools = JSON.parse(readFileSync(join(root, 'library/tools.json'), 'utf8')).map(t => t.id);
if (!/^[\w.-]+$/.test(tool) || tool === '.' || tool === '..') die('Unsafe tool id.');
if (!tools.includes(tool)) die(`Unknown tool "${tool}". Known: ${tools.join(', ')}.`);
if (!/^[\w.-]+$/.test(name)) die(`Unsafe name "${name}".`);
if (/https?:\/\/|[\w-]{24,}|\bBearer\b|(key|token|secret|password)\s*[=:]|(^|\s)\/(Users|home)\//i.test(description)) die('The description looks like it contains a URL, token or path. Describe the purpose only.');

const entry = { name, category: given.category || 'uncategorised', scope: given.scope || 'global', transport: given.transport || 'unknown', state: given.state || 'enabled', description, origin: given.origin || 'unknown' };
const file = join(root, 'library/mcps', tool, `${name}.json`);
if (existsSync(file)) die(`${tool}/${name} already exists; edit ${file} instead.`);
mkdirSync(join(root, 'library/mcps', tool), { recursive: true });
writeFileSync(file, JSON.stringify(entry, null, 2) + '\n');
console.log(`Added library/mcps/${tool}/${name}.json`);
process.exit(spawnSync('node', [join(root, 'scripts/build-library.mjs')], { stdio: 'inherit' }).status ?? 1);
