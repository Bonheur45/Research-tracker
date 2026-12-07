# Handover — Step 3A complete, for Step 3B

Previous handover (Step 2) is kept unchanged at `docs/HANDOVER-Step-02.md`. Its plan, rules and "must not be repeated" list still apply.

## 1. What Step 3A did

Read the original Google Forms export (`source/Research_Details_Responses.xlsx`, one sheet `Form Responses 1`, copied here unchanged) and extracted every submission into structured records. **No database record was created, `Code.gs` and the frontend were not touched, and nothing was corrected or inferred.**

Files added:

| File | Purpose |
|---|---|
| `extraction/research_extraction.json` | The complete extraction: 35 groups, 137 member lines, 79 flags, stats. **The file Step 3B should read.** |
| `extraction/groups.csv`, `members.csv`, `flags.csv` | The same data flat, for reviewing in a spreadsheet. |
| `extraction/EXTRACTION_SUMMARY.md` | One-page summary of counts and problem rows. |
| `tools/extract_step3a.py` | Reproducible extractor (read-only; `python3 -I tools/extract_step3a.py`). |
| `tools/verify_step3a.py` | 14 independent checks (`python3 -I tools/verify_step3a.py`); all pass. |
| `source/Research_Details_Responses.xlsx` | Untouched copy of the input (sha256 `54dab94d9583ec01184cf77ed8259a51889441d99587a25c532a7d1b4312ad15`). |

## 2. What was extracted (per group)

- `source_row` (spreadsheet row; audit only) and `sequence` 1–35; `proposed_group_id` `RG-0001…RG-0035` in source-row order, **a proposal only**.
- `original.*`: the four cells exactly as submitted (leader, members, topic, supervisor), including invisible characters (JSON shows them as `\uXXXX`).
- `leader`: name, email, phone, `reg_no_in_leader_cell` (only when the leader cell itself gives one: rows 13, 21, 29), and `member_list_match` (which listed member is the leader, by what rule, and a reg-number cross-check).
- `members[]`: name, reg no, digit count, the verbatim source line, `matches_leader`.
- `topic.extracted`: the whole cell with edge whitespace trimmed.
- `supervisor`: `kind` (`NAMED` or `PLACEHOLDER`), name (title kept, e.g. "Dr."), `emails[]`, `phones[]`, `extra_text`, `placeholder_text`, and a *suggested* `ASSIGNED`/`NOT_YET` using the Step 2 vocabulary.
- `edited_after_submission_cells`: cells Google Forms marks "Responder updated this value".
- `flag_ids` linking to `flags[]` (severity HIGH / MEDIUM / LOW / INFO, code, message, verbatim evidence).

Rules followed: every parsed value is a verbatim substring of its cell (verified); only ordinary edge spaces and separator punctuation are trimmed; phone formats, spellings, case, titles and invisible characters are unchanged. One manual parse: row 15's supervisor contact block (the cell is a CV); marked `parse_method: manual_for_row_15`.

## 3. Actual numbers

**35 groups** (rows 2–36, none blank). **137 member lines**: 32 groups of 4, three groups of 3 (rows 13, 24, 29). 136 have a reg number; 135 are distinct. Supervisors: 25 named, 10 placeholders.

**The expected 138 does not hold as stated.** It becomes 138 only if row 13's leader (not in that group's member list) is counted as an extra member. See decision 1 below.

## 4. What Step 3B must validate and decide

Step 3B is validation and owner decisions only; it writes nothing to the database. For each item, get the owner's decision and record it, then keep the original text unchanged:

1. **Row 13**: is CYUZUZO Ange Nelly (222000508) a fourth member (group = 4, total members 138) or is a member missing? Which line is the topic: "Eclampsia" or the "Maternal and Perinatal Outcomes…" title?
2. **Row 18**: leader name is absent. Owner must supply or confirm it (the email suggests, but does not prove, member 3 KUBWIMANA Emmanuel).
3. **Registration numbers**: row 14 member 3 `2220006632` and row 34 member 2 `2220001083` (10 digits); row 14 member 4 has none; `222000994` is used by two people (rows 20 and 26). Decide with the owner; never auto-correct. Also confirm the 7 numbers outside the 2220 prefix are legitimate (rows 6, 10, 22, 25 ×2, 27, 36).
4. **Leader identity**: confirm the 33 matches (all exact except row 25 "Twagirayesu" vs "Twgirayesu", a fuzzy match); confirm the reg cross-checks in rows 21 and 29.
5. **Leader contacts**: missing email (rows 5, 31), missing phone (rows 5, 30); `gmal.com` in row 11 (confirm before anyone changes it).
6. **Supervisors**: confirm the 10 placeholders become `NOT_YET` and the 25 named `ASSIGNED` (rows 3, 5, 14, 18, 27, 33 have incomplete contact details); choose one email/phone where two are given (rows 8, 15); row 15 CV text (store only in Original Supervisor Text); row 29 "1." prefix; rows 6 and 21 are the same supervisor written two ways.
7. **Topics**: row 8 appended list (part of topic or not); unbalanced quotes rows 9, 18.
8. **Cleaning policy** (decide once, then apply in Step 4, not before): invisible characters (rows 10, 21, 23, 30, 33) and phone spacing in the display fields; the Original text columns stay exact.
9. **Group ID order**: approve `RG-0001…RG-0035` by source row, or choose another. Rows 4 and 26 carry much later timestamps than their neighbours, so do not order by timestamp.
10. Check the 16 cells edited after submission (9 rows) are the final intended versions.

Also re-run `tools/verify_step3a.py` if the spreadsheet is replaced with a newer export, and compare the new row count to 35.

## 5. Not done

No migration, no `MigrationPreview` tab, no `dryRunMigration()` in Apps Script (Step 3B/4 decide whether the Apps Script dry run is still needed now that extraction exists as a file), no frontend change, no Presentation Tracker change. `Form Responses 1` was never written. Not verified on real Google Sheets: this work ran on the exported `.xlsx` only, and the live sheet may have received newer responses.
