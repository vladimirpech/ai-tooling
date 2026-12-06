# Codex delegation

For a fresh assignment, use the built-in `default` agent with `fork_turns="none"`. Send the brief in the task and set the model and reasoning effort on that spawn only. Honor the user's choices first. Use the session default when a suggested model or override is unavailable. Reuse the agent ID for follow-ups.

| Worker | Suggested model | Reasoning effort |
| --- | --- | --- |
| Code explorer | `gpt-6-luna` | low |
| Code builder | `gpt-6.1-terra` | medium |
| UI builder | `gpt-6.2-sol` | medium |
| Deep code builder | `gpt-6.2-sol` | high |
| Independent reviewer | `gpt-6.2-astra` | high |
