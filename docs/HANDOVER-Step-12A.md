# Handover — Step 12A complete (Google Sheet and Apps Script preparation guide)

Earlier handovers: `docs/HANDOVER-Step-02.md` … `-09B.md`, `-10.md` (previous one). Step 11 added `FINAL_VERIFICATION_REPORT.md` (package verified, PASS). Rules that still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker. **Nothing has been deployed, published or shared; no Google file, permission or property was created or changed.**

## 1. What Step 12A did

Reviewed `docs/SETUP_AND_DEPLOYMENT.md`, `DEPLOYMENT.md`, `docs/DATABASE_SCHEMA.md` and the backend, and wrote **`GOOGLE_SETUP.md`**: one numbered guide (17 steps, stops before Deploy) for the spreadsheet and Apps Script project. **No product code changed** (10 `.gs`, `index.html`, `css/`, 7 `js/` files byte-identical to Step 8F). Added `GOOGLE_SETUP.md`, `tools/verify_step12a.py`, `migration/frozen_step12a_sha256.json`; moved the Step 10 handover to `docs/HANDOVER-Step-10.md`.

## 2. Findings the guide rests on

- **Tabs/headers:** `Form Responses 1` (original) plus `ResearchGroups` (17 columns), `Members` (7), `Suggestions` (13), `ActivityLog` (7), `Config` (2). The guide's tables were generated from `Code.gs` `SCHEMA`; the verifier re-checks them. The five database tabs are created by **Set up / verify database**, not by hand.
- **Connection:** container-bound script (Extensions → Apps Script from the spreadsheet). `CONFIG.SPREADSHEET_ID` stays `""`; no ID is needed.
- **Script Properties:** exactly one to create, `APPROVER_PASSWORD` (value chosen by the owner; none is supplied). `APPROVER_LOGIN_STATE` is created by the script itself. No other property, key or setting exists in the backend. No `appsscript.json` change.
- **Password:** read only server-side from the Script property; in no file, sheet or `Config`; verified again (no password in any file, old Step 7A one absent).

## 3. What you must do next

1. Follow `GOOGLE_SETUP.md` steps 1–17 on your own Google account (use a copy first).
2. Answer the open launch decisions below.
3. Only then Step 12B: deployment (`DEPLOYMENT_CHECKLIST.md` steps 13–25).

## 4. Open decisions and risks (unchanged)

1. **Apply gap:** the backend has an `apply` action (`Apply.gs`, tested offline), but the page has no Apply button; approving in the page records `APPROVED` only and does not update `ResearchGroups` / `Members`. Launch as "collect and review" or build the button first.
2. Consent / data-protection for publicly visible contact details.
3. Accepted risks in `SECURITY_TEST_REPORT.md`.
4. Everything was tested only against an imitation of Google; `GOOGLE_SETUP.md` steps 9–15 are the first real run, so expect small real-world differences.

## 5. Re-running checks

`python3 -I tools/verify_step12a.py` (current verifier). `tools/verify_step10.py` now reports `HANDOVER.md` / its frozen hash as changed, because this handover replaced the Step 10 one; that is expected (older `verify_step*.py` check older file text). Simulations: `node tests/step*-simulation.js` (the Step 4/5 ones rewrite `migration/simulation_results.json` and `tests/fixtures/list_response.json`: restore afterwards).
