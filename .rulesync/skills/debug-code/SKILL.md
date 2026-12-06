---
name: debug-code
description: Diagnose a concrete software failure or regression by tracing the evidence and testing a focused hypothesis.
targets: [codexcli]
codexcli:
  policy:
    allow_implicit_invocation: false
---

# Debug code

Establish expected and actual behavior, a reproduction when available, and the evidence already observed. Trace the failure to its boundary and test one falsifiable hypothesis at a time. Record results and ruled-out causes so an escalation can continue from the evidence.

Keep an investigation read-only unless repair is authorized. For an authorized fix, capture a focused failing check and passing check when practical, then review the change and verify the affected behavior and relevant boundaries. Report residual uncertainty and checks that could not be run.
