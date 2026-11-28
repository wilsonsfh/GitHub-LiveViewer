# Skills / MCPs library contract

The library powers a private, PIN-gated "Skills / MCPs" page showing a tree: tool tab -> Skills | MCPs -> category branch -> item cards. Nothing is hard-coded in code: categories, tools and items are DATA.

## 1. Source of truth: `library/` folder at repo root (NOT in public/, never served directly)
```
library/
  tools.json                 [{ "id": "claude", "name": "Claude" }, ...]   (order = tab order)
  categories.json            [{ "id": "ui-design-motion", "name": "UI, design & motion" }, ...]
  usage.json                 OPTIONAL. { "generated": ISO, "span": {"from": ISO, "to": ISO},
                               "items": { "<item id>": { "count": n, "sessions": n, "firstSeen": ISO, "lastUsed": ISO } } }
                             counts only, produced by `npm run library:usage` (scans local transcripts; never stores message text)
  skills/<tool>/<name>/SKILL.md      the skill's main file = the DRIFT BASELINE (verbatim copy)
  skills/<tool>/<name>/meta.json     { "category": "<category id>", "origin": "bundled|installed|own|unknown",
                                       "state": "enabled|disabled", "source": "https://github.com/owner/repo" | null,
                                       "description": "one line", "legacyPaths": ["snapshots/claude/animate-dfc39e3f"] }
  mcps/<tool>/<name>.json            { "name", "category", "scope": "global|project|plugin|connector",
                                       "transport": "stdio|http|sse|connector|unknown", "state": "enabled|disabled|idle",
                                       "description": "one line", "origin": "bundled|installed|own|unknown" }
                                     NEVER store env values, URLs with tokens, args containing keys, or file paths.
```
Item id = `<tool>/<kind>/<name>` e.g. `claude/skills/animate`, `codex/mcps/exa` (kind is `skills` or `mcps`).
Tools are whatever `library/tools.json` lists (for example claude, codex); edit it to add your own.

## 2. Built index: `public/skills/data/library.json` (gated; produced by `node scripts/build-library.mjs`, run by `npm run library:build` and before deploy)
```
{ "generated": ISO,
  "tools": [...tools.json], "categories": [...categories.json],
  "usageSpan": {"from","to"} | null,
  "items": [ { "id", "tool", "kind": "skill"|"mcp", "name", "category", "description",
               "origin", "state", "source": url|null, "scope"?, "transport"?,
               "usage": { "count", "sessions", "firstSeen", "lastUsed" } | null,
               "alsoIn": ["codex","manus"],          // other tool ids having an item with the same name and kind (computed)
               "legacyPaths": [...] } ] }
```
Unknown category => "uncategorised" (build adds that category automatically). Items sorted tool order, kind, category, name.

## 3. Drift data: `public/skills/data/drift.json` (gated; produced by `scripts/check-library.mjs`, committed via PR by a scheduled workflow on the 1st and 15th)
```
{ "checked": ISO,
  "items": { "<item id>": {
      "status": "same" | "changed" | "nomatch" | "nosource" | "dead" | "unverified",
      "upstream": { "repo": "owner/repo", "path": "skills/animate/SKILL.md", "url": "https://github.com/..." } | null,
      "localSha": "sha256", "upstreamSha": "sha256" | null,
      "upstreamText": "full upstream SKILL.md (ONLY when status is changed; max 200 KB else truncated with a flag)" | absent,
      "truncated": true | absent,
      "checkedAt": ISO } } }
```
Meanings: same = identical after normalising CRLF and trailing whitespace; changed = differs; nomatch = repo reachable but 0 or >1 candidate SKILL.md files (never guess); nosource = no `source`; dead = repo 404/410 and owner is not the repo owner running the check; unverified = 404 for an own-owner (maybe private) repo or transient error. Links stay visible for unverified.

## 4. Worker (src/worker.js): gated endpoints (HttpOnly `private_session` cookie, 401 without) add `GET /api/private/skills/library.json` and `GET /api/private/skills/drift.json` next to the existing skills ones. `public/skills/data/*` stays out of the public asset allowlist (404 directly).

## 5. Open-source copy

`npm run export:public` resets `library/` to example tools and categories, one example skill, one example MCP and a short `library/README.md`, and resets library.json, drift.json and usage.json to empty shells.
