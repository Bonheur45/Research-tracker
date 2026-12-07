# Handover — Step 8E5 complete (apply approved member removals), for Step 8F

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md` … `-08E4.md`; `-08E4` is the previous one). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval.

## 1. What 8E5 does (backend only)

The approver-only action **`apply`** (`POST {action:"apply", token, suggestionId}`, `apps-script/Apply.gs`) now also applies **`MEMBER_REMOVE`** suggestions. Only `Apply.gs` changed in the Apps Script project (`Code.gs`, `Decide.gs`, `Suggest.gs` and every other `.gs` file are byte-identical to 8E4; no front-end file changed). Topic, supervisor, comment, member-correction and member-addition suggestions behave exactly as before. **All six suggestion types can now be applied.**

| Requirement | How |
|---|---|
| 1. Only `APPROVED` | Status read fresh inside the lock; `PENDING` / `REJECTED` → `NOT_APPROVED`. |
| 2. Member found by Member ID | The suggestion's `Target Member ID` is looked up in `Members` (same group only). Unknown / malformed / other group → `MEMBER_NOT_FOUND`. Names are never used to find a member. |
| 3. `Active` → `FALSE`, record kept | The only cell written on `Members` is `Active` of that one row (`TRUE` → `FALSE`). No row is deleted, cleared or inserted. |
| 4. Member ID and Group ID preserved | Neither (nor Name, Reg No, Is Leader, Position) is written. The browser sends only token + suggestion ID. |
| 5. Same member never removed twice | A member whose `Active` is not TRUE → `ALREADY_REMOVED` (`fields.memberId`, `fields.groupId`), nothing written, no marker. |
| 6. Same suggestion never applied twice | Marker = `ActivityLog` row `SUGGESTION_APPLIED`, looked up inside the lock before anything is planned. Tested: same session, new login, racing request. |
| 7. Marked only after the update | Order: `Active` → group `Updated At` → `Version` (commit) → marker row last. If any step fails, every written cell (Active included) is put back, no marker is left, and the same suggestion can be applied later. Tested for a failed Active write, a failed Version write and a failed marker write. |
| 8. Approver session on the backend | `approverRequireToken_` is the first statement and is repeated once the lock is held. POST only. |

Reply: the usual fields plus `memberId`; `changed` is `["Member Active"]`. `ActivityLog` Before = `{memberId, name, regNo, active:"TRUE", version}`, After = same with `active:"FALSE"` and `version`+1. The `Suggestions` row stays `APPROVED`. The group row gets `Updated At` and `Version` + 1 (older suggestions for the group go stale; the list refreshes). `Suggestions`, `Config` and `Form Responses 1` receive no write. The list cache is cleared, so the dashboard stops showing the member at once.

## 2. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| **A group's leader cannot be removed** (`LEADER_REMOVAL`): refused when `Is Leader` is TRUE or the member's number equals the group's `Leader Reg No`. | Removing the leader would leave a group without one; choosing a successor is a different change. (8E4's handover noted a removal "must keep a leader".) | Allow it, or add a "new leader" step. |
| A removal needs the member's stored name / registration number to be unchanged since the suggestion was made (`STALE_MEMBER`), as for a correction. | Stops a removal being applied to a record someone has since edited. | Drop the check. |
| A removal's proposed text (`New Value`) is not used. | The form sends none for a removal. | — |
| The group's `Version` + 1 and `Updated At` are set, like every type. | Consistent staleness rules. | — |
| The last non-leader member can be removed (the group keeps its leader). | No rule asked for a minimum size. | Add a minimum. |
| A removed member is never re-activated by this step. | Out of scope (would be a new "rejoin" type). | — |

## 3. For Step 8F: what you inherit

1. **Still no page button and no `Api` wrapper for `apply`.** An `APPROVED` suggestion stays unapplied until something sends the request (`js/api.js` and `js/review.js` are untouched).
2. **No preview** of how free text will be read (supervisor, member correction, member add). It appears only in the reply and the `ActivityLog`. A safe UI needs a read-only preview action (same parsing, no writes) or a confirmation showing the parsed values first. A removal needs no parsing: the member is already stored with the suggestion.
3. The page cannot tell applied from unapplied suggestions: `Review.gs` / `Track.gs` do not read `ActivityLog`.
4. Error codes the page will have to word for the approver: `NOT_APPROVED`, `ALREADY_APPLIED`, `STALE_VERSION`, `STALE_MEMBER`, `MEMBER_NOT_FOUND`, `ALREADY_REMOVED`, `LEADER_REMOVAL`, `DUPLICATE_REG_NO`, `GROUP_NOT_FOUND`, `BAD_DATA`, `UNSUPPORTED_TYPE`, `BUSY`, `UNAUTHORIZED`, `DATABASE_UNAVAILABLE`, `SERVER_ERROR` (full list at the top of `Apply.gs`).
5. Old verifiers are step-specific: `tools/verify_step8e4.py` (and earlier `verify_step8e*.py`) check the then-current `Apply.gs` text and now fail on purpose. Use `tools/verify_step8e5.py`.

## 4. Checks run before delivery

All Node simulations pass: `step2` (25), `step4` (18), `step5` (19), `step6b` (62), `step6c` (18), `step7a` (24), `step7b` (37), `step8b` (30), `step8c` (20), `step8d` (23), `step8e1` (26), `step8e2` (25), `step8e3` (25), `step8e4` (20) and **12 new** (`tests/step8e5-apply-member-removal-simulation.js`: happy path with row-by-row comparison of every other member / group / tab, PENDING / REJECTED / unknown / malformed IDs, tokens (bad, logged out, expired under the lock, GET), never twice (same session, new login, race), already-removed member, leader refused, member of another group / unknown ID / changed member / stale version, missing group, damaged Old Value and damaged tab headers, three roll-back failures with retry, write counts and cache, topic change still applies). Four older tests (`step8e1`–`step8e4`) had one assertion changed: member removal is no longer expected to be `UNSUPPORTED_TYPE`; a hand-edited legacy type (`MEMBER_NAME`) is used instead. `python3 -I tools/verify_step8e5.py` passes. The browser (Playwright) checks were not re-run: no page file changed.

**Deploy:** docs section W (replace `Apply.gs`, new deployment version). **Not tried on the real Sheet / Google**: everything was tested offline.

## 5. Not done

Any page change or button, preview, showing applied state, re-activating a removed member, real-Sheet deployment. Step 8F was not started.
