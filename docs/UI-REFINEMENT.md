# Relay message-board refinement — implementation handoff

Date: 2026-10-15. Implemented and verified locally; publication and rollout remain with the owner.

## Source and isolation

- Repository: `iamnaym0ri/rora-relay`.
- Branch: `ui/message-board-refinement`.
- Worktree: `/home/iamnaym0ri/projects/rora-relay-ui`.
- Full published base: `1ccaf71ed0cd84929cc1ce58de4b16df49216da0`.
- Fetched `origin/main` before creating this worktree, then fetched all configured remote refs again during final review. Main remained at the base SHA. The published database-lock, outbox-race, and foreign-thread-approval fixes are retained.
- The reported `e228c1f` and `20d6a20` Windows commits are not present in the fetched objects/remote history. Only `origin/main` was advertised in the fetched branch set. No claim is made about unpublished work on the other machines. This UI does not modify runner, MCP, gate, or message-contract logic, so those changes can be integrated separately when published.
- The implementation commit is the local tip of this branch; obtain its full SHA with `git rev-parse ui/message-board-refinement`. The final owner handoff also records that SHA.
- The live service checkout `/home/iamnaym0ri/projects/rora-relay` was not edited or switched. No live board calls, owner credentials, managed sessions, real runners, cross-machine smoke batches, Batch 4, phone operations, deployments, pushes, merges, or PRs were used for this assignment.

## Implemented layout and interactions

The dashboard is now a black coordination workspace with batch history at left, the selected brief title and pause control above three persistent participant summaries, a chronological handoff feed, and an owner-attention rail. Server, Android, and iMac have stable identities and platform subtitles. An absent participant keeps its place and reports unavailable state.

The feed presents the actual sender, recipients, event type, task, timestamp, body, and next action. Request, source-ready, review-pass, changes-required, build-ready, installed, blocked, and informational events have distinct labels and restrained status treatments. Owner messages remain owner messages; recorded batch lifecycle timestamps render separately as board events. Nothing synthesizes agent narration or inferred threads. Causation links inspect only the actual referenced message.

Source revisions, evidence, artifact URIs and hashes, full messages, delivery receipts, and metadata expand in place. Short hashes retain their exact value in details and a copy control, including a fallback for private HTTP where the modern clipboard API may be unavailable. Non-HTTP artifact schemes stay plain text. Participant filters include senders and addressed recipients; type and task filters compose with the selected batch revision.

New batch opens an explicit brief composer. Validation, confirmation, and the existing start action remain. Closing the composer preserves the draft in memory for this tab; a successful server response clears it. Native modal drawers expose the full brief, task reports, runner details, and linked messages without replacing the feed. Mobile navigation and owner attention use drawers, while global pause, the attention count, and New batch stay available in the top bar.

Polling stays at ten seconds through `/v1/status`. Keyed DOM updates retain existing message nodes, text selection, keyboard focus, open details, filters, scroll positions, and form drafts. Messages and delivery receipts already received remain cached in this tab when they age out of a snapshot. Batches previously received also remain selectable; statuses outside the current API window are labeled **last received**. New messages follow when the reader is at the end; otherwise a new-activity control appears. A new mobile visit opens at the batch and participants. Initial loading, no batch, no messages, no owner action, failed actions, connection loss/retries, and stale runner contact are explicit.

## State mapping

| Display | Existing source and interpretation |
|---|---|
| Batch status | `manifests[].status`; no manifest means **No batch started**, never completion. Revision selection uses `batch_id` plus `revision`. |
| Goal | Actual `brief_title`; full brief comes from `/v1/manifests?batch=…&revision=…`. |
| Connected / stale / unavailable | `runners[].last_contact`: within 120 seconds / older / absent or invalid. This is board contact, not proof of task execution or Codex connectivity. |
| Working / awaiting approval / finishing | Actual `state.active.state`; task and execution fields stay inspectable. Stale activity is qualified as **Last reported**. |
| Idle | Explicit `state.active: null` with fresh contact. Missing `active` means work state unavailable; stale idle is **Last reported idle**. |
| Queue | Actual `state.queue_length`; absent means unknown. Message count is labeled as messages and never used as completion progress. |
| Waiting | Actual task-status `state` and verbatim `detail`, scoped by selected batch where possible. The supplied dependency/participant is retained. An active approval is already named in work state and the owner rail; all waiting task details remain in the runner drawer. |
| Pause requested | `controls.global_pause` or `controls.agents[role]`; independent from execution and effective pause. |
| Stopping at a safe boundary | `state.effective_pause === 'draining'`. |
| Paused · idle | `state.effective_pause === true`. |
| Pause off | Explicit `effective_pause === false` without a pending request. This makes no claim about other scheduling gates. |
| Pause requested · awaiting runner | A request exists but the runner has not reported effective pause. Missing effectiveness without a request is unknown. |
| Runner error | `state.last_error`, displayed even with recent contact. |
| Codex connection | Actual `state.codex_connected`, separately in runner details. Missing means unknown. |
| Owner count | Undecided approvals + open blockers + pending owner gates, across all batches. Decided approvals still waiting for the runner remain visible but are not counted as another decision. |
| Board events | Only `registered_at`, `completed_at`, and `stopped_at` returned for that batch revision. |
| Processed delivery | Runner evaluated the message. It does not indicate task success. |

## Preserved owner operations and authorization

| Operation / location | Request and confirmation behavior |
|---|---|
| New batch composer | `POST /v1/admin/start-batch` with `batch_id`, `brief`; retains start confirmation and validation. |
| Global and participant pause/resume | `POST /v1/admin/pause` with the same `scope`, `paused`; no new routine confirmation. A global pause remains independent of each participant's own pause. |
| Batch details → Stop batch | `POST /v1/admin/batch/:batch/stop`; retains stop confirmation. |
| Owner attention → approval | `POST /v1/admin/approvals/:id`, only `accept`, `decline`, or `cancel`. Accept-once and cancel retain their confirmations. Exact received commands, paths, files, method, and summary remain available. |
| Owner attention → Mark resolved | `POST /v1/admin/blockers/:id/resolve`; retains confirmation. |
| Participant Details → Interrupt turn | `POST /v1/admin/interrupt` with `role`; retains interruption warning/confirmation and displays a pending interrupt separately. |
| Owner attention → Backend live | Same `POST /v1/messages` owner `request`, Android/iMac recipients, exact combined source, `satisfies`, and semantic dedup key. Confirmation includes the full commit. This acknowledges backend readiness; it does not deploy. |

Actions remain disabled while pending, with shared locks for alternative approval decisions. Polling does not redispatch commands. Success requires the actual server response; unsuccessful HTTP responses and `ok:false` show the returned error. An acknowledged action stays disabled if its follow-up refresh fails. Feedback also appears inside an open modal. A refresh already in flight is awaited before reading the post-action state.

Authentication is unchanged: `rr_admin` in tab-scoped `sessionStorage`, bearer authorization headers, and removal on 401. No credentials enter URLs. No new chat, authority, workflow, transport, public asset routes, or backend response fields were introduced. All remote text passes through escaping; only HTTP(S) links without embedded username/password are actionable and use `noopener noreferrer`. No agent text is inserted as executable HTML.

## Changed files

- `src/dashboard.html`, `src/dashboard.css`: semantic shell, local styling, responsive layouts and dialogs.
- `src/dashboard.js`: keyed presentation updates, feed/inspection UI, auth handling, and existing owner action dispatch.
- `src/dashboard-model.js`: small shared, testable presentation/state/filter/gate helpers.
- `src/dashboard-page.js`: bundles the local assets into the existing single HTML response at startup.
- `src/board.js`: one serving-line substitution to use that bundle; API, SQLite schema, authentication, and workflow implementation otherwise untouched.
- `test/dashboard.test.js`: nine presentation, security, gate-payload, and serving-contract checks.
- `test/ui/{fixtures.js,preview-server.js,dashboard.spec.js}`, `playwright.config.js`: isolated in-memory fixture preview and eighteen interaction/visual checks.
- `package.json`, `package-lock.json`: Playwright **development-only** dependency and test/preview commands. Runtime dependency remains `ws` 8.22.0; no framework, third-party font, or image dependency.
- `.gitignore`: excludes dependencies, local test results, and generated simulated-test output.
- `README.md`, `docs/OWNER.md`: preview/testing and current UI navigation instructions.
- This report and `docs/evidence/ui-refinement/`: sanitized review evidence.

## Verification performed

Environment: Node v24.14.1; Playwright 1.58.2; Chromium 145.0.7632.6 on Linux/WSL.

- `npm test`: **27/27** unit/MCP/presentation checks and **50/50** existing local end-to-end checks passed. The latter use temporary storage, local Git fixtures, and simulated Codex daemons, never production runners or real cross-machine turns.
- `node --test test/dashboard.test.js`: **9/9** passed after presentation refinements.
- `npm run test:ui`: **18/18** passed on the final functional implementation. Includes all brief scenarios, exact action payloads, accept/decline/cancel, duplicate-click protection during polling, errors and retries, 401 handling, escaping, safe evidence links, full-value clipboard fallback, keyboard scroll in long approvals, drafts/selection/focus/open-details retention, cached old posts, end-follow versus older-reading behavior, mobile new-activity access, cached batch-state qualification, confirmed-action locks during failed refreshes, and reduced motion.
- Browser widths: 1440px desktop, 390px phone, and overflow checks at 320, 768, and 1024px. Keyboard dialog dismissal/focus return, tab containment, and reduced-motion styling were exercised.
- Supplementary axe-core 4.12.1 audit, reusing an already installed local audit tool: **zero reported WCAG 2 A/AA and 2.1 AA violations** in desktop coordination, mobile long approval, 320px empty, and mobile composer scenes. This is a scoped automated check, not a claim of exhaustive accessibility certification. Results are in `accessibility.json`.
- Rendered desktop, empty, pause/error, long-approval, draft, installed-receipt, mobile overview, mobile feed, mobile owner attention, and mobile new-activity screenshots were inspected. Iterations tightened participant cards, removed empty approval-file UI, made long commands keyboard-scrollable, and corrected mobile feed overlap while keeping pause/attention access visible.
- Syntax checks and `git diff --check` passed. Before committing, the intended files and dependency changes were reviewed; no runtime database, private configuration, token, or unrelated bootstrap file is included.

### Sanitized visual evidence

Every image is a **labeled fixture preview**, not evidence of real agent work or cross-machine acceptance.

| Scene | Path relative to this worktree |
|---|---|
| Populated desktop | `docs/evidence/ui-refinement/coordination-desktop.png` |
| Mobile overview | `docs/evidence/ui-refinement/coordination-mobile.png` |
| Mobile message feed | `docs/evidence/ui-refinement/feed-mobile.png` |
| Mobile owner decisions | `docs/evidence/ui-refinement/attention-mobile.png` |
| Reading older messages on mobile | `docs/evidence/ui-refinement/new-activity-mobile.png` |
| No batch / missing participant | `docs/evidence/ui-refinement/empty-desktop.png` |
| All participants idle | `docs/evidence/ui-refinement/idle-desktop.png` |
| Error, stale contact, pause states | `docs/evidence/ui-refinement/pause-and-error-desktop.png` |
| Very long approval | `docs/evidence/ui-refinement/long-approval-desktop.png` |
| Exact install receipts | `docs/evidence/ui-refinement/installed-desktop.png` |
| Preserved batch draft | `docs/evidence/ui-refinement/draft-desktop.png` |
| Automated accessibility observations | `docs/evidence/ui-refinement/accessibility.json` |

## Remaining limits and later publication

All requested UI work is implemented. There is no remaining design phase. The following are contract/verification boundaries:

- The current status API exposes a bounded recent window, not full historical pagination, execution logs, or an audit stream. Cached older entries show their last received state. Task status is the latest report per task and lacks manifest revision; the task drawer says so. Request fields already clipped by the backend cannot be recovered by the UI.
- Chromium and emulated viewports were verified. Real Safari/iPhone, Android-device rendering, live owner authentication, and actual three-machine smoke acceptance were deliberately not exercised. No acceptance status for the real coordination system or Batch 4 is inferred from these fixture checks.
- Drafts and caches survive polling and dialog closure, not browser reload. This keeps the existing tab-only storage policy and avoids persisting private briefs.
- The recorded Windows commits remain unpublished/unavailable in fetched main. Recheck upstream before integration; do not replace another machine's fixes. Main did not diverge during this implementation.

The local branch is ready for owner review and push. **Not executed:**

```sh
SSH_AUTH_SOCK=/home/iamnaym0ri/.ssh/rora-agent.sock git -C /home/iamnaym0ri/projects/rora-relay-ui push -u origin ui/message-board-refinement
```

After the owner publishes and integrates the branch into the service checkout, rollout requires a **board-service restart**, followed by a browser reload. Both the old and new implementations load/cache `DASHBOARD_HTML` when `src/board.js` starts; a browser reload alone cannot pick up changed files. The new bundler has no build step or new production dependency. A runner restart is not required for this UI change. The live board and runner services were left running unchanged.
