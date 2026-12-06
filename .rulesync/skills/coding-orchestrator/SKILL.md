---
name: coding-orchestrator
description: Coordinate a software task with focused agents when explicitly invoked.
targets: [codexcli]
codexcli:
  policy:
    allow_implicit_invocation: false
---

# Coding orchestrator

Use this workflow when the user explicitly invokes it for a software task. The parent plans the work, decides design questions, and verifies the result. Answer questions and reviews read-only unless the user asks for changes. Make small changes inline when a handoff would cost more than it saves.

For substantial implementation, inspect the affected entry points first. Establish the intended behavior, interfaces, assumptions, and an observable acceptance check. Resolve routine decisions from the project. Ask the user about material choices the available evidence cannot settle.

Read [the worker briefs](references/workers.md) when delegating. Give a substantial, tightly coupled change to one continuing builder. Split independent changes only when the file ownership is disjoint and the interfaces are settled. Give each worker its brief, owned files, shared interfaces, evidence, success check, and reasons to return to the planner. Include the user's permissions and applicable project instructions. Workers share the checkout and must preserve other contributors' edits.

For a fresh assignment, spawn a built-in agent with `agent_type="default"` and `fork_turns="none"`. Pass the selected model and reasoning effort on that spawn, subject to the user's choices and the models the client offers. Paste the relevant brief into the assignment so the worker can start with an empty conversation. Work within the available capacity. If delegation is unavailable, the parent can carry out the same plan. Each worker returns its findings to the parent and leaves further delegation to the parent.

The builder returns with the observed evidence when the same verification check fails twice, an interface contradicts the plan, or a new decision exceeds its assignment. When the user changes direction, steer or pause affected workers promptly. The parent assesses completed edits and outstanding work, revises the plan, and sends the next instruction to the same worker whenever it can continue. Reuse its agent ID for follow-ups.

Collect the actual check results, changes, and remaining risks. Serialize resource-intensive builds and tests. Exercise the final behavior across shared boundaries and request an independent review when the cost of a missed defect warrants one. Report the verified outcome and any remaining uncertainty.
