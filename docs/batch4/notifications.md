# Owner attention for MAIN-B4: what exists, what is prepared, what you choose

The owner wants:
- one alert for each new actionable blocker or decision;
- one alert at final delivery;
- each with a batch/task reference and a link back to the private dashboard.

Routine progress stays on the board.

## What exists today (relay `062600c`, deployed)

- **Dashboard:** `http://100.101.215.2:7311/`, tailnet-only. The *Owner attention* panel shows blockers, approval requests and pending owner gates such as **Backend live**. This works only while you have the dashboard open.
- **Push alerts:** the board can POST to `RELAY_OWNER_WEBHOOK` (an ntfy-style URL), but **no webhook is configured** on this board. When configured, it alerts:
  - for every new blocker, including turn-timeout and budget blockers;
  - for every approval request (none occur under full access).

  It sends the full blocker text. There is no link, and failed deliveries are not retried.
- **Not alerted at all:**
  - a pending owner gate (Backend live for a new combined R);
  - final delivery (batch complete).
- **Lost alerts:** if the runner can't reach the board at the moment it raises a blocker, that blocker is lost (limit L5 in `workflow.md`).

So today, with the dashboard closed, you would hear nothing. **Do not rely on dashboard-only attention for an unattended batch.**

## Prepared fix (relay branch `fix/main-b4-owner-attention`, not deployed)

- **Board, alerts:**
  - one alert per new blocker, deduplicated by blocker key (unchanged);
  - **one alert per owner gate that becomes pending** (per gate and commit), for example "MAIN-B4: Backend live needed for R `abc123…`";
  - **one alert when a batch completes**.

  Each alert is recorded in a new `notifications` table, so a board restart or repeated evaluation never sends it twice.
- **Board, alert content:**
  - **Minimal detail by default** (`RELAY_NOTIFY_DETAIL=minimal`): kind, batch, task or gate, blocker id, and the dashboard link from `RELAY_DASHBOARD_URL`. Blocker and command text is left out, so a third-party relay never carries task details.
  - `RELAY_NOTIFY_DETAIL=full` restores the full text.
  - ntfy's `Click` header opens the dashboard.
- **Runner:** blockers and final task statuses that could not be delivered are queued in the runner's state database and retried every loop until the board accepts them. Board-side dedup by key makes retries safe.
- **Owner retry:** `relay admin retry <role> <execution-id>` re-runs a blocked task with the same inputs once you have fixed the cause (limit L1). No dashboard button is included, because the dashboard UI belongs to a separate session.
- **Deploying the fix** means a fast-forward of the relay service checkout plus a restart of the board and of each runner, at an idle boundary and before launch. That is a runtime change, so it waits for your approval. The steps are in `launch.md`.

## Channel options (your choice; nothing has been created or sent)

| Option | Bootstrap | Privacy | Limitation |
|---|---|---|---|
| **A. ntfy.sh with a long random topic** (recommended for size) | You install the ntfy app on your phone and subscribe to a topic name you generate (at least 32 random characters). Then set three `Environment=` lines on the board unit (`launch.md` step O3) and restart the board | The topic name is the only secret: anyone who knows it can read alerts. With minimal detail, alerts contain only batch/task references and a tailnet-only link | Delivery goes through a public third-party service, which keeps messages about 12 h. If the topic leaks, references leak, but no task content |
| B. Self-hosted ntfy on the server (tailnet only) | Run an ntfy server container on the server and subscribe from the phone over Tailscale | Nothing leaves your tailnet | More setup. Alerts arrive only while the phone is on Tailscale |
| C. Dashboard only | none | best | No alert while the dashboard is closed. Not suitable for unattended running |

- Slack, Discord or Pushover need a JSON or form payload. The prepared fix sends ntfy-compatible plain text only, so those would need a small format option, which has not been prepared.
- Until you choose a channel, check the dashboard at the milestones: Backend live, phone terms, and final report.
