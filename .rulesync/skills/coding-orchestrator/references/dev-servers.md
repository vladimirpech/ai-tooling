# Dev server cleanup

Follow these rules yourself and include them in any worker handoff that may start a server.

- Reuse a suitable existing server and leave it running. For each server you launch, directly or through a test runner, record its endpoint and a stop handle specific to that launch (terminal session, PID and start time, process group, or container ID). Workers send both to the parent at startup.
- Keep interactive previews in a controllable session. Wrap automated checks in a `finally` block or shell trap. Stop your server after its last check, including on failure or cancellation. Verify its children and reloaders exited and its listener is gone. If a child survives, confirm it belongs to that launch before stopping it. Confirm shutdown before returning, or report the surviving process and endpoint.

The parent starts shared servers and owns the launch if a worker cannot relay a usable handle. If a worker exits or is interrupted without confirming shutdown, the parent checks the handle and finishes cleanup.
