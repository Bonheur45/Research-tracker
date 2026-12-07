# Step 8F — Test report: suggestion approval workflow

**Result: all nine checks pass. No defect was found in the project, so no product file was changed in this step.** Every `.gs` file, every file in `js/`, `index.html` and `css/` is byte-identical to Step 8E5 (`python3 -I tools/verify_step8f.py` proves it). Step 8F only adds one test, this report, the verifier and the handover.

**How it was tested:** `tests/step8f-workflow-simulation.js` (22 checks) drives the real actions `suggest` → `unlock` → `decide` → `apply` for all six suggestion types against in-memory imitations of Google Sheets, script properties, cache and lock, and inspects the sheets afterwards. **Not tested on the real Sheet / Google Apps Script**, and no page button exists for `apply`, so the workflow was driven through the backend only. The Playwright browser checks were not re-run (no page file changed).

| # | Requirement | Result | Evidence |
|---|---|---|---|
| 1 | Approved topic change updates the correct group | PASS | Topic written to the suggestion's group only; the other 11 groups and all members byte-identical; `Version` + 1. |
| 2 | Approved supervisor and comment changes work | PASS | Supervisor name, email and phone read from free text and written; comment (line break kept) written; only that group changes. |
| 3 | Member corrections work | PASS | Name and registration number of the one member row change; every other member row identical. |
| 4 | Member additions work | PASS | One new `Members` row (next `M-` ID, correct Group ID, active, not leader); no other row changes. |
| 5 | Member removals set `Active` to FALSE | PASS | Only `Active` of that row changes; row, Member ID, Group ID, name kept. |
| 6 | Rejected suggestions never change official records | PASS | All six types: records identical after rejection; a rejected suggestion cannot be applied or approved afterwards; only the rejection log row is added. A PENDING suggestion cannot be applied either. |
| 7 | Suggestions cannot be applied twice | PASS | All six types: second apply (same session and new login) → `ALREADY_APPLIED`, no write, exactly one marker; an applied suggestion cannot be approved or rejected again. |
| 8 | Failed updates are not marked applied | PASS | For all six types, an injected failure while writing `Version` and another while writing the marker row both leave records and log exactly as before, no marker, status still `APPROVED`; the retry then applies once. |
| 9 | Every successful change is logged | PASS | One `SUGGESTION_APPLIED` row per change with timestamp (equal to the group's `Updated At`), Suggestion ID, Group ID, Before (old value, version) and After (new value, version + 1), Result `APPLIED`; the earlier `SUGGESTION_APPROVED` row precedes it. |

Also confirmed: decide and apply refuse bad tokens; a suggestion made before another change to the same group is refused as `STALE_VERSION` and a fresh one then applies; after the run Member IDs and Group IDs are unique and every marker belongs to an `APPROVED` suggestion.

**Regression:** all earlier simulations still pass — step2 (25), step4 (18), step5 (19), step6b (62), step6c (18), step7a (24), step7b (37), step8b (30), step8c (20), step8d (23), step8e1 (26), step8e2 (25), step8e3 (25), step8e4 (20), step8e5 (12) and the new step8f (22).

## Observations (behaviour as designed, not fixed — for your decision)

1. **Free-text filler words are dropped from names.** While writing the test, "Corrected Name, 810000001" applied only the number (both words are filler words), "New Person Test" became "Person Test", and a supervisor "Dr Test Supervisor" became "Dr Test". The reply and log show exactly what was written, but nothing warns the approver beforehand. A real name containing such a word (for example "New…", "Name…") would be shortened silently. A read-only preview before applying (already listed in earlier handovers) would remove this risk.
2. **Log content by type.** For a member addition `Before` holds only the version (nothing existed before); for a supervisor change `Before` / `After` hold only the parts that changed. This is by design.
3. Fixture names contain invisible characters (U+2060); matching and writing handle them.
