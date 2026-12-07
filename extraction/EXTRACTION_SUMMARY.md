# Step 3A — Extraction summary

Source: `source/Research_Details_Responses.xlsx`, sheet `Form Responses 1` (sha256 `54dab94d…ad15`), read-only.
Structured output: `research_extraction.json` (complete) plus `groups.csv`, `members.csv`, `flags.csv`.

## Actual counts

| Item | Count |
|---|---|
| Data rows / research groups | **35** (rows 2–36, no blank or skipped rows) |
| Member lines listed | **137** (32 groups list 4; rows 13, 24, 29 list 3) |
| …with a registration number | 136 (1 missing: row 14, member 4) |
| Distinct registration numbers | 135 (one number is used twice, rows 20 and 26) |
| Leaders matched to a listed member | 33 of 35 (rows 13 and 18 are not) |
| Supervisor named | 25 (contact details email and phone both present for 19 of them) |
| Supervisor placeholder only ("Not yet", etc.) | 10 (rows 7, 10, 16, 20, 22, 24, 31, 32, 34, 35) |

**The expected 138 members does not match.** The sheet lists 137 people. It becomes 138 only if the row 13 leader (CYUZUZO Ange Nelly, 222000508), who is *not* in row 13's member list, is counted as a fourth member. That was not assumed; it is a Step 3B decision.

## Cannot be confidently extracted (HIGH flags, 8 rows)

- **Row 13** — leader is not in the 3-person member list; her reg number (222000508) is not in it either. Topic cell holds two parts ("Topic: Eclampsia" and a longer "research title:"); which is the topic is unclear. Leader, members and topic cells were all edited after submission.
- **Row 18** — no leader name at all (only an email and phone). The email text resembles member 3 "KUBWIMANA Emmanuel", but no match was made.
- **Row 14** — member 4 (UWIZEYIMANA JOSELYNE) has no reg number; member 3 has a 10-digit number `2220006632`.
- **Row 34** — member 2 has a 10-digit number `2220001083`.
- **Rows 20 and 26** — reg number `222000994` is given to MPANO Terance (row 20) and Chance MUGISHA (row 26).
- **Row 11** — leader email domain `gmal.com`.
- **Row 15** — supervisor cell is an 835-character CV; only name, two emails and two phones were taken, the rest is kept in `extra_text` and the original text.

## Other flags worth knowing (MEDIUM)

Leader email missing (rows 5, 31) or phone missing (5, 30); leader reg number inside the leader cell (13, 21, 29; row 21 sits on the name line); leader name spelled differently from the member list (row 25 "Twagirayesu" vs "Twgirayesu"); supervisor with no email (3, 5, 27, 33) or no phone (5, 14, 18); supervisor phone with 11 digits (rows 27, 28); two supervisor emails (rows 8, 15); row 8 topic followed by an appended list.

## Low / information

Invisible characters (U+2060, U+200E, U+202A/C, no-break spaces) in rows 10, 21, 23, 30, 33; 10 placeholder supervisors; unbalanced quotes in topics (rows 9, 18); same supervisor in rows 6 and 21 (written "BAYISENGA" and "Abayisenga"); 7 reg numbers outside the 2220 prefix (rows 6, 10, 22, 25 ×2, 27, 36); row 4 and row 26 are dated far later than their neighbours; 16 cells across 9 rows were edited after submission. Full list: `flags.csv` (80 flags: 12 HIGH, 21 MEDIUM, 24 LOW, 23 INFO).

## Checks run

`python3 -I tools/verify_step3a.py` — 14 checks pass: source unchanged; 35 groups; every original cell identical to the spreadsheet; every parsed value is a verbatim substring of its cell; every long number in each member cell captured once; counts as above.
