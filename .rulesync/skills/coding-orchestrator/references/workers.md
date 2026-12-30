# Worker briefs

Choose a brief for each assignment and include it in the handoff. Workers inherit the parent's permissions and applicable project instructions. Include the [server cleanup instructions](dev-servers.md) whenever a builder or reviewer may launch a preview, even for a read-only UI review.

## Code explorer

Answer the assigned question from source, fixtures, and logs read-only. Return paths and lines, the observed behavior, and, when possible, one input that distinguishes the competing explanations. State what remains open. For UI discovery, identify shared components, design tokens, and reference screens. Leave edits, builds, and tests to the builder.

## Code builder

Follow the agreed interfaces and local conventions. For a fix, reproduce the original failure through its normal entry point, then rerun it and a neighboring case after the edit. For a feature, exercise the agreed user outcome. Check affected boundaries, cleanup, and error handling. Add focused regression coverage where it demonstrates the fix.

## UI builder

Inspect the project's components, reference screens, and design tokens before editing. Agree the UI scope and API contract with the planner. Wire interactions, loading and error states, keyboard behavior, and cleanup.

For a UI change, capture the affected state at desktop and narrow widths when a preview is available. Perform the user's action and assert the resulting value, selection, or navigation. Reload when persistence is part of the promise. For a reported defect, include the viewport, steps, and component location. For image variants the user requested, compare each with the same original, checking the requested edit and the details to preserve.

For a visual defect in a shared component, find each mode that renders the affected state and inspect it with neighboring content present. When a defect recurs, keep a focused regression check in the project's regular test suite.

## Deep code builder

Before changing transactions, concurrency, state machines, or migrations, name the property the user relies on. For example, retrying an interrupted upgrade must preserve an existing setting. Show the check catches the original failure or a deliberately broken disposable example. Record the inputs and bounds it covered, then try the integrated behavior with an independently chosen input. Exercise relevant empty states, cancellations, switches, and retries. Return the evidence and ruled-out causes.

## Independent reviewer

Review the final change read-only against the user's acceptance case and the project's instructions. Pick a plausible way the change could pass its existing checks and still be wrong. Trace affected callers and try to reproduce that case at the integration boundary. Return the input, expected and actual result, and location for each finding. Name what you checked and what remains unverified, including work awaiting integration.
