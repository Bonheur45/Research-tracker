# Handover — Step 8E2 complete (apply supervisor and comment updates), for Step 8E3

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md` … `-08E1.md`; `-08E1` is the previous one). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval.

## 1. What 8E2 does (backend only)

The existing approver-only action **`apply`** (`POST {action:"apply", token, suggestionId}`) in `apps-script/Apply.gs` now handles three types: `TOPIC` (8E1), **`SUPERVISOR`** and **`COMMENT`**. Only `Apply.gs` changed in the Apps Script project (`Code.gs`, `Decide.gs` and the other files are byte-identical to 8E1). The apply was refactored into "plan which cells to write, then write them", so the safety rules are one shared code path for all three types.

Shared rules (all tested for the new types): the approver token is checked first and again inside the lock; the suggestion must be `APPROVED`; the Group ID is never written; applying twice is refused (`ALREADY_APPLIED`, marker = `ActivityLog` row `SUGGESTION_APPLIED`, looked up inside the lock); a stale suggestion (group `Version` ≠ `Base Version`) is refused; the marker is written only after the group row was updated, and any failure puts every written cell back; `Suggestions`, `Members`, `Config`, `Form Responses 1` and all other groups are never written; the list cache is cleared on success. Each apply writes the planned cells, then `Updated At`, then `Version` + 1 (last). The reply is as in 8E1 plus `changed: [column names]`.

| Type | Writes | Notes |
|---|---|---|
| `COMMENT` | `Group Comments` = the proposed text (1–1000 characters, line breaks kept, a leading `=` stays text) | Adds a first comment or **replaces** the existing one (the form has no "append"). Same as current → `BAD_DATA`. |
| `SUPERVISOR` | Only the parts found in the free text: `Supervisor Email`, `Supervisor Phone`, `Supervisor Name` | See below. `Original Supervisor Text` is never changed. |

**How the supervisor free text is read** (`applyParseSupervisor_`): one email address (regex), one phone number (7–15 digits, kept as typed), and the **name** = what is left after emails, phone numbers, labels (`Name:`, `Email:`, `Tel`, `Phone`, …) and filler words (`new`, `change`, `to`, `is`, `please`, …) are removed, max 200 characters. A part that is not found is left unchanged. Two different emails, two different phones, a number over 15 digits, nothing recognisable, or no change at all → `BAD_DATA`, nothing written. If a name is written while `Supervisor Status` is `NOT_YET`, the status becomes `ASSIGNED` (email or phone alone do not change the status).

## 2. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| Supervisor text is parsed on the server; ambiguity is refused. | The form has one free-text box, not three fields. | Change the form to three fields in a later step (new suggestion format). |
| The name is "whatever is left". A stray word could become the name (e.g. "n/a"). | No reliable rule exists; filler words are stripped. | The 8E3 page should show the reading before applying (below). |
| `Supervisor Status` NOT_YET → ASSIGNED when a name is written. | Otherwise the record would hold a name but say "not yet". | Remove the three lines in `applyPlan_`. |
| A comment suggestion replaces the old comment. | One text field per group. | Append instead (changes `applyPlan_` only). |
| Status/phone/email comparisons: email case-insensitive, phone by digits, name case-insensitive. | Avoid no-op applies that bump `Version`. | — |

## 3. For Step 8E3: what you inherit

1. **Still no page button and no `Api` wrapper for `apply`.** An `APPROVED` suggestion stays unapplied until something sends the request. The "approved, not yet applied" wording in `Decide.gs` and `review.js` is still true for every type.
2. **No preview.** The approver cannot see how a supervisor text will be read before applying; the reading is only in the reply (`changed`) and in the `ActivityLog` Before / After. A safe UI needs a read-only "preview" action (same parsing, no writes) or a confirmation that shows the parsed name / email / phone first. This is the main risk of 8E2.
3. The page cannot tell applied from unapplied: `Review.gs` / `Track.gs` do not read `ActivityLog`.
4. Still `UNSUPPORTED_TYPE`: `MEMBER_ADD`, `MEMBER_REMOVE`, `MEMBER_CORRECT` (and legacy `MEMBER_NAME` / `MEMBER_REG`). Member changes need the owner's decision on turning free text into `Members` rows.
5. Reusable: `applyPlan_` (one branch per type), `applyProposedText_`, the put-back and marker pattern.

## 4. Checks run before delivery

Node simulations all pass: 25, 18, 19, 62, 18, 24, 37, 30, 20, 23, 26 (`step8e1`, one check reworded because comment and supervisor are now applicable) and **25 new** (`tests/step8e2-apply-supervisor-comment-simulation.js`: the parser on many spellings and refusals, tokens, pending / rejected / member refused, comment add / replace / bad data, supervisor with all three parts, email only, phone only, name only, status rules, two emails refused, no change refused, byte comparison of everything unrelated, double apply, race, stale, rollback on a failing 3rd cell / Version / marker, damaged tabs, write counts). I temporarily broke `Apply.gs` eleven ways (multiple emails or phones accepted, status rules wrong, no rollback, member types applied, duplicate apply, stale applied, Original text written, comment altered, and the 8E1 ones); every one was caught. `python3 -I tools/verify_step8e2.py` passes. Running the Step 4 and 5 simulations rewrites `migration/simulation_results.json` and `tests/fixtures/list_response.json`; both were restored. No browser test (no front-end change). **Run `verify_step8e2.py`**: `verify_step8e1.py` (and `verify_step8d.py`) pin `Apply.gs` / older files and fail on purpose. `migration/frozen_step8e2_sha256.json` is the baseline for Step 8E3.

**Deploy:** docs section T (replace `Apply.gs`, new deployment version). **Not tried on the real Sheet / Google**: everything was tested offline.

## 5. Not done

Any page change or button, preview, member changes, showing applied state, real-Sheet deployment. Step 8E3 was not started.
