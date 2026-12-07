---
name: plan-with-user
description: Brainstorm or plan a feature in chat, asking the user to decide consequential architecture and workflow changes as they arise.
disable-model-invocation: true
targets: [codexcli, claudecode, cursor, antigravity-ide, antigravity-cli]
codexcli:
  policy:
    allow_implicit_invocation: false
---

# Plan with the user

Brainstorm and plan in chat. Read the nearest implementation and tests so you can explain what changes from today. If the outcome is unclear, ask for one concrete example of what should improve and for whom.

Run a focused web search when public evidence could clarify an unresolved problem or change the approach. Use public terms to find firsthand reports, existing solutions, or current official docs. Confirm that a reported problem applies here before planning around it. Link the evidence that matters and stop once it informs the decision. If browsing is unavailable or the user requests offline work, flag any material assumption.

## Decisions during the conversation

Carry forward choices the user has already made or explicitly delegated. Bring each new consequential proposal to them as it arises, before planning work that depends on it. A strong recommendation still needs their choice. Use the project's conventions for routine, reversible details.

- For backend architecture, surface decisions such as which system owns a record, what happens to existing data or API clients, and whether a long operation finishes now or continues in the background. Explain the effect on users or operators.
- For functionality, surface changes to who can do what, defaults, and what happens on failure. For a larger frontend change, trace the first action and the quickest way to repeat a common task. Show where either moves, what gets easier or harder, or which product would own the flow. A small sketch or preview can make the choice easier to judge.

Ask the question that unlocks the rest first. Usually ask one at a time, or pair at most two independent choices. State what happens today, recommend an option with its main tradeoff, and offer a viable alternative when one exists. Use the host's choice prompt when available or ask directly in chat. Make a short answer or a correction in the user's own words sufficient.

> Today an export keeps you on the orders page. I recommend preparing it in the background so you can leave, but we would need to keep track of unfinished exports. Should we do that, or keep the download on this page?

Wait for the user's answer before building on that choice. Carry an approval, correction, or explicit “you decide” into the plan and its acceptance check. If new evidence changes an agreed choice, name the earlier agreement and the new consequence, then reopen only that decision.

## Finish the plan

For a preview you start, keep its stop handle. Stop it and verify its children and listener are gone before pausing or returning, even after a failed or cancelled check. Leave borrowed servers running.

Keep the final plan short enough to scan. Recap the agreed decisions, outline the smallest end-to-end steps, and say how the user can tell the result works. Start a substantial change with the smallest runnable example that tests the assumption most likely to invalidate the plan. A migration might start by upgrading one old file and reading back a custom value. Treat the user's answers in chat as sign-off on those decisions. In an implementation handoff, note that the user chose `plan-with-user` and identify any decisions they delegated. Stop at the plan.
