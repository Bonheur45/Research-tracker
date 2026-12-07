# Step 4 — Migration report

## 1. Status

| | |
|---|---|
| **Real Google Sheet** | **Not yet imported.** I cannot reach your spreadsheet from here. The import runs from the **Research Tracker** menu in your Apps Script project (`docs/SETUP_AND_DEPLOYMENT.md`, section H). The run writes its own report to the confirmation dialog and to the `ActivityLog` tab (`MIGRATION_RUN`, `MIGRATION_REPORT`). |
| **Offline simulation (this report's numbers)** | The real `Code.gs`, `Migration.gs` and `MigrationData.gs` were run against an in-memory imitation of Google Sheets loaded with the 35 real form responses: 18 checks, all pass. It proves the logic, not Google's behaviour. |
| **Approved and imported (by the script)** | 12 groups, 48 members |
| **Held back (not approved, not imported, not discarded)** | 23 groups, 89 members |

## 2. What was approved

Step 3C review status READY / READY WITH NOTES, confirmed by the Step 4 instruction; no group with an open HIGH or MEDIUM issue.

The 12 groups: RG-0001 (row 2), RG-0006 (row 7), RG-0008 (row 9), RG-0009 (row 10), RG-0011 (row 12), RG-0015 (row 16), RG-0016 (row 17), RG-0018 (row 19), RG-0022 (row 23), RG-0031 (row 32), RG-0034 (row 35), RG-0035 (row 36).

| Group ID | Row | Review status | Leader | Members (IDs) | Supervisor Status |
|---|---|---|---|---|---|
| RG-0001 | 2 | READY | IRADUKUNDA Emmanuel | M-00001–M-00004 (4) | ASSIGNED |
| RG-0006 | 7 | READY WITH NOTES | Berayo Giraso Sandrine Erica | M-00021–M-00024 (4) | NOT_YET |
| RG-0008 | 9 | READY WITH NOTES | MUKUNDWA Anne Barbara | M-00029–M-00032 (4) | ASSIGNED |
| RG-0009 | 10 | READY WITH NOTES | Rugambwa Davis | M-00033–M-00036 (4) | NOT_YET |
| RG-0011 | 12 | READY | Merci Nsabyumukiza | M-00041–M-00044 (4) | ASSIGNED |
| RG-0015 | 16 | READY WITH NOTES | TWIRAGIJIMANA Joseph | M-00056–M-00059 (4) | NOT_YET |
| RG-0016 | 17 | READY | SHIMWAYESU Isaac | M-00060–M-00063 (4) | ASSIGNED |
| RG-0018 | 19 | READY | TUYISENGE Jean Paul | M-00068–M-00071 (4) | ASSIGNED |
| RG-0022 | 23 | READY WITH NOTES | UWUBUNTU KIMENYI Valentin | M-00084–M-00087 (4) | ASSIGNED |
| RG-0031 | 32 | READY WITH NOTES | NSABIMANA Gervais | M-00118–M-00121 (4) | NOT_YET |
| RG-0034 | 35 | READY WITH NOTES | Mukabalisa Alice | M-00130–M-00133 (4) | NOT_YET |
| RG-0035 | 36 | READY WITH NOTES | Uwitonze Viacule | M-00134–M-00137 (4) | ASSIGNED |

Copied as extracted, nothing cleaned, nothing invented. Fields **derived** by the migration (the only ones not copied straight from the form): 
- **Supervisor Status**: NAMED -> ASSIGNED, PLACEHOLDER -> NOT_YET (Step 2 vocabulary)
- **Leader Reg No**: registration number of the member whose name exactly matches the leader
- **Is Leader**: TRUE for that member
- **Active**: TRUE
- **Version**: 1
- **Created At / Updated At**: time of the migration run

## 3. Simulated results (offline, real data)

| Measure | Result |
|---|---|
| Check mode (writes nothing) | would import 12 groups / 48 members; every tab identical before and after |
| **First import** — groups imported | **12** of 12 |
| — members imported | **48** of 48 |
| — groups / members skipped | **0 / 0** |
| — errors / warnings | 0 / 0 |
| Duplicate Group IDs / Member IDs / registration numbers | 0 / 0 / 0 |
| Members without a group; held-back groups present | 0; 0 |
| Records identical to the approved data | groups 12/12, members 48/48 |
| Integrity check after import | OK |
| Original `Form Responses 1` | not written (0 write calls); fingerprint before = after: yes |
| **Rerun** (also run twice more) | 0 groups / 0 members imported; 12 / 48 already present; sheets byte-identical |

**Failure scenarios tested** (all behaved as designed):

- Interrupted run (members of one group and one whole group missing): rerun adds only the 8 missing members and the 1 missing group; totals back to 12 / 48; no duplicates.
- An existing record edited by someone: kept as is, flagged `PRESENT_DIFFERENT`, verification reports it; never overwritten.
- Source Row already used by another Group ID: that group skipped with an error; the other 11 import.
- Registration number already in Members under another ID: the whole group skipped (no partial import).
- Form row no longer equals the approved original text: that group skipped; the form tab is untouched.
- `Form Responses 1` missing, or database failing the integrity check: migration stops and writes nothing.

## 4. Skipped / held back (23 groups, 89 members)

Not approved, so not imported. They remain in `Form Responses 1`, `extraction/`, `validation/` and `review/` with all their issues. Full list with open issues: `migration/held_back_groups.csv`.

| Group ID | Row | Review status | Members | Open issues |
|---|---|---|---|---|
| RG-0002 | 3 | CONFIRMATION NEEDED | 4 | V002 SUPERVISOR_EMAIL_MISSING (MEDIUM) |
| RG-0003 | 4 | CORRECTION NEEDED (parser defect) | 4 | V003 PARSE_SEPARATOR_IN_NAME (HIGH); V004 PARSE_SEPARATOR_IN_NAME (HIGH); V005 PARSE_SEPARATOR_IN_NAME (HIGH); V006 PARSE_SEPARATOR_IN_NAME (HIGH) |
| RG-0004 | 5 | CONFIRMATION NEEDED | 4 | V008 LEADER_EMAIL_MISSING (MEDIUM); V009 LEADER_PHONE_MISSING (MEDIUM); V010 SUPERVISOR_EMAIL_MISSING (MEDIUM); V011 SUPERVISOR_PHONE_MISSING (MEDIUM) |
| RG-0005 | 6 | CONFIRMATION NEEDED | 4 | V087 SUPERVISOR_SHARED_NAME_VARIES (MEDIUM) |
| RG-0007 | 8 | CONFIRMATION NEEDED | 4 | V015 SUPERVISOR_MULTIPLE_CONTACTS (MEDIUM); V016 TOPIC_EXTRA_TEXT (MEDIUM) |
| RG-0010 | 11 | CONFIRMATION NEEDED | 4 | V024 LEADER_EMAIL_DOMAIN (MEDIUM) |
| RG-0012 | 13 | CORRECTION / DECISION NEEDED | 3 | V026 LEADER_NOT_IN_MEMBER_LIST (HIGH); V027 LEADER_REG_NOT_IN_MEMBER_LIST (HIGH); V029 TOPIC_TWO_PARTS (HIGH); V028 MEMBER_COUNT_3 (MEDIUM) |
| RG-0013 | 14 | CORRECTION / DECISION NEEDED | 4 | V032 REG_NOT_9_DIGITS (HIGH); V033 MEMBER_REG_MISSING (HIGH); V031 SUPERVISOR_PHONE_MISSING (MEDIUM) |
| RG-0014 | 15 | CORRECTION / DECISION NEEDED | 4 | V035 SUPERVISOR_CV_MANUAL_PARSE (HIGH); V034 SUPERVISOR_MULTIPLE_CONTACTS (MEDIUM) |
| RG-0017 | 18 | CORRECTION / DECISION NEEDED | 4 | V039 LEADER_NAME_MISSING (HIGH); V040 LEADER_UNIDENTIFIED (HIGH); V041 SUPERVISOR_PHONE_MISSING (MEDIUM) |
| RG-0019 | 20 | CORRECTION / DECISION NEEDED | 4 | V045 REG_DUPLICATE_ACROSS_GROUPS (HIGH) |
| RG-0020 | 21 | CONFIRMATION NEEDED | 4 | V088 SUPERVISOR_SHARED_NAME_VARIES (MEDIUM) |
| RG-0021 | 22 | CONFIRMATION NEEDED | 4 | V048 SUPERVISOR_PLACEHOLDER_AMBIGUOUS (MEDIUM) |
| RG-0023 | 24 | CONFIRMATION NEEDED | 3 | V055 MEMBER_COUNT_3 (MEDIUM) |
| RG-0024 | 25 | CONFIRMATION NEEDED | 4 | V056 LEADER_NAME_SPELLING_DIFFERS (MEDIUM) |
| RG-0025 | 26 | CORRECTION / DECISION NEEDED | 4 | V060 REG_DUPLICATE_ACROSS_GROUPS (HIGH) |
| RG-0026 | 27 | CONFIRMATION NEEDED | 4 | V062 SUPERVISOR_EMAIL_MISSING (MEDIUM); V063 SUPERVISOR_PHONE_FORMAT (MEDIUM) |
| RG-0027 | 28 | CONFIRMATION NEEDED | 4 | V065 SUPERVISOR_PHONE_FORMAT (MEDIUM) |
| RG-0028 | 29 | CONFIRMATION NEEDED | 3 | V068 MEMBER_COUNT_3 (MEDIUM) |
| RG-0029 | 30 | CONFIRMATION NEEDED | 4 | V069 LEADER_PHONE_MISSING (MEDIUM) |
| RG-0030 | 31 | CONFIRMATION NEEDED | 4 | V072 LEADER_EMAIL_MISSING (MEDIUM); V073 SUPERVISOR_PLACEHOLDER_AMBIGUOUS (MEDIUM) |
| RG-0032 | 33 | CONFIRMATION NEEDED | 4 | V078 SUPERVISOR_EMAIL_MISSING (MEDIUM) |
| RG-0033 | 34 | CORRECTION / DECISION NEEDED | 4 | V082 REG_NOT_9_DIGITS (HIGH) |

## 5. Notes carried into the imported records (preserved, not corrected)

LOW notes from the review for the 12 approved groups. The values were imported exactly as they are in the review file.

| Group ID | Issue | Code | Note |
|---|---|---|---|
| RG-0006 | V013 | `SUPERVISOR_PLACEHOLDER` | No supervisor named; placeholder text: 'Not yet' |
| RG-0008 | V017 | `TOPIC_UNBALANCED_QUOTES` | Unbalanced quotation mark(s) in topic. Not repaired. |
| RG-0009 | V018 | `SUPERVISOR_PLACEHOLDER` | No supervisor named; placeholder text: 'Not yet acquired' |
| RG-0009 | V019 | `INVISIBLE_CHAR_IN_NAME` | Parsed name contains invisible character(s) U+2060. |
| RG-0009 | V020 | `REG_PREFIX_UNUSUAL` | 9 digits but starts '2210', not 2220 (the prefix of 126 of 135 distinct numbers). May be a different intake or a typo. |
| RG-0009 | V021 | `INVISIBLE_CHAR_IN_NAME` | Parsed name contains invisible character(s) U+2060. |
| RG-0009 | V022 | `INVISIBLE_CHAR_IN_NAME` | Parsed name contains invisible character(s) U+2060. |
| RG-0015 | V036 | `SUPERVISOR_PLACEHOLDER` | No supervisor named; placeholder text: 'Not found.' |
| RG-0015 | V037 | `MEMBER_NAME_EXTRA_SPACES` | Name contains repeated spaces (kept as written). |
| RG-0022 | V051 | `INVISIBLE_CHAR_IN_NAME` | Parsed name contains invisible character(s) U+2060. |
| RG-0022 | V052 | `INVISIBLE_CHAR_IN_NAME` | Parsed name contains invisible character(s) U+2060. |
| RG-0022 | V053 | `INVISIBLE_CHAR_IN_CELL` | Invisible/special characters U+00A0 in the supervisor cell (kept in original text). |
| RG-0031 | V075 | `LEADER_PHONE_NO_PLUS` | Number starts 250 without '+'. Valid length; format variant only. |
| RG-0031 | V076 | `SUPERVISOR_PLACEHOLDER` | No supervisor named; placeholder text: "We couldn't find a supervisor for our topic." |
| RG-0034 | V083 | `SUPERVISOR_PLACEHOLDER` | No supervisor named; placeholder text: "We don't have him/her yet" |
| RG-0034 | V084 | `MEMBER_NAME_EXTRA_SPACES` | Name contains repeated spaces (kept as written). |
| RG-0035 | V086 | `REG_PREFIX_UNUSUAL` | 9 digits but starts '2210', not 2220 (the prefix of 126 of 135 distinct numbers). May be a different intake or a typo. |

Invisible characters (RG-0009, RG-0022 names) are stored as they were typed; they are only visible as `\u2060` in `MigrationData.gs`. Cleaning policy (global decision G4) is still undecided, so none was applied.

## 6. Consistency checks (independent of the migration script)

`python3 -I tools/verify_step4.py` — 16 checks, all pass: approved set equals the review's READY / READY WITH NOTES groups; 12 + 23 = 35 groups and 48 + 89 = 137 members; no approved group has an open HIGH/MEDIUM issue; unique IDs and registration numbers; every value equals the review file; original text equals the source workbook; `MigrationData.gs` equals `approved_records.json`; inputs from Step 3C are byte-identical.

## 7. Real run — fill in after you run it

| Item | Value |
|---|---|
| Date / who ran it | |
| Check result (groups/members to import) | |
| Import result (groups / members imported, skipped) | |
| Verification section: all OK? | |
| Rerun result (should be 0 imported) | |
| Problems seen | |

Source of truth for the real run is the `MIGRATION_REPORT` row in the `ActivityLog` tab.