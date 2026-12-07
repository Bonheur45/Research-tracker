# Handover — Step 5 complete, for Step 6

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md`, `-03A`, `-03B`, `-03C`, `-04`). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval.

## 1. Read this first: what is and is not done

- **Built:** the read-only Research Groups dashboard.
  - Backend: `apps-script/List.gs` adds `GET ?action=list`. `Code.gs` changed in three places only (the `list` branch of `doGet` and two comments).
  - Frontend: `index.html`, `css/style.css`, `js/api.js` (`Api.listGroups()`), `js/dashboard.js`.
- **Not yet connected to your real Sheet.** I cannot reach it. Until you (a) have run the Step 4 import on the real Sheet, (b) added `List.gs` and redeployed the web app, and (c) pasted the `/exec` URL into `js/config.js`, the page shows "NOT CONNECTED" (no URL) or "No research groups have been added yet" (empty database). Steps: `docs/SETUP_AND_DEPLOYMENT.md`, section I. **Before building on this, check on the real deployment that `?action=list` returns 12 groups and 48 members.** The Step 4 handover asked the same of the import: check the `MIGRATION_REPORT` row in `ActivityLog`, or the integrity check.
- **Tested offline only.** The real `List.gs` ran against an in-memory imitation of Google Sheets, and the real page ran in Chromium (desktop 1280 px, phone 375 px) against a fake of the web-app URL. Google's own behaviour (permissions, `CacheService`, web-app deployment, response time with the real Sheet) and real phones are untested.
- **Still held back (unchanged):** 23 groups / 89 members are not imported, so the dashboard shows 12 groups / 48 members. The page cannot say "12 of 35" without exposing held-back data; say so if you want a fixed note.
- **Not built, on purpose:** suggestion forms, any write, approver sign-in or password, changes to the database structure. `Form Responses 1` and the migration code are untouched.

## 2. What the dashboard does

| Requirement | How |
|---|---|
| View all migrated groups | One plain row per group (topic, group ID, leader, member count, supervisor), ordered by Group ID. |
| Search | One box. Matches leader, **any member's name**, registration number, research topic, supervisor name and Group ID. Case-, accent- and spacing-insensitive. Several words must all match (in any order, across fields). A registration number can be typed with or without spaces. When the match is on a member, the row shows "Member: name (reg no.)". |
| Open a group | Click or tap a row: a dialog with team leader (reg. no., email, phone), members with registration numbers (leader tagged), research topic, proposed supervisor (email, phone), group comments. Close with the button, Esc, a click outside, or Back. The address becomes `…/index.html#RG-0001`, so a group can be linked to directly. On a phone the dialog fills the screen. |
| Totals | "Groups" and "Members" in the header (counted from the loaded data). |
| Retrieval | Only `Api.listGroups()` → `GET ?action=list`. Nothing about any group is in the frontend (`tools/verify_step5.py` searches for the 190 approved names, IDs, emails, phones and registration numbers and finds none). |
| Read-only | The page sends no POST and has no edit, suggest or approver control. |

Behaviour decisions to review:

- **Removed from the page:** the "Approver Access" button, the "Suggest an Edit" dialog shell and their script tags. They did nothing (shells from Step 1) and the brief asked for simple navigation. `js/suggest.js` and `js/approver.js` are kept unchanged for Steps 7–8; re-add the script tags then.
- **Refresh:** every 60 s (`REFRESH_INTERVAL_MS`) while the tab is visible, and when the tab becomes visible again. The search text and an open group are kept. If a refresh fails the last data stays on screen and the status says "UPDATE FAILED – SHOWING LAST DATA". The server also caches the list for 60 s, so a sheet edit can take up to about two minutes to show.
- **Display cleaning only (the data is not changed):** invisible characters and no-break spaces (rows 10, 23) are removed for display and search; a single line break inside a topic is shown as a space (the Step 4 data has "…Brain Injury \nPatients…"); a blank line stays a paragraph break. Registration numbers are shown as stored.
- **Contacts:** email becomes a `mailto:` link only if it looks like an email; a phone becomes a `tel:` link only if it has at least 7 digits (the `+250<nbsp>726…` number works). Anything else is shown as text. A blank value shows "Not provided"; a blank supervisor shows "No supervisor proposed yet." (the 5 `NOT_YET` groups).
- **Errors:** a damaged or missing tab returns one error, `DATABASE_UNAVAILABLE` ("The research data cannot be read right now. Please tell the tracker owner."), and **no partial data**; the technical detail goes only to the Apps Script log. The page shows the message with "Try again".
- **Design:** the Step 1 green-and-white tokens, no gradients, no cards (plain rows with thin dividers), one dialog, no inline styles (the Content Security Policy is unchanged).

## 3. What `action=list` returns (and never returns)

`{ ok, generatedAt, counts:{groups,members}, groups:[{ groupId, leader{name,email,phone,regNo}, topic, supervisor{name,email,phone,status}, comments, version, members:[{memberId,name,regNo,isLeader,position}] }] }`

Only `Active = TRUE` members, ordered by Position; groups ordered by Group ID. It never returns the `Original … Text` columns, Source Row, timestamps, Suggestions, ActivityLog, Config or `Form Responses 1`. It never writes. Headers of both tabs are checked first. Contact details are public by the standing decision. `version` is included because Step 6 needs it (stale-suggestion check).

## 4. Files

| File | Change |
|---|---|
| `apps-script/List.gs` | **New.** The list endpoint. Add it to the Apps Script project. |
| `apps-script/Code.gs` | `doGet` calls `listGroups_()`; two comments. |
| `index.html`, `css/style.css`, `js/api.js`, `js/dashboard.js` | Rewritten/extended for the dashboard. |
| `tests/step5-list-simulation.js`, `tests/lib/fake-sheets.js`, `tests/fixtures/list_response.json` | **New.** 19 checks on `List.gs`; the fixture is its real output, used only by the browser test. |
| `tests/browser-check.js` | **New.** 32 Chromium checks (needs Playwright). |
| `tests/step2-database-simulation.js` | One assertion updated: `action=list` used to be `NOT_IMPLEMENTED`, now it is `DATABASE_UNAVAILABLE` on a database that is not set up (the test also loads `List.gs`). |
| `tools/verify_step5.py`, `migration/frozen_step4_sha256.json` | **New.** 12 checks: proves 51 Step 4 files are byte-identical and the dashboard rules hold. |
| `tools/verify_step4.py` | Stops comparing the four dashboard files with Step 3C (they were replaced on purpose). |
| `docs/SETUP_AND_DEPLOYMENT.md` (section I), `README.md`, `docs/HANDOVER-Step-04.md` (the previous handover) | Updated / added. |

Checks run before delivery: `node tests/step2-database-simulation.js` (25), `node tests/step4-migration-simulation.js` (18), `node tests/step5-list-simulation.js` (19), `NODE_PATH=$(npm root -g) node tests/browser-check.js` (32), `python3 -I tools/verify_step4.py` (16), `python3 -I tools/verify_step5.py` (12). Running the Step 4 simulation rewrites `migration/simulation_results.json` (timestamps); restore it if you want the file byte-identical.

## 5. What Step 6 should implement (server side of suggestions; no forms, no approver)

Per the plan in `Code.gs`: **`doPost` action `suggest`**. Do not build the forms (Step 7), the password (Step 8) or the review queue (Step 9).

1. Validate the body for the seven types in `SUGGESTION_TYPES` (`MEMBER_ADD`, `MEMBER_REMOVE`, `MEMBER_NAME`, `MEMBER_REG`, `TOPIC`, `SUPERVISOR`, `COMMENT`): group exists, target member belongs to the group and is active, lengths and formats, `baseVersion` equals the group's current `Version`, sensible limits.
2. Idempotency: `requestId` (the frontend already creates one) is unique in `Suggestions`; a retry replays the original result and never makes a second row.
3. One script lock (`CONFIG.LOCK_WAIT_MS`), a simple rate limit per requester, and one append to `Suggestions` with Status `PENDING` plus an `ActivityLog` row. **A suggestion never changes `ResearchGroups` or `Members`.**
4. Decide with the owner whether `action=list` should also return pending counts (the original plan had a "pending suggestion" badge). That would be a small, backward-compatible addition to `List.gs`; the dashboard does not need it yet.
5. Tests: extend the in-memory simulation (`tests/lib/fake-sheets.js`) for valid and invalid suggestions, retry with the same `requestId`, stale `baseVersion`, and proof that the approved tabs are unchanged.

**Parallel owner work (not Step 6):** the 23 held-back groups still need the owner's answers (`review/decisions_template.csv`, rows 13 and 18 first) and the row 4 parser fix (decision G6) before a later migration pass.

## 6. Not done

Real-sheet import and deployment check, any approval of the 23 held-back groups, suggestion backend and forms, approver sign-in, review queue, tests on real phones, Step 6.
