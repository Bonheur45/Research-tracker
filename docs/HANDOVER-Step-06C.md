# Handover — Step 6C complete, for Step 7

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md`, `-03A`, `-03B`, `-03C`, `-04`, `-05`, `-06A`, `-06B`). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval, and **a suggestion never changes `ResearchGroups` or `Members`** (only an approver's approval will, in Step 9).

## 1. Read this first: what is and is not done

- **Built (6C):** visitors can check submitted suggestions. A **Track Suggestions** button beside **Suggest a Change** opens a dialog listing every suggestion, newest first, with:
  - Suggestion ID (`S-00001`)
  - Research group (Group ID and its topic)
  - Type of change (same wording as the form)
  - Submission date
  - Status: `PENDING`, `APPROVED` or `REJECTED` (a word on a coloured tag, so colour is not the only signal)
  - Backend: new `apps-script/Track.gs` (`GET ?action=suggestions`). Frontend: `Api.listSuggestions()` in `js/api.js` and new `js/track.js`.
- **Read only, by construction.** The dialog has one button (Close), a search box and a status filter. `Track.gs` has no write call at all and never names a status value; it only reports what the Sheet holds. Nobody can approve, reject or edit anything from the page.
- **Not yet connected to your real Sheet.** I cannot reach it. Everything was tested offline: the real `Track.gs` (with the real `Suggest.gs` and migration) against an in-memory imitation of Google Sheets, and the real page in Chromium against a fake of the web-app URL. Google's own behaviour (permissions, response time with a large `Suggestions` tab) and real phones are untested. **To go live:** add `Track.gs`, replace `Code.gs`, **redeploy as a new version**, upload the website files, then follow `docs/SETUP_AND_DEPLOYMENT.md` section L (including opening `?action=suggestions` to confirm no suggestion text is in the reply).
- **Not built, on purpose:** approver sign-in, review queue, approve/reject, any change to an official record, "my suggestions" (there is no identity), "pending" badges on the group list, any change to `action=list`.
- **Still held back (unchanged):** 23 groups / 89 members are not imported (12 groups / 48 members are live). Until approval exists (Steps 8–9) every real suggestion stays `PENDING`; `APPROVED` / `REJECTED` appear only if the owner types them in the Sheet by hand (the tracker shows them as stored).

## 2. How it works

1. **Browser:** pressing Track Suggestions opens the dialog at once ("Loading suggestions…") and requests `GET ?action=suggestions`. The button is disabled while the page is not connected (`API_URL` empty). Opening the dialog again fetches again, so a suggestion just submitted shows up. Searching and the status filter work in the browser on the loaded list (no extra requests). On the "Suggestion submitted" screen a **Track suggestions** button closes the form and opens the list.
2. **Server (`Track.gs`):** checks the headers of `Suggestions` and `ResearchGroups` (a damaged tab gives one safe error, `DATABASE_UNAVAILABLE`, never partial data; the technical detail goes only to the Apps Script log), reads the rows, and returns
   `{ ok, generatedAt, counts:{total,pending,approved,rejected}, truncated, suggestions:[{ suggestionId, groupId, groupTopic, type, submittedAt, status }] }`.
   - Newest first by `Submitted At` (then by higher ID; a row with no date goes last).
   - `counts` cover every valid row; the list holds the newest 300 (`TRACK_MAX_ROWS`); `truncated` says so and the dialog shows "Showing the newest N suggestions."
   - `groupTopic` is the group's topic from `ResearchGroups` (already public on the dashboard), cleaned and cut to 160 characters, for display only. Empty if the group is not found.
   - `type` is passed through if it is one of the known types, otherwise `OTHER` ("Other change"). `MEMBER_NAME` / `MEMBER_REG` are shown as "Correct member details".
   - Rows with a bad or repeated Suggestion ID, or a Status other than the three, are **left out** (logged, and the integrity check reports them). Status is read case-insensitively and returned in capitals.
   - **No cache** (the list must show a new suggestion at once; it is fetched only when the dialog opens).
3. **What never leaves the server:** Request ID, Target Member ID, Field, Old Value, New Value (the proposed change and the explanation), Base Version, Decided At, Decision Note, ActivityLog, Config, Members, `Form Responses 1`. Tests plant secret strings in a suggestion and in a decision note and prove none of them appears in the reply or on the page.

## 3. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| **The list is public and shows all suggestions** (ID, group, type, date, status). | The form collects no name or contact and there is no sign-in, so nothing can identify "my" suggestions. The dashboard is already public by the standing decision. | Add an optional requester field (a Step 6B open question) and filter by it, or make the list approver-only (Step 9). |
| **No suggestion text is shown**, only the five facts plus the group's topic. | The text can contain names, registration numbers or personal remarks, and anyone could read it. | Show the text only to approvers in Step 9. |
| **"Research group" = Group ID + topic.** | Matches how the dashboard names groups. | Show the leader's name instead (adds a public field to the reply). |
| **Fetch when the dialog opens; no automatic refresh; no server cache.** | Simple, always current, little load. | Add a refresh timer like the dashboard's. |
| **Newest 300 only.** | Keeps the reply small. At the limits in `Suggest.gs` that is far more than a busy week. | Raise `TRACK_MAX_ROWS` or add paging. |
| **Database structure unchanged** (`SCHEMA_VERSION` 1, 13 `Suggestions` columns). | Not needed. | — |
| **Dates are shown as day, month, year in the viewer's own time zone** (e.g. 5 Dec 2026). The server stores and sends UTC. | Short and unambiguous. | Add the time. |

## 4. Files

| File | Change |
|---|---|
| `apps-script/Track.gs` | **New.** The read-only list. Add it to the Apps Script project. |
| `apps-script/Code.gs` | Two additions only: a header line and one `suggestions` branch in `doGet`. `verify_step6c.py` proves that removing them gives back the Step 6B file byte for byte. |
| `js/api.js` | `Api.listSuggestions()` (GET `suggestions`). Still one POST action only (`suggest`). |
| `js/track.js` | **New.** The dialog logic (text only through `textContent`). |
| `index.html`, `css/style.css` | The button, the dialog, the "Track suggestions" button on the success screen, the status tags. Same tokens, no gradients, no inline styles; Content Security Policy unchanged. |
| `tests/step6c-track-simulation.js` | **New.** 18 checks on the real `Track.gs`: all fields, ordering, no leaked text, zero writes, no status can be changed, bad rows, truncation, damaged tabs. |
| `tests/step6c-track-check.js` | **New.** 40 Chromium checks (desktop and 375 px phone) using the real `Track.gs` output as data. |
| `tests/lib/fake-sheets.js` | Loads `Track.gs` too. |
| `tools/verify_step6c.py`, `migration/frozen_step6b_sha256.json` | **New.** 22 checks: 18 older files byte-identical (including `dashboard.js` and `suggest.js`, so the form and dashboard are untouched), `Code.gs` reconstruction, `Track.gs` read only and exactly six fields out, the page's only write is still `Api.submitSuggestion`, no data in the frontend. |
| `README.md`, `docs/SETUP_AND_DEPLOYMENT.md` (section L), `docs/DATABASE_SCHEMA.md`, `docs/HANDOVER-Step-06B.md` (the previous handover) | Updated / added. |

Checks run before delivery: `node tests/step2-database-simulation.js` (25), `step4-migration-simulation.js` (18), `step5-list-simulation.js` (19), `step6b-suggest-simulation.js` (62), `step6c-track-simulation.js` (18); `NODE_PATH=$(npm root -g) node tests/browser-check.js` (32), `step6b-form-check.js` (52), `step6c-track-check.js` (40); `python3 -I tools/verify_step4.py`, `verify_step5.py`, `verify_step6b.py`, `verify_step6c.py`. Running the Step 4 and Step 5 simulations rewrites `migration/simulation_results.json` and `tests/fixtures/list_response.json` (timestamps); both were restored, and the verifiers fail if they differ, so restore them from the zip after running those simulations.

## 5. What Step 7 could be (the owner must say)

**The original plan's Step 7 ("Suggest an Edit UI") is already done:** the form was built in 6A and saves in 6B. So Step 7 has no brief yet. I did not start it. Options, in the order I would suggest:

1. **Go live and check first** (not code): deploy sections I, K and L on the real Sheet, send one test suggestion, confirm `?action=list` returns 12 groups / 48 members and `?action=suggestions` returns only the six fields. Report what happened.
2. **Approver sign-in** (the plan's Step 8): server-side password check, short-lived token, throttle. The password goes only into the private Apps Script project, never into a file or a sheet. Needs the owner's decision on the password and token lifetime. Then the review queue and approve/reject (Step 9): the only code allowed to change `ResearchGroups` / `Members`; approval must re-check `Base Version`, bump the group's `Version`, set `Status`, `Decided At`, `Decision Note`, and write `ActivityLog`.
3. **Small polish, only if asked:** an optional requester contact on the form; a pending count per group in `action=list` (small backward-compatible change to `List.gs`); a refresh timer or the time of day in the tracker.

**Parallel owner work (not a step):** the 23 held-back groups still need the owner's answers (`review/decisions_template.csv`, rows 13 and 18 first) and the row 4 parser fix (decision G6).

## 6. Not done

Real-Sheet deployment and check of `suggestions`, real phones and other browsers (Safari, Firefox), approver sign-in, any approval or rejection, requester contact, any approval of the 23 held-back groups. Step 7 was not started.
