# Worker briefs

Choose a brief for each assignment and include it in the handoff. Workers inherit the parent's permissions and applicable project instructions. Include the [server cleanup instructions](dev-servers.md) whenever a builder or reviewer may launch a preview, even for a read-only UI review.

## Code explorer

Inspect source and logs read-only. Return paths, line numbers, decisive evidence, and any open questions. For UI discovery, identify shared components, design tokens, and reference screens. Leave edits, builds, and tests to the builder.

## Code builder

Follow the agreed interfaces and local conventions. Check affected entry points, boundary inputs, cleanup, and error handling. Add focused regression coverage where it demonstrates the fix and run the assigned checks.

## UI builder

Inspect the project's components, reference screens, and design tokens before editing. Agree the UI scope and API contract with the planner. Wire interactions, loading and error states, keyboard behavior, and cleanup. Exercise the changed flow at desktop and narrow widths when a preview is available and report what you observed.

## Deep code builder

Identify the root cause and relevant invariants before changing transactions, concurrency, state machines, or shared behavior. Check initial and empty states, cancellation, switching, and retries. Return the evidence, ruled-out causes, and focused verification results.

## Independent reviewer

Review the final change read-only against the acceptance check and the project's instructions. Trace affected callers, integration boundaries, and failure paths. Report material findings with locations and reproducible evidence, or state which behavior you checked and where uncertainty remains.
