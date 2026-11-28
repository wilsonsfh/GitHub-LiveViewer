// One-command opt-in for AI illustrations: stores the two Cloudflare secrets on GitHub and lets Actions open pull requests.
// Usage: npm run setup:ai   (add --dry-run to print every step without changing anything)
import { createInterface } from 'node:readline/promises';
import { spawnSync } from 'node:child_process';

const dry = process.argv.includes('--dry-run');
const rl = createInterface({ input: process.stdin, output: process.stdout });
const run = (args, opts = {}) => {
  console.log(`\n$ gh ${args.join(' ')}`);
  if (dry) return { ok: true, out: '' };
  const r = spawnSync('gh', args, { stdio: opts.capture ? ['inherit', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout || '').trim() };
};

const hasGh = spawnSync('gh', ['--version'], { stdio: 'ignore' }).status === 0;
if (!hasGh) {
  console.log('The GitHub CLI (gh) is not installed. Install it from https://cli.github.com (macOS: brew install gh), then run this again.');
  console.log('Or do it by hand:');
  console.log('  1. Create a Cloudflare API token with the Workers AI permission: https://dash.cloudflare.com/profile/api-tokens');
  console.log('  2. Find your Cloudflare account ID on the Workers & Pages overview page (right-hand sidebar).');
  console.log('  3. On GitHub: Settings > Secrets and variables > Actions > New repository secret, twice:');
  console.log('       CLOUDFLARE_API_TOKEN   (the token)');
  console.log('       CLOUDFLARE_ACCOUNT_ID  (the account ID)');
  console.log('  4. Settings > Actions > General > Workflow permissions: tick "Allow GitHub Actions to create and approve pull requests".');
  console.log('  5. Actions tab > "Sync repo artwork" > Run workflow.');
  process.exit(dry ? 0 : 1);
}
if (!dry && spawnSync('gh', ['auth', 'status'], { stdio: 'inherit' }).status !== 0) { console.error('\nNot logged in. Run "gh auth login" first.'); process.exit(1); }
if (dry) console.log('$ gh auth status');

console.log('\nCreate a token with the Workers AI permission at https://dash.cloudflare.com/profile/api-tokens');
console.log('Your account ID is on the Workers & Pages overview page.');
const account = (await rl.question('Cloudflare account ID: ')).trim();
if (!/^[0-9a-f]{32}$/i.test(account)) { console.error('That does not look like a Cloudflare account ID (32 hex characters).'); process.exit(1); }

console.log('\ngh will ask for the token itself. Paste it there; this script never sees it.');
if (!run(['secret', 'set', 'CLOUDFLARE_API_TOKEN']).ok) process.exit(1);
if (!run(['secret', 'set', 'CLOUDFLARE_ACCOUNT_ID', '--body', account]).ok) process.exit(1);

const repo = dry ? '{owner}/{repo}' : run(['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'], { capture: true }).out;
if (!repo) process.exit(1);
if (!run(['api', '-X', 'PUT', `repos/${repo}/actions/permissions/workflow`, '-F', 'can_approve_pull_request_reviews=true', '-f', 'default_workflow_permissions=read']).ok) process.exit(1);

const go = /^y/i.test((await rl.question('\nRun the artwork workflow now? (y/N): ')).trim());
rl.close();
if (go && !run(['workflow', 'run', 'sync-art.yml']).ok) process.exit(1);
console.log('\nDone. The workflow runs hourly and opens a pull request when it draws new art; merging it never deploys by itself.');
