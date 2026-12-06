# AI tooling

This project uses [Rulesync](https://rulesync.dyoshikawa.com/) to generate personal Codex instructions, agent profiles, and skills. It requires Node.js 22.22.0 or later.

```sh
npm ci
npm run codex:install
```

| Command | Effect |
| --- | --- |
| `npm run generate` | Generate the Codex files in `.generated/` for inspection. |
| `npm run codex:install` | Generate and install into `~/.codex`, or the directory specified by `CODEX_HOME`. Run again after editing the sources. |
| `npm run codex:uninstall` | Remove the managed rules, agent settings, profiles, and skills. Preserve personal configuration and unrelated files. |
| `npm test` | Run the installer tests in disposable profiles. |

Edit the shared definitions in `.rulesync/rules/`, `.rulesync/subagents/`, and `.rulesync/skills/`. The Codex target is configured in `rulesync.jsonc`. `.rulesync/codex/agent-defaults.toml` supplies the managed `[agents]` defaults in `config.toml`. Profiles and skills install under `agents/` and `skills/` in the Codex home.

Keep personal global instructions in your own `AGENTS.md`. The first install appends a section delimited by `<!-- BEGIN AI TOOLING -->` and `<!-- END AI TOOLING -->`. You can edit personal rules above or below it. An update replaces the managed section, and uninstall removes it. Both preserve the surrounding text. Edits inside the managed section or to installed agent and skill files produce a conflict before installation changes are applied.

In a new Codex chat, invoke `$coding-orchestrator` explicitly for coordinated implementation. `$debug-code` can be invoked directly or selected when a request describes a concrete failure. Use the built-in `/plan` for planning.
