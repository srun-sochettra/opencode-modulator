# opencode-modulator

An **experimental**, original OpenCode 2.6.7 V2 plugin that provides one short recovery reminder after two recognised edit-matching failures. The reminder is added as a system text part to the next ordinary request only when the exact originating DeepSeek model and agent still match.

**Status: experimental v0.1.0.** The corrected classifier and intervention passed focused deterministic and isolated live checks on OpenCode 2.6.7. Coding-success improvements have not been demonstrated. The v6 mechanism was live-verified; this release adds an error classifier and a five-minute pending-reminder expiry. No coding-success improvement has been demonstrated: in six paired A/B attempts across three small tasks, all tasks passed and no edit failures occurred, so the intervention never activated.

## How it works

- Observes `session.step.started` and tool lifecycle hooks to correlate tool calls with their originating model and agent.
- Requires two edit-family errors recognised as edit matching/anchor failures. Permission, cancellation, timeout and unknown errors do not count.
- Queues a memory-only reminder, expiring after five minutes.
- Delivers it once through `ctx.session.hook('context')` only to `opencode/deepseek-v4.1-flash-free` and the original agent; a model or agent switch discards it.
- No persisted instruction entries, model calls, network calls, file writes, synthetic user prompts, tool-result mutation or automatic repairs.

## Installation (experimental)

Requires OpenCode 2.6.7. Copy `modulator.js` to your OpenCode global plugin directory (`~/.config/opencode/plugins/` on Unix-like systems; `%USERPROFILE%\\.config\\opencode\\plugins\\` on Windows). Back up any existing plugin first.

The intervention is **disabled by default**. For a controlled isolated server test only, set `OPENCODE_MODULATOR_ENABLE=1` in that process environment before starting OpenCode. The release passed focused isolated checks, but broad compatibility and coding-quality benefits remain unproven. Enable cautiously and keep a rollback copy.

## Tests

Requires Node 22+. Run:

```sh
node --check modulator.js
node --test modulator.test.mjs
```

## Limitations

- The classifier recognises two exact OpenCode 2.6.7 edit-anchor error formats. Other errors fail closed; newer OpenCode versions may change wording.
- Failure streaks are per session, not per file; different files' matching failures may combine.
- Pending reminders expire when the next primary context is processed, not through a background timer.
- Session state is bounded in memory and lost on restart. Missing or expired correlation fails closed.
- Freebuff and Kilo Code are **not** supported by this repository.
- The [Workhorses research](https://pathguided.com/reports/workhorses) inspired the approach, but its benchmark numbers do not apply here. This project is not affiliated with PathGuided, OpenCode or DeepSeek. No GPL-licensed port code is included.

## Rollback

Remove `modulator.js` from the isolated plugin directory, or restore your backed-up previous version, then restart OpenCode. No configuration or data migration is required.

## Licence

MIT, copyright © 2026 Srun Sochettra.
