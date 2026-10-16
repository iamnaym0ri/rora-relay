# Owner attention for MAIN-B4: audible alarm on the owner's Windows laptop

Owner decision D3 (`decisions.md`): alerts ring on the laptop. ntfy is not used: no server, account or topic was created, and the public `rora-watchdog` topic is never used.

## What alerts and what does not

| Event (board) | Alarm on the laptop? |
|---|---|
| **Actionable blocker**: no handoff, failed after side effects, agent reported blocked, worktree or brief mismatch, turn or cycle budget exhausted, session busy, reconcile failed, a turn **stalled** at twice its budget | **yes** |
| **Owner decision waiting**: an owner gate became pending, e.g. **Backend live** for a new combined R | **yes** |
| **Final delivery**: the batch completed (server `batch-verified`) | **yes** |
| Approval request (none occur under full access) | yes |
| A turn past its 180-minute budget but still running | no: a notice on the dashboard only |
| Routine progress (task started, handoffs, reviews) | no: the board only |

## How it works

1. **Board** (relay main after the rollout).
   - Every owner-attention event is recorded once per key in the `notifications` table. Duplicates are suppressed at the source: the same unresolved blocker, the same gate and commit, or the same completion is never recorded twice.
   - `GET /v1/owner/attention?after=<seq>` serves the events, read-only, to any enrolled identity. Each event carries its kind, a short reference, the full reason and whether it is **still open**:
     - a blocker: not yet resolved;
     - a gate: still pending;
     - a delivery: open until you acknowledge it.
   - Reading the feed changes nothing on the board and does not count as runner contact.
2. **Laptop notifier** (`deploy/windows/notifier/rora-relay-notifier.ps1`).
   - A scheduled task starts it at logon. It runs hidden, with a tray icon, and keeps working with the dashboard and every terminal closed, while Windows is logged in and awake.
   - It polls the feed every 15 s using **the laptop's existing relay credential** (the relay config's `token_file`), read per request and never shown or logged. It uses no Codex model turns.
   - **On an alarm event** it shows an always-on-top window with:
     - the kind (ACTION NEEDED / DECISION NEEDED / DELIVERED) and the full reason;
     - "Open the dashboard: http://100.101.215.2:7311/";
     - buttons: **Silence / Acknowledge**, **Snooze 15 min**, **Snooze 1 hour**, **Open dashboard**.
   - **Sound:** it plays `C:\Windows\Media\Alarm01.wav` at the current volume and never changes the system volume. If the laptop is muted, the window still appears.
   - **Bounded repetition:** each alert rings for 2 minutes, then again after 10 minutes, at most 3 times. After that the window stays up, silent. Snooze silences for the period, then rings again within the same bound.
   - **Stops by itself** when the item is handled elsewhere (blocker resolved, gate confirmed).
   - **Duplicate suppression on the laptop:** acknowledged keys are remembered for 14 days in `%LOCALAPPDATA%\rora-relay-notifier\state.json`, together with the feed cursor.
   - **Acknowledge silences the alarm only.** The notifier never writes to the board: it never resolves a blocker, confirms Backend live, approves anything or retries a task.
3. **Log:** `%LOCALAPPDATA%\rora-relay-notifier\notifier.log` records alerts, rings, acknowledgements and outages. It contains no secrets.

## Verification

- **On the server:** the board side is covered by `test/owner-attention.test.js`.
  - Alarm vs notice kinds, still-open state, long-poll, deduplication.
  - The feed is authenticated and has no side effects.
  - The notifier's `-Check` mode was run against a throwaway local board: feed read OK; a wrong credential is refused with 401; the token never appears in the log.
- **On the laptop:** the setup session installs the task and runs `-Test`. That rings one clearly labelled **TEST** alarm, and you click **I heard it**; the log and `test-result.txt` record your acknowledgement.
  - The "Acknowledge" click is recorded locally.
  - Hearing the sound is something only you can confirm.

## Limits
- Alerts arrive only while the laptop is logged in, awake and on the tailnet. Events raised while it sleeps are fetched when it wakes; open ones still ring then.
- If the board itself is unreachable, the tray tooltip says so and the log records it, but it does not alarm.
- The optional webhook path (`RELAY_OWNER_WEBHOOK`) remains in the code and is **not configured**.
