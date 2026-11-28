// Creates this fork's own BOOKMARKS KV namespace (cross-device bookmarks) and writes its id into wrangler.jsonc. Skips it when an id is already set.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

export function ensureBookmarksKv(dry) {
  const file = readFileSync('wrangler.jsonc', 'utf8');
  const binding = /("binding":\s*"BOOKMARKS",\s*"id":\s*)"([^"]*)"/;
  if (!binding.test(file)) { console.log('\nNo BOOKMARKS binding in wrangler.jsonc; skipping bookmark sync.'); return true; }
  if (file.match(binding)[2]) return true;
  console.log('\n$ npx wrangler kv namespace create BOOKMARKS');
  if (dry) return true;
  const result = spawnSync('npx', ['wrangler', 'kv', 'namespace', 'create', 'BOOKMARKS'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const id = result.stdout?.match(/"id":\s*"([0-9a-f]{32})"/)?.[1];
  process.stdout.write(result.stdout || '');
  if (result.status !== 0 || !id) { console.error('Could not create the KV namespace. Run the command above by hand and paste its id into wrangler.jsonc (kv_namespaces).'); return false; }
  writeFileSync('wrangler.jsonc', file.replace(binding, `$1"${id}"`));
  console.log(`Stored the namespace id ${id} in wrangler.jsonc.`);
  return true;
}
