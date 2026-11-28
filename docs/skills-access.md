# Skills access

The skills page shell (`/skills`, `/skills/app.js`, `/skills/style.css`, plus the shared `/lock.js`, `/lock.css`, `/search.js` and `/board-controls.js`) is public and holds no skill data. The data is gated by the same PIN login as `/private`. `GET /api/config` is also public: it returns `{ user, skillsUrl }` from the Worker vars, never the PIN or a token.

## How it works

- `src/worker.js` runs first for every request (`run_worker_first`) and serves static files from `ASSETS` only if they are in its allowlist. `/skills/data/*` is not in the allowlist, so the data files cannot be fetched directly.
- `POST /api/private/login` takes the PIN in the `X-Private-Pin` header, shares the PIN rate limit with `/private` (5 attempts per 60 s per client IP), and on success sets the `private_session` cookie (HttpOnly, Secure, SameSite=Strict, 24 hours, path `/api/private`). `/private` sets the same cookie when its PIN is accepted.
- `GET /api/private/skills/skills.json`, `skill-descriptions.json` and `generated-motifs.json` need that cookie, otherwise 401. The cookie is an expiry plus an HMAC-SHA256 signature, keyed from the optional `SESSION_SECRET` when set, else from `GH_REPOS_TOKEN` when it exists, else from `PRIVATE_PIN`. Logout cannot revoke a copied cookie before its 24-hour expiry.
- `POST /api/private/logout` clears the cookie. The Lock button on the skills page calls it.
- Missing `PRIVATE_PIN`: the data endpoints answer 503 (fails closed). Missing `PRIVATE_PIN` or the rate-limit binding: the login endpoint answers 503. `SKILLS_ENABLED` other than `"true"`: the page, its assets and the data endpoints return 404.

## Rotating the PIN

Run `npx wrangler secret put PRIVATE_PIN` with the new value. If `GH_REPOS_TOKEN` is set, existing sessions stay valid until they expire (24 hours) because the cookie is keyed from that token; rotate it too to end them at once.

## Limits

The rate limit applies only to PIN attempts (`/api/private/login` and `/api/private/repositories` with a PIN header). It does not limit cookie checks. If `GH_REPOS_TOKEN` is not set, the cookie is keyed from `PRIVATE_PIN`, so a captured cookie can be checked offline against guesses of a short PIN. Use a longer PIN if that matters.

## Motifs

`node scripts/sync-motifs.mjs --verify` validates `public/skills/data/generated-motifs.json`; `--dry-run` lists new skills without a motif (no network, no secrets). Hand-made entries are never regenerated. See the header of `scripts/sync-motifs.mjs`.
