# Handover — Step 8F complete (approval workflow verified), for Step 9

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md` … `-08E5.md`; `-08E5` is the previous one). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval.

## 1. What 8F did

Reviewed and tested the whole suggestion workflow (submit → approver login → approve / reject → apply) for all six types. **Nothing in the project needed fixing**; no `.gs`, `js/`, `index.html` or `css/` file changed (byte-identical to 8E5, checked by `python3 -I tools/verify_step8f.py`). Added: `tests/step8f-workflow-simulation.js` (22 checks), `TEST_REPORT.md` (the nine requirements, all PASS), `tools/verify_step8f.py`, `migration/frozen_step8f_sha256.json`, `docs/HANDOVER-Step-08E5.md`. The README status line was updated.

## 2. State of the system you inherit

- Backend complete: `suggest` (public), `unlock` / `decide` / `apply` (approver only). All six types apply: topic, supervisor, comment, member correction, member addition, member removal. Rejections and pending suggestions never touch official records. Each applied change writes one `SUGGESTION_APPLIED` row to `ActivityLog` (Timestamp, Suggestion ID, Group ID, Before, After, Result) as the last step; failures put everything back and leave no marker.
- **Everything was tested offline only** (in-memory imitation of Sheets). Deploying and trying it on the real Sheet with test suggestions is still open: `docs/SETUP_AND_DEPLOYMENT.md` sections V–W (replace `Apply.gs`, new deployment version).

## 3. Open items (none started, none required by 8F)

1. **No page button and no `Api` wrapper for `apply`.** An `APPROVED` suggestion stays unapplied until something sends `POST {action:"apply", token, suggestionId}`.
2. **No preview of how free text will be read** (supervisor, member correction, member addition). See `TEST_REPORT.md`, observation 1: filler words ("new", "corrected", "name", trailing "supervisor") are dropped from names, so a name can be shortened without warning. A read-only preview, or a confirmation showing the parsed values, is the safe fix if a UI is built.
3. The page cannot tell applied from unapplied suggestions: `Review.gs` / `Track.gs` do not read `ActivityLog`.
4. Error codes a UI would have to word: `NOT_APPROVED`, `ALREADY_APPLIED`, `STALE_VERSION`, `STALE_MEMBER`, `MEMBER_NOT_FOUND`, `ALREADY_REMOVED`, `LEADER_REMOVAL`, `DUPLICATE_REG_NO`, `GROUP_NOT_FOUND`, `BAD_DATA`, `UNSUPPORTED_TYPE`, `BUSY`, `UNAUTHORIZED`, `DATABASE_UNAVAILABLE`, `SERVER_ERROR` (list at the top of `Apply.gs`).
5. Decisions from 8E5 still awaiting your review: leaders cannot be removed; a removed member is never re-activated; removing the last non-leader is allowed.
6. Older verifiers (`tools/verify_step8e4.py` and earlier `verify_step8e*.py`) check older `Apply.gs` text and fail on purpose. Use `tools/verify_step8f.py`. If you run the Step 4 / 5 simulations, restore `migration/simulation_results.json` and `tests/fixtures/list_response.json` afterwards (the verifier checks them).

## 4. Checks run before delivery

All Node simulations pass (25, 18, 19, 62, 18, 24, 37, 30, 20, 23, 26, 25, 25, 20, 12 and the new 22). `python3 -I tools/verify_step8f.py` passes. Browser (Playwright) checks not re-run: no page file changed. Step 9 was not started.
