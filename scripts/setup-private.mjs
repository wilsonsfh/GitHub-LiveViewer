// Opt-in private tab: stores a PIN and a private-repo-read token as Worker secrets. Run `npm run setup` first.
// Usage: npm run setup:private   (add --dry-run to print every step without changing anything)
import { spawnSync } from 'node:child_process';

const dry = process.argv.includes('--dry-run');
const put = (name) => {
  console.log(`\n$ npx wrangler secret put ${name}`);
  if (dry) return true;
  return spawnSync('npx', ['wrangler', 'secret', 'put', name], { stdio: 'inherit' }).status === 0;
};

console.log('The private tab lists your private repositories, so it needs a token that can read them.');
console.log('Create one at https://github.com/settings/personal-access-tokens/new');
console.log('  Resource owner: you | Repository access: All repositories | Permissions: Metadata (read-only, nothing else) | Expiration: set one');
console.log('Wrangler will ask for the token and then for a PIN. Both are stored as Cloudflare secrets, never in a file.');
console.log('Pick a PIN of 6+ digits; the Worker allows 5 PIN attempts a minute.');

if (!put('GH_REPOS_TOKEN') || !put('PRIVATE_PIN')) process.exit(1);
console.log('\nDone. Open /private on your Worker URL and enter the PIN.');
