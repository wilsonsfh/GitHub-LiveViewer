<p align="center"><img src="docs/logo.svg" width="180" alt="GitHub LiveViewer logo: hand-drawn ink and watercolour blocks"></p>

<h1 align="center">GitHub LiveViewer</h1>

<p align="center">A hand-drawn board of your public GitHub repositories, running on your own free Cloudflare Worker.</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
  <img alt="Runs on Cloudflare Workers" src="https://img.shields.io/badge/runs%20on-Cloudflare%20Workers-f38020?style=flat-square">
</p>

## What it does

- Shows your public repositories as cards in **Active**, **Archived** and **Starred** columns, plus a **Mine** column for cards you bookmark.
- Draws a small ink-and-watercolour picture for every repository as SVG code in the browser, chosen by exact repository name. Unknown names get a neutral picture. No image files, no API keys.
- Lets you search, sort, reorder, resize, collapse and hide columns, and zoom into one column.
- Needs **only your GitHub username**. No token is required.

## Quick start

You need [Node.js](https://nodejs.org) 18+ and a free [Cloudflare account](https://dash.cloudflare.com/sign-up).

**1. Get the code**

```sh
git clone https://github.com/<you>/GitHub-LiveViewer.git
cd GitHub-LiveViewer
npm install
```

**2. Run setup**

```sh
npm run setup
```

It asks for your GitHub username, writes it to `wrangler.jsonc`, and deploys. The first time, Wrangler opens a browser tab so you can log in to Cloudflare.

**3. Open the URL** that `wrangler deploy` prints, for example `https://github.<your-subdomain>.workers.dev`. The Worker is named `github` in `wrangler.jsonc`; change `name` there before deploying if you want a different address.

If your repositories appear, you are done. Run `npm run setup -- --dry-run` first if you want to see every step without changing anything.

## Optional: a token for a higher rate limit

Without a token GitHub allows 60 requests an hour per IP address. The Worker caches results for 10 minutes, so light personal use stays well under that. A token raises the limit to 5,000 an hour and needs **no permissions at all**:

1. Open <https://github.com/settings/personal-access-tokens/new>.
2. Repository access: **Public repositories (read-only)**. Permissions: **none**. Set an expiry.
3. Answer `y` when `npm run setup` asks, or run `npx wrangler secret put GITHUB_PUBLIC_TOKEN` and paste the token.

GitHub has no API or `gh` command for creating fine-grained tokens, so step 1 is manual. The token is stored as a Cloudflare secret, never in a file.

## How it works

```
Browser  -->  Worker  -->  GitHub REST API (public data only)
                 |
                 +-- caches /api/repos and /api/starred for 10 minutes
                     and serves the last good copy if GitHub fails
```

`GITHUB_USER` is a plain Worker variable in `wrangler.jsonc`. The Worker serves it at `/api/config`, and the page reads the username from there. If it is missing the Worker returns an error instead of falling back to anyone else's account.

## Configuration

| Name | Kind | Required | Purpose |
|---|---|---|---|
| `GITHUB_USER` | variable in `wrangler.jsonc` | yes | Whose public repositories to show |
| `SKILLS_ENABLED` | variable in `wrangler.jsonc` | no | `"true"` serves the skills library at `/skills`. Empty means no skills extension |
| `HIDE_NAV_LINKS` | variable in `wrangler.jsonc` | no | `"true"` hides the Skills / MCPs and Private buttons in the header (the `/skills` and `/private` search shortcuts still work). Empty (the default) shows them |
| `PIN_HINT` | variable in `wrangler.jsonc` | no | Text shown after "Incorrect PIN." on a wrong PIN. Empty (the default) shows no hint |
| `BOOKMARKS` | KV namespace in `wrangler.jsonc` | no | Syncs your bookmarks across devices (see Quality-of-life). `npm run setup` creates it and writes its id into `kv_namespaces`; without it the bookmark API answers 503 and bookmarks stay in each browser |
| `GITHUB_PUBLIC_TOKEN` | Worker secret | no | No-permission token for a higher rate limit |
| `GH_REPOS_TOKEN` | Worker secret | private tab only | Token that can read your private repositories |
| `SESSION_SECRET` | Worker secret | no, recommended | Long random string that signs the login cookie. Without it the cookie is keyed from `GH_REPOS_TOKEN` or `PRIVATE_PIN`. Logout cannot revoke a copied cookie before its 24-hour expiry |
| `PRIVATE_PIN` | Worker secret | private tab or skills library | PIN for `/private` and `/skills` (one login opens both) |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | GitHub Actions secrets | AI illustrations only | Lets the workflow call Workers AI |

## Additional

Everything above works on its own. These extras are optional and each stays off until you run its setup command. Each command prints what it will do, accepts `--dry-run`, and has manual steps if you prefer clicking.

### Additional 1: Private board

A PIN-protected `/private` page that also lists your private repositories. The page itself is always served, but until you set up the PIN and token its data endpoint answers "not configured" (HTTP 503), so it shows no repositories.

It uses the same Active and Archived rows as the main board; each card is labelled Public or Private.

```sh
npm run setup:private
```

It prints a link and the exact token choices, then asks Wrangler to store two secrets:

- `GH_REPOS_TOKEN`: a fine-grained token for your private repos. Create it at <https://github.com/settings/personal-access-tokens/new> with **Repository access: All repositories**, **Permissions: Metadata (read-only), nothing else**, and an expiry.
- `PRIVATE_PIN`: a PIN of at least 6 characters that you choose. The Worker allows 5 attempts a minute per client IP, and a correct PIN opens a 24-hour session cookie.

Manual version: create the token at the link above, then run `npx wrangler secret put GH_REPOS_TOKEN` and `npx wrangler secret put PRIVATE_PIN`. Open `https://<your-worker>/private`.

**Optional wrong-PIN hint (forks).** A wrong PIN shows only "Incorrect PIN." unless you set the `PIN_HINT` variable. It ships empty. To add a hint, edit `vars` in your `wrangler.jsonc`, for example `"PIN_HINT": "your hint"`, then run `npm run deploy`. Anyone can see the hint, so write something only you would recognise and never the PIN itself.

This token can read private repository metadata, so treat it like a password. It lives only in Cloudflare, never in the browser or this repo. If it leaks, revoke it on GitHub and run the command again.

### Additional 2: Skills library (PIN-protected)

A page at `/skills` on the same Worker: a PIN-protected library of your own agent skills, with the same board layout. It is its own page like `/private`, on the same origin, so there is no second Worker, secret or deploy. The GitHub board shows a Skills tab when `SKILLS_ENABLED` is `"true"`; leave it empty and `/skills` returns 404. The library is your own `library/` folder (see below); nothing from other people's projects ships with this repo. A card links to the skill's public source repo when its `meta.json` has a `source` URL.

```sh
npm run setup:skills
```

It keeps your existing `PRIVATE_PIN` if the Worker already has one, otherwise asks for one (hidden, never printed, piped to Wrangler), sets `SKILLS_ENABLED` to `"true"` and deploys once. Add `--dry-run` to see every step first. Then add your own skills (see "Skills / MCPs library" below) and deploy again with `npm run deploy`.

Manual version: `npx wrangler secret put PRIVATE_PIN` (6+ characters), set `SKILLS_ENABLED` to `"true"` in `wrangler.jsonc`, add skills to `library/` and run `npm run deploy`. The skill data files are served only to a browser holding the login cookie, the same one `/private` uses, so one PIN entry opens both pages. See `docs/skills-access.md`.

#### Skills / MCPs library

The page is built from the `library/` folder, which is never served directly:

```
library/
  tools.json  categories.json  usage.json (optional)
  skills/<tool>/<name>/SKILL.md + meta.json
  mcps/<tool>/<name>.json
```

```sh
npm run add:skill -- --tool claude --from ~/.claude/skills/my-skill [--category id]
npm run add:mcp -- --tool claude --name exa --transport http --description "Web search"
npm run library:usage    # optional: counts from your local transcripts, never message text
npm run library:build    # writes public/skills/data/library.json; deploy and dev run it first
```

MCP entries hold metadata only; env values, URLs, args and paths are never stored. A scheduled workflow (`check-library.yml`, 1st and 15th) compares each skill with its `source` repo and opens a pull request recording drift; it never edits `library/`. The data format is in `docs/library-contract.md`.

### Additional 3: AI artwork

Replaces the generated sketches with pictures drawn by Cloudflare Workers AI, for your repositories **and your starred ones**. A GitHub Actions workflow checks hourly, draws up to 5 new repos per run, and opens a pull request for you to review. It never merges or deploys by itself. After you merge, run `npm run deploy`.

```sh
npm run setup:ai
```

You need the [GitHub CLI](https://cli.github.com) (`brew install gh`, then `gh auth login`) and this repo pushed to your own GitHub account. The command asks for your Cloudflare account ID, stores two Actions secrets, turns on "Allow GitHub Actions to create pull requests", and can start the first run.

Without `gh`, do it by hand:

1. Create a Cloudflare API token at <https://dash.cloudflare.com/profile/api-tokens> with the **Workers AI** permission. Your account ID is on the Workers & Pages overview page.
2. In your GitHub repo: Settings, Secrets and variables, Actions, add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
3. Settings, Actions, General, Workflow permissions: tick **Allow GitHub Actions to create and approve pull requests**.
4. Actions tab, **Sync repo artwork**, **Run workflow**.

The model learns the style from example drawings. If you have your own in `public/active-art.js` or `public/archived-art.js`, it uses those. A fresh fork has none, so it uses the four generic scenes in `scripts/ref/examples.js` (a web app, a notes tool, a fitness app, a browser extension). Add your own art later and it switches to yours.

The model's output is treated as untrusted data: a strict parser accepts only a tiny drawing grammar and the code is re-printed from the parsed result, never run as-is. Until you set this up, the workflow opens no pull request.

### Additional 4: Quality-of-life

- **Search:** `Ctrl/Cmd + F` focuses the search box. It forgives small typos and ranks name matches above descriptions.
- **Board controls:** reorder, resize, collapse, hide and sort columns, or zoom into one column.
- **Saved per browser:** your layout is stored in that browser's `localStorage`. It is never sent to the Worker, so visitors don't see or change your layout. Clearing the site's data resets it.
- **Bookmarks across devices:** bookmarks stay in `localStorage` as an offline cache and are also kept in the `BOOKMARKS` KV namespace. Anyone can read the public repository bookmarks; private repositories and skills are returned only to a browser holding the PIN session, and only that browser can write, so a device syncs after you have unlocked it once (`/private` or `/skills`). Bookmarks from the server and the browser are merged on load, and each change writes the whole list (the last writer wins, and a removal on one device can come back from another device's cache). If the server errors, the browser keeps using its local list. Without a PIN configured, nothing syncs.
- **Bookmarks across boards:** skill bookmarks are shown only on the skills page. The boards' Mine view lists bookmarked repositories only, and its Starred row lists only starred repositories that are also bookmarked.
- **Default layout:** Active, then Bookmarks, then Archived, then Starred, with Archived narrowest.
- **Resilient data:** the Worker serves a stale copy if GitHub is down, and if the Worker feed fails the page makes the GitHub request itself from the browser (unauthenticated, so the visitor's own IP limit applies).
- **Dry runs:** every setup command supports `--dry-run`.

## Develop locally

```sh
npm run dev   # http://localhost:8787
```

## License

[MIT](LICENSE). The pictures are generated by code in `public/sketch.js`, `public/illustrations.js` and the art modules (`public/active-art.js`, `public/archived-art.js`, `public/generated-art.js`); there are no third-party images bundled. The handwritten headings use the [Caveat](https://fonts.google.com/specimen/Caveat) font (SIL Open Font License), loaded from Google Fonts.
