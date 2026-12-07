# Handover — Step 3C complete, for Step 4

Earlier handovers are kept unchanged in `docs/` (`HANDOVER-Step-02.md`, `HANDOVER-Step-03A.md`, `HANDOVER-Step-03B.md`); their rules still apply: never write to `Form Responses 1`, no secrets, no migration before approval, do not touch the Presentation Tracker, `Code.gs` schema untouched.

## 1. What Step 3C did

Prepared the 35 extracted groups for human review **before** migration. **Nothing was migrated, corrected, guessed or decided.** The official `ResearchGroups` and `Members` tabs were not written; no Apps Script, frontend, extraction or validation file was changed (`extraction/research_extraction.json` and `apps-script/Code.gs` are byte-identical to 3B: sha256 `21b7a801…1680` and `cb1ba0a4…9a57`).

Only additions: the `review/` folder, `tools/build_step3c.py`, `tools/verify_step3c.py`, this handover (the 3B one moved to `docs/HANDOVER-Step-03B.md`) and the status line in `README.md`.

## 2. Step 4 will perform the actual migration — only after the owner has reviewed and approved

**Step 3C is not a migration and Step 4 must not start from this package alone.** Step 4 migrates only the records the owner has reviewed and approved, using the owner's written decisions. Until then every ID in the package is a proposal, and no record is "ready" in the sense of "approved".

## 3. Review package (`review/`)

| File | Use |
|---|---|
| `MIGRATION_REVIEW.md` | Readable file: summary, proposed IDs, global decisions, contact gaps, then one card per group (urgency order) with ORIGINAL vs PARSED, members with proposed Member IDs, and every anomaly beside the record it affects. |
| `MIGRATION_REVIEW.xlsx` | Same data for filtering and sign-off: Summary, Groups, Members, Anomalies, Contact gaps, Global decisions, Conditional member. Colours: yellow ORIGINAL, green PARSED, blue PROPOSED, with a blank *Reviewer decision* column on each sheet. |
| `proposed_group_ids.csv`, `proposed_member_ids.csv` | The ID proposals. |
| `review_groups.csv`, `review_members.csv`, `review_anomalies.csv`, `contact_gaps.csv` | Machine-readable versions of the sheets. |
| `decisions_template.csv` | **Empty** template: the 72 non-INFO issues plus 8 global decisions (`decision, value, decided_by, date` blank). Step 4 should read the completed file as an *overlay*; decisions never overwrite the extraction or the original text. |
| `conditional_member.csv`, `review_summary.json` | The reserved ID for row 13 and the summary numbers. |

**Original vs parsed.** ORIGINAL columns are the form cells verbatim (checked equal to the source workbook cell by cell). PARSED columns are what Step 3A extracted. The review file does not clean either. Invisible characters and line breaks are only *displayed* as markers in the `.md`.

## 4. Summary

| | Groups | Members |
|---|---|---|
| **Ready for migration** (after approval and the global decisions) | **12** — READY 4 (rows 2, 12, 17, 19); READY WITH NOTES 8 (7, 9, 10, 16, 23, 32, 35, 36) | **48** |
| **Need correction or confirmation** | **23** | **89** |
| — correction / decision (HIGH) | 7 (rows 13, 14, 15, 18, 20, 26, 34) | 27 |
| — correction, parser defect only | 1 (row 4) | 4 |
| — confirmation (MEDIUM) | 15 (3, 5, 6, 8, 11, 21, 22, 24, 25, 27, 28, 29, 30, 31, 33) | 58 |
| **Total** | **35** | **137** |

Of the 89 members in groups needing attention, 9 carry an issue of their own (4 in row 4 with the name defect; row 14 ×2; rows 20, 26, 34). The other 80 only wait on a group-level answer. 94 issues: 15 HIGH, 25 MEDIUM, 32 LOW, 22 INFO. "Ready" means no issue needing a decision was found, not that the data is verified (student existence, non-2220 prefixes and email deliverability cannot be checked here).

## 5. Proposed permanent IDs

- **Groups:** `RG-0001`…`RG-0035` in source-row order (row 2 → RG-0001 … row 36 → RG-0035), not timestamp order. This is the 3A proposal, unchanged. Every group has one.
- **Members:** `M-00001`…`M-00137`, in group order then list position. Every member has one. Matches the `M-#####` shape in `docs/DATABASE_SCHEMA.md`.
- **Reserved `M-00138`:** only for CYUZUZO Ange Nelly (RG-0012), if the owner confirms she is a fourth member (V026/V027). It is not counted in the 137, and no other ID shifts either way. Members added later take the next unused number; numbers are never reused.
- Step 4 must confirm the IDs do not collide with anything already in the tabs before writing.

## 6. Open items (no issue was resolved silently)

- **Row 4 parser defect is not fixed.** The four row 4 names still show the trailing en dash (`Protais MUKUNZI –`, …) exactly as 3A extracted them. Fixing it is mechanical but changes the extraction, so it needs the owner's approval (global decision G6) and a before/after diff.
- **Rows 13 and 18:** leader left `UNDECIDED`; row 13 topic ("Eclampsia" vs the Placenta Praevia title) undecided.
- **Rows 14, 20, 26, 34:** missing, 10-digit and duplicated registration numbers are shown as extracted, with owner questions.
- **Row 15:** supervisor contact choice and the CV text remain open.
- **Rows 22, 31:** `NOT_YET` is a suggestion only.
- **Global decisions G1–G8** (ID schemes, Supervisor Status mapping, display cleaning policy, several supervisor contacts, parser fix, total member count, definition of "ready") are listed with proposals and unanswered.
- Contact gaps (15) are in `review/contact_gaps.csv` for the owner to chase.

## 7. What Step 4 should do

1. Get the completed `decisions_template.csv` (or equivalent written approval) from the owner. Do not infer answers.
2. Apply the approved parser fix as a new extraction version with a diff; re-run `verify_step3a.py`, `validate_step3b.py`, `verify_step3b.py`.
3. Build the post-decision data as an overlay on the extraction; keep every original text column exact.
4. Define "ready to migrate" as: no open HIGH/MEDIUM issue, G1–G8 answered, validator re-run clean.
5. Migrate only approved groups into `ResearchGroups` / `Members` with the approved IDs, Version 1, and an ActivityLog entry. Dry run first; never write to `Form Responses 1`.
6. Re-run the integrity check afterwards.

## 8. Checks

`python3 -I tools/verify_step3c.py` — 25 checks, all pass: 35 groups and 137 members each with a unique proposed ID; original cells equal the source workbook; all 94 anomalies carried over unchanged; summary totals; no decision pre-filled; row 4 defect and rows 13/18 left visible; extraction and `Code.gs` untouched. Rebuild with `python3 -I tools/build_step3c.py`.

## 9. Not done

No migration, no database write, no Apps Script or frontend change, no parser fix, no decisions on the owner's behalf, no Step 4 work. Validation ran on the exported `.xlsx` only; newer responses in the live sheet and Google Sheets/Apps Script behaviour remain untested.
