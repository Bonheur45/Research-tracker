# Step 9A — Integration test report

**Result: 9 of the 10 checks pass in full; check 7 passes at the backend but cannot be done from the page (finding F1, below).** No integration error was found, so **no product file was changed**: every `.gs` file, every file in `js/`, `index.html` and `css/` is byte-identical to Step 8F (`python3 -I tools/verify_step9a.py` proves it).

## How it was tested

New test `tests/step9a-integration-browser.js` (17 checks). It opens the **real page** in Chromium and sends every request to the **real Apps Script code** (`apps-script/*.gs`, loaded unchanged). Only Google is imitated (in-memory Sheets, script properties, cache, lock). Nothing on the page is mocked; all actions are real clicks and typing. Records are then read straight from the imitated sheets. The apply step has no page button, so it is sent to the backend with the token the page received at login.

**Not tested on the real Google Sheet / Apps Script / a real phone.** Nothing was deployed.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Dashboard shows the correct groups and members | PASS | 12 rows = exactly the 12 `ResearchGroups` IDs; totals 12 groups / 48 active members; status LIVE. |
| 2 | Search and group details | PASS | Search by leader reg no, member name, supervisor; no-match message; clearing restores all. Details show leader, supervisor, topic and all 4 members. |
| 3 | Submit and track suggestions | PASS | 7 suggestions submitted through the form (all 6 types): saved `PENDING` with correct group, type and base version. Track dialog lists them, never shows proposed text; status filter works. |
| 4 | Approver login / logout | PASS | Wrong password refused (field cleared); correct one opens the dashboard; **Log out** makes the server refuse the old token (`UNAUTHORIZED`) and the page asks for the password again. |
| 5 | Pending suggestions in the approval dashboard | PASS | Count and list correct, oldest first; details show proposed change, reason, current record. |
| 6 | Approve and Reject | PASS | Approve and Reject (with note) recorded through the page; pending count updates; decision date and note stored. |
| 7 | Approved changes update the correct records | **PARTIAL** | Backend: PASS for all 6 types (topic, supervisor, comment, member correction, addition, removal): only the right row changes, `Version` + 1, public page then shows the new topic. **Page: an approval never reaches the records — see F1.** |
| 8 | Rejected suggestions never modify records | PASS | Records byte-identical after rejection; `apply` on a rejected or a still-pending suggestion → `NOT_APPROVED`, nothing written. |
| 9 | ActivityLog records successful changes | PASS | Submit, approve, reject rows present; exactly one `SUGGESTION_APPLIED` per applied change (5 applied → 5 rows), none for rejected or pending. |
| 10 | `Form Responses 1` untouched | PASS | Snapshot byte-identical before and after; **zero writes** to that sheet. |

Extra cross-checks: `checkDatabaseIntegrity()` passes after real applied changes (49 members after an addition, unique IDs); **re-running the migration after changes leaves all records untouched**; no JavaScript errors in the page during the run.

**Regression:** all 16 Node simulations pass (25, 18, 19, 62, 18, 24, 37, 30, 20, 23, 26, 25, 25, 20, 12, 22) and all 7 earlier Playwright page checks pass (32, 52, 32, 51, 56, 50, 35 checks). The Step 4/5 simulations rewrite two fixture files; they were restored afterwards.

## Findings (not fixed — each needs your decision)

**F1 — Approving in the page does not update the records (the one real integration gap).** The Approve button records `APPROVED`; the page then says "the group's record has not been updated yet". `Api` has no `apply` wrapper and no page button calls the backend `apply` action, so an approved suggestion stays unapplied until something sends `POST {action:"apply", token, suggestionId}`. I did **not** wire this: it is new behaviour (a button or auto-apply), and it interacts with F2. It is the first item for Step 9B.

**F2 — Free text is read without a preview** (unchanged from 8F). Supervisor, member correction and member addition suggestions are parsed from free text, and filler words ("new", "corrected", "name") are dropped, so a name can be shortened silently. Matters as soon as F1 is closed.

**F3 — Applied vs unapplied is invisible in the page.** `Review.gs` / `Track.gs` do not read `ActivityLog`, so an `APPROVED` suggestion looks the same whether applied or not.

Housekeeping: older verifiers (`verify_step8e*.py`, `verify_step8f.py`) check older file text and fail on purpose now that the reports changed; use `tools/verify_step9a.py`. Earlier reports are kept as `docs/TEST_REPORT-Step-08F.md` and `docs/HANDOVER-Step-08F.md`.
