# Standard injection (handoff) template

Agents publish this with the `rora_relay` MCP tool `post_message` — exactly once per task, then end the turn. The structured fields drive scheduling; the body is context for humans and the next agent.

```json
{
  "type": "source-ready | review-pass | changes-required | build-ready | installed | blocked | informational",
  "recipients": ["imac"],
  "execution_id": "<from your prompt>",
  "task_id": "<from your prompt>",
  "causation_id": "<message id that triggered you, from your prompt>",
  "satisfies": "<dependency name from the manifest, e.g. client-source>",
  "source": { "repo": "github.com/<owner>/rora", "ref": "<branch>", "commit": "<full 40-char sha>" },
  "artifacts": [{ "uri": "<retrievable URL>", "sha256": "<64 hex>" }],
  "evidence": ["npm test: 212 passed", "sha256(app-release.apk)=…", "device: …4F2A"],
  "requested_action": "<exact next action for the recipient>",
  "body": "BATCH/TASK: …\nCOMPLETED: …\nRESULTS: …\nUNRESOLVED (not implemented, out of scope): …\nDEPENDENCY SATISFIED: …\nNEXT: …"
}
```

Rules

- `source.commit` must be pushed to the remote before posting. A local path is never a handoff.
- A review applies to exactly one commit. A new commit needs a new review.
- `installed` and `build-ready` need an artifact hash; receipts bind to the reviewed combined commit.
- No secrets in any field (the board rejects content that looks like a credential).
- If publishing says `queued`, the board was unreachable: the message is saved locally and the runner delivers it with the same id. Do not post a second time with different wording.
- If you cannot finish: `type: "blocked"`, the reason, and the exact action needed.
