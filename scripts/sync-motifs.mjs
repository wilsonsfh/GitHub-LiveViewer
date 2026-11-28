// Finds new skills that only get the generic group icon and gives them a deterministic procedural topic motif. No LLM, no API, no secrets.
// Usage: node scripts/sync-motifs.mjs [--dry-run] [--verify]
// Env: PR_BODY_FILE (optional)
// Output: public/skills/data/generated-motifs.json  { "<skill name>": "<path d=.../>..." }  (stroke-only SVG paths, viewBox 0 0 100 72)
// The motif is a pure function of the skill name (seeded hash), so it is stable across runs. Every path is still checked against a strict grammar.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const at = p => root + p;
const readJson = async (p, fallback) => { try { return JSON.parse(await readFile(at(p), 'utf8')); } catch { return fallback; } };

const PATH_OK = /^[MmLlHhVvCcSsQqTtAaZz0-9\s.,-]+$/;
export function cleanPaths(list) {
  if (!Array.isArray(list) || list.length < 2 || list.length > 8) throw new Error('need 2-8 paths');
  return list.map((d, i) => {
    if (typeof d !== 'string' || d.length > 400 || !PATH_OK.test(d) || !/^[Mm]/.test(d.trim())) throw new Error(`path ${i} rejected`);
    const nums = d.match(/-?\d*\.?\d+/g) || [];
    if (nums.some(n => Math.abs(Number(n)) > 100)) throw new Error(`path ${i} out of range`);
    return d.trim();
  });
}
const markup = paths => paths.map(d => `<path d="${d}"/>`).join('');

// app.js picks a topic motif with lines like: if (/search|research/.test(name)) return ...
async function topicPatterns() {
  const src = await readFile(at('public/skills/app.js'), 'utf8');
  const found = [...src.matchAll(/if \(\/([^/]+)\/\.test\(name\)\) return/g)].map(m => new RegExp(m[1]));
  if (!found.length) console.warn('warning: no topic regexes found in public/skills/app.js; treating no skill as having a topic motif');
  return found;
}
const uniqueSkills = items => [...new Set(items.filter(i => i.kind === 'skill').map(i => i.name))].map(name => ({ name }));

const hash = str => { let h = 2166136261; for (const c of str) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rngOf = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const n = v => String(+v.toFixed(1));
const SHAPES = {
  rect: (x, y, r, R) => { const w = r * 2, h = r * (1 + R() * 0.7); return `M${n(x - r)} ${n(y - h / 2)}h${n(w)}v${n(h)}h${n(-w)}Z`; },
  circle: (x, y, r) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0Z`,
  triangle: (x, y, r) => `M${n(x)} ${n(y - r)}L${n(x + r)} ${n(y + r)}H${n(x - r)}Z`,
  diamond: (x, y, r) => `M${n(x)} ${n(y - r)}L${n(x + r)} ${n(y)}L${n(x)} ${n(y + r)}L${n(x - r)} ${n(y)}Z`,
  lines: (x, y, r) => [-1, 0, 1].map(i => `M${n(x - r)} ${n(y + i * r * 0.6)}h${n(r * 2)}`).join(''),
  wave: (x, y, r) => `M${n(x - r)} ${n(y)}q${n(r / 2)} ${n(-r * 0.8)} ${n(r)} 0t${n(r)} 0`,
  arc: (x, y, r) => `M${n(x - r)} ${n(y + r / 2)}a${n(r)} ${n(r)} 0 0 1 ${n(r * 2)} 0`,
  cross: (x, y, r) => `M${n(x - r)} ${n(y)}h${n(r * 2)}M${n(x)} ${n(y - r)}v${n(r * 2)}`,
};
const KINDS = Object.keys(SHAPES);
// Bounds: main x 14..70, y 10..58; satellite x 50..88, y 30..62; all inside the 12-88 x 8-64 safe box.
function motifPaths(name, salt = 0) {
  const R = rngOf(hash(name + '#' + salt));
  const pick = () => KINDS[Math.floor(R() * KINDS.length)];
  const mx = 34 + R() * 14, my = 30 + R() * 6, mr = 13 + R() * 7;
  const mainKind = pick();
  const paths = [SHAPES[mainKind](mx, my, mr, R)];
  if (R() < 0.5) paths.push(SHAPES[['lines', 'cross', 'circle', 'wave'][Math.floor(R() * 4)]](mx, my, mr * 0.45, R));
  const sx = 63 + R() * 12, sy = 44 + R() * 6;
  paths.push(SHAPES[pick()](sx, sy, 8 + R() * 4, R));
  if (R() < 0.4 && paths.length < 4) paths.push(`M${n(mx + mr * 0.8)} ${n(my + mr * 0.5)}L${n(sx - 8)} ${n(sy - 4)}`);
  return paths;
}
// Salts only to avoid an exact duplicate of another skill's motif.
export function proceduralMotif(name, taken = new Set()) {
  for (let salt = 0; ; salt++) {
    const svg = markup(cleanPaths(motifPaths(name, salt)));
    if (!taken.has(svg) || salt > 20) return svg;
  }
}

async function verify() {
  const motifs = await readJson('public/skills/data/generated-motifs.json', {});
  for (const [name, svg] of Object.entries(motifs)) {
    const paths = [...svg.matchAll(/<path d="([^"]*)"\/>/g)].map(m => m[1]);
    if (markup(cleanPaths(paths)) !== svg) throw new Error(`${name}: markup is not exactly validated paths`);
  }
  for (const probe of ['alpha-skill', 'pdf-forms', 'x']) {
    const svg = proceduralMotif(probe);
    if (svg !== proceduralMotif(probe)) throw new Error('procedural motif is not deterministic');
    const xs = [...svg.matchAll(/d="([^"]*)"/g)].length;
    if (xs < 2 || xs > 4) throw new Error(`${probe}: ${xs} paths`);
  }
  console.log(`verified ${Object.keys(motifs).length} generated motifs and the procedural generator`);
}

async function main() {
  const dry = process.argv.includes('--dry-run');
  const skills = uniqueSkills((await readJson('public/skills/data/library.json', { items: [] })).items || []);
  const motifs = await readJson('public/skills/data/generated-motifs.json', {});
  const manifest = await readJson('scripts/known-skills.json', null);
  const known = new Set(manifest?.skills || []);
  const names = skills.map(s => s.name);

  // First run: record the whole existing library; only skills added later get a motif.
  if (!manifest) {
    console.log(`bootstrap: recording ${names.length} existing skills, no motifs generated`);
    if (!dry) await writeFile(at('scripts/known-skills.json'), JSON.stringify({ skills: [...names].sort() }, null, 1) + '\n');
    if (!dry && process.env.PR_BODY_FILE) await writeFile(process.env.PR_BODY_FILE, `Bootstrap of \`scripts/known-skills.json\` with the ${names.length} skills present today. No artwork was generated.\n`);
    return;
  }

  const patterns = await topicPatterns();
  const hasMotif = name => name in motifs || patterns.some(re => re.test(name.toLowerCase()));
  const fresh = skills.filter(s => !known.has(s.name));
  const todo = fresh.filter(s => !hasMotif(s.name));
  console.log(`${fresh.length} new skills; ${todo.length} lack a topic motif: ${todo.map(s => s.name).join(', ') || '-'}`);
  if (dry) return;

  const made = [];
  const taken = new Set(Object.values(motifs));
  for (const skill of todo) { motifs[skill.name] = proceduralMotif(skill.name, taken); taken.add(motifs[skill.name]); made.push(skill.name); }
  const nextKnown = [...new Set([...known, ...names])].sort();

  await writeFile(at('public/skills/data/generated-motifs.json'), JSON.stringify(motifs, null, 1) + '\n');
  await writeFile(at('scripts/known-skills.json'), JSON.stringify({ skills: nextKnown }, null, 1) + '\n');
  const body = `Automated by \`scripts/sync-motifs.mjs\`.\n\n- New skills: ${fresh.map(s => `\`${s.name}\``).join(', ') || 'none'}\n- Motif generated: ${made.map(n => `\`${n}\``).join(', ') || 'none'}\n- Already covered by a topic motif in \`public/skills/app.js\`: ${fresh.length - todo.length}\n\nMotifs are procedural (seeded from the skill name, no AI); they have not been viewed in a browser. To replace one, hand-edit its entry in \`public/skills/data/generated-motifs.json\`. Check each at card size before merging. Merging does not deploy.\n`;
  if (process.env.PR_BODY_FILE) await writeFile(process.env.PR_BODY_FILE, body);
  console.log(body);
}

if (process.argv.includes('--verify')) await verify();
else await main();
