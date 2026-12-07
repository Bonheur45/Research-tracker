# Handover — Step 7B complete (Protected Approver Dashboard), for Step 8

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md`, `-03A`, `-03B`, `-03C`, `-04`, `-05`, `-06A`, `-06B`, `-06C`, `-07A`). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval, and **a suggestion never changes `ResearchGroups` or `Members`** (only an approver's approval will, and that action is not built yet).

## 1. Read this first: what is and is not done

- **Built (7B):** after a successful approver login the **Approver Dashboard** opens by itself (same dialog as the login, wider):
  1. **Total pending** — a large number in a green bar ("7 Pending suggestions"), with a **Refresh** button.
  2. **Pending list** — one row per pending suggestion, **oldest first** (a review queue): Suggestion ID, `PENDING` tag, type of change, group ID and topic, submission date and time.
  3. **Details** — selecting a row opens the suggestion: type, group, submitted, group version; **what the record says now** (read live from the sheet); the **proposed change**; the **reason given**; and, when the group's `Version` no longer equals the suggestion's `Base Version`, an amber warning ("record has changed since this was suggested … check the current record before deciding") plus what the record said at the time. **← Back to pending list** returns to the list with the cursor on that row.
  4. **Log out** — top right of the dashboard. It forgets the token on the server and removes every suggestion from the page.
- **Backend protection (the part that matters).** Two new POST actions in `apps-script/Review.gs`:
  - `approverList` `{token}` → `{pendingTotal, truncated, suggestions[]}` (six fields per row; no proposed text).
  - `approverDetail` `{token, suggestionId}` → one suggestion in full.
  - **Both start with `approverRequireToken_(body.token)`**, before any sheet is opened and before the request is even validated. A missing, malformed, wrong, expired or logged-out token gets `UNAUTHORIZED` and **nothing else, not even a count**. The check runs again on every request; the page's token is never trusted because the screen is visible.
  - They exist only in `doPost`. `doGet` has no route to them, so no token or suggestion data can appear in a URL; `?action=approverList` answers `UNKNOWN_ACTION`.
  - They are **read only** (no write, no lock, no script property) and **do not use the cache**, so approver data cannot be served to anyone else through the public list cache.
- **Session handling in the browser.** The token stays in a JavaScript variable (as in 7A). If the server answers `UNAUTHORIZED` at any point (token expired after 30 minutes, dropped, logged out elsewhere), the page returns to the login screen with "Your approver session has ended. Please log in again." and everything loaded is wiped. A reply that arrives after logout is ignored (tested). A page reload logs out.
- **Not built, on purpose:** approve, reject, any change to `Suggestions`, `ResearchGroups` or `Members`, `ActivityLog` entries, any decision note. `decide` still answers `NOT_IMPLEMENTED`, even with a valid token. The details screen says so ("Approving and rejecting suggestions is not available yet"). **I did not start Step 8.**
- **Not yet connected to your real Sheet / Google.** I cannot reach it. Everything was tested offline: the real `Approver.gs` and `Review.gs` against in-memory imitations of Google's Sheets, Script properties, Script cache and Script lock, and the real page in Chromium against a fake of the web-app URL whose answers come from the real `.gs` files. Google's own behaviour (real cache expiry, response time with real data volumes, a real phone) is untested. **To go live:** follow `docs/SETUP_AND_DEPLOYMENT.md` section N (add `Review.gs`, replace `Code.gs`, **redeploy as a new version**, upload the website files, run the checks listed there).
- **Still held back (unchanged):** 23 groups / 89 members are not imported (12 groups / 48 members are live). Every real suggestion stays `PENDING`.

## 2. How it works

1. **Browser.** `js/approver.js` (7A) still owns the password, token, session timer and Log out; it now also calls `ApproverReview.show()` after a login or when the dialog is reopened while logged in, `ApproverReview.reset()` whenever the session ends (logout, timer, `UNAUTHORIZED`), and exposes `Approver.expire(message)`. `js/review.js` (new) draws the list and details with `textContent` only (no `innerHTML`), asks `Approver.getToken()` for the token on each call, and uses `Api.approverList(token)` / `Api.approverDetail(token, id)` (POST, `text/plain`, never retried, token in the body only). Newest request wins; an older reply or one from a previous session is discarded. Nothing is stored in localStorage, sessionStorage, cookies or the URL.
2. **Server.** `reviewLoad_()` is the only place `Review.gs` opens a sheet, and only the two token-checked actions call it. It reads `Suggestions`, `ResearchGroups` and `Members` (headers must match exactly, else `DATABASE_UNAVAILABLE`), skips bad rows (bad or duplicate ID, unknown status; logged as a count) and builds:
   - **current** — live from `ResearchGroups` / `Members` by suggestion type (topic; comments; supervisor name/email/phone/status; member name/reg no/active; for `MEMBER_ADD` the numbered list of current members);
   - **atSubmission** — from the stored `Old Value` (shown only when the version has moved on);
   - **proposedChange / explanation** — from `New Value` JSON (a cell that is not JSON is shown as the proposed change); invisible characters removed, line breaks kept, cut at 2000 characters.
   - **needsFreshReview** = the group's `Version` ≠ the suggestion's `Base Version`, or the group is gone (`groupMissing`).
   - Never returned: `Request ID`, `Decided At`, `Decision Note`, `Config`, `ActivityLog`, `Form Responses 1`.
3. **List limit.** The list returns the oldest 300 pending (`REVIEW_LIST_MAX`); `pendingTotal` always counts every valid pending row, and the page says "Showing the oldest N of M" when cut.
4. **For Step 8:** every approver-only action must start with `approverRequireToken_(body.token)` as its first statement (`verify_step7b.py` enforces that pattern for `Review.gs`; copy it for the new action).

## 3. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| **The dashboard lives inside the existing Approver dialog** (made wider), not on a separate page. | The token is in memory only (7A), so a separate page would lose the login on navigation. Same pattern as Track Suggestions. | A full-page approver view in the same `index.html` (needs the same token handling). |
| **Two actions: a light list and a separate detail.** | The list carries no suggestion text; text leaves the server only when an approver opens one. | One big list call (simpler, more data per request). |
| **Oldest first.** | It is a review queue. Track Suggestions stays newest first. | Flip the sort in `approverList_`. |
| **`approverDetail` works for any valid suggestion ID, whatever its status**, not only pending. | After Step 8 an approver may need to reopen a decided one; the status tag shows which it is. The list is pending only. | Restrict to `PENDING` (one line). |
| **The 30-minute session is still fixed** (not extended by activity). | Unchanged from 7A; simple. When it ends mid-review the person logs in again. | Sliding expiry / refresh call (a 7A decision to revisit before Step 8 if approvers will review long batches). |
| **No auto-refresh.** The list loads on login, reopen and **Refresh**. | No hidden traffic; the count is exact when looked at. | A timer (while logged in only). |
| **Opening the details shows the group's current record even if it differs from `Old Value`.** | Decisions must be made on the record as it is now. | — |
| **The details say "Approving and rejecting … is not available yet."** | So the screen is not mistaken for broken. Remove it in Step 8. | — |
| **Login still writes nothing to a sheet; reading the dashboard writes nothing either.** | Nothing to leak, nothing to fill up. | `ActivityLog` entries for logins / views (not requested). |

## 4. Files

| File | Change |
|---|---|
| `apps-script/Review.gs` | **New.** `approverList_`, `approverDetail_`, `reviewLoad_` and shaping helpers. Read only. |
| `apps-script/Code.gs` | Three small edits: header text, and `doPost` routes `approverlist` / `approverdetail` (and `decide` alone stays `NOT_IMPLEMENTED`). `verify_step7b.py` proves undoing them gives back the 7A file byte for byte. |
| `js/review.js` | **New.** The dashboard (list, details, refresh, back, wipe). |
| `js/approver.js` | Small additions: `wipeDashboard()` on every way a session ends, `expire()`, `show()` call after login / reopen, dialog widened while logged in, header comment. Password / lock-out logic untouched. |
| `js/api.js` | `Api.approverList(token)`, `Api.approverDetail(token, id)`. |
| `index.html`, `css/style.css` | The dashboard markup replaces the 7A "logged in" panel (`#ap-in`); `review.js` script tag; a new "APPROVER DASHBOARD" block of styles using the existing tokens (no gradients, no inline styles, Content Security Policy unchanged). |
| `tests/step7b-review-simulation.js` | **New.** 37 checks on the real `Review.gs` (invalid tokens, nothing read without a token, GET, ordering, counts, every suggestion type, stale version, damaged rows, 300-row cut, read-only, no cache, no secrets). |
| `tests/step7b-review-check.js` | **New.** 56 Chromium checks (desktop, 700 px, 375 px phone). |
| `tests/lib/fake-sheets.js` | Loads `Review.gs`. |
| `tests/step5-list-simulation.js`, `tests/step7a-approver-simulation.js`, `tests/step7a-approver-check.js` | Small intended changes: `approverList` / `approverDetail` are no longer `NOT_IMPLEMENTED` (they answer `UNAUTHORIZED` without a token); the 7A browser test expects the dashboard panel and gives the page a stub list reply when it uses a made-up token. |
| `tools/verify_step7b.py`, `migration/frozen_step7b_sha256.json` | **New.** 37 checks. `frozen_step7b_sha256.json` lists the 7B state of the files Step 8 is likely to touch, for a Step 8 verifier. |
| `README.md`, `docs/SETUP_AND_DEPLOYMENT.md` (section N), `docs/DATABASE_SCHEMA.md`, `docs/HANDOVER-Step-07A.md` (the previous handover) | Updated / added. |

**Older verifiers fail on purpose.** Each guards an older state that Step 7A or 7B deliberately changed. `verify_step4.py` (1), `verify_step5.py` (1), `verify_step6b.py` (4), `verify_step6c.py` (6) and `verify_step7a.py` (3: `Code.gs` is no longer the 7A file, `approverList` is no longer `NOT_IMPLEMENTED`, `api.js` has two more POST wrappers) report FAIL on those lines only. `verify_step3a/3b/3c.py` still pass. **`verify_step7b.py` is the one to run now**; a Step 8 verifier should freeze from `frozen_step7b_sha256.json`.

Checks run before delivery: `node tests/step2-database-simulation.js` (25), `step4-migration-simulation.js` (18), `step5-list-simulation.js` (19), `step6b-suggest-simulation.js` (62), `step6c-track-simulation.js` (18), `step7a-approver-simulation.js` (24), `step7b-review-simulation.js` (37); `NODE_PATH=$(npm root -g) node tests/browser-check.js` (32), `step6b-form-check.js` (52), `step6c-track-check.js` (40), `step7a-approver-check.js` (51), `step7b-review-check.js` (56); `python3 -I tools/verify_step7b.py` (37, all pass). I also removed the token check from `approverDetail_` once to confirm the tests and the verifier catch it (they did), then restored it. Running the Step 4 and Step 5 simulations rewrites `migration/simulation_results.json` and `tests/fixtures/list_response.json` (timestamps); both were restored to the delivered versions, and the verifiers fail if they differ, so restore them from the zip after running those simulations.

## 5. What Step 8 could be (the owner must say)

Step 7B's brief ended at "no approval or rejection yet", so Step 8 has no written brief. My suggestion, smallest safe step first:

1. **Go live and check first** (not code): sections M and N on the real Sheet. Confirm login, the pending count equals Track Suggestions' pending figure, a detail opens, logout wipes the page, and the two `?action=` URLs in section N answer `UNKNOWN_ACTION`.
2. **Approve / reject (the real Step 8):** the only code allowed to change `ResearchGroups` / `Members`. POST `decide` `{token, suggestionId, decision, note}` must: call `approverRequireToken_` first; take the script lock; re-read the suggestion and **refuse anything not `PENDING`** (so a double click or two approvers cannot decide twice); **re-check `Base Version` against the group's current `Version`** and refuse a stale approval (reject may still be allowed) with a clear message; on approve apply exactly one change by type (topic, comments, supervisor fields, member add / remove (`Active` = FALSE) / correct), bump the group's `Version` and `Updated At`; set `Status`, `Decided At`, `Decision Note`; write `ActivityLog` (Before / After); invalidate the public list cache (`LIST_CACHE_KEY`, `list_v1`) so the dashboard shows the change; use the request-ID replay pattern of `Suggest.gs` so a retried request is not applied twice. Frontend: Approve / Reject buttons and a note field on the details screen, a confirm step, refresh the list afterwards, remove the "not available yet" line. Needs decisions: what a member-add suggestion's free text is turned into (name + reg no parsing), whether reject needs a note, and what happens to the other pending suggestions of the same group after one is approved (they become "needs fresh review" automatically through `Version`).
3. **Small polish, only if asked:** log successful logins and lock-outs to `ActivityLog`; an owner alert on lock-out; a sliding or longer session; auto-refresh of the list; a status filter / search box on the dashboard.

**Numbering note:** comments inside `Code.gs` and in older handovers call the decision action "Step 9". You have called the next step Step 8, so I have followed your numbering here; the code comments are unchanged.

**Parallel owner work (not a step):** the 23 held-back groups still need the owner's answers (`review/decisions_template.csv`, rows 13 and 18 first) and the row 4 parser fix (decision G6).

## 6. Not done

Real-Sheet deployment and check of the dashboard (cache expiry, real data volume and speed), real phones and other browsers (Safari, Firefox), any approval or rejection, `ActivityLog` entries for logins or views, any approval of the 23 held-back groups. Step 8 was not started.
