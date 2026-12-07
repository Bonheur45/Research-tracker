# Handover — Step 8E3 complete (apply member detail corrections), for Step 8E4

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md` … `-08E2.md`; `-08E2` is the previous one). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval.

## 1. What 8E3 does (backend only)

The approver-only action **`apply`** (`POST {action:"apply", token, suggestionId}`, `apps-script/Apply.gs`) now also applies **`MEMBER_CORRECT`** suggestions: a correction of an existing member's **name** and/or **registration number**. Only `Apply.gs` changed in the Apps Script project (`Code.gs`, `Decide.gs` and the other files are byte-identical to 8E2; no front-end file changed). Topic, supervisor and comment suggestions behave exactly as before.

Requirements, as built and tested:

| Requirement | How |
|---|---|
| 1. Only `APPROVED` | Status checked inside the lock from a fresh read; `PENDING` / `REJECTED` → `NOT_APPROVED`. |
| 2. Member found by Member ID | The suggestion's stored `Target Member ID` (written by the server when the suggestion was made, never sent by the browser). It must be a valid ID, in `Members` exactly once, in the suggestion's group, and `Active` TRUE; otherwise `MEMBER_NOT_FOUND` (or `DATABASE_UNAVAILABLE` if the ID is listed twice). |
| 3. Session verified on the backend | `approverRequireToken_` is the first statement (before the ID is validated) and again once the lock is held. POST only. |
| 4. Member ID and Group ID preserved | The only `Members` columns ever written are `Name` and `Reg No` of that one row. `Member ID`, `Group ID`, `Is Leader`, `Position`, `Active` are never written. Verified by byte comparison. |
| 5. No duplicate application | Marker = `ActivityLog` row `SUGGESTION_APPLIED`, looked up inside the lock before anything else is planned. Tested: same session, new login, two racing requests. |
| 6. Marked only after success | Order: `Members` cells → group cells → `Updated At` → `Version` (last) → marker row. A failure at any cell or at the marker puts every written cell back (Members **and** group), leaves no marker, and the same suggestion can be applied later. |
| 7. Unrelated records unchanged | Every other member row, group row, and the `Suggestions`, `Config`, `Form Responses 1` tabs are byte-identical afterwards (write counters too). The applied suggestion stays `APPROVED`. |

Also:
- **Stale checks.** The group's `Version` must equal the suggestion's `Base Version` (`STALE_VERSION`). `Members` has no version column, so the suggestion's stored `Old Value` (member name and registration number at submission) must still match the member row (`STALE_MEMBER`); this catches a hand edit of the sheet.
- **The group row is also touched**: `Updated At` and `Version` + 1, as for every type, so older suggestions for the group go stale and the list refreshes. Reply: the usual fields plus `memberId`; `changed` lists `Member Name`, `Member Reg No`, and `Leader Name` / `Leader Reg No` when those were corrected.
- **Leader copy.** `ResearchGroups` repeats the leader's name and registration number. If the corrected member is the leader, `Leader Name` / `Leader Reg No` are corrected too **only if** they held the same value as the member row (case, spacing and invisible characters ignored); a different value there is left alone. Without this the "Team leader" box would keep the old value.
- **Reading the free text** (`applyParseMemberCorrection_`): one registration number (5–15 digits, separators space / hyphen allowed, **stored as digits only**, like every number in the record) and a name (what is left after the number, labels such as `Reg No:` and filler words such as `correct`, `spelling`, `to`, `please` are removed; max 200 characters; no digits). Only parts found are written. Two different numbers, stray digits, an email, a too long / short value, nothing recognisable, no change at all → `BAD_DATA`. A name that differs only in capital letters **is** a correction. A number another active member of the group already has → `BAD_DATA`. The same number in another group is allowed.
- The migrated data holds a few invisible characters in names; the server removes them from corrected names (the corrected name is cleaner than the old one).

## 2. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| Only `MEMBER_CORRECT` is applied. `MEMBER_ADD`, `MEMBER_REMOVE` and the legacy `MEMBER_NAME` / `MEMBER_REG` stay `UNSUPPORTED_TYPE`. | Scope of 8E3; the form only ever produces `MEMBER_CORRECT`. | — |
| Name = whatever is left of the text. A stray word at the start or end could be dropped (e.g. "Name") or kept (e.g. "n/a"). | No reliable rule exists for free text. | Show the reading to the approver first (below). |
| Registration number stored as digits only. | All 48 migrated numbers are 9 digits. | Keep as typed. |
| Group `Version` is bumped by a member correction. | Same stale-version logic as all types. | — |
| Leader copy kept in step only when it was in step. | Avoid overwriting a separate record. | Always sync, or never. |

## 3. For Step 8E4: what you inherit

1. **Still no page button and no `Api` wrapper for `apply`.** An `APPROVED` suggestion stays unapplied until something sends the request. The "approved, not yet applied" wording in `Decide.gs` and `review.js` is true for every type.
2. **No preview** of how a supervisor text (8E2) or a member correction text (8E3) will be read; the reading is only in the reply and in the `ActivityLog` Before / After. A safe UI needs a read-only preview action (same parsing, no writes) or a confirmation showing the parsed values first. This is still the main risk.
3. The page cannot tell applied from unapplied: `Review.gs` / `Track.gs` do not read `ActivityLog`.
4. Not applicable yet: `MEMBER_ADD` and `MEMBER_REMOVE` (adding needs a new Member ID, `Position`, `Active`; removing sets `Active` FALSE and must keep a leader).
5. Reusable in `Apply.gs`: `applyLoadMember_`, `applyPlanMember_`, the plan-then-write structure with put-back across two tabs.

## 4. Checks run before delivery

Node simulations all pass: 25, 18, 19, 62, 18, 24, 37, 30, 20, 23, 26 (`step8e1`, one check reworded because member correction is now applicable), 25 (`step8e2`) and **25 new** (`tests/step8e3-apply-member-correction-simulation.js`: the parser on many spellings and refusals, tokens, pending / rejected / add / remove refused, name only, reg only, both, capital-letter-only correction, leader with and without a matching group copy, non-leader never touching the leader copy, duplicate number, unreadable / unchanged stored data, member not found / other group / removed, stale member, stale version, double apply, race, rollback on a failing 2nd cell / Version / marker, damaged tabs, write counts, everything unrelated byte-identical, earlier types still apply). I temporarily broke `Apply.gs` fifteen ways (member of another group, removed member, no stale-member check, duplicate number, leader sync wrong either way, no rollback, case-only ignored, writing Group ID, duplicate apply, stale applied, two numbers, stray digits, no first token check); every one was caught after I added two tests for the two the first version missed. `python3 -I tools/verify_step8e3.py` passes. Running the Step 4 and 5 simulations rewrites `migration/simulation_results.json` and `tests/fixtures/list_response.json`; both were restored. No browser test (no front-end change). **Run `verify_step8e3.py`**: the 8E2, 8E1 and 8D verifiers pin `Apply.gs` / older files and fail on purpose. `migration/frozen_step8e3_sha256.json` is the baseline for Step 8E4.

**Deploy:** docs section U (replace `Apply.gs`, new deployment version). **Not tried on the real Sheet / Google**: everything was tested offline.

## 5. Not done

Any page change or button, preview, member add / remove, showing applied state, real-Sheet deployment. Step 8E4 was not started.
