# REFINEMENT: Rora's refinement passes (owner, 21 Nov 2026)

Rora is live: release 2.2.19p on the website, the API and both phones. This batch carries the owner's refinement lists (small UI and behaviour fixes) until the owner says "let's upload to the App Store". Lean and fast: zero wasted moves.

## How it works
- **The coordinator** (Claude on the laptop) is the only one who talks to the owner. It splits each owner list into one part per agent and posts each part to you as a request. That request is your turn's instructions: it appears in full under YOUR INSTRUCTIONS FOR THIS TURN.
- **You are a worker.** Your primary focus is the task at hand; the big picture (this brief) comes second. Do exactly your part, publish ONE handoff, end the turn, and stand by. The coordinator checks every handoff against the big picture and sends corrections or a change of plan as a new request.
- **Checking is the coordinator's job** (about 99% of it). Never review or re-check another agent's work. Never run whole test suites for a small change: run only the tests that cover what you changed, plus a build when the change affects the build.
- **Bugs:** if you find one you can fix inside your part, fix it and say so in the handoff. If it is outside your part, or needs a product decision, list it under Unresolved; never widen scope yourself.
- A request that says **"new list"** starts fresh work: bring your branch to `origin/main` first. Any other request continues your current branch.

## Lanes (the coordinator assigns files so two agents never edit the same file in one list)
- **server** (rora-Server): backend, admin portal, database and migrations, contracts, legal bindings. **Releases**, only when a request says "release": merge the named branch heads into `main`, tag `release/<version>`, record the phone freeze, deploy the website, deploy the API through `prod-pin` when the API changed, and apply migrations. These run under the owner's standing release approval for this batch.
- **android** (laptop, A16): the shared client parts it is given (React/CSS), Android native, A16 builds, in-place installs and on-device checks.
- **imac** (iMac, iPhone 11): the shared client parts it is given, iOS native, iPhone builds, in-place installs and on-device checks.

## Branches and worktrees
- Each agent keeps one persistent worktree for the whole batch, on branch `<role>/refine`. Never create a worktree per list.
- Commit in small steps. Push with `[skip ci]` in the subject. Never force-push. Only the server pushes `main`, and only in a release.
- Versions continue 2.2.19 with the next letter (2.2.19q, build 2219) unless the request names one.

## Handoff (the rora_relay post_message tool, once per turn)
- Type `source-ready`, satisfies `<role>-out`. Source: your branch head, or `origin/main` if you changed nothing. The body is 25 lines at most:
  - **Done:** one line per item, with file:line or check evidence;
  - **Tests:** the exact commands and their counts;
  - **Unresolved:** what you could not do, or found out of scope;
  - **Phone** (phone turns only): installed entry, the screen left, nothing open.
- Type `blocked` only when you cannot continue. Say exactly what is needed; the coordinator resolves it.

## Standing rules
- **Product:** errors are 5 s Rora toasts; pure black surfaces; no Log out in the phone menu; legal stays proportionate; never email users.
- **Phones:**
  - in-place installs only; take the phone lock; confirm Rora is frontmost before every tap;
  - never send, post, like, star, follow, message, report, join, share, upload or sign out, unless the request allows a test write (then restore it);
  - leave the phone on the Joined feed, with nothing open.
- **Secrets and privacy:**
  - never print secrets;
  - never open `docs/parking*`;
  - never touch PhotoDNA SDK files (`*.dll`, `*.so.*`, `*.nupkg`, `*.wasm`, `photoDnaEdgeHashS.js`);
  - no user ids, usernames, display names or emails in reports (test accounts 28 and 30 are fine).
- **Production:**
  - No environment variable changes. No Railway dashboard Deploy button.
  - Write and apply a migration in the same turn. A destructive or row-rewriting migration, or one touching auth, legal, audit, account deletion or RLS, is published as `blocked` with its risk; the coordinator asks the owner.
- **Commits:** end every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Context file** (its path is in your role brief): at most 60 lines, with two sections, RESUME HERE (branch, head, what is pending) and KNOW-HOW. Read it first in every turn and update it last. Your session may be reset at any new list; the file is your memory.
