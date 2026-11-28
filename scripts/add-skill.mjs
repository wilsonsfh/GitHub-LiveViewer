import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const die = m => { console.error(m); process.exit(1); };

const tool = opt('tool'), from = opt('from');
if (!tool || !from) die('Usage: npm run add:skill -- --tool <tool id> --from <skill folder or SKILL.md> [--category id] [--origin bundled|installed|own|unknown] [--source url]');
const tools = JSON.parse(readFileSync(join(root, 'library/tools.json'), 'utf8')).map(t => t.id);
if (!/^[\w.-]+$/.test(tool) || tool === '.' || tool === '..') die('Unsafe tool id.');
if (!tools.includes(tool)) die(`Unknown tool "${tool}". Known: ${tools.join(', ')} (edit library/tools.json to add one).`);

let src = resolve(from.replace(/^~(?=\/|$)/, homedir()));
if (basename(src) === 'SKILL.md') src = resolve(src, '..');
const skillFile = join(src, 'SKILL.md');
if (!existsSync(skillFile)) die(`No SKILL.md in ${src}`);
const text = readFileSync(skillFile, 'utf8');
const front = (text.match(/^---\n([\s\S]*?)\n---/) || [])[1] || '';
const field = k => (front.match(new RegExp(`^${k}:\\s*(.*)$`, 'm')) || [])[1]?.trim().replace(/^["']|["']$/g, '');
const name = opt('name') || field('name') || basename(src);
if (!/^[\w.-]+$/.test(name) || name === '.' || name === '..') die(`Unsafe skill name "${name}"; pass --name.`);

const dir = join(root, 'library/skills', tool, name);
if (existsSync(join(dir, 'meta.json'))) die(`${tool}/${name} already exists; edit library/skills/${tool}/${name}/meta.json instead.`);
mkdirSync(dir, { recursive: true });
copyFileSync(skillFile, join(dir, 'SKILL.md'));
const meta = { category: opt('category') || 'uncategorised', origin: opt('origin') || 'unknown', state: 'enabled', source: opt('source') || null, description: field('description') || name, legacyPaths: [] };
writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log(`Added library/skills/${tool}/${name} (category ${meta.category}). Edit meta.json to refine it.`);
process.exit(spawnSync('node', [join(root, 'scripts/build-library.mjs')], { stdio: 'inherit' }).status ?? 1);
