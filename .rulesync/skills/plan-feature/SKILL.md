---
name: plan-feature
description: Plan a software feature in chat, clarifying consequential choices and defining an acceptance check.
disable-model-invocation: true
targets: [codexcli, claudecode, cursor, antigravity-ide, antigravity-cli]
codexcli:
  policy:
    allow_implicit_invocation: false
---

# Plan a feature

Plan the feature in chat. Read the nearest implementation and tests. If the outcome is unclear, even when the user names a solution, ask for one concrete example of what should improve and for whom.

For a redesign, trace the first action and the quickest way to repeat a common task. If either path changes, or a feature could belong in two products, surface the tradeoff. Ask when the choice is open and carry the chosen workflow into the acceptance check.

Run a focused web search when public evidence could clarify an unresolved problem or change the approach. Use public terms to find firsthand reports, existing solutions, or current official docs. Confirm that a reported problem applies here before planning around it. Link the evidence that matters and stop once it informs the decision. If browsing is unavailable or the user requests offline work, flag any material assumption.

For a preview you start, keep its stop handle. Stop it and verify its children and listener are gone before pausing or returning, even after a failed or cancelled check. Leave borrowed servers running.

Ask only about unresolved choices that change behavior, compatibility, or scope, or would be costly to reverse. Show what each option changes and recommend one when justified. Ask the question that unlocks the rest first. Group at most two independent questions per turn and wait for the answers.

Resolve routine details from project conventions. Once the material choices are settled, outline the smallest end-to-end steps and one observable acceptance check. Stop at the plan.
