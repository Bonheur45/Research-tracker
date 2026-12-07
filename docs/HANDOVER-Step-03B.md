# Handover — Step 3B complete, for Step 3C

Earlier handovers are kept unchanged in `docs/` (`HANDOVER-Step-02.md`, `HANDOVER-Step-03A.md`); their rules still apply (never write to `Form Responses 1`, no secrets, no migration before approval, do not touch the Presentation Tracker, `Code.gs` schema untouched).
**One correction to 3A documents:** the 3A summary said "79 flags"; the correct total is 80 (12 HIGH, 21 MEDIUM, 24 LOW, 23 INFO). `extraction/EXTRACTION_SUMMARY.md` is fixed; the archived 3A handover still says 79.

## 1. What Step 3B did

Re-validated the 3A extraction against the original spreadsheet with a separate script (`tools/validate_step3b.py`), covering the seven requested checks, reconciling against all 80 3A flags (none unmatched), and writing reports to `validation/`. **Nothing was corrected, guessed or migrated; `extraction/research_extraction.json` and `apps-script/Code.gs` are byte-identical to Step 3A** (verified by hash).

| File | Use |
|---|---|
| `validation/ANOMALY_REPORT.md` | The complete anomaly report: 94 issues by category A–G, with verbatim original values, the checks that found nothing, limits, reconciliation. |
| `validation/REVIEW_TABLE.md`, `review_table.csv` | Each affected group and issue (31 groups, 72 lines) with the question for a human. |
| `validation/READINESS_SUMMARY.md`, `readiness.csv` | Which groups appear ready and which need review, plus the global decisions. |
| `validation/validation_workbook.xlsx` | Same data for the reviewer: Readiness, Review table (with an empty "Decision" column), All anomalies. |
| `validation/anomalies.csv`, `validation_results.json` | Machine-readable issue register (`V001…V094`), the input for Step 3C. |
| `tools/validate_step3b.py`, `tools/verify_step3b.py` | Re-runnable validation and 12 consistency checks (all pass). |

## 2. Results

- **35 groups, 137 members, 135 distinct registration numbers.** Issues: 15 HIGH, 25 MEDIUM, 32 LOW, 22 INFO.
- **Appear ready: 12 of 35** — 4 with no issue (rows 2, 12, 17, 19) and 8 with LOW notes only (7, 9, 10, 16, 23, 32, 35, 36).
- **Need review: 23 of 35** — 15 REVIEW_REQUIRED (3, 5, 6, 8, 11, 21, 22, 24, 25, 27, 28, 29, 30, 31, 33); 7 BLOCKED pending a human decision (13, 14, 15, 18, 20, 26, 34); 1 blocked only by a parser defect (row 4).
- "Ready" means no issue needing a decision was found, not that the data is verified (existence of students, validity of non-2220 prefixes and deliverability of emails cannot be checked here).
- **New finding, parser defect:** Step 3A left the en dash from `Protais MUKUNZI – 222000817` inside the four row 4 names (`Protais MUKUNZI –` etc.). The 3A check missed it (substring test). Registration numbers and original text are right. It is the only fault in our tooling found; everything else needs a person.
- Negative results (computed): no duplicate regs inside a group, no repeated names anywhere, no shared leader emails/phones, all leader phones valid, no email fails syntax, no unparsed text in leader/members cells.

## 3. What Step 3C should prepare for human review

Step 3C prepares the decisions; it does **not** migrate. Suggested work, in order:

1. **Fix the parser defect and regenerate the extraction** as a new version (3A-2), with a before/after diff showing that only row 4's four names change. Re-run `verify_step3a.py` and `validate_step3b.py`; row 4 should become READY. Add a check that parsed names start and end with a letter, as the 3B validator now does.
2. **Build the owner's review pack** from `review_table.csv`/the workbook, ordered by urgency: the 7 blocked groups first, then the 15 review groups, then the global decisions. Each item shows the verbatim original, what was extracted, and one clear question. Do not pre-fill answers.
3. **Define a decisions file** (for example `decisions/decisions.csv`: `issue_id, decision, value, decided_by, date`) that Step 4 will read as an *overlay*. Decisions never overwrite the extraction or the original text; each applied value stays traceable to its decision.
4. **Prepare a contact-gap list** for the owner to chase: leader email (rows 5, 31), leader phone (5, 30), supervisor email (3, 5, 27, 33), supervisor phone (5, 14, 18), `gmal.com` (11), phones with a wrong digit count (supervisors in rows 27, 28).
5. **Questions the pack must ask** (full list in `REVIEW_TABLE.md`):
   - Row 13: is CYUZUZO Ange Nelly (222000508) a fourth member, or is someone missing? Which line is the topic: "Eclampsia" or the "Maternal and Perinatal Outcomes…" title? (Decides whether the total is 137 or 138.)
   - Row 18: who is the leader?
   - Row 14: reg numbers for UWIZEYIMANA JOSELYNE (missing) and MUTESI Aimée Delice (`2220006632`, 10 digits). Row 34: BIZIMANA Salimin `2220001083`. Rows 20 and 26: who owns `222000994`?
   - Row 15: confirm the supervisor choice (two emails, two phones, CV kept only in the original text).
   - Rows 24 and 29: groups of 3 genuine? Row 25: "Twagirayesu" vs "Twgirayesu". Rows 6 and 21: same supervisor, "BAYISENGA" vs "Abayisenga". Row 8: two supervisor emails and the appended topic list. Rows 22 and 31: do the placeholder texts mean `NOT_YET`? Confirm the 7 non-2220 reg numbers (rows 6, 10, 22, 25 ×2, 27, 36).
6. **Global decisions to put to the owner**: Group ID order (RG-0001…0035 by source row, not by timestamp); Supervisor Status mapping (placeholder → `NOT_YET`, named → `ASSIGNED`); one cleaning policy for display fields (invisible characters, non-breaking spaces, repeated spaces, `250…` without `+`; Original text columns stay exact); the single-email/phone rule for supervisors with several.
7. **Define "ready to migrate"** for Step 4: no open HIGH or MEDIUM issue, global decisions answered, validator re-run on the post-decision data. Keep LOW notes visible, not blocking.

## 4. Not done

No migration, no database write, no Apps Script or frontend change, no parser fix (reported, not applied, by instruction), no decisions made on the owner's behalf. Validation ran on the exported `.xlsx` only; newer responses in the live sheet, and Google Sheets/Apps Script behaviour, remain untested.
