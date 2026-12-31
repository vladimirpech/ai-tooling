# Claude Code delegation

For a fresh assignment, call the Agent tool with the full brief in `prompt`. Set `subagent_type`, `model` and `effort` from the table on that call only. Honor the user's choices first. Omit an override that the session does not offer or that is unavailable. Avoid the `fork` type, which copies this conversation and ignores both overrides. Leave `isolation` unset so workers share the checkout.

| Worker | `subagent_type` | Suggested `model` | `effort` |
| --- | --- | --- | --- |
| Code explorer | `Explore` | `haiku` | session default |
| Code builder | `general-purpose` | `sonnet` | `medium` |
| UI builder | `general-purpose` | `sonnet` | `high` |
| Deep code builder | `general-purpose` | `sonnet` | `high` |
| Independent reviewer | `general-purpose` | `opus` | `high` |

`Explore` starts without the project's CLAUDE.md, so include any instructions that affect the question. Start a new explorer for a new question. Send follow-ups for a builder or reviewer with SendMessage to its agent ID. Tell the reviewer to leave files unchanged, since `general-purpose` can edit.
