# MAIN-B4 owner decisions (recorded 2026-10-16 UTC)

Recorded by the server session from the owner's instructions on 2026-10-16, about 05:15–05:20Z. These decisions govern the launch. The manifest's task semantics and the 15 requirement sections are unchanged by them.

## D1. Relay fix rollout: approved

The owner approved deploying the proposed fix on `fix/main-b4-owner-attention` (reported at `b5b1f727`), after checking its exact diff and targeted verification. The owner then changed the notification plan (D3), which led to one further commit on the same branch (`78de0ac`):
- owner retry reconciles first (a running turn is reattached, an existing handoff completes the task) and never blindly replays builds or installs;
- every attention event is recorded and served read-only at `GET /v1/owner/attention`;
- alarms are kept separate from notices (a turn past its budget is a notice; twice the budget raises a "stalled" blocker);
- the Windows laptop notifier.

The rollout revision is recorded in `prep-report.md`.

## D2. Additional dry run: waived (explicit)

> "I explicitly waive the additional pre-Batch-4 dry run. Retain the existing acceptance evidence and accurately record this waiver."

**Evidence retained:**
- SMOKE-2: three real automatic turns, Android → iMac → server, with no manual relay.
- ACCEPT-D1–D5 on the real hosts (`docs/evidence/acceptance-2026-10-15.md`): duplicate delivery, busy queueing, global pause, failure ≠ completion, and restart reconciliation on both the ws and daemon transports.
- `test/main-b4-flow.test.js` for this manifest's gates (synthetic messages).

**Residual limit (accepted by the waiver):** the 27-task graph has never run end to end on the real hosts. The first real occurrence of each of these is in MAIN-B4 itself:
- review and correction loops
- assembly
- the Backend live gate
- deploy verification
- phone release

## D3. Owner notifications: audible alarm on the Windows laptop (replaces ntfy)

- An earlier instruction approved private, authenticated ntfy. The owner then replaced it: "use an audible alarm on my Windows laptop instead of ntfy. Skip ntfy setup."
- **No ntfy server, account or topic was created**, and the public `rora-watchdog` topic is not used.
- **The notifier** (`deploy/windows/notifier/`):
  - Reads the board's read-only owner-attention feed, authenticated with the laptop's existing relay credential. No new secret is created or moved.
  - Rings for actionable blockers, waiting owner decisions (Backend live) and final delivery.
  - Offers Silence/Acknowledge and Snooze, with bounded repetition (2-min rings, up to 3 per alert, 10 min apart) and duplicate suppression.
  - Acknowledging silences the alarm only.
  - It runs at logon without the dashboard or a terminal open, and never changes the system volume.
- Routine progress stays on the board.

## D4. Standing phone availability

> "I am connecting both phones and giving standing availability for MAIN-B4 builds, in-place installations and scoped verification. Once actual readiness is confirmed, no routine renewed installation GO is needed. This availability continues until I withdraw it."
>
> "Before installation, freshly check device readiness and preserve accounts, sessions, signing, drafts and pending operations. Standing availability does not authorize uninstalling, clearing storage or forcing account changes."

The owner's launch block sends this as the single `phones-available` request (≤ 500 characters, the text the release tasks receive):

```
Standing owner availability for MAIN-B4: both phones are connected for builds, in-place installs and scoped verification of the exact combined R, without a renewed GO once actual readiness is freshly confirmed (device connected and unlocked, app not in active owner use). Preserve accounts, sessions, signing, drafts and pending operations. No uninstall, storage clearing or forced account change. Valid until the owner withdraws it.
```

## D5. Launch authorization

> "I authorize registering and starting MAIN-B4 once the platform setup receipts and rollout prerequisites are satisfied. Do not ask for another general launch approval."

- The admin token stays owner-only. The registration and kickoff commands therefore run in the owner's own terminal (hidden token entry). That is a credential step, not a new approval.

## D6. Production stays separate

> "Production deployment authorization remains separate. This does not approve an unspecified Rora main push, migration, configuration change or automatic Backend live confirmation."

- The workflow is unchanged: the server proposes, the owner deploys or confirms nothing server-side changed, the owner confirms Backend live for that exact R, and the server verifies the deployment read-only.
- The notifier and the relay never confirm a gate automatically.

## D7. Server GitHub access

The owner reloaded the server SSH agent around 05:15Z (launch item O2).
