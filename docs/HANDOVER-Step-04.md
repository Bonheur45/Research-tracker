# Handover — Step 4 complete, for Step 5

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md`, `-03A`, `-03B`, `-03C`); their rules still apply: never write to `Form Responses 1`, no secrets, do not touch the Presentation Tracker, nothing migrated without approval.

## 1. Read this first: what is and is not done

- **Built:** an idempotent migration (`apps-script/Migration.gs` + `MigrationData.gs`) that imports the **12 approved groups and their 48 members** into `ResearchGroups` and `Members`, with the proposed IDs from Step 3C, and verifies the result by reading it back.
- **Not yet run on your real Google Sheet.** I have no access to it. You run it from the **Research Tracker** menu (`docs/SETUP_AND_DEPLOYMENT.md`, section H): *Migration: check* first (writes nothing), then *Migration: import approved groups*. Until you do, the real `ResearchGroups` and `Members` tabs are empty. Step 5 must not assume otherwise: **confirm the real run (check the `MIGRATION_REPORT` row in `ActivityLog`, or run the integrity check: 12 groups, 48 members) before building on it.**
- **Tested offline only:** the real scripts ran against an in-memory imitation of Google Sheets loaded with the 35 real responses (`node tests/step4-migration-simulation.js`, 18 checks pass: first import 12/48, rerun adds nothing, interrupted run completed without duplicates, conflicts and source changes skipped, edits never overwritten). Google's own behaviour (permissions, text-format handling, quotas) is untested.
- **Not approved, not imported, not discarded: 23 groups / 89 members** (7 need a decision: rows 13, 14, 15, 18, 20, 26, 34; row 4 needs the parser fix; 15 need confirmation). They remain in `Form Responses 1`, `extraction/`, `validation/`, `review/`, and are listed with their open issues in `migration/held_back_groups.csv`. No suggestion or approval workflow was built; the frontend is unchanged.

## 2. What was imported (and how)

- **Approval rule:** the review package marks 4 groups READY and 8 READY WITH NOTES (no open HIGH/MEDIUM issue). The Step 4 instruction ("import only READY") plus the instruction not to approve the 23 others was taken as approval of those 12. The reviewer has not filled `review/decisions_template.csv`, so the global decisions G1–G8 are still formally open; for these 12 groups the only ones that bear on the data are listed in §3.
- **Copied exactly as extracted** (no cleaning, no correction): leader, topic, supervisor fields, `Original Leader Text`, `Original Supervisor Text`, member names and registration numbers, including invisible characters (rows 10, 23), repeated spaces (rows 16, 35), a no-break-space phone (row 23), a phone without `+` (row 32), non-2220 prefixes (rows 10, 36), placeholder supervisors (rows 7, 10, 16, 32, 35).
- **Derived by the script (the only non-verbatim fields):** Supervisor Status (NAMED → ASSIGNED, placeholder → NOT_YET), Leader Reg No (reg of the exact-name-matched member), Is Leader, Active = TRUE, Version = 1, Created/Updated = run time. These are the "Step 3/4" decisions the schema left open; change them in the sheet if the owner disagrees.
- **IDs:** `RG-0001…` / `M-00001…` exactly as proposed in Step 3C (12 groups, 48 member IDs; the other IDs stay reserved for the held-back groups, and `M-00138` stays reserved for row 13).

## 3. Safety design

- Idempotent by permanent ID; reruns add nothing; a half-finished run is completed on rerun; existing records are never overwritten or deleted (differences are reported).
- Pre-checks per group: original text still equals the `Form Responses 1` row; no clash of Group ID / Source Row / Member ID / Position / registration number; database passes the integrity check. A failing group is skipped whole (no partial group); a missing source tab or a failing integrity check stops everything with nothing written.
- `Form Responses 1` is read only, fingerprinted (SHA-256) before and after, and the report states the result.
- Results and errors: confirmation dialog, execution log, and `ActivityLog` (`MIGRATION_GROUP`, `MIGRATION_RUN`, `MIGRATION_REPORT`). `migration/MIGRATION_REPORT.md` has the simulated results and a table to fill in with the real run.

## 4. Files

| File | Use |
|---|---|
| `apps-script/Migration.gs`, `MigrationData.gs` | Migration code and the approved data (generated). `Code.gs` changed only by two menu items and a comment. |
| `migration/MIGRATION_REPORT.md` | Report: scope, simulated results, held-back groups, notes carried over, real-run table. |
| `migration/approved_records.json`, `approved_groups.csv`, `held_back_groups.csv` | The approved set and the held-back list. |
| `migration/simulation_results.json`, `frozen_inputs_sha256.json` | Raw simulation output; hashes of the Step 3C inputs used by the verifier. |
| `tools/build_step4_data.py`, `verify_step4.py`, `build_migration_report.py` | Build the approved data, re-check it independently (16 checks), compose the report. |
| `tests/step4-migration-simulation.js`, `tests/fixtures/form_responses_rows.json` | Offline simulation and its source-row fixture. |
| `docs/SETUP_AND_DEPLOYMENT.md` | Section H = how to run the migration. |

Checks: `python3 -I tools/verify_step4.py` (16 pass), `node tests/step4-migration-simulation.js` (18 pass), `node tests/step2-database-simulation.js` (25 pass). Step 3C inputs (source, extraction, validation, review, `index.html`, `css/`, `js/`) are byte-identical to Step 3C.

## 5. What Step 5 should implement (public read: the dashboard shows the data)

Per the plan in `Code.gs`: **`action=list`** (public, read-only) and the frontend that shows it. Do not build suggestions, approvals or the password (Steps 6–9).

1. `doGet?action=list`: read `ResearchGroups` and `Members` (Active = TRUE only, ordered by Position) and return `{ ok:true, groups:[{ groupId, leader{name,email,phone,regNo}, topic, supervisor{name,email,phone,status}, comments, version, members:[{memberId,name,regNo,isLeader,position}] }] }`. Never return `Original … Text` columns unless the owner wants them; never return Suggestions, ActivityLog or Config. Replace the `NOT_IMPLEMENTED` branch. Keep the `ok` flag, `ping` and the error payload shape.
2. Validate the sheets (headers) before reading; return a clear error instead of partial data. Keep the response small and cacheable (`CacheService` for a short time is fine). All text is escaped by the frontend (`js/dashboard.js` already has helpers).
3. Frontend: `js/api.js` (`list()` with timeout and clear errors), `js/dashboard.js` (search by leader, member, reg no, topic, supervisor; cards for groups; handle blank leader/supervisor email or phone, `NOT_YET` supervisors, long topics with line breaks, groups of 3). Public-access decision stands: contact details are visible. Show a plain "12 of 35 groups loaded; others pending review" note only if the owner asks (the page cannot know about held-back groups without exposing them).
4. Tests: extend the in-memory simulation to call `action=list` against the imported data (12 groups/48 members), plus an empty-database case and a damaged-header case.
5. Keep `Form Responses 1` and the migration code untouched.

**Parallel owner work (not Step 5):** the 23 held-back groups need the owner's answers (`review/decisions_template.csv`, rows 13/18 first) and the row 4 parser fix (global decision G6) before a later migration pass. That pass should rebuild the approved data from decisions as an overlay and rerun the same idempotent migration (already-imported groups are skipped). Until then the public list will show 12 of 35 groups.

## 6. Not done

Real-sheet import, any approval of the 23 groups, parser fix, cleaning policy, suggestion/approval workflow, frontend changes, Step 5.
