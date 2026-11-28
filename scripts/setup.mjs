// One-command setup: asks for your GitHub username, optionally stores a no-permission token, then deploys.
// Usage: npm run setup   (add --dry-run to print every step without changing anything)
import { createInterface } from 'node:readline/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { ensureBookmarksKv } from './setup-kv.mjs';

const dry = process.argv.includes('--dry-run');
const rl = createInterface({ input: process.stdin, output: process.stdout });
const run = (args) => {
  console.log(`\n$ npx wrangler ${args.join(' ')}`);
  if (dry) return true;
  return spawnSync('npx', ['wrangler', ...args], { stdio: 'inherit' }).status === 0;
};

const user = (await rl.question('Your GitHub username: ')).trim();
if (!/^[A-Za-z0-9-]{1,39}$/.test(user)) { console.error('That does not look like a GitHub username.'); process.exit(1); }

console.log('\nOptional: a fine-grained token with NO permissions raises GitHub\'s rate limit from 60 to 5,000 requests/hour.');
console.log('Create one at https://github.com/settings/personal-access-tokens/new');
console.log('  Repository access: Public repositories (read-only) | Permissions: none | Expiration: set one');
const wantToken = /^y/i.test((await rl.question('Add a token now? (y/N): ')).trim());
rl.close();

console.log(`\nSetting GITHUB_USER to "${user}" in wrangler.jsonc`);
if (!dry) {
  const file = readFileSync('wrangler.jsonc', 'utf8');
  writeFileSync('wrangler.jsonc', file.replace(/("GITHUB_USER":\s*)"[^"]*"/, `$1"${user}"`));
}
if (!ensureBookmarksKv(dry)) process.exit(1);
if (!run(['deploy'])) process.exit(1);
if (wantToken) {
  console.log('\nPaste the token when wrangler asks. It is stored as a Cloudflare secret, never in a file.');
  if (!run(['secret', 'put', 'GITHUB_PUBLIC_TOKEN'])) process.exit(1);
}
console.log('\nDone. Open the URL printed by "wrangler deploy" above.');
