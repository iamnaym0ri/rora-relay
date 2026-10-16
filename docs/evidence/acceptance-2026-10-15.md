# Coordination acceptance on the real hosts (2026-10-15)

This report closes the coordination checks in [`docs/SMOKE-TEST.md`](../SMOKE-TEST.md) that SMOKE-1 and SMOKE-2 left open. SMOKE-1 and SMOKE-2 stay as recorded in [`smoke-2026-10-15.md`](smoke-2026-10-15.md) and [`smoke-2-imac-2026-10-15.md`](smoke-2-imac-2026-10-15.md). SMOKE-2 was not reopened.

All times are UTC. The checks ran on 2026-10-16 from 02:29 to 02:46, which is the evening of 2026-10-15 in PDT. No tokens are included.

## Verdict

- **All five outstanding checks (D1–D5) passed on the real hosts.**
- **D3** covered both transports:
  - Server (daemon): the runner was restarted while its task waited, and again mid-turn.
  - Laptop (Windows ws): the runner was restarted mid-turn with a second task queued.
  - Each restart either reattached to the running turn or correctly dispatched nothing. One turn per task, nothing replayed.
- **No relay blocker remains.** The relay is ready for Batch 4 registration once three owner steps are done (see [Remaining blockers](#remaining-blockers-before-batch-4-registration)):
  1. stop ACCEPT-D5 (its blockers are already resolved)
  2. decide on the dry-run brief
  3. do the Batch 4 transition checkpoint on each machine

  Batch 4 stays paused. Rora, production and the phones were not touched.

## What was tested

- **Code under test:** relay `src/` is unchanged since `062600c`. The test files came with `bd58876`, and the runners were not restarted for it, except the server restarts that are part of D3.
- **Runners**, all with `codex_full_access` on:

| Role | Host | Transport | Codex |
|---|---|---|---|
| server | rora-Server (WSL) | shared daemon | 0.163.0 |
| android | JOSH-LAPTOP (Windows) | loopback ws, port 7320 | 0.162.1 |
| imac | Mortons-iMac | shared daemon | 0.163.0 |

- **Batches:** each check ran in its own test batch, `ACCEPT-D1` to `ACCEPT-D5` (`manifests/acceptance/`).
  - Every task was read-only: `git status --short` in the `relay-smoke` worktree, some with a plain wait.
  - Each named SMOKE-2's fixture commit `c90a6a05` only as a label.
  - Budget: one attempt, no retries, 15-minute turns.
- **Who did what:**
  - The owner registered the batches and ran D4's pause, request and resume. The audit shows `admin` registering ACCEPT-D1 to D5 at 02:29:14 and pausing at 02:29:15.
  - The server's driver (`test/acceptance-driver.js`) posted the other test inputs as the `server` identity, restarted the server runner twice for D3, and recorded the evidence.
  - The laptop's setup agent armed the D3 restart (`test/acceptance-host.js`).
- **Interference:** none. No approvals were requested. All 65 deliveries in the ACCEPT batches were processed. The shared Codex daemon on the server stayed on pid 135717 throughout.

**Evidence sources:**
- **Real host:**
  - the board database, read-only
  - the server runner's state and journal
  - the server daemon's own turn records
  - the driver's per-second timeline and results, copied into [`acceptance-2026-10-15/`](acceptance-2026-10-15/)
- **Simulation:** `npm test` (31 unit and 50 end-to-end checks), and a local rehearsal of the same driver against simulated Codex. Simulations are listed only where no real-host evidence exists.

## The original acceptance list against the evidence

| Item | Real-host evidence on the current code | Simulation only | Status |
|---|---|---|---|
| Pass criterion: three automatic real turns, no manual relay | SMOKE-2, 23:37:52–23:41:29 | – | **Passed** |
| Dry-run brief through the standard workflow | – | – | **Not run.** It would push branches to the Rora repo. Owner decision (see blockers) |
| D1 Duplicate delivery | ACCEPT-D1, iMac | yes | **Passed** |
| D2 Busy agent queues | ACCEPT-D2, iMac. Also seen in ACCEPT-D5 (iMac) and ACCEPT-D3 (laptop) | yes | **Passed** |
| D3 Restart recovery | ACCEPT-D3. Server (daemon transport): restarted while waiting and mid-turn, reattached. Laptop (ws): restarted mid-turn with a task queued, reattached to the same app-server and turn | Killing the ws app-server itself mid-turn: simulation only | **Passed** |
| D4 Global pause | ACCEPT-D4, all three hosts | yes | **Passed** |
| D5 Failure ≠ completion | ACCEPT-D5, iMac: a turn with no handoff, and an agent-reported block. SMOKE-1, laptop: an owner interrupt after side effects | yes | **Passed** |
| D6 Informational doesn't wake | SMOKE-2: three "started" notes were processed as context only. Every "started" note in the ACCEPT batches behaved the same | yes | **Passed** |
| D7 Wrong batch, stale revision, unauthorized sender | – | `test/local-e2e.js` §8 (409/403). The board code is unchanged | Simulation only, not run on real hosts (not in this round's scope) |
| D8 Revoked credential | – | `test/local-e2e.js` (401, re-enrollment) | Simulation only, not run on real hosts (not in this round's scope) |
| V1 Real turn completes and the runner sees it | SMOKE-2 on all hosts, plus 11 ACCEPT turns on all hosts | – | **Confirmed** |
| V2 Agents call the relay tools | SMOKE-2 and ACCEPT on all hosts (`post_message`) | – | **Confirmed** |
| V3 Approval relay | SMOKE-1, laptop, default policy | yes | **Confirmed.** No prompts occur under full access |
| V4 `git push` from the laptop | SMOKE-1 (surfaced as an approval). SMOKE-2 (no prompt under full access) | – | **Confirmed** |
| V5 Daemon auto-update doesn't break turns | Both daemons updated themselves while idle (server 22:41:52, iMac 22:44:44) and the runners reconnected on their own | An update during a turn | **Partly** |
| V6 Windows runner | Launched by its scheduled task on ws. It ran its turns in SMOKE-2, ACCEPT-D4 and ACCEPT-D3. Restart reconciliation in ACCEPT-D3: restarted through the scheduled task, reconnected to the same app-server, reattached | The original stdio transport (replaced by ws) on Windows | **Confirmed** (ws transport) |
| V7 Board survives all SSH sessions closing and a Windows reboot | – | – | **Not verified.** Owner (SERVER.md S7) |

## Results on the real hosts

`#n` is the board's message sequence number. Execution, thread and turn IDs are shown in full where they are needed to trace the record.

### D4: global pause prevents new execution (all three hosts)

```text
02:29:15.021 owner: pause global (audit)
02:29:25.166 owner request d4-start #10 0eab43be-55c3-455c-bfb3-529a46cd59dc
             -> d4-server, d4-android, d4-imac all "scheduled"; every runner effective_pause=true, active=none (dashboard "Paused · idle")
             server log, 02:29:25 to 02:31:05, every 25 s: "dispatch of server-mvacn9ng-64tit held: paused=true batch=active" (5 lines)
02:31:25.345 owner: resume global (audit). Paused 130 s; no "started" note and no running state before the resume
02:31:26.364 imac started #11    exec imac-mvacn9iu-36x74     thread 01a1428c-c960-76e3-b846-f52e9d8fca6e turn 01a1428c-cc1c-7a21-9a3a-37e73918821c
02:31:26.402 server started #12  exec server-mvacn9ng-64tit   thread 01a1428c-ca18-7213-8657-81837df07174 turn 01a1428c-cd61-7ae2-9eee-e401495209a0
02:31:27.065 android started #13 exec android-mvacn8bi-y94g7  thread 01a1428c-c468-7dd2-8743-cbf0da556c68 turn 01a1428c-c8b8-73e0-a88c-24fc5d432896
02:31:46.046 / 02:31:49.705 / 02:31:54.070 review-passes #14 imac, #15 android, #16 server
02:31:54.083 ACCEPT-D4 complete. One start per machine. Server daemon record: exactly one completed turn in the thread
```

### D1: duplicate delivery cannot launch duplicate work (iMac)

```text
02:31:54.525 #17 844fef8a-70d9-4148-9ba4-128ef3843526 source-ready d1-source -> imac (original)
02:31:55.520 d1-ack running: exec imac-mvacqgsp-mfwvs thread 01a1428d-3bb4-7562-9d84-3802482e9a80 turn 01a1428d-3e9e-7730-b17c-4f1b29331815 (started note #18)
during the turn:
  same message id resent        -> board answered seq 17, duplicate "same-id" (nothing stored)
  new id, same dedup key        -> board answered seq 17 / id 844fef8a, duplicate "same-dedup-key" (nothing stored)
  #19 20f8ffd2-686e-40d0-ac13-2d01ba6b06b8 same commit, new id and new dedup key (semantic duplicate), 02:32:00.602
                                -> stored and delivered; imac processed it 02:32:00.733 ("evaluated against task gates"); no second turn
02:33:52.655 #20 0d97c0e9-7af3-4980-b4f0-171b8c095ee8 review-pass d1-ack (the only review-pass from imac); task completed 02:33:56.419
02:33:57.060 #21 f2b44f42-1041-4cfd-956b-7838f7a858e2 semantic duplicate after completion -> processed 02:33:57.457; after 30 s: no new start, same execution, imac idle
02:34:28.269 ACCEPT-D1 complete on the driver's close message #22
afterwards   a further duplicate -> 409 "batch ACCEPT-D1 is complete"
```

### D2: a busy agent queues its next input (iMac)

```text
02:34:28.368 #23 source-ready d2-source-a; d2-first running 02:34:29.399 (exec imac-mvactrju-kpq24, thread 01a1428f-9512-72d2-b62f-601e8002248e, turn 01a1428f-97d0-7201-a2e4-a9d88d119d0d)
02:34:35.432 #25 source-ready d2-source-b while busy -> d2-second "scheduled" 02:34:35.570; imac queue_length 1, active d2-first; no start
02:36:29.266 #27 review-pass d2-first-done; d2-first completed 02:36:32.101
02:36:34.998 #28 d2-second started (exec imac-mvactwxr-wb62u, same thread, turn 01a14291-8238-7421-ba8d-c1ec931f4592), 2.9 s after the first completed
02:36:49.216 ACCEPT-D2 complete. One start each
```

### D5: failed or blocked tasks cannot be marked completed (iMac)

```text
02:36:49.971 #30 source-ready d5-source -> both tasks scheduled 02:36:50 (they then ran one after the other on one thread)
d5-no-handoff       exec imac-mvacwsp0-sw4ew  thread 01a14291-d1fa-7df1-bc5e-09528ebd7fb4 turn 01a14291-d4f0-7871-b27b-3f91449c5623, running 02:36:56.140
  02:37:05.969 the agent itself set its status "completed" ("D5: agent claims completed without a handoff") and ended its turn without a handoff
  02:37:08.582 runner verdict: blocked, "no valid handoff published" (overwrote the claim)
  02:37:09.016 blocker #4 imac:nohandoff:imac-mvacwsp0-sw4ew
d5-reports-blocked  exec imac-mvacwsqe-mpu6y  same thread, turn 01a14292-143d-72d0-aa1a-faa3b46218d2, running 02:37:12.278
  02:37:25.952 #33 d24c1ae6-888c-4aa9-af3f-eddfd68b9cf7 type blocked -> blocker #5 msg:d24c1ae6… at 02:37:25.966
  02:37:29.535 status blocked, "agent reported blocked"
end state    both tasks blocked; no review-pass from imac; ACCEPT-D5 stays "active" and never completes (checked again at 02:46)
```

SMOKE-1 already showed the third failure path on the laptop: an owner interrupt after side effects. That task was left blocked, was not retried and did not complete. The interrupt and turn-finish code is unchanged since then.

### D3: restart reconciles waiting and running work without replay (laptop ws, server daemon)

```text
02:34:56.032 #26 laptop setup agent: "android restart watcher armed on JOSH-LAPTOP"
02:38:00.282 #34 source-ready d3-source-a -> d3-hold running 02:38:01.350
             exec android-mvacy9sr-lhcn3 thread 01a14292-ca57-7572-b39b-0de48e7428e1 turn 01a14292-cd36-70a3-bf21-de223a662fea (started note #35)
02:38:07.335 #36 source-ready d3-source-b -> d3-queued "scheduled" 02:38:07.486 (exec android-mvacyf5i-mrszb); laptop queue_length 1

SERVER, restart while waiting (d3-server-hold awaiting both laptop handoffs):
02:38:18.447 runner pid 133843 "stopping (active Codex turns keep running in the daemon; reconciled on next start)"
02:38:18.858 runner pid 157323 "connected to codex app-server 0.163.0 via daemon, full access for managed threads"; nothing dispatched; task stayed awaiting

LAPTOP, restart mid-turn (d3-hold running, d3-queued waiting), laptop clock (about 1.9 s behind the board, see below):
02:38:22.438 runner pid 29800 stopped (Stop-Process, the runner only); Start-ScheduledTask rora-relay-runner
02:38:27.061 runner pid 32224 "connected to codex app-server 0.162.1 via ws (reused server), full access for managed threads"
02:38:27.090 "reconcile android-mvacy9sr-lhcn3: turn 01a14292-cd36-70a3-bf21-de223a662fea still in progress -> reattached"
             ws app-server pid 596 on 127.0.0.1:7320, same pid and creation time before, after the restart and after D3
02:42:40.586 #37 review-pass d3-hold-done; d3-hold completed 02:42:44.428
02:42:46.097 #38 d3-queued started, same thread, turn 01a14297-2542-78b3-ad85-75318dc35b8e (only after d3-hold completed)
02:43:01.194 #39 review-pass d3-queued-done; completed 02:43:04.006
             one "started" note per laptop task; none re-issued

SERVER, restart mid-turn:
02:43:01.766 dispatched server-mvad4rb2-qrdlz (d3-server-hold) thread 01a14297-68ce-7851-ba08-11287fbd5ba1 turn 01a14297-6993-7ee2-98e0-3c38a01122d9 (started note #40)
02:43:34.909 runner pid 157323 stopping
02:43:35.140 runner pid 157766 connected (daemon 0.163.0)
02:43:35.195 "reconcile server-mvad4rb2-qrdlz: turn 01a14297-6993-7ee2-98e0-3c38a01122d9 still in progress -> reattached"; no dispatch line
02:46:09.399 #41 review-pass d3-server-done; ACCEPT-D3 complete 02:46:09.412
02:46:12.237 turn ended; execution completed, detail "reattached to in-progress turn after restart"
daemon record: thread 01a14297-68ce… holds exactly one turn, completed (3 commands, post_message), client id server-mvad4rb2-qrdlz.a1
no task in any other batch started after either restart
```

#### Laptop evidence

The laptop setup agent captured this during the run (injection step 2), and the owner relayed it to the server at 03:28Z. The agent re-read the runner log for its report and restarted or reran nothing. Its files stay on the laptop in `C:\Users\Joshua\projects\rora-android-testing\docs\reports`:
- `relay-accept-d3-laptop-2026-10-16-evidence.json`
- `relay-bootstrap-android-laptop-2026-10-15.md`

**Runner restart**
- Exactly one runner process before the restart and one after.
- The old runner, pid 29800, had been created 2026-10-15T23:32:05.49Z. It was stopped at 02:38:22.4375629Z, and the runner was started again with `Start-ScheduledTask rora-relay-runner`.
- The new runner, pid 32224, was created at 02:38:26.797Z.
- The restart came after `wait-d3-ready` had reported `d3-hold` running on turn `01a14292-cd36-…` (02:38:07.534Z), and before that turn ended (02:42:42.548Z).

**Codex app-server:** pid 596, created 2026-10-15T23:32:06.242Z, listening on `127.0.0.1:7320`. It had the same pid and creation time before the restart, after it, and after D3 finished.

**Runner log** (`C:\Users\Joshua\.local\state\rora-relay\runner.log`, laptop clock):

```text
2026-10-16T02:37:59.578Z [runner] dispatched android-mvacy9sr-lhcn3 (d3-hold) thread=01a14292-ca57-7572-b39b-0de48e7428e1 turn=01a14292-cd36-70a3-bf21-de223a662fea
2026-10-16T02:38:27.061Z [runner] connected to codex app-server 0.162.1 via ws (reused server), full access for managed threads
2026-10-16T02:38:27.090Z [runner] reconcile android-mvacy9sr-lhcn3: turn 01a14292-cd36-70a3-bf21-de223a662fea still in progress -> reattached
2026-10-16T02:42:44.247Z [runner] dispatched android-mvacyf5i-mrszb (d3-queued) thread=01a14292-ca57-7572-b39b-0de48e7428e1 turn=01a14297-2542-78b3-ad85-75318dc35b8e
```

The runner writes the `connected` line only at startup, so the 02:38:27 line comes from the restarted runner. `(reused server)` means it connected to the existing app-server instead of starting one.

**No replay**
- `d3-hold`: one dispatch. It completed at 02:42:42.548Z on attempt 1, in the same turn, with detail `reattached to in-progress turn after restart`.
- `d3-queued`: dispatched only afterwards, at 02:42:44.247Z, on a new turn. It completed at 02:43:02.115Z on attempt 1.
- Codex's own record of thread `01a14292-ca57-…`: exactly two turns, carrying `android-mvacy9sr-lhcn3.a1` and `android-mvacyf5i-mrszb.a1` respectively (`one_turn_per_execution: true`).

**Cross-check against the board:** the laptop's times run about 1.9 s behind the board's on every shared event:

| Event | Laptop | Board |
|---|---|---|
| `d3-hold` completed | 02:42:42.548 | 02:42:44.428 |
| `d3-queued` dispatched | 02:42:44.247 | 02:42:46.097 (started note #38) |
| `d3-queued` completed | 02:43:02.115 | 02:43:04.006 |

On the board's clock, the restart therefore ran from about 02:38:24 to 02:38:29. That falls inside the `d3-hold` turn, which ran from 02:38:01 to 02:42:44 on the board. The board shows one "started" note per laptop task and no replay.

## Driver result: 28/29 as written, one false failure

The driver printed `28/29 checks passed`. The failed check was D3's last one, `server task completed with exactly one turn start; batch complete`. It saw the server task still `running` at 02:46:09.648.

The driver had checked too early:
- The agent posts its handoff with `post_message` near the end of its turn, and that handoff completed the batch at 02:46:09.412.
- The turn itself ended 2.8 s later, at 02:46:12.237. The board recorded `completed` at 02:46:12.251.

The same timing made the driver read the daemon's turn as `inProgress` in its final summary. Checked again afterwards on the real records, the check passes:
- one turn start (#40)
- execution `completed`
- one completed turn in the daemon's thread

The driver now waits for both the batch and the turn (`test/acceptance-driver.js`), and the local rehearsal passes with that change. The relay itself was not involved.

## Observations (follow-ups, not blockers)

1. **An agent can show a false "completed" on the dashboard for a few seconds.**
   - In D5 the agent set its own status to `completed` through the relay tool `set_task_status`. The board displayed it for 2.6 s until the runner's verdict (`blocked`) replaced it.
   - Batch completion depends only on handoff messages, so nothing was completed. Someone glancing at the dashboard could still be misled.
   - Suggested fix: the board refuses an agent-set `completed`/`blocked` unless it comes from the runner's verdict. Alternatively, the dashboard labels agent-set states as "agent says".
2. **Final status reports aren't retried.** If the board is unreachable at the moment a runner reports a task's final state, the dashboard keeps showing the earlier state. Completion is still message-gated. Suggested fix: retry the final status report with backoff.
3. **Clock skew.** The laptop's clock is about 1.9 s behind the board's. All ordering above uses the board's timestamps, which come from a single clock.

## Remaining blockers before Batch 4 registration

None of these is a relay defect.

1. **Stop ACCEPT-D5**, which by design never completes: **Batch details ↗ → Stop batch**.
   - The owner already resolved its blockers: #5 at 03:23:58Z and #4 at 03:24:03Z.
   - Resolving them restarted nothing. At 03:28Z both tasks were still blocked, every runner was idle, and there were no new messages.
2. **Dry-run brief.** `SMOKE-TEST.md` asks for one before Batch 4. The standard workflow would push `batch/…` branches to the Rora repo. Decide whether to run it as written, run it against the rora-relay repo, or waive it given SMOKE-2 and ACCEPT.
3. **Batch 4 transition step 1** on each machine (`BATCH4-TRANSITION.md`):
   - write `checkpoint.md` and `role-brief.md`
   - set `worktrees.rora`, which is a placeholder on the server

   Without this the runners can't start a Rora batch.

**Recommended before Batch 4 runs with full access** (risk reduction; the relay's correctness doesn't depend on these):
- Branch protection on Rora `main`. "No agent pushes main" is only a workflow instruction, and a push to `main` deploys.
- The V7/S7 persistence test: the board survives all SSH sessions closing and a Windows reboot. Also the keep-WSL-alive scheduled task.
- Optionally, a Tailscale ACL limiting port 7311 to the three machines. Rotate the watchdog API key.

Batch 4 itself was not started, briefed or registered.
