# Handover — Step 2 complete, for Step 3

## 1. What was completed

**Step 1 (skeleton, unchanged in Step 2):** the green-and-white dashboard shell (`index.html`, `css/style.css`), the frontend modules (`js/config.js`, `api.js`, `dashboard.js`, `suggest.js`, `approver.js`) and the backend skeleton. The page shows "not connected"; the two modals are empty shells. **No frontend file was changed in Step 2.**

**Step 2 (database setup, all in `apps-script/Code.gs`):**
- The five database tabs: `ResearchGroups`, `Members`, `Suggestions`, `ActivityLog`, `Config`, defined once in the `SCHEMA` constant.
- `initializeDatabase()`: safe, re-runnable setup. It inspects every existing tab first; if any has unexpected headers, or Config holds another schema version, it reports the problem and **changes nothing at all**. Otherwise it creates missing tabs, writes headers into empty ones, applies formats to the tabs it created, and adds missing Config rows. It never overwrites, reformats or reorders a tab that already has data.
- `checkDatabaseIntegrity()`: read-only checks for the five required tabs, exact headers, duplicate Group/Member/Suggestion/Request IDs and Config keys, required fields, ID shapes and fixed vocabularies, orphan Group IDs, and the Config schema version. Reports the response count of `Form Responses 1` (read-only).
- A **Research Tracker** sheet menu: *Set up / verify database* and *Run integrity check* (`onOpen`, `menuSetUpDatabase`, `menuCheckIntegrity`).
- `SCHEMA_VERSION = 1`. `ping` now reports it. Web actions other than `ping` still return `NOT_IMPLEMENTED`.
- Documentation (`README.md`, `docs/DATABASE_SCHEMA.md`, `docs/SETUP_AND_DEPLOYMENT.md`) and `tests/step2-database-simulation.js` (25 checks).

**Not done, by instruction:** no research group or member was migrated, no registration number was parsed or corrected, no suggestions or approvals exist, the Presentation Tracker was not touched, and `Form Responses 1` is never written.

**Input note:** `ARCHITECTURE.md` and `DATABASE_PLAN.md` have not been received in either step; the schema follows the plan approved in the planning reply and matches your Step 2 column lists exactly.

## 2. Spreadsheet structure and exact headers

Full detail (required flags, formats, purposes): `docs/DATABASE_SCHEMA.md`.

- **ResearchGroups (17):** Group ID · Source Row · Leader Name · Leader Email · Leader Phone · Leader Reg No · Topic · Supervisor Name · Supervisor Email · Supervisor Phone · Supervisor Status · Group Comments · Original Leader Text · Original Supervisor Text · Version · Created At · Updated At
- **Members (7):** Member ID · Group ID · Name · Reg No · Is Leader · Position · Active
- **Suggestions (13):** Suggestion ID · Request ID · Group ID · Type · Target Member ID · Field · Old Value · New Value · Base Version · Status · Submitted At · Decided At · Decision Note
- **ActivityLog (7):** Timestamp · Action · Suggestion ID · Group ID · Before · After · Result
- **Config (2):** Key · Value, holding `schema_version` = 1, `project`, `initialised_at`. No secrets, ever.

Conventions fixed in Step 2: Group IDs `RG-0001` (4+ digits), Member IDs `M-00001` (5+ digits); `Is Leader` and `Active` are the text `TRUE`/`FALSE`; ID, phone, reg-number and text columns are plain-text formatted; `Version` starts at 1; a removed member is soft-deleted (`Active` = FALSE). Required fields are deliberately limited to structural ones: Leader Name/Email/Phone, Leader Reg No, Topic, Supervisor fields and Member Reg No are **optional** because the source data has gaps (for example a group with no leader name, a member with no reg number, supervisors not yet found).

## 3. How to initialise the database

Follow `docs/SETUP_AND_DEPLOYMENT.md`: paste `Code.gs` into the spreadsheet's Apps Script → run `runSelfTest` once and authorise → reload → **Research Tracker → Set up / verify database**. Expected: "RESULT: DATABASE READY", five tabs created, integrity OK. Running it again changes nothing. Fresh status: **the owner has not yet run this on a real spreadsheet**; only the simulation has run.

## 4. How to run the integrity checks

Menu **Research Tracker → Run integrity check** (read-only), or run `checkDatabaseIntegrity` in the editor. With an empty database it reports OK plus the number of rows found in `Form Responses 1`. `node tests/step2-database-simulation.js` runs the simulation (needs only Node; it is not a test against real Google Sheets).

## 5. What Step 3 must implement (migration DRY RUN only)

Goal: parse the original 35 submissions and give the owner a reviewable result with anomaly flags, **writing nothing to ResearchGroups or Members**.

1. `dryRunMigration()` in `Code.gs`, read-only against `Form Responses 1`. Rows 2–36; skip fully blank rows; do not rely on row order or timestamps for identity.
2. For each response produce a proposed record: proposed Group ID, Source Row, parsed Leader Name/Email/Phone/Reg No, Topic, Supervisor Name/Email/Phone, Supervisor Status, the verbatim Original Leader Text and Original Supervisor Text, and the proposed Members (name, reg no, is-leader, position).
3. **Flag, do not fix.** Known anomalies (from the Step 1 data analysis; confirm and extend): reg numbers `2220006632` (row 14) and `2220001083` (row 34) have 10 digits; `222000994` appears in rows 20 and 26; row 14 member 4 has no reg number; row 18 has no leader name; row 21 has the leader's reg number inside the name line; row 13 topic starts with "Topic: Eclampsia"; row 8 topic carries an appended list; row 15 supervisor cell is an ~835-character CV; supervisor placeholders ("Not yet", "Still searching", "No supervisor yet", "Need an assistant", "We don't have him/her yet", …); row 11 email domain `gmal.com`; row 30 no phone, row 31 no email; invisible Unicode characters (`\u2060`, `\u202a`, non-breaking spaces); groups of 3 (rows 13, 24, 29) and a 4th member without a number (row 14). Check that each leader appears in their member list, and that the expected totals are 35 groups and 138 members.
4. Preserve exactly what was entered in the Original text columns and in names and reg numbers. Do not "correct" registration numbers.
5. Make the output reviewable. Suggested: a clearly temporary, non-database preview tab (for example `MigrationPreview`) that the setup and integrity checks ignore and the owner can delete, plus a summary (counts, list of flagged rows) in a menu dialog. Writing only that preview tab and nothing else is allowed in Step 3; if you choose another output, say so. Propose Group ID order (suggestion: source-row order, deterministic and repeatable) and ask the owner to approve it.
6. Add a menu item (*Migration dry run*), extend the simulation tests, update the docs, and write a `HANDOVER.md` for Step 4 (the actual idempotent migration, run only after the owner approves the dry run).

Do not implement the migration itself, the read API, suggestions or approvals in Step 3.

## 6. What must not be repeated or modified

- Do not rewrite the `SCHEMA`, headers, ID formats or the setup/integrity logic; make surgical additions. If a schema change is ever truly needed, bump `SCHEMA_VERSION` and write an explicit upgrade step; never edit headers silently.
- Never write, rename, clear, format or delete `Form Responses 1`.
- Never store the password, tokens or secrets in any sheet or frontend file. The repository copy of `Code.gs` keeps the placeholder `REPLACE_WITH_PRIVATE_PASSWORD`; the real password (as already decided; it is not written in any project file) goes only into the private Apps Script project and is verified server-side in Step 8.
- Never identify a group by row number; use Group ID. `Source Row` is audit information only.
- Do not modify the Presentation Tracker.
- Keep the confirmed decisions: public dashboard including contact details, no student authentication, group comments start empty, plain HTML/CSS/vanilla JS, green-and-white design with no gradients.
- Do not add frameworks, extra tabs for features not in the plan, or frontend work during backend steps.
- Do not start Step 4 until the owner has reviewed and approved the dry run.

## 7. Verified and not verified

Verified (simulation, `node tests/step2-database-simulation.js`, 25 checks): exact headers; five tabs created; only header rows plus three Config rows; idempotent re-run; existing data preserved; any header mismatch stops setup with nothing changed; empty existing tab accepted; schema-version mismatch blocked; all integrity rules; `Form Responses 1` receives zero writes; no password in any sheet; `ping` still works.
**Not verified:** behaviour on real Google Sheets or Apps Script (authorisation prompts, menu appearance, real formatting), the web deployment, and GitHub Pages. Run section C of `docs/SETUP_AND_DEPLOYMENT.md` on a copy of the real spreadsheet and tell the next session what happened.

## 8. Step plan

1 Skeleton (done) · 2 Database setup (done) · 3 Migration dry run · 4 Migration · 5 Read API + dashboard · 6 Suggestion API · 7 Suggest an Edit UI · 8 Approver authentication · 9 Approver dashboard and decisions · 10 Testing · 11 Documentation and deployment.
