# Handover — Step 9B complete (security check, deployment guide), for Step 10

Earlier handovers: `docs/HANDOVER-Step-02.md` … `-09A.md` (`-09A` is the previous one). Rules that still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval. **Nothing has been deployed, no permissions changed, nothing published.**

## 1. What 9B did

Security-tested the real backend and frontend against the seven requirements (`SECURITY_TEST_REPORT.md`, 28 new attack-style checks in `tests/step9b-security-simulation.js`) — all pass. **One real problem found and fixed (S1):** the approver password from the Step 7A brief was reconstructable from 12 verifier scripts and one test (written in pieces), contradicting the README. Pieces removed; verifiers now take the password to search for from the environment variable `APPROVER_PASSWORD_TO_CHECK`. **That password must be treated as compromised and replaced.** No `.gs`, `js/`, `index.html` or `css/` file changed (checked by `python3 -I tools/verify_step9b.py`). Added: `DEPLOYMENT.md`, `SECURITY_TEST_REPORT.md`, `tools/verify_step9b.py`, `migration/frozen_step9b_sha256.json`; 9A files moved to `docs/`; `docs/SETUP_AND_DEPLOYMENT.md` section F corrected (the folder must not be published whole); README status updated.

## 2. Must be resolved before launch (full wording in `SECURITY_TEST_REPORT.md`)

1. New strong approver password (never the old one).
2. Real-account tests (`DEPLOYMENT.md` section 7): `=`-text stored as plain text, live login / lock-out / logout, GET of approver actions gives `UNKNOWN_ACTION`.
3. Publish only `index.html`, `css/`, `js/` (the rest holds personal data of all 35 groups).
4. The apply gap (9A F1): approving never updates records from the page; there is no button, no `Api` wrapper, no tested manual procedure. Decide: launch like that, or build it first (with the free-text preview F2 and the applied/unapplied display F3).
5. Confirm consent / data-protection fit for publicly showing contact details.
6. Web app access = Execute as Me / Anyone; limit who can edit the spreadsheet (they can read the Script properties).

## 3. State of the system you inherit

Page and backend complete and mutually tested (17 browser integration checks, 28 security checks, 16 simulations, 7 page checks). Only the Google side is untested. Accepted risks (shared password, global lock-out and rate-limit can be abused to annoy, no `frame-ancestors`, 30-minute cache session) are listed in the security report.

## 4. Suggested Step 10 (your call; none started)

Deploy following `DEPLOYMENT.md` and run section 7 on the real Sheet; then (if wanted) the apply button + preview (F1–F3); then any fixes the real run reveals.

## 5. Re-running checks

`node tests/step9b-security-simulation.js`, `node tests/step9a-integration-browser.js` (Playwright), `node tests/step*-simulation.js` (the Step 4/5 ones rewrite `migration/simulation_results.json` and `tests/fixtures/list_response.json`: restore them afterwards), `python3 -I tools/verify_step9b.py` (older `verify_step*.py` check older file text and fail on purpose). To search all files for your real password: `APPROVER_PASSWORD_TO_CHECK='…' python3 -I tools/verify_step9b.py` (do it with the new one; never write it into a file).
