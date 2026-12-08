# Research Details Tracker

A departmental web page listing medical research groups: team leader, members, topic, supervisor and Ready/Unready status. Anyone with the link can view and suggest corrections. A logged-in approver reviews them.

## State of this copy
- Code is complete through Stage 5C and organised in Stage 6.
- **The stage handovers record that this work was prepared offline and not deployed.** `js/config.js` holds the existing web-app (`/exec`) URL, but which backend and data version are live is not recorded in this project. Check before updating (`docs/DEPLOYMENT.md`).
- All tests imitate Google. None has run against the real Sheet or web app.
- **Multiple cohorts (in progress):** `docs/COHORT_PLAN.md`. Stages 1A, 1B, 1C, 2A, 2B and 3A are built and tested offline, not deployed. 1A: a shared `Cohorts` tab listing Research Class of 2027 (`docs/COHORT_STAGE_1A_HANDOVER.md`). 1B: one helper, `Cohort.gs`, picks each cohort's tabs; the current cohort keeps today's tab names and behaves exactly as before (`docs/COHORT_STAGE_1B_HANDOVER.md`). 1C: the web app takes a cohort (`?cohort=` or `"cohort"`); the list cache, the limits and every approval are separate per cohort, login stays shared, and a request with no cohort is still the current cohort (`docs/COHORT_STAGE_1C_HANDOVER.md`). No second cohort exists until the Control Center creates one (Stage 3B). 3A (built ahead of 2A and 2B, at the owner's request): the Control Center page `control.html`: approver login, then a read-only list of cohorts with status and group count (`docs/COHORT_STAGE_3A_HANDOVER.md`). 2A: the page reads `?cohort=` from its own link, sends it on every request that takes one, shows the cohort's name, and shows a clear message for a wrong link; no `?cohort=` is still the current cohort, unchanged (`docs/COHORT_STAGE_2A_HANDOVER.md`). 2B: a registration link, `?register=1` (for example `your-site/?cohort=2028&register=1`), opens the Register a Group form by itself once the list has loaded, and a Share Link button shares the tracker link (the share menu on a phone, copy on a laptop) (`docs/COHORT_STAGE_2B_HANDOVER.md`). 3B part 1: the server can create a cohort (`cohortCreate`), (`docs/COHORT_STAGE_3B1_HANDOVER.md`). 3B part 2: the New cohort form in the Control Center (`docs/COHORT_STAGE_3B2_HANDOVER.md`). 3C: Open, Copy link and Rename for each cohort (`docs/COHORT_STAGE_3C_HANDOVER.md`). 3D: close and reopen registration or a whole cohort (`docs/COHORT_STAGE_3D_HANDOVER.md`). Part 4: privacy note updated; follow `docs/PART4_CHECKLIST.md` to deploy and try a dummy cohort. **Next layer: Check-In.** Steps 1, 2 and 3 are implemented on offline copies only. Approvers can create/edit/close multiple cohort-scoped Check-Ins (`docs/CHECKIN_STEP_1_HANDOVER.md`). Group leaders can select a registered leader/group and submit one response per group per open Check-In (`docs/CHECKIN_STEP_2_HANDOVER.md`). Approvers see results (submitted and pending groups, Yes/No and multiple-choice counts with group lists, written answers) and can clear one group's response so that group can submit again (`docs/CHECKIN_STEP_3_HANDOVER.md`). Nothing is deployed.

## What it does
**Everyone (no sign-in)**
- Cards for every group, shown as Group N (stored as permanent IDs such as `RG-0003`), with leader and phone, topic, member count, **automatic Ready / Unready status (with what is missing)** and number of pending suggestions.
- **Print**: download all groups as an Excel workbook or an A4 PDF (`docs/PRINT_EXPORT.md`).
- Search, filters (All, Ready, Unready, Has pending suggestions) and group details.
- **Register a Group**: effective at once, no approval; registration numbers must be unique (`docs/REGISTRATION_HANDOVER.md`).
- Suggest a change: topic, group comment, supervisor, Team Leader contact, or add, correct or remove a member.
- Track suggestions by status. Proposed text and reasons are not shown.

**Approver (one shared password)**
- See pending suggestions with the current record and the proposed change **side by side** (changed rows marked), the reason, and a **registration number check** that says whether the proposed number is free.
- **Approve**: updates the record immediately. If it cannot be applied (for example the group changed since, or the registration number is already used by another leader or member in any group), nothing is written and it stays Pending. The page disables Approve in advance for a duplicate registration number; the server checks again anyway.
- **Reject**, with an optional note.
- There is no Ready / Unready control: readiness is automatic (below). The review shows the group's status **now and after approving** (with the exact missing items), and after Approve it shows the status the server recalculated (Step 2C).

## Automatic readiness
A group is **Ready** when all of these are present, and **Unready** as soon as any is missing (calculated by `apps-script/Readiness.gs`, shown by the page; nobody sets it):
research topic; team leader full name, registration number, email and phone; every listed member's name and registration number; proposed supervisor name, email and phone. Any number of members is allowed. Group comments and pending suggestions do not matter. For an Unready group the page lists exactly what is missing; when the last item is supplied (for example by an approved suggestion) it becomes Ready by itself. See `docs/AUTOMATIC_READINESS_HANDOVER.md`.

**Step 2C.** Right after an approval is written, the group's readiness is recalculated from the data just saved (same calculation as the public cards, `Readiness.gs`) and returned to the approver: before, after, and what is still missing. The public cards are refreshed at once. Nothing about readiness is stored, logged or set by hand (`docs/STEP_2C_HANDOVER.md`).

## How it fits together
    Browser: index.html, css/, js/
       |  js/api.js (GET for public reads, POST for writes)
    Google Apps Script web app: apps-script/  (bound to the Sheet)
       |
    Google Sheet: Form Responses 1 (never written), ResearchGroups, Members,
                  Suggestions, ActivityLog, Config, Cohorts (listed only; nothing reads it yet)

Plain HTML, CSS and JavaScript; no build step.

## Folders
| Path | Contents |
|---|---|
| `index.html`, `control.html`, `css/`, `js/` | The website (`control.html` is the Control Center, Stage 3A; `js/cohort.js` shows the cohort's name, Stage 2A; `js/share.js` is the Share Link button, Stage 2B). **The only things to publish** |
| `apps-script/` | Backend (below) |
| `docs/` | `DEPLOYMENT.md`, `DATABASE_SCHEMA.md`, `PRIVACY.md`, `COHORT_PLAN.md` (multi-cohort plan), `COHORT_STAGE_1A_HANDOVER.md`, `COHORT_STAGE_1B_HANDOVER.md`, `COHORT_STAGE_1C_HANDOVER.md`, `COHORT_STAGE_3A_HANDOVER.md`, `COHORT_STAGE_2A_HANDOVER.md`, `COHORT_STAGE_2B_HANDOVER.md`, `CHECKIN_PLAN.md`, `CHECKIN_STEP_1_HANDOVER.md`, `CHECKIN_STEP_2_HANDOVER.md` (Check-In layer) |
| `tests/` | Current tests |
| `archive/` | History, evidence, old tests, rollback copies (`archive/INDEX.md`) |

| Backend file | Role |
|---|---|
| `Code.gs` | Settings, schema (incl. the `Cohorts` tab), setup, integrity check, menu, request routing |
| `Cohort.gs` | Picks each cohort's tabs (Stage 1B) and runs each web action for the cohort named in the request (Stage 1C), answers the Control Center's `cohortList` (Stage 3A), and the page's `cohortInfo` (Stage 2A: the cohort's ID and name). **New file: add it to the Apps Script project.** Writes only when creating a cohort (Stage 3B-1) |
| `List.gs`, `Track.gs` | Public group list and suggestion tracking |
| `Suggest.gs` | Validates and saves suggestions |
| `Approver.gs`, `Review.gs` | Login and approver-only reading |
| `Decide.gs`, `Apply.gs` | Approve or reject; write approved changes |
| `Readiness.gs` | Automatic Ready / Unready calculation, plus read-only helpers for the approver's preview and the status reported after Approve (no web action, writes nothing) |
| `Migration.gs`, `MigrationData.gs` | Original 12-group import, still used by the Sheet menu code |
| `ReplaceData.gs`, `ReplacementData.gs` | One-time load of all 35 groups and 137 members. **Overwrites groups and members** (see `docs/DEPLOYMENT.md`) |

## Security
- The password exists only in the Script Property `APPROVER_PASSWORD`. Never put it in a file or sheet. An early password appeared in old files and ZIPs: do not reuse it.
- The server checks a 30-minute session token on every approver request. Five wrong passwords lock login (15 minutes, doubling to 240).
- Writes use a script lock. Suggestions are protected by request IDs and rate limits.
- One shared password means the log cannot show which person acted. The same password, login and lock-out counter serve every cohort; each approver request names the cohort it is for (the page sends it from Stage 2A on).

## Privacy
Leader and supervisor contacts and members' registration numbers are public to anyone with the link. This ZIP also contains personal data (`apps-script/` data files, `tests/fixtures/`, `archive/`). Do not upload it to a public repository or web host. See `docs/PRIVACY.md`.

## Rules that always apply
- Never edit, sort or delete `Form Responses 1`.
- Never change, renumber or delete Group IDs or Member IDs.
- Do not edit the database tabs by hand; use suggestions, so versions and the log stay correct.
- Keep the same Apps Script project, Sheet and deployment; publish new versions of it.

## Run tests
    NODE_PATH=$(npm root -g) sh tests/run.sh

Needs Node.js and Playwright with Chromium. Opening `index.html` locally connects to the **live** URL in `js/config.js`, so submitting there writes real data.

## Known open items
- (Step 2B) Registration numbers must be unique across all groups; approval of a change that would duplicate one is refused (`docs/STEP_2B_HANDOVER.md`).
- Registration number 222000994 appears in Groups 19 and 25; the Group 17 leader name needs confirming.
- Consent for publicly visible contact details should be confirmed.
- On narrow phones the search box is too tall; the footer says "Read-only view" even when logged in.
- Some code comments still mention documents that are now in `archive/`.

## Stage 1 full dataset replacement

The spreadsheet menu now exposes the full replacement workflow (35 groups / 137 members) rather than the legacy approved-only migration menu. See `archive/REPLACE_HANDOVER.md` for the safe application steps and the resolved RG-0015 topic correction. Replacement remains blocked if the prepared data does not match the live `Form Responses 1` source; verify a clean preflight before applying.
- (Step 2C) A change to readiness itself is not written to `ActivityLog` (the log rows are unchanged); the approver sees the before/after status in the Approve reply only.
