# AI Tooling

Four opt-in coding skills for Codex, Claude Code, Cursor and Google Antigravity. Install once for your user account and invoke a skill from any project. Each host keeps its own tools, permissions and model settings.

| Skill | When to use it |
| --- | --- |
| `plan-feature` | Get a concise plan based on the code and project conventions. The planner asks when an important choice remains open and finishes with an acceptance check. |
| `plan-with-user` | Make important backend, functionality, and UI decisions together as they arise. The planner recommends an option, explains its tradeoff, and waits for your answer before planning dependent work. |
| `coding-orchestrator` | Implement an agreed change with one builder for coupled work. Delegate a focused investigation or independent review when useful, then check the integrated behavior through its normal entry point. |
| `debug-code` | Trace a reproducible failure, compare it with a working case, and verify an authorized fix against the original scenario. |

For example, if a proposed redesign moves a frequent action off the main screen, `plan-with-user` shows how the old and proposed flows differ and asks which you prefer. Pick an option, correct it in your own words, or say “you decide.” The final plan recaps your choices and how to verify them.

Agents stop dev servers they start and verify shutdown after their checks. A server you already had running stays available. During delegated work, the parent handles cleanup if a worker is interrupted.

## Install from GitHub

**Codex**

```sh
codex plugin marketplace add vladimirpech/ai-tooling --ref main
codex plugin add ai-tooling@ai-tooling
```

In a new chat, try `$ai-tooling:plan-feature Plan CSV export for the orders list.` For an interactive session, use `$ai-tooling:plan-with-user Plan CSV export for the orders list.`

**Claude Code**

```sh
claude plugin marketplace add "vladimirpech/ai-tooling#main"
claude plugin install ai-tooling@ai-tooling
```

Current Claude Code also accepts `/plugin install ai-tooling --marketplace vladimirpech/ai-tooling` in chat. Invoke a skill with `/ai-tooling:plan-feature`.

**Cursor** — in **Customize → Plugins → Browse Marketplace → Add Marketplace**, choose the GitHub repository import, enter `https://github.com/vladimirpech/ai-tooling`, and install **AI Tooling** at **User** scope. Invoke `/plan-feature` in chat.

**Antigravity** — run `agy plugin install https://github.com/vladimirpech/ai-tooling` in a terminal. The App, CLI and standalone IDE can load this user-level plugin. Invoke `/plan-feature` in chat.

## Get updates

| Client | Update an installation from GitHub |
| --- | --- |
| Codex | The Git marketplace tracks `main` and refreshes in the background on startup. To refresh immediately, run `codex plugin marketplace upgrade ai-tooling` and open a new chat. |
| Claude Code | Enable auto-update for **ai-tooling** under `/plugin → Marketplaces`, or run `claude plugin update ai-tooling@ai-tooling`. Use `/reload-plugins` in an open chat. |
| Cursor | Refresh the imported marketplace. Team GitHub imports also offer **Enable Auto Refresh**. |
| Antigravity | GitHub installs stage a copy. Reinstall from the same URL to pick up a newer revision. |

**Migrating from the original Codex installer?** Verify the new `$ai-tooling:plan-feature` invocation, then run `npm run codex:uninstall` from your original checkout to remove the old copies. The standalone installer remains available with `npm ci` and `npm run codex:install`.

## Maintain or publish

With Node.js 22.22.2+ or 24.15+ and `npm ci`, edit the sources below. Files in an overlay replace or add to the shared files at the same path, for that host only. For example, add `.rulesync.claude/skills/debug-code/SKILL.md` to give Claude Code its own version of that skill.

| Source | Used for | Generated into |
| --- | --- | --- |
| `.rulesync/` | Shared, host-neutral skills. Cursor and Antigravity use them as they are. | `skills/` |
| `.rulesync.claude/` | Claude Code overlay, such as its subagent types and models | `plugins/claude/` |
| `.rulesync.codex/` | Codex overlay, such as its delegation settings and models | `plugins/codex/` |

For a new release, run `npm version patch --no-git-tag-version`, `npm run generate`, `npm test` and `npm run package:codex`. Publish the generated `skills/`, `plugins/` and manifests to `main` together. CI checks the version and generated files, then builds the Codex ZIP in `dist/`.

A public GitHub repository is enough for the installs above. For a searchable vendor listing, upload the skills-only ZIP to [OpenAI Platform](https://platform.openai.com/plugins), or submit the repository through the [Claude directory](https://claude.ai/directory/manage), [Cursor Marketplace](https://cursor.com/marketplace/publish) or [Antigravity partner intake](https://antigravity.google/docs/build-plugins/#publish-to-the-antigravity-marketplace).
