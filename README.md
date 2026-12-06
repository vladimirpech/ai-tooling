# AI tooling

Install two user-level Codex skills once and invoke them from any coding repository. The project uses [Rulesync](https://rulesync.dyoshikawa.com/) and requires Node.js 22.22.0 or later.

```sh
npm ci
npm run codex:install
```

| Command | Effect |
| --- | --- |
| `npm run generate` | Generate the skill bundles in `.generated/.agents/skills/` for inspection. |
| `npm run codex:install` | Generate and install the bundles in `~/.codex/skills/`, or the `skills/` directory under `CODEX_HOME`. Run again after editing the definitions. |
| `npm run codex:uninstall` | Remove the installed files owned by AI tooling. |
| `npm test` | Exercise generation, installation, upgrades, conflict handling and removal in disposable profiles. With the Codex CLI installed, also check strict startup and ordinary chat context. |

## Using the skills

In a new Codex chat, type `$coding-orchestrator` followed by the task, for example `$coding-orchestrator Add pagination to the activity feed and verify keyboard navigation.` The planner handles small changes directly, assigns a continuing builder to coupled work, and can divide independent changes between workers. A repeated verification failure or an unexpected interface brings the evidence back to the planner for a revised handoff.

Use `$debug-code` with expected and observed behavior for a focused investigation, for example `$debug-code Find why the second page repeats the first page's items.`

Both skills require an explicit mention. Their instructions and worker briefs live inside their skill directories. The orchestrator passes a brief, model, and reasoning effort to each built-in worker it starts, within the session's available capacity. Personal model choices, general-purpose agents, and concurrency settings belong to the user. An ordinary new Codex chat receives the same instructions and tools it had before installation. Work already discussed in a chat remains part of that chat's history.

## Editing and upgrading

Edit the sources in `.rulesync/skills/`. The orchestration roles and their model choices are in [the worker briefs](.rulesync/skills/coding-orchestrator/references/workers.md). Each skill's Codex metadata must specify `policy.allow_implicit_invocation: false` for user-level installation.

The installer tracks owned files in `.ai-tooling.json` in the Codex home. Upgrading from an older managed install retires its global agent files and its marked sections in `AGENTS.md` and `config.toml`. It preserves surrounding personal content, including an existing `[agents]` table with `max_threads`. A modified managed file or section produces a conflict before deployment. An earlier, separate personal orchestrator can coexist with these skills.
