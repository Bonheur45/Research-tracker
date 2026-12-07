# Handover — Step 9A complete (final integration check), for Step 9B

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md` … `-08F.md`; `-08F` is the previous one). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval. **Nothing has been deployed.**

## 1. What 9A did

Drove the real page against the real Apps Script code (Google imitated in memory) through the ten integration checks. Result in `TEST_REPORT.md`: 9 pass, check 7 passes at the backend but not from the page (finding F1). **No integration error was found, so no `.gs`, `js/`, `index.html` or `css/` file changed** (byte-identical to 8F, checked by `python3 -I tools/verify_step9a.py`). Added: `tests/step9a-integration-browser.js` (17 checks), `TEST_REPORT.md`, `tools/verify_step9a.py`, `migration/frozen_step9a_sha256.json`, and `docs/HANDOVER-Step-08F.md` / `docs/TEST_REPORT-Step-08F.md` (the previous versions). README status line updated.

## 2. State of the system you inherit

- Page: dashboard, search, group details, Suggest a Change (all 6 types), Track Suggestions, Approver Login / Logout, Approver Dashboard with Approve / Reject (+ rejection note). All work end to end against the backend.
- Backend: `list`, `suggestions`, `suggest` (public); `unlock`, `approverLogout`, `approverList`, `approverDetail`, `decide`, `apply` (approver token required, checked first and again under the lock).
- Rejected and pending suggestions never change records. `Form Responses 1` receives zero writes. Re-running the migration after changes leaves records untouched; the integrity check passes after applied changes.
- **Everything was tested offline only** (in-memory Sheets). Setup of the real Sheet: `docs/SETUP_AND_DEPLOYMENT.md` (the `.gs` files to paste include `Apply.gs`; sections V–W for apply).

## 3. Open items for Step 9B (none started)

1. **F1 — close the apply gap (the main one).** An approved suggestion is never applied from the page: there is no `Api.approverApply` wrapper and no button; `review.js` and the Approve confirmation text still say the record "is not updated yet". Decide how: an **Apply** button on an `APPROVED` suggestion, or applying as part of Approve. Either needs the page to show the server's apply message and the error codes below.
2. **F2 — preview of how free text will be read** (supervisor, member correction, member addition) before anything is applied; filler words ("new", "corrected", "name", trailing "supervisor") are dropped from names silently. Do this together with F1.
3. **F3 — applied vs unapplied** is not visible: `Review.gs` / `Track.gs` do not read `ActivityLog` (`SUGGESTION_APPLIED` is the marker).
4. Error codes a page would have to word: `NOT_APPROVED`, `ALREADY_APPLIED`, `STALE_VERSION`, `STALE_MEMBER`, `MEMBER_NOT_FOUND`, `ALREADY_REMOVED`, `LEADER_REMOVAL`, `DUPLICATE_REG_NO`, `GROUP_NOT_FOUND`, `BAD_DATA`, `UNSUPPORTED_TYPE`, `BUSY`, `UNAUTHORIZED`, `DATABASE_UNAVAILABLE`, `SERVER_ERROR` (top of `Apply.gs`).
5. Decisions from 8E5 still awaiting your review: leaders cannot be removed; a removed member is never re-activated; removing the last non-leader is allowed.
6. Still untested on the real Google Sheet and on a real phone. Deployment (new Apps Script project, `APPROVER_PASSWORD` Script property, `API_URL`, hosting) was explicitly not started.

## 4. How to re-run the checks

- `node tests/step9a-integration-browser.js [screenshot-dir]` (needs Playwright/Chromium) — the full end-to-end check.
- `node tests/step*-simulation.js` — all 16 backend simulations. The Step 4 and 5 ones rewrite `migration/simulation_results.json` and `tests/fixtures/list_response.json`: restore them afterwards (the verifier checks).
- `node tests/<name>-check.js` — earlier page checks (Playwright).
- `python3 -I tools/verify_step9a.py` — the current verifier. Older `verify_step8e*.py` / `verify_step8f.py` check older file text and fail on purpose.
