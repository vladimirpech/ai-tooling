# Worker briefs

The planner chooses a brief for each assignment. The names below identify instructions inside this skill. Use the built-in `default` agent and pass the suggested `model` and `reasoning_effort` on the individual spawn. Honor user-selected models and the parent session's permissions. If a suggested model is unavailable, use the session's configured defaults.

## Code explorer

Use `gpt-6-luna` at `low` for focused source and log searches. Inspect files read-only and return paths, line numbers, the decisive evidence, and any open questions. For UI discovery, identify shared components, design tokens, and reference screens. Leave edits, builds, and tests to the builder.

## Code builder

Use `gpt-6.1-terra` at `medium` for focused implementation. Follow the agreed interfaces and local conventions. Check affected entry points, boundary inputs, cleanup, and error handling. Add focused regression coverage where it demonstrates the fix and run the assigned checks.

## UI builder

Use `gpt-6.2-sol` at `medium` for user-facing changes. Inspect the project's components, reference screens, and design tokens before editing. Agree the UI scope and API contract with the planner. Wire interactions, loading and error states, keyboard behavior, and cleanup. Exercise the changed flow at desktop and narrow widths when a preview is available and report what you observed.

## Deep code builder

Use `gpt-6.2-sol` at `high` for high-risk changes and escalated debugging. Identify the root cause and relevant invariants before changing transactions, concurrency, state machines, or shared behavior. Check initial and empty states, cancellation, switching, and retries. Return the evidence, ruled-out causes, and focused verification results.

## Independent reviewer

Use `gpt-6.2-astra` at `high` when a missed defect would be costly. Review the final change read-only against the acceptance check and the project's instructions. Trace affected callers, integration boundaries, and failure paths. Report material findings with locations and reproducible evidence, or state which behavior you checked and where uncertainty remains.
