# Artwork sync

`scripts/sync-art.mjs` (run by `.github/workflows/sync-art.yml`, hourly at :23) gives new public repos a drawing, and also public repos the owner has starred (stored under the key `starred/<owner>/<repo>`, as the board looks them up; own repos come first and share the `MAX_NEW` budget).

## How detection works
1. Lists the owner's public, non-fork repos (GitHub API, no model involved).
2. A repo is "new" if it is not in `scripts/known-repos.json` and has no art in `public/active-art.js`, `archived-art.js`, the reference names, or `scripts/generated-art.json`.
3. Only if something is new does it call Cloudflare Workers AI (model constant `MODEL` at the top of the script, currently `@cf/meta/llama-3.3-70b-instruct-fp8-fast`). Otherwise the run ends after the listing, so Actions minutes stay small.
4. The model is shown real project material, read at run time (all of it is in the repo, so CI has it):
   - the full text of the `ink-wash-illustrations` skill, vendored at `scripts/ref/ink-wash-illustrations.md` (the skill's `assets/sketch.js` is identical to `public/sketch.js`, so it is not copied);
   - the helper API of `public/sketch.js` (signatures extracted from the code, with the comments next to them and a one-line note each: `P.rect/ellipse/rotate/bezier`, `ink`, `wash`, `hatch`, `wobble`, `rng`, `seedOf`, `el`), and the `I` / `W` wrappers from `public/illustrations.js`;
   - 4 hand-made drawings from `public/active-art.js` / `archived-art.js` (names in `EXAMPLE_NAMES`; a missing name is skipped and others fill in), re-printed as the plain `I(...)` / `W(...)` statements they execute;
   - the colour palette (hex values found in the art files), plus the repo's name, description, topics, language and a README excerpt (up to 3000 chars, treated as untrusted data).
   The prompt is sized for the 24k-token window (about 4-5k tokens in practice); each run logs its approximate size. If it ever gets too large the README is shortened first, then examples are dropped.
5. The model answers in the same shape as those entries: statements `I(points, opts)` / `W(points, '#colour', opts)` using `P.rect/ellipse/rotate/bezier` and number literals. That text is untrusted. `parseDrawing` in the script is a strict parser that accepts only that grammar (palette colours, option keys `closed double w cls order opacity`, bounded ranges, 8-70 statements, no identifiers, loops, functions, templates or property access beyond `P.<helper>`). The code that is stored is re-printed from the parse, never the raw model text, and nothing is eval'd. Up to 2 attempts; a repo that still fails is skipped and retried next run. The neutral fallback illustration keeps showing meanwhile.
6. Valid output is written to `scripts/generated-art.json` (name -> validated source string), `public/generated-art.js` (a real `(I, W) => { ... }` entry per repo name), `scripts/known-repos.json`, and a PR is opened. Nothing is merged or deployed automatically. At most `MAX_NEW` (default 5) repos per run.

## Secrets / settings
- `CLOUDFLARE_API_TOKEN` (token with Workers AI permission) and `CLOUDFLARE_ACCOUNT_ID`, as repository secrets.
- Settings > Actions > General > "Allow GitHub Actions to create and approve pull requests".

## Run locally
```
node scripts/sync-art.mjs --verify      # offline: re-validate generated-art.json, check generated-art.js matches it, construct every drawing in a DOM stub, build the prompt and report its size
node scripts/sync-art.mjs --dry-run     # list repos that need art (calls GitHub only; no model call, no writes)
```

## Add art by hand
Add an entry keyed by the exact repo name to `public/active-art.js` (or `archived-art.js`); hand-made art wins over generated. Or add the repo name to `scripts/known-repos.json` to say "no art wanted". To replace a generated drawing, delete its key from `scripts/generated-art.json` and its entry from `public/generated-art.js` (or re-run the sync), put it in `public/active-art.js`, and run `--verify`.
