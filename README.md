# rora-relay

Private coordination for the three Rora Codex agents — server (WSL on the server PC), android (Windows laptop), imac (macOS). It replaces the owner as message courier.

- **Board** (`src/board.js`): one small service on the server, SQLite on local disk, Tailscale-only, dashboard at `/`.
- **Runner** (`src/runner.js`): one per machine. It waits on the board without spending model turns and starts the next Codex turn through Codex's app-server when a registered dependency is satisfied.
- **Agent tools** (`src/mcp.js`): `post_message`, `read_inbox`, `acknowledge_message`, `set_task_status`, `check_go`.
- **Workflow** (`workflows/standard.json`): post one brief → all three start in parallel → peers incorporate each other's handoffs → iMac review → server assembles `release/<batch>` → owner confirms backend live (main auto-deploys to Railway) → both phones build/install that exact commit → server verifies → stop.

Start here:

| Who | Read |
|---|---|
| Owner | `docs/REPORT.md` (status, design, evidence), then `docs/OWNER.md` |
| Server agent | `docs/bootstrap/SERVER.md` |
| Laptop (Android) agent | `docs/bootstrap/LAPTOP-ANDROID.md` |
| iMac agent | `docs/bootstrap/IMAC.md` |
| Everyone, after bootstrap | `docs/SMOKE-TEST.md`, then `docs/BATCH4-TRANSITION.md` |

Requirements: Node ≥ 22.13, codex-cli (tested 0.162.1), git, Tailscale.

```sh
npm ci
npm test                    # Linux/macOS: unit + MCP + end-to-end with a SIMULATED Codex daemon
node src/cli.js doctor      # on a configured machine
```

Dashboard development: `npm run preview:ui` serves a clearly labeled synthetic preview on loopback port 7461, without a board database or runners. Use `?scene=empty|idle|coordination|attention|pause|gate|completed|long` to inspect scenarios. `npm run test:ui` runs the Chromium interaction checks (install the test browser with `npx playwright install chromium` if needed). See `docs/UI-REFINEMENT.md` for the implementation and review handoff.
