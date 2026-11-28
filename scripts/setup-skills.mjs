// Opt-in skills library at /skills on this same Worker: makes sure the PIN secret exists, turns SKILLS_ENABLED on, and deploys once.
// Usage: npm run setup:skills   (add --dry-run to print every step without changing anything)
import { createInterface } from 'node:readline/promises';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { ensureBookmarksKv } from './setup-kv.mjs';

const dry = process.argv.includes('--dry-run');
let rl = createInterface({ input: process.stdin, output: process.stdout });

const manual = () => {
  console.log('Wrangler is not available. Do it by hand:');
  console.log('  1. npm install');
  console.log('  2. npx wrangler secret put PRIVATE_PIN        (type a PIN of 6+ characters; skip if /private already uses one)');
  console.log('  3. In wrangler.jsonc set vars.SKILLS_ENABLED to "true".');
  console.log('  4. add skills to library/ (npm run add:skill), then npm run deploy');
};
if (spawnSync('npx', ['--no-install', 'wrangler', '--version'], { stdio: 'ignore' }).status !== 0) {
  manual();
  process.exit(dry ? 0 : 1);
}

// Reads a line without echoing it, so the PIN never appears on screen or in logs.
const askHidden = (prompt) => new Promise((resolve) => {
  rl.close();
  const done = (pin) => { rl = createInterface({ input: process.stdin, output: process.stdout }); process.stdout.write('\n'); resolve(pin); };
  process.stdout.write(prompt);
  if (!process.stdin.isTTY) { process.stdin.once('data', (d) => done(String(d).split(/\r?\n/)[0])); process.stdin.resume(); return; }
  let pin = '';
  const onData = (chunk) => {
    for (const ch of String(chunk)) {
      if (ch === '\r' || ch === '\n') { process.stdin.off('data', onData); process.stdin.setRawMode(false); process.stdin.pause(); done(pin); return; }
      if (ch === '\u0003') process.exit(1);
      if (ch === '\u007f') pin = pin.slice(0, -1); else pin += ch;
    }
  };
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on('data', onData);
});

const wrangler = (args, { cwd = '.', input, capture = false } = {}) => {
  console.log(`\n$ ${cwd === '.' ? '' : `(cd ${cwd}) `}npx wrangler ${args.join(' ')}${input !== undefined ? '   (PIN via stdin)' : ''}`);
  if (dry) return { ok: true, out: '' };
  const r = spawnSync('npx', ['wrangler', ...args], { cwd, input, encoding: 'utf8', stdio: [input !== undefined ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit', 'inherit'] });
  if (capture) process.stdout.write(r.stdout || '');
  return { ok: r.status === 0, out: r.stdout || '' };
};

const setVar = (file, name, value) => {
  console.log(`\nSetting ${name} to "${value}" in ${file}`);
  if (dry) return;
  if (!existsSync(file)) { console.error(`${file} not found. Has skills/ been added to this checkout?`); process.exit(1); }
  const text = readFileSync(file, 'utf8');
  const has = new RegExp(`("${name}":\\s*)"[^"]*"`);
  if (has.test(text)) writeFileSync(file, text.replace(has, `$1"${value}"`));
  else if (/"vars":\s*\{/.test(text)) writeFileSync(file, text.replace(/("vars":\s*\{)/, `$1 "${name}": "${value}",`));
  else writeFileSync(file, text.replace(/\{/, `{\n  "vars": { "${name}": "${value}" },`));
};

const secrets = wrangler(['secret', 'list'], { capture: true });
if (!secrets.ok) process.exit(1);
if (!dry && /"name":\s*"PRIVATE_PIN"/.test(secrets.out)) {
  console.log('\nPRIVATE_PIN already exists on this Worker; keeping it. /skills and /private share this PIN.');
  rl.close();
} else {
  console.log('The skills library lives at /skills on this Worker and uses the same PIN as /private.');
  const pin = await askHidden('PIN (6+ characters, hidden): ');
  if (pin.length < 6) { console.error('Use a PIN of at least 6 characters.'); process.exit(1); }
  rl.close();
  if (!wrangler(['secret', 'put', 'PRIVATE_PIN'], { input: `${pin}\n` }).ok) process.exit(1);
}
setVar('wrangler.jsonc', 'SKILLS_ENABLED', 'true');
if (!ensureBookmarksKv(dry)) process.exit(1);
if (!wrangler(['deploy'], { capture: true }).ok) process.exit(1);
console.log('\nDone. Open /skills on your Worker URL. Add your own skills with "npm run add:skill", then "npm run deploy".');
