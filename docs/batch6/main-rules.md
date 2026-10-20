# MAIN-B5 rules that carry into VERSE-B6 (verbatim from the B5 requirements)

These are Rora Main's standing rules from MAIN-B5. They stay in force in VERSE-B6 unless a B6 requirement or the owner changes one deliberately. Later rules win over earlier ones.

**Scope note (owner, 2026-10-20):** the pure-black style (U5, and Main's look generally) is **Rora Main's**. Inside a Verse, the Verse's own design and colour scheme apply, and its default scheme is kept and refined (`requirements-stage1.md` V13). The behavioural rules (truthful toasts, quiet refresh, reliable actions, server-enforced privacy, native-font names, Enter/Preview, the unified Share) apply everywhere.

### Universal rules (apply to every section)

- **U1. Rora toast.** "Rora toast" means Rora's own in-app toast (§7). The owner now wants toasts for the outcomes of user actions: sent, copied, reported, joined, and a user-friendly error. This replaces the earlier "no toasts" preference for those outcomes only. Errors that are not the outcome of a user action stay in place, where they occur.
- **U2. Automatic refresh.** Every manual Refresh control this batch removes is replaced by a background refresh:
  - it runs on open, on resume or focus, and periodically or in realtime where the existing contracts allow;
  - it never resets scroll position, an open composer or a selection;
  - it shows no banner and no spinner bar.
- **U3. No real actions.** Never create real reports, shares, messages, comments, likes, joins or bug reports to test. Use isolated fixtures.
- **U4. Preserve.** Keep intact:
  - reliable-action semantics: same operation ID and payload, status-first recovery, never a blind resend;
  - authorization and membership rules: members-only Verses stay invisible to non-members;
  - session preservation, focus ownership and modal isolation;
  - B4's native iPhone fix: the Main-scoped outer-scroll hold in `SceneDelegate.swift`.
- **U5. Finish.** Every visual change must look right on both phones at real sizes, in Rora's pure-black style, with no clipping and smooth motion (no jumps or flashes).

### Round-2 universal rules (with U1–U5 from round 1)

- **U6. "Exactly as in the joined feed"** means the same renderer path the Joined Verse feed uses for that post type, not a lookalike copy. It applies wherever the owner says a post renders exactly as in the joined feed: share-overlay previews, DM chat cards, the DM centre view and the Saved-tab centre view. Each placement then changes only what its row says (for example, static stats).
- **U7. Icons have one meaning.** The paper airplane means share; an upward arrow means send a message or comment (B5-2.03).
- **U8. One internal-share design** serves the post, verse and profile share overlays:
  - a search bar;
  - a scroll container;
  - multi-select by default;
  - a green Send island centred at the bottom;
  - parallel sends with per-row progress (B5-2.02).

  The profile overlay searches all Rora users instead of friends (B5-2.06).
- **U9. Shared links have exactly two destinations:** the Rora app, if it's installed, opened straight to the content; otherwise the website (B5-2.04). There's no "unavailable" page and no signed-out content view.
- **U10. Privacy is server-enforced.** Anonymous verses (B5-2.09), comment access (B5-2.08) and link-preview content (B5-2.04.4) are decided by the backend. The API never sends a viewer what that viewer may not see; hiding it in the UI alone doesn't count.

### Round-3 universal rules (with U1–U10)

- **U11. A verse's name always shows in that verse's native font,** everywhere it appears, on every layout: the cards, the card-tap overlay, the preview page and verse info, the comments title ("<verse name> comments"), notifications, share and DM cards, Look Into, Library and desktop or tablet. A verse without its own identity font uses Rora's default. It is always the display name, never the slug, so no hyphens stand in for spaces. The Aesthetic sparkles appear only on the Aesthetic preview page title.
- **U12. Enter or Preview.** On every verse card, on every tab and layout, for every kind of verse (Rora's own, public, invite-only, first gen): a member sees **Enter**, anyone else sees **Preview**. Joining happens only on the preview page (B5-3.04).
- **U13. Toast wording is the owner's.** Where a row quotes a toast, use those words with the named variant: `confirmRora` (green check) or `failRora` (red X). Where a row says no toast, there is none.

### Owner decisions (2026-10-17, answers to the coordinator)

1. **"Report bug"** sends one bug report to the admin portal's Bug Reports, with the failure details attached automatically, then shows the "Reported" toast.
2. **Library:** the sections are Predefined → Public → Invite-only → First generation, with Verses A–Z within each.
3. **iPhone share to Instagram, TikTok or Discord:** copy the link and open the app (or its website). X takes the link directly. Android hands the link straight to the app.
4. **Invite-only or first-generation post shared with a non-member:** a locked card offering only Close, with no preview and no join.
5. **Development installs are allowed.** While working, android and imac may build their B5 development build and install it **in place** on their phone to test with real touch and keyboard. The latest dev build may stay installed until the final combined R replaces it. The usual preservation rules apply:
   - no uninstall, data clear, logout or account switch;
   - preserve all drafts and pending work, checked fresh before each install;
   - never while the owner is using the phone;
   - call `check_go` first;
   - record the installed build in the handoff.

**Coordinator defaults the owner may still change:**
- dates from an earlier year show the year;
- the report reasons list in B5-06.3;
- new top-level comments get the same delivery state as edits and replies;
- toasts are now allowed for user-action outcomes (U1).

### The owner's direct fixes after round 4 (2026-10-20, on the B6 base)

- **Activity dots:** green = in a Verse now; amber = was active or idle; grey = no activity. Friends Activity rows use the same rule.
- **Created Verses show their own names:** the `aesthetic_club` template key never names a created Verse.
- **Rora's own Aesthetic** is titled **"Aesthetic Verse"**.
- **The card-tap sheet** shows the card's hero above the description.
- **Profile pull-to-refresh** moves the profile itself, holds with a spinner, and springs back. The iOS rubber band is off only at the top.
- **One comment section** is open at a time on a profile.
- **No built-in stand-in hero images.** A Verse without a hero is black. Cards fall back to the hub row's own hero, and a failed metadata read is retried.
- **The connection modal** is black with a thin white border and a logo-pink Wi-Fi icon. Close leaves nothing behind (round 4).
