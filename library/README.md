# library/

The source of truth for the Skills / MCPs page. It is never served directly; `npm run library:build` turns it into `public/skills/data/library.json`.

```
tools.json                      tabs, in order: [{ "id", "name" }]
categories.json                 branches: [{ "id", "name" }]
usage.json                      optional counts from `npm run library:usage`
skills/<tool>/<name>/SKILL.md   the skill file (also the drift baseline)
skills/<tool>/<name>/meta.json  category, origin, state, source, description, legacyPaths
mcps/<tool>/<name>.json         name, category, scope, transport, state, description, origin
```

Add items with `npm run add:skill -- --tool claude --from <skill folder>` and `npm run add:mcp -- --tool claude --name <name> --transport stdio --description "..."`. MCP entries hold metadata only: never env values, URLs, args or paths. Format details: docs/library-contract.md. Delete the example skill and MCP once you have your own.
