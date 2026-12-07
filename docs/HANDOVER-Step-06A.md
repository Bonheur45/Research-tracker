# Handover — Step 6A complete, for Step 6B

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md`, `-03A`, `-03B`, `-03C`, `-04`, `-05`). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval, a suggestion never changes `ResearchGroups` or `Members`.

## 1. Read this first: what is and is not done

- **Built (6A):** the **Suggest a Change** form, frontend and validation only.
  - `index.html`: "Suggest a Change" button beside the search box, and the form dialog.
  - `js/suggest.js`: rewritten (it was a Step 1 shell). All form logic.
  - `js/dashboard.js`: small hooks (see section 4). `css/style.css`: form styles.
- **Nothing is sent and nothing is saved.** `SUBMISSION_ENABLED = false` in `js/suggest.js`. A valid form shows a "Your suggestion is ready — nothing has been sent or saved" summary. There is no network call in `suggest.js` (verified by `tools/verify_step6a.py` and by a browser test that records every request).
- **Not built, on purpose (Step 6B and later):** the `suggest` endpoint in Apps Script, `Api.submitSuggestion`, writing to the `Suggestions` tab, rate limiting, approver sign-in, review queue. No Apps Script file changed in 6A.
- **Still the same as Step 5:** the dashboard is not connected to the real Sheet until the owner deploys and sets `API_URL`; 12 of 35 groups are imported (23 held back). The form only offers the groups the dashboard has loaded, so it needs a live `?action=list` to be usable. It was tested against the Step 5 fixture, in Chromium only (desktop 1280 px, phone 375 px with touch). Real phones are untested.

## 2. What the form does

| Requirement | How |
|---|---|
| 1. Select research group | A dropdown of the loaded groups, "RG-0001 · topic (shortened)". Opening the form from a group's details ("Suggest a change to this group", at the bottom of the details) pre-selects that group. |
| 2. Type of change | Dropdown with the six types, in the requested order: Add a member · Remove a member · Correct member details · Update research topic · Update supervisor details · Add or update group comments. |
| 3. Proposed change | One text box (max 1000). Its label and hint change with the type. For **remove** and **correct**, a "Which member?" dropdown appears (the group's active members). A grey "current" box shows what is on record (topic, supervisor, comments, members, or the chosen member). |
| 4. Short explanation | One text box, 10–500 characters, with a live counter. |
| 5. Submit | Validates everything, focuses the first problem, shows messages under each field. A valid form shows the "ready" summary (with "Back to the form" and "Close"). |

Validation (all in `suggest.js`, `CHECK`): group and type required; member required for remove/correct; proposed change required (3–1000 characters, must contain letters or numbers); explanation required (10–500, must contain letters). Extra rules: topic or comment identical to the current one is rejected; for "add a member", a registration number already in the group is rejected. Invisible and control characters are removed before checking. Errors appear on submit, and on leaving a field that has text; an error clears as the field is fixed.

Behaviour decisions to review:

- **Remove a member:** the proposed-change text is **optional** (the chosen member is the change). The explanation is still required.
- **"Correct member details" is one type** with a member picker and free text. The Step 2 schema has two types for this (`MEMBER_NAME`, `MEMBER_REG`). See the decision in section 5.
- **No requester field** (name, email or phone of the person suggesting). The brief did not ask for one. Without it the approver cannot ask a follow-up question, and the Step 6 plan wanted "a simple rate limit per requester". See the decision in section 5.
- **No data loss by accident:** tapping outside the form does nothing; Escape and Cancel ask "Discard this suggestion?" only when text has been typed. The 60 s dashboard refresh neither wipes the form nor re-opens the group details.
- **Stale check ready:** the form remembers the group's `version` at the moment the group is chosen and puts it in the payload as `baseVersion`.
- **Mobile:** the form fills the screen on a phone; 16 px text in fields (no zoom on iPhone); fields and buttons at least 44–46 px tall; Cancel / Submit stay at the bottom while scrolling; no sideways scrolling (tested at 375 px).
- **Security:** visitor text goes onto the page only with `textContent` (a test types `<img onerror>` and checks it is shown as text); no inline styles; the Content Security Policy is unchanged. Client validation is for convenience only; the server must validate again.

## 3. The payload Step 6B receives

`Suggest.buildPayload()` returns (this is what 6B should post):

```
{ type, groupId, baseVersion, targetMemberId, field, proposedChange, explanation, requestId }
```

| `type` | `targetMemberId` | `field` | `proposedChange` |
|---|---|---|---|
| `MEMBER_ADD` | null | `member` | required: new member's name and registration number, free text |
| `MEMBER_REMOVE` | required (`M-#####`) | `member` | optional, may be empty |
| `MEMBER_CORRECT` | required | `member` | required: corrected name and/or registration number, free text |
| `TOPIC` | null | `topic` | required: the new topic |
| `SUPERVISOR` | null | `supervisor` | required: the new supervisor details, free text |
| `COMMENT` | null | `comments` | required: the comment or updated comment |

`baseVersion` is a number (the group's Version when it was chosen). `requestId` is 24 hex characters from `Api.newRequestId()`, created the first time the payload is built and **kept for the same form fill** (a retry reuses it); it is reset when the form is closed. Text fields are trimmed, with invisible/control characters removed and line breaks kept. The client does **not** send an old value: the server should read the current value itself for the `Old Value` column.

## 4. Files

| File | Change |
|---|---|
| `index.html` | "Suggest a Change" button (disabled until the groups load); the form dialog; `js/suggest.js` loaded. |
| `js/suggest.js` | **Rewritten.** The form. No network code. |
| `js/dashboard.js` | Five small changes: `Dashboard.getGroups()`; enables the button after a successful load; a "Suggest a change to this group" button in the group details; closing the details before opening the form; the backdrop click and Escape ignore the form dialog (the form asks first). Still no POST. |
| `css/style.css` | Form, button and notice styles; phone rules. |
| `tests/step6a-form-check.js` | **New.** 40 Chromium checks (needs Playwright). |
| `tools/verify_step6a.py`, `migration/frozen_step5_sha256.json` | **New.** 24 checks; proves 15 Step 5 files (all Apps Script code, `api.js`, `config.js`, schema, approved data, the older tests) are byte-identical and the form has no network call. |
| `tools/verify_step4.py`, `tools/verify_step5.py` | Stop comparing `js/suggest.js` with the old shell (it was replaced on purpose). |
| `README.md`, `docs/HANDOVER-Step-05.md` (the previous handover) | Updated / added. |

Checks run before delivery: `node tests/step2-database-simulation.js` (25), `node tests/step4-migration-simulation.js` (18), `node tests/step5-list-simulation.js` (19), `NODE_PATH=$(npm root -g) node tests/browser-check.js` (32, Step 5 dashboard, still passing), `NODE_PATH=$(npm root -g) node tests/step6a-form-check.js` (40), `python3 -I tools/verify_step4.py`, `verify_step5.py`, `verify_step6a.py`. Running the Step 4 and Step 5 simulations rewrites `migration/simulation_results.json` and `tests/fixtures/list_response.json` (timestamps); both were restored in this delivery, and the verifiers fail if they differ, so restore them (from the zip) after running those simulations.

## 5. What Step 6B should implement (server side and wiring; not approval)

Do **not** build the approver password (Step 8) or the review queue (Step 9).

1. **Decide with the owner first:**
   - **Member corrections:** keep one `MEMBER_CORRECT` type (add it to `SUGGESTION_TYPES` in `Code.gs`, and update `docs/DATABASE_SCHEMA.md` and the integrity check), or ask the visitor in the form which field (name or registration number) and keep `MEMBER_NAME` / `MEMBER_REG`. The first needs no form change.
   - **Requester contact:** add an optional name/email/phone field to the form and a column, or not. Rate limiting without it can only be global or by `requestId`.
2. Add `doPost` action `suggest` in Apps Script. Validate the payload against the six types above: group exists; `targetMemberId` belongs to the group and is active when required; lengths (3–1000 / 10–500) and characters; `baseVersion` equals the group's current `Version` (otherwise a clear "this group changed, please reload" error).
3. Idempotency: `requestId` unique in `Suggestions`; a retry replays the original result and never makes a second row.
4. One script lock (`CONFIG.LOCK_WAIT_MS`), a simple rate limit, one append to `Suggestions` with Status `PENDING`, plus an `ActivityLog` row. **A suggestion never changes `ResearchGroups` or `Members`.** Fill `Old Value` from the sheet, `New Value` as JSON from `proposedChange` and the explanation (the schema has no Explanation column: decide where it goes, e.g. inside the `New Value` JSON, or add a column with a schema-version change).
5. Frontend wiring: `Api.submitSuggestion(payload)` in `js/api.js` (reuse `post()` and the one safe retry with the same `requestId`); in `suggest.js` set `SUBMISSION_ENABLED = true`, replace the "ready" screen with a busy state on `#sg-submit`, a success message and a reset, and map server errors (`STALE_VERSION`, validation, rate limit, network) onto the form. Keep the form content on failure so nothing is lost. Update `tools/verify_step6a.py` (it asserts there is no network call in `suggest.js` and `SUBMISSION_ENABLED` is false) and the 6A browser test (it asserts "nothing is sent").
6. Tests: extend the in-memory simulation (`tests/lib/fake-sheets.js`) for valid and invalid suggestions, retry with the same `requestId`, stale `baseVersion`, and proof the approved tabs are unchanged. Add a browser test with a faked `suggest` reply.
7. Optional, with the owner: pending counts in `action=list` (a small backward-compatible change to `List.gs`).

**Parallel owner work (not Step 6):** deploy and check `?action=list` returns 12 groups / 48 members on the real Sheet; the 23 held-back groups still need the owner's answers (`review/decisions_template.csv`, rows 13 and 18 first) and the row 4 parser fix (decision G6).

## 6. Not done

Suggestion backend and real submission, requester contact, approver sign-in, review queue, tests on real phones or other browsers (Safari, Firefox), real-Sheet deployment check, any approval of the 23 held-back groups. Step 6B was not started.
