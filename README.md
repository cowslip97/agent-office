# agent-office

A Claude Code mod for the desktop app's Code tab:

- **Context meter above the prompt** — three little Claude mascots hold signs for context-window %, 5-hour and 7-day rate limits. Happy below 60%, dizzy at 60–75%, crying above 75%. They walk along a bar that fills with context use. A purple "TOK" Claude on the right shows the tokens the session is using, and sits at a desk writing while Claude works.
- **Agent office pane** — a little house with an office (6 desks) and a bedroom (6 beds). Idle sub-agents sleep; a running sub-agent moves to its desk. Below the house: total tokens and time, plus a card per sub-agent (task, type, model, last tool, tool count, tokens, time). Reopen it with `/agent-office`.
- **Sub-agent router** — fills in `model` and `effort` for sub-agent calls that leave them out (lookups → haiku/low, deep work such as review/design/debug → opus/high, everything else → sonnet/medium), and refuses a 7th sub-agent while 6 are running.

The terminal draws a one-line text fallback.

## Install

At the prompt of a terminal session:

```
/plugin install agent-office --marketplace cowslip97/agent-office
```

From a shell:

```
claude plugin install agent-office --marketplace cowslip97/agent-office
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `cowslip97/agent-office`, then Add plugin.
