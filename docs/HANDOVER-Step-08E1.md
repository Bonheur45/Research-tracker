# Handover — Step 8E1 complete (apply approved research topic changes), for Step 8E2

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md` … `-08D.md`; `-08D` is the previous one). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval.

## 1. What 8E1 does (backend only)

New approver-only action **`apply`** in `apps-script/Apply.gs` (`Code.gs` only gained its route). `POST {action:"apply", token, suggestionId}`.

| Requirement | How |
|---|---|
| Find `APPROVED` topic suggestions | The request names one suggestion ID; it must have Status `APPROVED` and Type `TOPIC`. Other statuses → `NOT_APPROVED`; other types → `UNSUPPORTED_TYPE` (nothing written). There is no "apply all". |
| Update the group's topic | The proposed topic is read from the suggestion row (`New Value` → `proposedChange`, cleaned, 1–1000 characters), never from the request. It is written to `Topic` of the one `ResearchGroups` row with that Group ID, together with `Updated At` = server time and `Version` + 1 (written last). |
| Group ID preserved | The `Group ID` column is never written (tested: row identical except Topic, Version, Updated At). |
| Never applied twice | Marker = an `ActivityLog` row `SUGGESTION_APPLIED` for the ID. It is looked up inside the script lock from a fresh read; found → `ALREADY_APPLIED`. If `ActivityLog` cannot be read, nothing is applied. Tested: same session, new login, two racing requests, hand-reset Status. |
| Marked applied only after success | Order: Topic → Updated At → Version → marker row. If a group write fails, nothing is marked and the group is unchanged; if the marker row fails, Topic / Updated At / Version are put back exactly and the request fails (`SERVER_ERROR`), so it can be retried. |
| Session verified on the backend | `approverRequireToken_` is the first statement (before the ID is even validated) and again once the lock is held. POST only (`GET ?action=apply` → `UNKNOWN_ACTION`). |
| Everything else unchanged | Never writes `Suggestions` (the applied suggestion stays `APPROVED`, others keep their Status / date / note), `Members`, `Config`, `Form Responses 1`, any other group or column. Tested by byte comparison and write counters. |

Also: a **stale** suggestion (group `Version` ≠ suggestion `Base Version`) is refused (`STALE_VERSION`), not applied. The public list cache (`LIST_CACHE_KEY`) is removed after a successful apply so the dashboard shows the new topic at once. Reply: `{ok, suggestionId, groupId, type:"TOPIC", appliedAt, previousVersion, version, recordsChanged:true, message}`. Error codes are listed at the top of `Apply.gs`.

**Files changed:** `apps-script/Apply.gs` (new), `apps-script/Code.gs` (route + one comment line), `tests/lib/fake-sheets.js` (loads `Apply.gs`), `tests/step8e1-apply-simulation.js` (new), `tools/verify_step8e1.py` and `migration/frozen_step8e1_sha256.json` (new), README, `docs/SETUP_AND_DEPLOYMENT.md` (section S), `docs/DATABASE_SCHEMA.md`, `docs/HANDOVER-Step-08D.md` (previous handover). **No front-end file changed** (`index.html`, `css/`, `js/` are byte-identical to 8D); `Decide.gs` is untouched.

## 2. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| Separate `apply` action; `decide` is unchanged. | `decide` refuses non-`PENDING` rows and was proven in 8B–8D; approving still only records. | Make `decide` apply as well (then already-approved rows still need this action). |
| "Applied" marker is the `ActivityLog` row, no new column. | Schema stays at `SCHEMA_VERSION` 1. | Add a `Suggestions` column in a planned schema upgrade. |
| Stale suggestion is refused, not flagged or force-applied. | Never overwrite a newer record. | Add an "apply anyway" confirmation in 8E2 (needs a server flag). |
| `Version` + 1 and `Updated At` are written with the topic. | Required for the stale check (other suggestions for the group go stale after one is applied) and for the list. | — |
| Topic identical to the current one → `BAD_DATA`, nothing applied. | A no-op would bump `Version` for nothing. | Allow and mark applied. |
| No request-ID replay, as in `decide`. A lost reply is answered by `ALREADY_APPLIED` on a retry. | The marker already prevents a double apply. | — |

## 3. For Step 8E2: what you inherit

1. **Nothing in the page calls `apply`.** There is no `Api.approverApply` and no button. An `APPROVED` topic suggestion therefore stays unapplied until something sends the request. The "approved, not yet applied" wording in `Decide.gs` messages and `review.js` is still true for every type.
2. The page cannot yet tell an applied suggestion from an unapplied one: `Review.gs` / `Track.gs` do not read `ActivityLog`. A UI will need that (a read-side change in `Review.gs`, token-protected) or can rely on the `ALREADY_APPLIED` reply.
3. Not applied (still `UNSUPPORTED_TYPE`): `COMMENT`, `SUPERVISOR`, `MEMBER_ADD`, `MEMBER_REMOVE`, `MEMBER_CORRECT` (and legacy `MEMBER_NAME` / `MEMBER_REG`). Member changes still need the owner's decision on how free text becomes `Members` rows.
4. Reusable in `Apply.gs`: the lock + fresh-read + marker pattern, the put-back on failure, `applyProposedTopic_`.
5. Still open from before: show the rejection note anywhere? Session fixed at 30 minutes.

## 4. Checks run before delivery

Node simulations all pass: 25 (step 2), 18, 19, 62, 18, 24, 37, 30, 20, 23, and **26 new** (`tests/step8e1-apply-simulation.js`: invalid/expired/mid-lock tokens, bad IDs, pending/rejected/other types refused, the apply itself, Group ID preserved, byte-identical other tabs and rows, marker row, list cache, double apply and race, stale, bad data, damaged tabs, three injected write failures with rollback, busy lock, text kept as text, write counts). I temporarily broke `Apply.gs` eight ways (no token check, no re-check, no marker check, no stale check, any status, any type, altered text, no rollback); the simulation caught each. `python3 -I tools/verify_step8e1.py` passes. Running the Step 4 and 5 simulations rewrites `migration/simulation_results.json` and `tests/fixtures/list_response.json`; both were restored. No browser test was run or needed (no front-end change). Older verifiers guard older states; `verify_step8d.py` now fails on purpose where it pins `Code.gs`, `fake-sheets.js` and the docs. **`verify_step8e1.py` is the one to run.** `migration/frozen_step8e1_sha256.json` is the baseline for a Step 8E2 verifier.

**Deploy:** docs section S (add `Apply.gs`, replace `Code.gs`, new deployment version). **Not tried on the real Sheet / Google**: everything was tested offline (the real `.gs` files against in-memory imitations of Google's services).

## 5. Not done

Any page change or button, applying other suggestion types, showing applied state, real-Sheet deployment and check. Step 8E2 was not started.
