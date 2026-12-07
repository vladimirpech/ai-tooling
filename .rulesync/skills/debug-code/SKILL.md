---
name: debug-code
description: Diagnose a concrete software failure or regression by tracing the evidence and testing a focused hypothesis.
disable-model-invocation: true
targets: [codexcli, claudecode, cursor, antigravity-ide, antigravity-cli]
codexcli:
  policy:
    allow_implicit_invocation: false
---

# Debug code

Establish expected and actual behavior from the evidence already observed. Choose the cheapest repeatable check that distinguishes the failure from a known-good case. If reproduction is blocked, ask for the smallest missing observation that would distinguish the leading explanations. Trace the failure to its boundary and test one falsifiable hypothesis at a time. Record results and ruled-out causes so an escalation can continue from the evidence.

Keep an investigation read-only unless repair is authorized. For an authorized fix, capture the original failing case and a nearby working case when practical. After the last edit, replay both through the normal entry point and verify the affected boundaries. For a handoff, include the input, expected and observed behavior, last check, and open question. Report residual uncertainty and checks that could not be run.

Keep a stop handle for any server you start to reproduce a failure. On success, error or cancellation, stop its process tree and verify its listener is gone. Leave borrowed servers running.
