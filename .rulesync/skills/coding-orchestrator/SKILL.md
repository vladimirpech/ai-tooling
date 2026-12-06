---
name: coding-orchestrator
description: Coordinate a software task with focused agents when explicitly invoked.
targets: [codexcli]
codexcli:
  policy:
    allow_implicit_invocation: false
---

# Coding orchestrator

Use this workflow for software engineering when explicitly invoked. Keep coupled or small work inline. For work that benefits from delegation, define the outcome, observable acceptance, shared interfaces, and risks before assigning slices. Ask only about decisions that cannot reasonably be resolved from context.

Give each agent its outcome, owned files, shared interfaces, evidence already gathered, and the check that demonstrates success. Use `fork_turns="none"` and an explicit `agent_type`. Choose `explorer` for read-only discovery, `code_builder` for implementation, `ui_builder` for user-facing work, and `code_builder_deep` for high-risk systems or escalated debugging. Keep investigations and reviews read-only unless changes are requested.

Parallelize writes only across disjoint files. For UI work, identify existing components and reference screens and settle the UI scope and API contract before splitting work. Serialize resource-intensive builds and test runs.

Ask workers to return their changes, the actual check results, and remaining risks. Reuse results that still cover the final code. After combining slices, exercise the behavior across their shared boundary. Use an independent review when the cost of a missed defect warrants it.

Keep the user's permissions and applicable project instructions in every worker's brief.
