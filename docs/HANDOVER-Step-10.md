# Handover — Step 10 complete (final deployment-readiness review)

Earlier handovers: `docs/HANDOVER-Step-02.md` … `-09B.md` (`-09B` is the previous one). Rules that still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker. **Nothing has been deployed, published or shared; no permissions were changed.**

## 1. What Step 10 did

Reviewed the project for launch: files complete (10 `.gs`, `index.html`, `css/`, 7 `js/` files, every file the page loads exists); schema docs (`docs/DATABASE_SCHEMA.md`) match `Code.gs` for all five tabs, names and order; public files hold no secrets or personal data; the Apps Script project holds only the 12 approved groups' data; the backend loads and answers in any file order. **No critical issue found; no code changed.** Two documentation fixes: README install list now names all ten `.gs` files (it omitted `Apply.gs`), and `docs/SETUP_AND_DEPLOYMENT.md` points to the new checklist. Added `DEPLOYMENT_CHECKLIST.md` (25 numbered launch steps), `tools/verify_step10.py`, `migration/frozen_step10_sha256.json`; 9B handover moved to `docs/`.

## 2. What you must do to launch

Follow `DEPLOYMENT_CHECKLIST.md` top to bottom (details in `DEPLOYMENT.md`). The ones that cannot be skipped: new approver password (never the Step 7A one); paste all ten `.gs`; set `APPROVER_PASSWORD` as a Script property; deploy as Execute as Me / Anyone; put the `/exec` URL in `js/config.js`; upload only `index.html`, `css/`, `js/`; run the live test (steps 14–21) before announcing.

## 3. Open decisions and risks

1. **Apply gap (since 9A):** approving in the page does not update `ResearchGroups` / `Members`; no Apply button, no tested manual procedure. Launch as "collect and review" or build it first (with preview of how free text is read, and applied/unapplied display).
2. Consent / data-protection for publicly visible contact details.
3. Accepted risks in `SECURITY_TEST_REPORT.md` (shared password, lock-out and rate-limit can be abused to annoy, framing, 30-minute session).
4. Everything was tested only against an imitation of Google Sheets / Apps Script; the live test is the first real run, so expect to fix small real-world differences.

## 4. Re-running checks

`python3 -I tools/verify_step10.py` (current verifier; older `verify_step*.py` check older file text and fail on purpose). `node tests/step9b-security-simulation.js`, `node tests/step9a-integration-browser.js` (Playwright), `node tests/step*-simulation.js` (the Step 4/5 ones rewrite `migration/simulation_results.json` and `tests/fixtures/list_response.json`: restore afterwards). To search all files for your real password: `APPROVER_PASSWORD_TO_CHECK='…' python3 -I tools/verify_step10.py` (never write it in a file).
