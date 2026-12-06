# AI Tooling

Three opt-in coding skills for Codex, Claude Code, Cursor and Google Antigravity. Install once for your user account and invoke a skill from any project. Each host keeps its own tools, permissions and model settings.

| Skill | When to use it |
| --- | --- |
| `plan-feature` | Clarify what should improve and for whom. Checks the project, searches the web when evidence could change the approach, and asks about consequential choices. Ends with a short plan and an acceptance check. |
| `coding-orchestrator` | Implement an agreed change. Handles small tasks directly and can delegate larger ones to a builder, explorer or reviewer when the host supports it. |
| `debug-code` | Trace a reproducible failure, compare it with a working case, and verify an authorized fix against the original scenario. |

Agents stop dev servers they start and verify shutdown after their checks. A server you already had running stays available. During delegated work, the parent handles cleanup if a worker is interrupted.

## Install from GitHub

**Codex**

```sh
codex plugin marketplace add vladimirpech/ai-tooling --ref main
codex plugin add ai-tooling@ai-tooling
```

In a new chat, try `$ai-tooling:plan-feature Plan CSV export for the orders list.` Use the same prefix for the other skills.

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

With Node.js 22.22+ and `npm ci`, edit `.rulesync/skills/`. For a new release, run `npm version patch --no-git-tag-version`, `npm run generate`, `npm test` and `npm run package:codex`. Publish the generated `skills/` and manifests to `main` together. CI checks the version and generated files, then builds the Codex ZIP in `dist/`.

A public GitHub repository is enough for the installs above. For a searchable vendor listing, upload the skills-only ZIP to [OpenAI Platform](https://platform.openai.com/plugins), or submit the repository through the [Claude directory](https://claude.ai/directory/manage), [Cursor Marketplace](https://cursor.com/marketplace/publish) or [Antigravity partner intake](https://antigravity.google/docs/build-plugins/#publish-to-the-antigravity-marketplace).
