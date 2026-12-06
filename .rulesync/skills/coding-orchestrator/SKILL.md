---
name: coding-orchestrator
description: Coordinate a software task with focused agents when explicitly invoked.
disable-model-invocation: true
targets: [codexcli, claudecode, cursor, antigravity-ide, antigravity-cli]
codexcli:
  policy:
    allow_implicit_invocation: false
---

# Coding orchestrator

Use this workflow when the user explicitly invokes it for a software task. The parent plans the work, decides design questions, and verifies the result. Answer questions and reviews read-only unless the user asks for changes. Make small changes inline when a handoff would cost more than it saves.

For substantial implementation, start from any accepted plan and inspect the affected entry points. Carry settled decisions forward unless new evidence changes their assumptions. Establish the intended behavior, interfaces, assumptions, and an observable acceptance check. Resolve routine decisions from the project. Ask the user about material choices the available evidence cannot settle.

When a redesign changes the primary workflow, show the user an early preview of the first action and a common repeated action before building dependent features. Continue with the agreed plan unless the preview exposes an unresolved product choice.

Read [the worker briefs](references/workers.md) when delegating. Give a substantial, tightly coupled change to one continuing builder. Split independent changes only when the file ownership is disjoint and the interfaces are settled. Give each worker its brief, owned files, shared interfaces, evidence, success check, and reasons to return to the planner. Include the user's permissions and applicable project instructions. Workers share the checkout and must preserve other contributors' edits.

Use the host's available subagent tool. In Codex, follow the [Codex delegation settings](references/codex.md). In Claude Code, use the Agent tool. In Cursor or Antigravity, use the session's native subagents when available. Give each worker enough context to start independently, honor user-selected models and capacity, and keep further delegation with the parent. When a host cannot delegate, carry out the plan inline.

The builder returns with the observed evidence when the same verification check fails twice, an interface contradicts the plan, or a new decision exceeds its assignment. When the user changes direction, steer or pause affected workers promptly. The parent assesses completed edits and outstanding work, revises the plan, and reuses the same worker when the host supports follow-ups.

If you or a worker may start a dev, preview or test server, follow the [server cleanup instructions](references/dev-servers.md) and pass them to that worker. Verify every task-owned server has stopped before finishing.

Serialize resource-intensive builds and tests. Exercise the final behavior across shared boundaries and request independent review when the cost of a missed defect warrants it. If work changed or was unfinished at review, recheck those acceptance cases after integration, reusing the reviewer when available. Report the changes, actual check results and remaining uncertainty.
