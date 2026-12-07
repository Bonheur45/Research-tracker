# Handover — Step 8B complete (Approve / Reject connected), for Step 8C

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md` … `-08A`; `-08A` is the previous one). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval.

## 1. What 8B does

The **Approve** and **Reject** buttons (built in 8A) now record a decision on the server. **A decision only records `APPROVED` / `REJECTED`. It does not change `ResearchGroups` or `Members`** (no edit, no `Version` bump). Applying an approved suggestion to the official records is Step 8C.

**Server — new `apps-script/Decide.gs`, POST `decide` `{token, suggestionId, decision:"APPROVE"|"REJECT"}`; `Code.gs` now routes to it.**

| Rule | How |
|---|---|
| Approver session verified on the server | `approverRequireToken_` is the first statement (nothing read or written without it) and is repeated once the lock is held. |
| Only `PENDING` | The row is re-read **inside** the script lock; any other Status → `ALREADY_DECIDED` (`fields.status`), nothing written. |
| Never twice | Same re-read under the lock. Tested with two decisions racing: the second is refused. |
| Writes | The one suggestion row: `Decided At`, then `Status` (written last = commit point; `Decided At` is cleared again if that write fails). One `ActivityLog` row: `SUGGESTION_APPROVED` / `SUGGESTION_REJECTED`, Before `PENDING`, After the new status, Result `RECORDS_NOT_CHANGED`. |
| Never writes | `ResearchGroups`, `Members`, `Config`, `Form Responses 1` (checked by byte comparison in the tests, and statically). |
| Strict input | Decision must be exactly `APPROVE` or `REJECT`; the ID is not trimmed. Anything else → `BAD_REQUEST`. |
| Replies | Success: `{ok, suggestionId, groupId, decision, status, decidedAt, recordsChanged:false, message}`. Errors: `UNAUTHORIZED`, `BAD_REQUEST`, `NOT_FOUND`, `ALREADY_DECIDED`, `BUSY`, `DATABASE_UNAVAILABLE`, `SERVER_ERROR`, each with a plain message. |

**Front end — `js/api.js` (`Api.approverDecide`, POST, never retried) and `js/review.js` (`submitDecision` + result handling).** After **Yes**: both buttons are disabled; the server's message is shown (success as a status message, refusals as an alert); the status tag shows the real status; the buttons disappear; the pending list and count are reloaded from the server. `ALREADY_DECIDED` / `NOT_FOUND` show the server message with no buttons. `UNAUTHORIZED` returns to the login and wipes the dashboard. A network failure, timeout or unreadable reply means the outcome is unknown: the page says so, offers **Check current status** (reloads the suggestion) and does **not** offer new buttons or resend. Other refusals (e.g. `BUSY`) show the message and keep the buttons. The confirmation text now says the decision cannot be changed afterwards and the group's record is not updated yet. No change to `index.html`, `css/style.css` or `js/approver.js`.

**Deploy:** `docs/SETUP_AND_DEPLOYMENT.md` section P — add `Decide.gs`, replace `Code.gs`, redeploy (New version), upload `js/api.js` and `js/review.js`. Use **test suggestions only** on the real Sheet. **Not yet tried on the real Sheet / Google** — everything was tested offline (the real `.gs` files against in-memory imitations of Google's services; the real page in Chromium).

## 2. For Step 8C: what you inherit

1. **`APPROVED` now means "approved, not yet applied".** Rows approved in 8B have not touched any record, and `decide` refuses to touch a non-`PENDING` row, so 8C needs an **apply** path for already-`APPROVED` rows (an approver-only action, e.g. `apply`), or must change `decide` to also apply (then existing approved rows still need a one-off apply). Suggested marker for "applied": an `ActivityLog` row `SUGGESTION_APPLIED`; unapplied = a `SUGGESTION_APPROVED` row (Result `RECORDS_NOT_CHANGED`) with no later `SUGGESTION_APPLIED` for that ID. `Suggestions` has no column for it and the schema is unchanged (`SCHEMA_VERSION` 1).
2. **Stale approvals were deliberately not refused in 8B** (a decision records intent; the approver is warned in the page). 8C **must** compare `Base Version` with the group's current `Version` at apply time, refuse or flag a stale one with a clear message, apply exactly one change by type, bump `Version` and `Updated At`, write `ActivityLog` Before/After, invalidate the public list cache (`LIST_CACHE_KEY`), and run under the script lock.
3. After one suggestion is applied, other pending/approved suggestions for that group become stale automatically (the `Version` moves).
4. `MEMBER_ADD` text is free text (name + registration number); how it becomes a `Members` row (and who fixes unparseable text) is still undecided.
5. Reusable pieces: `approverRequireToken_`, the lock pattern and "re-read inside the lock" in `Decide.gs`, `reviewLoad_` / `findGroupForSuggestion_` for reading the record, `appendRows_` for the log. Front end: after a successful apply, `submitDecision`'s result handling in `review.js` is the place to extend.

## 3. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| Approving **records only**; no record change. | Brief: do not modify `ResearchGroups` / `Members` yet. | — |
| **No Decision Note** field or text. | Not asked; `Decision Note` stays empty. | Add a note box and send it in `decide`. |
| **No request-ID replay** for `decide` (unlike `suggest`). | The status check under the lock already prevents a double decision; a lost reply is handled by **Check current status**. | Replay would need the ID stored (e.g. in `ActivityLog`). |
| Stale approvals **allowed** in 8B (see 2.2). | Nothing is applied yet; the check belongs where the change is applied. | Refuse a stale `APPROVE` in `Decide.gs` (a rejection could stay allowed). |
| The ID is **not trimmed** in `decide`. | A write action should not tidy its input (a test found `"S-00001 "` being accepted when it was trimmed, like the read actions do). | — |
| A log-write failure does **not** undo a saved decision. | Same rule as `Suggest.gs`; logged to the script log. | — |
| The old 8A browser check was **renamed** to `tests/step8b-decision-check.js`. | All its UI checks are kept; the "nothing is submitted" ones are replaced by real-flow checks. | — |

## 4. Checks run before delivery

Node simulations all pass: 25 (step 2), 18, 19, 62, 18, 24, 37, and **30 new** (`step8b-decide-simulation.js`). Chromium checks all pass: 32, 52, 40, 51, 56 and **50** (`step8b-decision-check.js`, desktop and 375 px phone). `python3 -I tools/verify_step8b.py` passes. Running the Step 4 and 5 simulations rewrites `migration/simulation_results.json` and `tests/fixtures/list_response.json`; both were restored to the delivered versions.

Tests changed on purpose (they said "`decide` is NOT_IMPLEMENTED"): `tests/step5-list-simulation.js`, `step7a-approver-simulation.js`, `step7b-review-simulation.js` (one assertion each; Step 2 and 6C simulations too), and `tests/lib/fake-sheets.js` (loads `Decide.gs`).

**Older verifiers** guard older states and some fail on purpose, as before. `verify_step8a.py` now fails 8 checks that said "nothing is sent / `decide` is not implemented". **`verify_step8b.py` is the one to run.** `migration/frozen_step8b_sha256.json` is the baseline for a Step 8C verifier.

**Known flake, not from this step:** `tests/step6c-track-check.js` sometimes fails at "No suggestions have been submitted yet" (it reads the page while it still says "Loading suggestions…"). It fails the same way on the untouched 8A zip; rerun it.

## 5. Open questions for the owner

1. Apply on approval, or a separate "apply" step the approver triggers? (Decides the 8C design above.)
2. Must a rejection carry a note? An approval?
3. What should happen to an approved suggestion that has gone stale: refuse, or let the approver re-confirm?
4. The 30-minute fixed session may be short for long review batches.

## 6. Not done

Applying anything to the official records, a note field, real-Sheet deployment and check, real phones and other browsers (Safari, Firefox), approval of the 23 held-back groups. Step 8C was not started.
