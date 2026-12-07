# Handover — Step 8E4 complete (apply approved member additions), for Step 8E5

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md` … `-08E3.md`; `-08E3` is the previous one). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval.

## 1. What 8E4 does (backend only)

The approver-only action **`apply`** (`POST {action:"apply", token, suggestionId}`, `apps-script/Apply.gs`) now also applies **`MEMBER_ADD`** suggestions. Only `Apply.gs` changed in the Apps Script project (`Code.gs`, `Decide.gs`, `Suggest.gs` and every other `.gs` file are byte-identical to 8E3; no front-end file changed). Topic, supervisor, comment and member-correction suggestions behave exactly as before.

| Requirement | How |
|---|---|
| 1. Only `APPROVED` | Status read fresh inside the lock; `PENDING` / `REJECTED` → `NOT_APPROVED`. |
| 2. Correct group in `Members` | One row appended to `Members` with the suggestion's own `Group ID`; the group must exist in `ResearchGroups` (`GROUP_NOT_FOUND`) and its `Version` must equal the suggestion's `Base Version` (`STALE_VERSION`). |
| 3. Unique Member ID, existing format | `M-` + (highest number in `Members`, removed members included, + 1), 5 digits (`M-00001` style). Checked not already present. Computed inside the lock from a fresh read. |
| 4. Group ID preserved | Copied from the suggestion row; the browser sends only token + suggestion ID. No group column is written except `Updated At` and `Version` + 1. |
| 5. Duplicate registration numbers | Digits-only comparison against **every** `Members` row (any group, active **or removed**) and every group's `Leader Reg No` → `DUPLICATE_REG_NO` (reply `fields` give the group and, for a member row, the Member ID). Nothing written. |
| 6. Never applied twice | Marker = `ActivityLog` row `SUGGESTION_APPLIED`, looked up inside the lock before anything is planned. Tested: same session, new login, two racing requests. |
| 7. Marked only after insertion | Order: new `Members` row → group `Updated At` → `Version` (commit) → marker row last. If the update or the marker fails, the group cells are put back and the new row is **blanked** (the next append reuses it), no marker is left, and the same suggestion can be applied later with the same Member ID. |
| 8. Approver session on the backend | `approverRequireToken_` is the first statement and is repeated once the lock is held. POST only. |

New row: `Is Leader` FALSE, `Position` = the group's highest `Position` + 1 (removed members count; 1 for an empty group), `Active` TRUE. Reply: the usual fields plus `memberId`; `changed` is `["New Member"]`. `ActivityLog` After = `{memberId, name, regNo, position, version}`. The `Suggestions` row stays `APPROVED`. Unrelated rows, groups and tabs are byte-identical afterwards; `Suggestions`, `Config` and `Form Responses 1` receive no write.

## 2. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| A new member needs a **name and a registration number** in the proposed text (read with the 8E3 rules, plus a leading "add / register / include" is ignored). Otherwise `BAD_DATA`. | `Reg No` is optional in the schema, but without it requirement 5 cannot be checked. | Allow name-only additions (then no duplicate check is possible). |
| Duplicate check includes **removed** members and group `Leader Reg No` copies. | "Within the database" read literally; a removed member who rejoins must be handled by hand. | Compare active members only. |
| A new member is never the leader; the group's leader fields are untouched. | Changing leader is a different change. | — |
| Group `Version` + 1 and `Updated At` are set, like every type. | Older suggestions for the group go stale; list refreshes. | — |
| A `MEMBER_ADD` row with a `Target Member ID` is refused (`BAD_DATA`). | The form never produces one; it would indicate a hand edit. | — |
| Position = highest + 1, not "count + 1". | Avoids a clash when a removed member holds the top position. | — |

## 3. For Step 8E5: what you inherit

1. **Still no page button and no `Api` wrapper for `apply`.** An `APPROVED` suggestion stays unapplied until something sends the request.
2. **No preview** of how free text will be read (supervisor, member correction, member add). The reading appears only in the reply and the `ActivityLog`. A safe UI needs a read-only preview action (same parsing, no writes) or a confirmation showing the parsed values first.
3. The page cannot tell applied from unapplied: `Review.gs` / `Track.gs` do not read `ActivityLog`.
4. Not applicable yet: **`MEMBER_REMOVE`** (still `UNSUPPORTED_TYPE`; it would set `Active` FALSE and must keep a leader).
5. Reusable in `Apply.gs`: `applyLoadAdd_`, `applyParseMemberAddition_`, the plan-then-write structure with put-back across two tabs (`addedRow` blanking for an appended row).
6. Old verifiers are step-specific: `tools/verify_step8e3.py` (and `verify_step8e2.py`, which already failed before this step) check the then-current `Apply.gs` text and now fail on purpose. Use `tools/verify_step8e4.py`.

## 4. Checks run before delivery

All Node simulations pass: `step2`, `step4` (18), `step5` (19), `step6b` (62), `step6c` (18), `step7a` (24), `step7b` (37), `step8b` (30), `step8c` (20), `step8d` (23), `step8e1` (26), `step8e2` (25), `step8e3` (25) and **20 new** (`tests/step8e4-apply-member-addition-simulation.js`: the text parser, tokens (bad, logged out, expired under the lock, GET), pending / rejected / remove refused, the happy path with byte comparison of every other row / group / tab, never twice (same session, new login, race), unique IDs (gaps, removed member holding the highest ID, ten in a row), duplicate numbers (same group, other group, separators, removed member, leader copy, same person in two groups), unreadable / incomplete proposals, missing group, stale version, three roll-back failures with retry, damaged tabs, write counts, unrelated records unchanged, earlier types still apply). Three older tests (`step8e1`, `step8e2`, `step8e3`) had one assertion changed: `MEMBER_ADD` is no longer expected to be refused; `MEMBER_REMOVE` is used instead. `python3 -I tools/verify_step8e4.py` passes.

**Deploy:** docs section V (replace `Apply.gs`, new deployment version). **Not tried on the real Sheet / Google**: everything was tested offline.

## 5. Not done

Any page change or button, preview, member remove, showing applied state, real-Sheet deployment. Step 8E5 was not started.
