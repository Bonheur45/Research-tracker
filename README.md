# Research Details Tracker

A departmental web page listing medical research groups: team leader, members, topic, supervisor and Ready/Unready status. Anyone with the link can view and suggest corrections. A logged-in approver reviews them.

## State of this copy
- Code is complete through Stage 5C and organised in Stage 6.
- **The stage handovers record that this work was prepared offline and not deployed.** `js/config.js` holds the existing web-app (`/exec`) URL, but which backend and data version are live is not recorded in this project. Check before updating (`docs/DEPLOYMENT.md`).
- All tests imitate Google. None has run against the real Sheet or web app.

## What it does
**Everyone (no sign-in)**
- Cards for every group, shown as Group N (stored as permanent IDs such as `RG-0003`), with leader and phone, topic, member count, status and number of pending suggestions.
- Search, filters (All, Ready, Unready, Has pending suggestions) and group details.
- Suggest a change: topic, group comment, supervisor, Team Leader contact, or add, correct or remove a member.
- Track suggestions by status. Proposed text and reasons are not shown.

**Approver (one shared password)**
- See pending suggestions with the current record, proposed change and reason.
- **Approve**: updates the record immediately. If it cannot be applied (for example the group changed since), nothing is written and it stays Pending.
- **Reject**, with an optional note.
- Mark a group Ready or Unready. Only this changes readiness; approving never does.

## How it fits together
    Browser: index.html, css/, js/
       |  js/api.js (GET for public reads, POST for writes)
    Google Apps Script web app: apps-script/  (bound to the Sheet)
       |
    Google Sheet: Form Responses 1 (never written), ResearchGroups, Members,
                  Suggestions, ActivityLog, Config

Plain HTML, CSS and JavaScript; no build step.

## Folders
| Path | Contents |
|---|---|
| `index.html`, `css/`, `js/` | The website. **The only things to publish** |
| `apps-script/` | Backend (below) |
| `docs/` | `DEPLOYMENT.md`, `DATABASE_SCHEMA.md`, `PRIVACY.md` |
| `tests/` | Current tests |
| `archive/` | History, evidence, old tests, rollback copies (`archive/INDEX.md`) |

| Backend file | Role |
|---|---|
| `Code.gs` | Settings, schema, setup, integrity check, menu, request routing |
| `List.gs`, `Track.gs` | Public group list and suggestion tracking |
| `Suggest.gs` | Validates and saves suggestions |
| `Approver.gs`, `Review.gs` | Login and approver-only reading |
| `Decide.gs`, `Apply.gs` | Approve or reject; write approved changes |
| `Readiness.gs` | Ready / Unready |
| `Migration.gs`, `MigrationData.gs` | Original 12-group import, still used by the Sheet menu code |
| `ReplaceData.gs`, `ReplacementData.gs` | One-time load of all 35 groups and 137 members. **Overwrites groups and members** (see `docs/DEPLOYMENT.md`) |

## Security
- The password exists only in the Script Property `APPROVER_PASSWORD`. Never put it in a file or sheet. An early password appeared in old files and ZIPs: do not reuse it.
- The server checks a 30-minute session token on every approver request. Five wrong passwords lock login (15 minutes, doubling to 240).
- Writes use a script lock. Suggestions are protected by request IDs and rate limits.
- One shared password means the log cannot show which person acted.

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
- Registration number 222000994 appears in Groups 19 and 25; the Group 17 leader name needs confirming.
- Consent for publicly visible contact details should be confirmed.
- On narrow phones the search box is too tall; the footer says "Read-only view" even when logged in.
- Some code comments still mention documents that are now in `archive/`.
