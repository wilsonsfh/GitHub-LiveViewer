# Why the README is written this way

## Purpose

This note explains how the README of GitHub LiveViewer was structured and why, so a later editor can change it without undoing deliberate choices. It records decisions, not history beyond what is stated here.

## Method

1. Ten well-known public repositories were picked: erkamyaman/rust-anything, morluto/rea, emilkowalski/skills, mattpocock/skills, karpathy/autoresearch, multica-ai/andrej-karpathy-skills, LingDong-/shan-shui-inf, CapSoftware/Cap, electron/electron, donnemartin/system-design-primer.
2. A research agent read each README and licence through the GitHub API.
3. For each repo it reported: structure, logo placement, badges, quick-start shape, how advanced material is separated, and attribution notes.
4. The README structure was derived from those reports before any text was written.

## What each README section is modelled on

| README section | Pattern borrowed | From which repo |
|---|---|---|
| Centred logo, title, one-liner, badges | Logo and title centred, one sentence, then a few badges | Common to most of the ten; shan-shui-inf and Cap are typical examples |
| What it does | Short bullet list instead of a long pitch | Several of the ten (summary of the reports, not one repo) |
| Quick start (3 numbered steps) | Numbered "1/2/3" steps, each short | mattpocock/skills |
| Optional token, Private tab, AI illustrations | Optional or self-hosted material placed after the basic quick start, in the same README | CapSoftware/Cap |
| Keeping everything in one file | Move long material to docs only when it gets large | morluto/rea |
| License section | A real LICENSE file plus a one-line statement in the README | MIT repos (rea, emilkowalski/skills, mattpocock/skills, shan-shui-inf, electron) |
| Font and image attribution in License | Say plainly what is bundled and under which licence | Attribution notes from the research report |

Collapsed `<details>` blocks (also from mattpocock/skills) were noted but not used; the Additional section is plain headings.

## Key decisions and why

- **Licence file.** Most of the ten are MIT. rust-anything is Apache-2.0 (README says dual MIT or Apache), Cap is mixed (AGPLv3 mostly, MIT for some crates), system-design-primer is CC BY 4.0. karpathy/autoresearch and andrej-karpathy-skills state MIT in prose but have no LICENSE file, so GitHub cannot detect a licence. This repo ships a real MIT `LICENSE` file so detection works.
- **One README, basics first.** What it does, a 3-step quick start, an optional token, then an "Additional" section (Additional 1: Private board, 2: Skills library, 3: AI artwork, 4: Quality-of-life). Separate README files were rejected. Split into `docs/` only if the Additional sections outgrow a screen or two.
- **Username only for the basic setup.** It works unauthenticated. The Worker caches for 10 minutes and serves a stale copy on error, so light use stays under GitHub's 60 requests per hour per IP.
- **Token is optional and needs no permissions.** A fine-grained token with no permissions raises the limit to 5,000 per hour. GitHub has no API or CLI command to create fine-grained tokens, so the README gives the exact link and choices and says the step is manual.
- **Username is a Worker variable.** `GITHUB_USER` in `wrangler.jsonc` is served at `/api/config`, so a fork changes one setting. The app fails closed: it returns an error instead of falling back to another account.
- **Art is generated in the browser.** A seeded random generator keyed by the repo name draws each picture, so the basic setup needs no secrets. The optional sync workflow only adds pictures for new repositories.
- **AI art is opt-in.** A GitHub Actions workflow (`.github/workflows/sync-art.yml`) uses Cloudflare Workers AI, opens a pull request for review, and never merges or deploys. Model output is untrusted: `scripts/sync-art.mjs` parses it with a strict grammar and re-prints the code, never eval'ing it. Without the secrets the job exits green and changes nothing.
- **Private tab is opt-in.** The `/private` page is always served, but its data endpoint returns 503 until the PIN and token secrets exist, so no repositories are shown. `wrangler.jsonc` configures a rate limiter of 5 attempts per minute per client IP. The wrong-PIN hint is opt-in too: `PIN_HINT` ships empty.
- **Every setup command has `--dry-run` and a manual route.** The three scripts (`setup`, `setup:private`, `setup:ai`) each print their steps; the README lists the click-through equivalents.
- **No "not built yet" wording.** It was removed once the sections existed.
- **Attribution.** MIT licence, and the Caveat font (SIL Open Font License) is credited in the License section.
- **Configuration table.** One table lists every variable and secret, with which feature needs it, so readers can check what a feature requires without reading the scripts.

## Things deliberately left out

- A Cloudflare "Deploy" button: it was not verified, so it is not in the README.
- Separate README or docs files for the Additional features (see the one-README decision).
- Collapsed `<details>` sections.
- Screenshots or a hero image of the board; only the logo is shown.
- Any claim about browser or device coverage beyond what was checked (see caveats).

## Open items and caveats

- Layout and animation were checked in jsdom and only partly in a real browser, not everywhere.
- The Cloudflare Deploy button was not verified.
- The logo (`docs/logo.svg`) is a seeded sketch from the same generator and a placeholder.
- A hero screenshot would follow the pattern most of the ten use, but none is included yet.
- The README tells users to clone `github-liveviewer` from their own account; that name is a placeholder pattern, not a fixed URL.

## How to keep it accurate

When any of these change, update the README and this note in the same edit:

- [ ] A setup command or its flags (`package.json` scripts, `scripts/*.mjs`): update Quick start, Additional, and Dry runs.
- [ ] A variable or secret is added, renamed or removed: update the Configuration table and the "How it works" text.
- [ ] Rate limit, cache time or PIN attempt limit: update the numbers in the README and `wrangler.jsonc` together.
- [ ] The workflow schedule, permissions or per-run limit (`sync-art.yml`): update the AI illustrations section.
- [ ] A font or bundled asset is added: update the License section.
- [ ] An Additional section grows past a screen or two: split it into `docs/` and link it.
- [ ] A caveat above is resolved: remove it here and, if relevant, add the feature to the README.
