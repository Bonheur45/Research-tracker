# Handover — Step 6B complete, for Step 6C

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md`, `-03A`, `-03B`, `-03C`, `-04`, `-05`, `-06A`). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval, and **a suggestion never changes `ResearchGroups` or `Members`** (only an approver's approval will, in Step 9).

## 1. Read this first: what is and is not done

- **Built (6B):** submitting the Suggest a Change form now saves a suggestion in the `Suggestions` tab.
  - Backend: new `apps-script/Suggest.gs` (POST `action: "suggest"`). `Code.gs` changed in two places (see section 4).
  - Frontend: `Api.submitSuggestion()` in `js/api.js`; `js/suggest.js` sends the form and shows "Suggestion submitted" (with the Suggestion ID and date) or a clear error.
- **Not yet connected to your real Sheet.** I cannot reach it. Everything was tested offline: the real `Suggest.gs` against an in-memory imitation of Google Sheets (62 checks) and the real page in Chromium against a fake of the web-app URL (52 checks). Google's own behaviour (the script lock, `CacheService`, the redirect on POST, response time, quotas) and real phones are untested. **To go live:** add `Suggest.gs`, replace `Code.gs`, **redeploy as a new version**, then follow `docs/SETUP_AND_DEPLOYMENT.md` section K (send one test suggestion and check the three things listed there). Earlier checks still stand: `?action=list` should return 12 groups / 48 members.
- **Not built, on purpose (Step 6C and later):** anything that reads, lists, approves or rejects suggestions; approver sign-in; any change to an official record; "pending" badges.
- **Still held back (unchanged):** 23 groups / 89 members are not imported, so only the 12 imported groups can be chosen in the form.

## 2. What happens when a suggestion is submitted

1. **Browser (6A):** the form is validated (required fields, lengths, member picker, same-as-current, duplicate registration number). Invalid forms are never sent.
2. **Browser:** `Api.submitSuggestion` POSTs `{ action:"suggest", requestId, type, groupId, baseVersion, targetMemberId, field, proposedChange, explanation }` (Content-Type `text/plain`, no preflight). If the network fails or times out it waits 1.5 s and sends **once more with the same `requestId`**. Errors the server answers with are never retried.
3. **Server (`Suggest.gs`), before touching a sheet:** validates the body again (types must be text, `baseVersion` a whole number ≥ 1, `requestId` 8–64 characters `A-Za-z0-9_-`, the type, field, member and length rules); strips invisible/control characters. Messages come back per field (`error.fields`: `group`, `type`, `member`, `change`, `reason`).
4. **Server, under one script lock (`CONFIG.LOCK_WAIT_MS`):** reads `Suggestions`, then reads (never writes) `ResearchGroups` and `Members`:
   - same `requestId` → returns the **original** result (`replayed: true`), no new row; same `requestId` for a different group/type → `REQUEST_ID_REUSED`;
   - group exists (`GROUP_NOT_FOUND`); `baseVersion` equals the group's current Version (`STALE_VERSION`); target member belongs to the group and is `Active` (`MEMBER_NOT_FOUND`);
   - topic or comment identical to the current one, or a registration number already in the group, is refused (`VALIDATION`);
   - an identical `PENDING` suggestion for the same group/type/member is refused (`DUPLICATE`);
   - at most **20 suggestions per 10 minutes from everyone together** (`RATE_LIMITED`) and at most **25 `PENDING` per group** (`TOO_MANY_PENDING`) — `SUGGEST_LIMITS` in `Suggest.gs`. There is no per-person limit because the form collects no identity (see section 5).
5. **Server, write:** one row appended to `Suggestions`, then one row to `ActivityLog` (`SUGGESTION_SUBMITTED`, the Suggestion ID, group, type; no suggestion text). If the log row fails the suggestion is still saved (logged to the Apps Script log). Then the reply `{ ok, suggestionId, status:"PENDING", submittedAt, groupId, replayed }`.
6. **Browser:** shows "Suggestion submitted … waiting for review. The group's official record has not been changed.", a summary, and "Suggest another change" / "Close".

What the row holds (no column was added): `Suggestion ID` `S-00001`, `S-00002` … (next number under the lock) · `Request ID` · `Group ID` · `Type` · `Target Member ID` (member changes only) · `Field` (`member`/`topic`/`supervisor`/`comments`) · `Old Value` JSON read by the server from the sheet (empty for `MEMBER_ADD`) · `New Value` JSON `{"proposedChange":…,"explanation":…}` · `Base Version` · `Status` `PENDING` · `Submitted At` (server clock) · `Decided At` and `Decision Note` empty. Columns are text-formatted, so a visitor's `=…` stays text. Full description: `docs/DATABASE_SCHEMA.md`.

## 3. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| **Database structure unchanged** (13 `Suggestions` columns, `SCHEMA_VERSION` still 1). | The brief: keep the structure unless necessary. | — |
| **Added `MEMBER_CORRECT`** to `SUGGESTION_TYPES` (the integrity check's allowed list); `MEMBER_NAME`/`MEMBER_REG` stay valid but the public form and endpoint do not use them (the server refuses them from the page). | The form has one "Correct member details" type with free text. The only change is one word in an allowed list, no structure. | Split the form type into name/registration number and use the old two types. |
| **Explanation stored inside `New Value` JSON** with the proposed change. | No Explanation column exists; adding one needs a schema version bump and upgrade step. | Add a column in a later, planned schema upgrade. |
| **`Old Value` is read by the server, never taken from the browser.** | The approver must see what was really on record. | — |
| **No requester name/contact; rate limit is global**, not per person. | The brief did not ask for identity; nothing identifies a person without sign-in. A determined person can still send many suggestions within the limits; they only ever add `PENDING` rows. | Add an optional contact field (frontend + a place to store it, e.g. inside `New Value`) in Step 6C or later. |
| **Suggestion ID format `S-00001`** (sequential, max + 1). | Short and readable for the approver. Rows deleted by hand can leave gaps or reuse the number if the highest row is deleted. | Use a random ID if you ever need non-reuse. |
| **Stale-version rule is strict:** any approval that bumped the group's Version makes older forms fail with `STALE_VERSION`; the page reloads the groups, keeps the visitor's text and asks them to check and resubmit. | Prevents a suggestion based on outdated information. The list is cached up to 60 s on the server, so the refresh can show old data for a minute. | Relax later if it annoys users. |
| **Remove a member:** the proposed-change text is optional. | The chosen member is the change. | — |

## 4. Files

| File | Change |
|---|---|
| `apps-script/Suggest.gs` | **New.** Validation, lock, idempotency, checks, the two appends. |
| `apps-script/Code.gs` | `doPost` calls `submitSuggestion_(body)` for `suggest` (`unlock`, `approverList`, `decide` still `NOT_IMPLEMENTED`); `MEMBER_CORRECT` added to `SUGGESTION_TYPES`; one header comment. Nothing else. |
| `js/api.js` | `Api.submitSuggestion` (retry once on network failure, same `requestId`). |
| `js/suggest.js` | Sends the form; busy state; success screen; error handling (field errors, stale version, network, other); "Suggest another change". |
| `index.html`, `css/style.css` | Success screen wording and style; `aria-busy` on the form. |
| `tests/step6b-suggest-simulation.js` | **New.** 62 checks on the real `Suggest.gs`: all six types, replay, every invalid input, stale version, inactive member, limits, damaged headers, busy lock, and proof that the official tabs get zero writes and stay byte-identical. |
| `tests/step6b-form-check.js` | **Replaces** `tests/step6a-form-check.js`. 52 Chromium checks (desktop and 375 px phone): validation, the POST payload, success, server errors, stale version, network retry, unreachable server, slow server/double tap. |
| `tools/verify_step6b.py`, `migration/frozen_step6a_sha256.json` | **New.** 22 checks (replace `verify_step6a.py` and `frozen_step5_sha256.json`): 12 older files byte-identical; `Suggest.gs` writes only Suggestions and ActivityLog; Status always `PENDING`; structure unchanged; the page's only write is `Api.submitSuggestion`; no data or secrets in the frontend. |
| `tests/lib/fake-sheets.js`, `tests/step5-list-simulation.js` | `Suggest.gs` is loaded; `suggest` is no longer expected to be `NOT_IMPLEMENTED`. |
| `tools/verify_step5.py` | No longer freezes `docs/DATABASE_SCHEMA.md` (updated on purpose). |
| `docs/DATABASE_SCHEMA.md`, `docs/SETUP_AND_DEPLOYMENT.md` (section K), `README.md`, `docs/HANDOVER-Step-06A.md` (previous handover) | Updated / added. |

Checks run before delivery: `node tests/step2-database-simulation.js` (25), `step4-migration-simulation.js` (18), `step5-list-simulation.js` (19), `step6b-suggest-simulation.js` (62), `NODE_PATH=$(npm root -g) node tests/browser-check.js` (32), `step6b-form-check.js` (52), `python3 -I tools/verify_step4.py`, `verify_step5.py`, `verify_step6b.py`. Running the Step 4 and Step 5 simulations rewrites `migration/simulation_results.json` and `tests/fixtures/list_response.json` (timestamps); both were restored, and `verify_step5.py` / `verify_step6b.py` fail if they differ, so restore them from the zip after running those simulations.

## 5. What Step 6C could do (proposal; confirm the scope with the owner)

The brief for 6C was not given. Natural next pieces, none started:

1. **Check on the real deployment first** (section K): one test suggestion, three checks. Also run the integrity check.
2. Optional hardening/polish: an optional requester contact field; a `pending` count per group in `action=list` (small backward-compatible change to `List.gs`, bumps the cache key); a read-only count for the owner in the Sheet menu.
3. **Not 6C unless the owner says so:** approver password (Step 8) and the review queue / approve-reject (Steps 9), which are the only code allowed to change `ResearchGroups`/`Members`; approval must re-check `Base Version` and bump the group's `Version`.

**Parallel owner work (not Step 6):** deploy and check `?action=list` returns 12 groups / 48 members; the 23 held-back groups still need the owner's answers (`review/decisions_template.csv`, rows 13 and 18 first) and the row 4 parser fix (decision G6).

## 6. Not done

Real-Sheet deployment and check of `suggest`, real phones and other browsers (Safari, Firefox), any reading/approval of suggestions, approver sign-in, requester contact, per-person rate limiting, any approval of the 23 held-back groups. Step 6C was not started.
