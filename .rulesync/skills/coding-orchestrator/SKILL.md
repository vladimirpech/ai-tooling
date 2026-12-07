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

Use this workflow when the user explicitly invokes it for a software task. The parent owns the plan, integration, and final verification. Answer questions and reviews read-only unless the user asks for changes. Handle a small fix inline and replay the original failure and a neighboring case.

Start from the accepted plan, the choices the user made or delegated, and the affected entry points. By default, use project evidence and conventions to settle design details. Ask when a consequential choice remains unresolved.

If the user chose `plan-with-user` for this task or explicitly asked to make design decisions together, surface each new material backend, functionality, or UI choice before dependent work. Give a recommendation and its main tradeoff, then wait for approval, correction, or delegation. In either workflow, if evidence overturns an agreement, bring back the affected decision and explain what changed.

Define an observable acceptance check. For substantial work, build and exercise the smallest end-to-end slice that tests the riskiest assumption first. When a working reference defines the behavior, try a representative input there before editing.

When a redesign changes the primary workflow, show the user an early preview of the first action and a common repeated action before building dependent features. Continue with the agreed plan unless the preview exposes an unresolved product choice.

Use the relevant [worker brief](references/workers.md) for substantial work, including work you do inline. Keep one continuing builder on a tightly coupled change. Use a read-only explorer for a bounded question whose answer could change the implementation. Give it a specific input and ask for evidence you can act on. Split writes only across disjoint files with a settled interface and a check the parent can run after integration.

Give each worker its brief, ownership, shared interfaces, agreed decisions, evidence, and success check. Include the user's permissions, project instructions, and reasons to return to the planner. Workers share the checkout and must preserve other contributors' edits.

Use the host's available subagent tool. In Codex, follow the [Codex delegation settings](references/codex.md). In Claude Code, use the Agent tool. In Cursor or Antigravity, use the session's native subagents when available. Give each worker enough context to start independently, honor user-selected models and capacity, and keep further delegation with the parent. When a host cannot delegate, carry out the plan inline.

When the same check fails twice, an interface contradicts the plan, or a decision exceeds the assignment, return the input, expected and observed behavior, last check, and unresolved question. When the user changes direction, steer or pause affected workers promptly. Reuse the same builder for follow-ups when supported.

If you or a worker may start a dev, preview or test server, follow the [server cleanup instructions](references/dev-servers.md) and pass them to that worker. Verify every task-owned server has stopped before finishing.

Serialize resource-intensive builds and tests. Request independent review when the cost of a missed defect warrants it. Give the reviewer the user's acceptance case and ask for a plausible counterexample they can reproduce. Reserve repeated visual critiques and alternate designs for prototype work where the user wants them. After the last edit, the parent reruns the affected acceptance checks on the integrated result and reports what happened and any remaining uncertainty.
