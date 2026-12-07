# Step 3C - Migration review file

**Nothing here has been migrated, corrected or decided.** Group and Member IDs are proposals. The official `ResearchGroups` and `Members` tabs have not been written.

How to read it: **ORIGINAL** = exact text from the form cell (invisible characters shown as `⟦U+XXXX⟧`, line breaks as `⏎`). **PARSED** = what Step 3A extracted (the four row 4 names still show the known trailing en dash; reported, not fixed). **PROPOSED** = ID or flag suggested for approval. Spreadsheet version with a blank *Reviewer decision* column: `MIGRATION_REVIEW.xlsx`.

## 1. Summary

| | Groups | Members |
|---|---|---|
| **Ready for migration** (after your approval and the global decisions) | **12** | **48** |
| &nbsp;&nbsp;READY (no issue above INFO) | 4 | 16 |
| &nbsp;&nbsp;READY WITH NOTES (LOW notes only) | 8 | 32 |
| **Need correction or confirmation** | **23** | **89** |
| &nbsp;&nbsp;Correction / decision needed (HIGH) | 7 | 27 |
| &nbsp;&nbsp;Correction needed - parser defect only (row 4) | 1 | 4 |
| &nbsp;&nbsp;Confirmation needed (MEDIUM) | 15 | 58 |
| **Total** | **35** | **137** |

Of the 89 members in groups needing attention, **9** carry an issue of their own (name defect, missing/odd registration number, duplicate number); the other 80 are only waiting on a group-level answer.

Issues: **94** (HIGH 15, MEDIUM 25, LOW 32, INFO 22). 'Ready' means no issue needing a decision was found, not that the data is verified. The row 13 answer can raise the total from 137 to 138 members (reserved ID `M-00138`).

### Groups at a glance (urgency order)

| Priority | Group ID | Row | Status | Leader (parsed) | Members | Issues needing action |
|---|---|---|---|---|---|---|
| 1 | RG-0012 | 13 | CORRECTION / DECISION NEEDED | CYUZUZO Ange Nelly | 3 | V026 LEADER_NOT_IN_MEMBER_LIST (HIGH); V027 LEADER_REG_NOT_IN_MEMBER_LIST (HIGH); V028 MEMBER_COUNT_3 (MEDIUM); V029 TOPIC_TWO_PARTS (HIGH) |
| 1 | RG-0013 | 14 | CORRECTION / DECISION NEEDED | UWIMANA Kevine | 4 | V031 SUPERVISOR_PHONE_MISSING (MEDIUM); V032 REG_NOT_9_DIGITS (HIGH); V033 MEMBER_REG_MISSING (HIGH) |
| 1 | RG-0014 | 15 | CORRECTION / DECISION NEEDED | RUKUNDO EMMANUEL | 4 | V034 SUPERVISOR_MULTIPLE_CONTACTS (MEDIUM); V035 SUPERVISOR_CV_MANUAL_PARSE (HIGH) |
| 1 | RG-0017 | 18 | CORRECTION / DECISION NEEDED | *(missing)* | 4 | V039 LEADER_NAME_MISSING (HIGH); V040 LEADER_UNIDENTIFIED (HIGH); V041 SUPERVISOR_PHONE_MISSING (MEDIUM) |
| 1 | RG-0019 | 20 | CORRECTION / DECISION NEEDED | TURIKUMWENAYO Arcade | 4 | V045 REG_DUPLICATE_ACROSS_GROUPS (HIGH) |
| 1 | RG-0025 | 26 | CORRECTION / DECISION NEEDED | Impano Keza Divine | 4 | V060 REG_DUPLICATE_ACROSS_GROUPS (HIGH) |
| 1 | RG-0033 | 34 | CORRECTION / DECISION NEEDED | ISHIMWE Aime Aimable | 4 | V082 REG_NOT_9_DIGITS (HIGH) |
| 2 | RG-0003 | 4 | CORRECTION NEEDED (parser defect) | Protais Mukunzi | 4 | V003 PARSE_SEPARATOR_IN_NAME (HIGH); V004 PARSE_SEPARATOR_IN_NAME (HIGH); V005 PARSE_SEPARATOR_IN_NAME (HIGH); V006 PARSE_SEPARATOR_IN_NAME (HIGH) |
| 3 | RG-0002 | 3 | CONFIRMATION NEEDED | Leonce Hirwa | 4 | V002 SUPERVISOR_EMAIL_MISSING (MEDIUM) |
| 3 | RG-0004 | 5 | CONFIRMATION NEEDED | Egide Ndayambaje | 4 | V008 LEADER_EMAIL_MISSING (MEDIUM); V009 LEADER_PHONE_MISSING (MEDIUM); V010 SUPERVISOR_EMAIL_MISSING (MEDIUM); V011 SUPERVISOR_PHONE_MISSING (MEDIUM) |
| 3 | RG-0005 | 6 | CONFIRMATION NEEDED | HIMBAZIMANA Elyse Christian | 4 | V087 SUPERVISOR_SHARED_NAME_VARIES (MEDIUM) |
| 3 | RG-0007 | 8 | CONFIRMATION NEEDED | IRADUKUNDA JEAN DAMOUR | 4 | V015 SUPERVISOR_MULTIPLE_CONTACTS (MEDIUM); V016 TOPIC_EXTRA_TEXT (MEDIUM) |
| 3 | RG-0010 | 11 | CONFIRMATION NEEDED | IZERE HARELIMANA Marie Elyse | 4 | V024 LEADER_EMAIL_DOMAIN (MEDIUM) |
| 3 | RG-0020 | 21 | CONFIRMATION NEEDED | Gisele UMUMARARUNGU | 4 | V088 SUPERVISOR_SHARED_NAME_VARIES (MEDIUM) |
| 3 | RG-0021 | 22 | CONFIRMATION NEEDED | Fabrice ISHIMWE | 4 | V048 SUPERVISOR_PLACEHOLDER_AMBIGUOUS (MEDIUM) |
| 3 | RG-0023 | 24 | CONFIRMATION NEEDED | Mugenga Elyse | 3 | V055 MEMBER_COUNT_3 (MEDIUM) |
| 3 | RG-0024 | 25 | CONFIRMATION NEEDED | Twagirayesu Jean Baptiste | 4 | V056 LEADER_NAME_SPELLING_DIFFERS (MEDIUM) |
| 3 | RG-0026 | 27 | CONFIRMATION NEEDED | Kamanzi Herve TUYISHIME | 4 | V062 SUPERVISOR_EMAIL_MISSING (MEDIUM); V063 SUPERVISOR_PHONE_FORMAT (MEDIUM) |
| 3 | RG-0027 | 28 | CONFIRMATION NEEDED | IRASUBIZA Antipas | 4 | V065 SUPERVISOR_PHONE_FORMAT (MEDIUM) |
| 3 | RG-0028 | 29 | CONFIRMATION NEEDED | Divin NDUWIMANA | 3 | V068 MEMBER_COUNT_3 (MEDIUM) |
| 3 | RG-0029 | 30 | CONFIRMATION NEEDED | IZIVUGIRA Theoneste | 4 | V069 LEADER_PHONE_MISSING (MEDIUM) |
| 3 | RG-0030 | 31 | CONFIRMATION NEEDED | MUNEZERO Dieudonne | 4 | V072 LEADER_EMAIL_MISSING (MEDIUM); V073 SUPERVISOR_PLACEHOLDER_AMBIGUOUS (MEDIUM) |
| 3 | RG-0032 | 33 | CONFIRMATION NEEDED | Muzungu shaban kevin | 4 | V078 SUPERVISOR_EMAIL_MISSING (MEDIUM) |
| 4 | RG-0006 | 7 | READY WITH NOTES | Berayo Giraso Sandrine Erica | 4 | - |
| 4 | RG-0008 | 9 | READY WITH NOTES | MUKUNDWA Anne Barbara | 4 | - |
| 4 | RG-0009 | 10 | READY WITH NOTES | Rugambwa Davis | 4 | - |
| 4 | RG-0015 | 16 | READY WITH NOTES | TWIRAGIJIMANA Joseph | 4 | - |
| 4 | RG-0022 | 23 | READY WITH NOTES | UWUBUNTU KIMENYI Valentin | 4 | - |
| 4 | RG-0031 | 32 | READY WITH NOTES | NSABIMANA Gervais | 4 | - |
| 4 | RG-0034 | 35 | READY WITH NOTES | Mukabalisa Alice | 4 | - |
| 4 | RG-0035 | 36 | READY WITH NOTES | Uwitonze Viacule | 4 | - |
| 5 | RG-0001 | 2 | READY | IRADUKUNDA Emmanuel | 4 | - |
| 5 | RG-0011 | 12 | READY | Merci Nsabyumukiza | 4 | - |
| 5 | RG-0016 | 17 | READY | SHIMWAYESU Isaac | 4 | - |
| 5 | RG-0018 | 19 | READY | TUYISENGE Jean Paul | 4 | - |

## 2. Proposed permanent IDs

- **Group IDs:** `RG-0001` ... `RG-0035`, in source-row order (row 2 -> RG-0001 ... row 36 -> RG-0035). Not timestamp order: rows 4 and 26 were submitted much later.
- **Member IDs:** `M-00001` ... `M-00137` (137 members), in group order then list position. Full list in each card below and in `proposed_member_ids.csv`.
- **Reserved:** `M-00138` for CYUZUZO Ange Nelly (RG-0012) **only if** the owner confirms she is a fourth member. It is not counted in the 137 and does not shift any other ID.
- IDs become permanent only when Step 4 writes them after approval. Numbers are never reused.

## 3. Global decisions (nothing decided)

| ID | Decision | Proposal | Status |
|---|---|---|---|
| G1 | Group ID order | Approve RG-0001 ... RG-0035 by source row (not by timestamp: rows 4 and 26 have much later timestamps). | As proposed in this package. |
| G2 | Member ID scheme | Approve M-00001 ... M-00137 by group order, then list position in the member cell. M-00138 is reserved for the row 13 leader only if a 4th member is confirmed. IDs of later groups do not change either way. Any member added later gets the next unused number; numbers are never reused. | As proposed in this package. |
| G3 | Supervisor Status mapping | Placeholder text -> NOT_YET; named supervisor -> ASSIGNED. Rows 22 and 31 need individual confirmation (V048, V073). | Mapping shown in 'SUGGESTED Supervisor Status'. |
| G4 | Display-field cleaning policy | Remove invisible characters (U+2060, U+200E, U+202A/C), no-break spaces, repeated spaces; write phones with '+' where the source has '250...' without it. 'Original Leader/Supervisor Text' columns stay exact. Not applied anywhere in this package. | Needs a yes/no from the owner. |
| G5 | Supervisor with several contacts | One email and one phone in the main fields; the others stay in 'Original Supervisor Text'. Affects rows 8 and 15. | Needs a yes/no from the owner. |
| G6 | Parser defect (row 4 names) | The four row 4 names carry a trailing en dash from Step 3A. Approve a mechanical fix (strip the separator) as a new extraction version, with a before/after diff. NOT applied in this package, so row 4 still shows the defective parsed names. | Needs approval; fix belongs to the start of Step 4 or a 3A-2 re-run. |
| G7 | Total member count | 137 listed. 138 only if the row 13 leader is confirmed as a 4th member. | Decided by the row 13 answer (V026). |
| G8 | Definition of 'ready to migrate' | No open HIGH or MEDIUM issue, G1-G7 answered, validator re-run on the post-decision data. LOW notes stay visible and do not block. | Needs approval. |

## 4. Contact gaps to chase

| Group | Row | Issue | Field | Original | Parsed |
|---|---|---|---|---|---|
| RG-0002 | 3 | V002 SUPERVISOR_EMAIL_MISSING | supervisor.email | Supervisor: Dr AMANI Uwajeni Alice, Contact: +250 788 455 211 | email = null |
| RG-0004 | 5 | V008 LEADER_EMAIL_MISSING | leader.email | Egide Ndayambaje  | email = null |
| RG-0004 | 5 | V009 LEADER_PHONE_MISSING | leader.phone | Egide Ndayambaje  | phone = null |
| RG-0004 | 5 | V010 SUPERVISOR_EMAIL_MISSING | supervisor.email | Prof Nkusi Agabe Emmanuel | email = null |
| RG-0004 | 5 | V011 SUPERVISOR_PHONE_MISSING | supervisor.phone | Prof Nkusi Agabe Emmanuel | phone = null |
| RG-0010 | 11 | V024 LEADER_EMAIL_DOMAIN | leader.email | IZERE HARELIMANA Marie Elyse ⏎  0786 133 752 izerehelyse@gmal.com | izerehelyse@gmal.com |
| RG-0013 | 14 | V031 SUPERVISOR_PHONE_MISSING | supervisor.phone | Name: Dr Chriatian MUGABO  Email:chrismug10@gmail.com   Phone: | phone = null |
| RG-0017 | 18 | V041 SUPERVISOR_PHONE_MISSING | supervisor.phone | Dr.Pascal BIHIZIMANA Email: pbihizimana2013@gmail.com | phone = null |
| RG-0026 | 27 | V062 SUPERVISOR_EMAIL_MISSING | supervisor.email | Col Dr John Bukuru, Contact: +25088754769 | email = null |
| RG-0026 | 27 | V063 SUPERVISOR_PHONE_FORMAT | supervisor.phone | Col Dr John Bukuru, Contact: +25088754769 | +25088754769 |
| RG-0027 | 28 | V065 SUPERVISOR_PHONE_FORMAT | supervisor.phone | Dr. Jackson Ndekezi , phone: 07873777077   Email: jkndekezi@gmail.com | 07873777077 |
| RG-0029 | 30 | V069 LEADER_PHONE_MISSING | leader.phone | IZIVUGIRA Theoneste  ⏎ Email: izivugirat@gmail.com  ⏎  | phone = null |
| RG-0030 | 31 | V072 LEADER_EMAIL_MISSING | leader.email | MUNEZERO Dieudonne 0780154874 | email = null |
| RG-0031 | 32 | V075 LEADER_PHONE_NO_PLUS | leader.phone | 250786732671 | 250786732671 |
| RG-0032 | 33 | V078 SUPERVISOR_EMAIL_MISSING | supervisor.email | Dr MUDENGE charles. Mobile phone: ⟦U+202A⟧+250⟦U+00A0⟧788⟦U+00A0⟧312⟦U+00A0⟧895⟦U+202C⟧ | email = null |

## 5. Group review cards

Order: groups needing a decision first, then confirmation, then ready groups. Each card shows ORIGINAL and PARSED side by side, the members with proposed IDs, and every anomaly (including LOW and INFO) beside the record it affects.

### 5.1 Correction / decision needed (HIGH)

#### RG-0012 - source row 13 - CORRECTION / DECISION NEEDED

Submitted 2026-07-16T13:55:13.001 (cells edited after submission: B13, C13, D13). Members listed: 3.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | CYUZUZO Ange Nelly   ⏎ reg nbrs: 222000508 ⏎ Email: nellyntwari@gmail.com ⏎ phone: +250 788 487 594 | name: CYUZUZO Ange Nelly<br>email: nellyntwari@gmail.com<br>phone: +250 788 487 594<br>reg (in cell): 222000508 |
| Topic | Topic: Eclampsia ⏎ research title: ''Maternal and Perinatal Outcomes of Placenta Praevia and Placenta Accreta Spectrum at Rwanda Military Teaching Hospital (RMTH): A Retrospective cross-sectional Study (2023–2025)'' | Topic: Eclampsia ⏎ research title: ''Maternal and Perinatal Outcomes of Placenta Praevia and Placenta Accreta Spectrum at Rwanda Military Teaching Hospital (RMTH): A Retrospective cross-sectional Study (2023–2025)'' |
| Supervisor |  Dr GASHEMA Heritier. email: gashtier@gmail.com. phone: +250 788 553 773 | name: Dr GASHEMA Heritier<br>email: gashtier@gmail.com<br>phone: +250 788 553 773<br>kind: NAMED |

**Proposed:** Group ID `RG-0012`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = **undecided** (NO_MATCH).

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00045 | 1 | 1. DUSHIME FREDY                     222000667 | DUSHIME FREDY | 222000667 | UNDECIDED | - |
| M-00046 | 2 | 2. DUSHIME UWINEZA IRENE   222000928 | DUSHIME UWINEZA IRENE | 222000928 | UNDECIDED | - |
| M-00047 | 3 | 3. MUSHINZIMANA Eric           222000678 | MUSHINZIMANA Eric | 222000678 | UNDECIDED | - |
| *M-00138 (reserved, conditional)* | - | *leader cell: CYUZUZO Ange Nelly, reg 222000508* | - | - | - | *only if owner confirms a 4th member (V026/V027)* |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V026 | HIGH | `LEADER_NOT_IN_MEMBER_LIST` | leader / members | Leader 'CYUZUZO Ange Nelly' is not in the 3-entry member list. | 1. DUSHIME FREDY                     222000667 ⏎ 2. DUSHIME UWINEZA IRENE   222000928 ⏎ 3. MUSHINZIMANA Eric           222000678 | member_list_match = none | Is the leader a 4th member (group of 4) or has a member been left out? Do not add automatically. |
| V027 | HIGH | `LEADER_REG_NOT_IN_MEMBER_LIST` | leader.reg_no | Leader's registration number is not in the member list. | CYUZUZO Ange Nelly   ⏎ reg nbrs: 222000508 ⏎ Email: nellyntwari@gmail.com ⏎ phone: +250 788 487 594 | 222000508 | Is the leader a member? See LEADER_NOT_IN_MEMBER_LIST. |
| V029 | HIGH | `TOPIC_TWO_PARTS` | topic | Topic cell has two statements ('Topic:' and 'research title:'); the real topic is unclear. | Topic: Eclampsia ⏎ research title: ''Maternal and Perinatal Outcomes of Placenta Praevia and Placenta Accreta Spectrum at Rwanda Military Teaching Hospital (RMTH): A Retrospective cross-sectional Study (2023–2025)'' | Topic: Eclampsia ⏎ research title: ''Maternal and Perinatal Outcomes of Placenta Praevia and Placenta Accreta Spectrum at Rwanda Military Teaching Hospital (RMTH): A Retrospective cross-sectional Study (2023–2025)'' | Which is the proposed research topic? |
| V028 | MEDIUM | `MEMBER_COUNT_3` | members | 3 members listed; 32 of 35 groups list 4. | 1. DUSHIME FREDY                     222000667 ⏎ 2. DUSHIME UWINEZA IRENE   222000928 ⏎ 3. MUSHINZIMANA Eric           222000678 | 3 members | Is the group really 3 people, or is a member missing? |
| V030 | INFO | `EDITED_AFTER_SUBMISSION` | row | Google Forms marks these cells as updated by the responder after the first submission: B13, C13, D13. |  |  | Make sure these are the final versions. |

**Reviewer decision:** _(blank)_

#### RG-0013 - source row 14 - CORRECTION / DECISION NEEDED

Submitted 2026-07-02T19:39:23.512. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Names:UWIMANA Kevine ⏎ Email: kevineuwimana01@gmail.com ⏎ Phone number: 0789663508 | name: UWIMANA Kevine<br>email: kevineuwimana01@gmail.com<br>phone: 0789663508 |
| Topic | Prevalence and Risk Factors of Self-Medication Among University Students | Prevalence and Risk Factors of Self-Medication Among University Students |
| Supervisor | Name: Dr Chriatian MUGABO  Email:chrismug10@gmail.com   Phone: | name: Dr Chriatian MUGABO<br>email: chrismug10@gmail.com<br>phone: *(none)*<br>kind: NAMED |

**Proposed:** Group ID `RG-0013`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00048 | 1 | 1. UWIMANA Kevine     222000609 | UWIMANA Kevine | 222000609 | TRUE (proposed) | - |
| M-00049 | 2 | 2. MUNEZERO Emelyse   222000564 | MUNEZERO Emelyse | 222000564 | FALSE | - |
| M-00050 | 3 | 3. MUTESI Aimée Delice    2220006632 | MUTESI Aimée Delice | 2220006632 | FALSE | V032 REG_NOT_9_DIGITS (HIGH) |
| M-00051 | 4 | 4. UWIZEYIMANA JOSELYNE | UWIZEYIMANA JOSELYNE | *(missing)* | FALSE | V033 MEMBER_REG_MISSING (HIGH) |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V032 | HIGH | `REG_NOT_9_DIGITS` | members[3].reg_no = M-00050 | Registration number has 10 digits; the standard is 9 (133 of the 135 distinct numbers are 9 digits, 126 start 2220). | 3. MUTESI Aimée Delice    2220006632 | 2220006632 | Which number is correct? (One digit may have been added; do not auto-trim.) |
| V033 | HIGH | `MEMBER_REG_MISSING` | members[4].reg_no = M-00051 | Member 'UWIZEYIMANA JOSELYNE' has no registration number. | 4. UWIZEYIMANA JOSELYNE | reg_no = null | Supply the registration number. |
| V031 | MEDIUM | `SUPERVISOR_PHONE_MISSING` | supervisor.phone | Supervisor named but no phone given. | Name: Dr Chriatian MUGABO  Email:chrismug10@gmail.com   Phone: | phone = null | Obtain phone or confirm blank. |
| V089 | INFO | `TOPIC_SIMILAR_TO_OTHER_GROUP` | topic | Wording overlaps with row 16 (word overlap 42%). Observation only; not judged a duplicate. | Prevalence and Risk Factors of Self-Medication Among University Students | Knowledge, attitude, and practice toward self-medication among university students. | - |
| V091 | INFO | `TOPIC_SIMILAR_TO_OTHER_GROUP` | topic | Wording overlaps with row 34 (word overlap 55%). Observation only; not judged a duplicate. | Prevalence and Risk Factors of Self-Medication Among University Students | Prevalence and pattern of self-medication among medical students in University of Rwanda. | - |

**Reviewer decision:** _(blank)_

#### RG-0014 - source row 15 - CORRECTION / DECISION NEEDED

Submitted 2026-07-05T22:10:34.345. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | RUKUNDO EMMANUEL,emmanuel11rukundo@gmail.com, 0784217891 | name: RUKUNDO EMMANUEL<br>email: emmanuel11rukundo@gmail.com<br>phone: 0784217891 |
| Topic | Assessment of knowledge, awareness, and attitude regarding refractive errors among undergraduate students at UR Remera campus | Assessment of knowledge, awareness, and attitude regarding refractive errors among undergraduate students at UR Remera campus |
| Supervisor | Dr Raphael NDAHIMANA BSc.Clinical Medicine& Community Health MSc.Epidemiology, University of Rwanda Cert. Applied Data Science, WorldQuant University(USA) Msc. Big Data Analytics(Data science), Adventist University Assistant Lecturer, University of Rwanda College of Medicine  Clinical Research Associate, University of Rwanda, Center for Human Genetics and Genomics PhD candidate( UR/Sweden program) via THS Project and MAV+ Tel:+250(789926345),+(250)725007166  Email:  ndahimana.raphael@gmail.com and  r.ndahimana@ur.ac.rw Researchgate: https://www.researchgate.net/profile/Raphael-Ndahimana/research Google Scholar: https://scholar.google.com/citations?hl=en&user=Ezqq7iIAAAAJ ORCID: https://orcid.org/0009-0004-0066-1826 LinkedIn:  https://www.linkedin.com/in/raphael-ndahimana-a14a301a0/ Web of Science ResearcherID: JTU-9359-2023 | name: Dr Raphael NDAHIMANA<br>email: ndahimana.raphael@gmail.com; r.ndahimana@ur.ac.rw<br>phone: +250(789926345); +(250)725007166<br>kind: NAMED<br>extra text: BSc.Clinical Medicine& Community Health MSc.Epidemiology, University of Rwanda Cert. Applied Data Science, WorldQuant University(USA) Msc. Big Data Analytics(Data science), Adventist University Assistant Lecturer, University of Rwanda College of Medicine  Clinical Research Associate, University of Rwanda, Center for Human Genetics and Genomics PhD candidate( UR/Sweden program) via THS Project and MAV+ Tel:+250(789926345),+(250)725007166  Email:  ndahimana.raphael@gmail.com and  r.ndahimana@ur.ac.rw Researchgate: https://www.researchgate.net/profile/Raphael-Ndahimana/research Google Scholar: https://scholar.google.com/citations?hl=en&user=Ezqq7iIAAAAJ ORCID: https://orcid.org/0009-0004-0066-1826 LinkedIn:  https://www.linkedin.com/in/raphael-ndahimana-a14a301a0/ Web of Science ResearcherID: JTU-9359-2023 |

**Proposed:** Group ID `RG-0014`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00052 | 1 | 1. RUKUNDO EMMANUEL 222001049 | RUKUNDO EMMANUEL | 222001049 | TRUE (proposed) | - |
| M-00053 | 2 | 2. UMUHOZA Alpha 222000367 | UMUHOZA Alpha | 222000367 | FALSE | - |
| M-00054 | 3 | 3. UWAYISABA Aline 222000436 | UWAYISABA Aline | 222000436 | FALSE | - |
| M-00055 | 4 | 4. TWIZERIMANA Eric 222000978 | TWIZERIMANA Eric | 222000978 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V035 | HIGH | `SUPERVISOR_CV_MANUAL_PARSE` | supervisor | Cell is a 835-character CV; name and contacts were parsed by hand in Step 3A (not by the general pattern). | Dr Raphael NDAHIMANA BSc.Clinical Medicine& Community Health MSc.Epidemiology, University of Rwanda Cert. Applied Data Science, WorldQuant University(USA) Msc. ... | name=Dr Raphael NDAHIMANA emails=['ndahimana.raphael@gmail.com', 'r.ndahimana@ur.ac.rw'] phones=['+250(789926345)', '+(250)725007166'] | Confirm the name, email and phone choice; agree that the CV stays only in 'Original Supervisor Text'. Phones are written '+250(789926345)' and '+(250)725007166' (non-standard). |
| V034 | MEDIUM | `SUPERVISOR_MULTIPLE_CONTACTS` | supervisor | 2 emails / 2 phones given but the database has one of each. | Dr Raphael NDAHIMANA BSc.Clinical Medicine& Community Health MSc.Epidemiology, University of Rwanda Cert. Applied Data Science, WorldQuant University(USA) Msc. Big Data Analytics(Data science), Adventist University Assis | emails=['ndahimana.raphael@gmail.com', 'r.ndahimana@ur.ac.rw'] phones=['+250(789926345)', '+(250)725007166'] | Which email/phone is primary? Where do the others go? |

**Reviewer decision:** _(blank)_

#### RG-0017 - source row 18 - CORRECTION / DECISION NEEDED

Submitted 2026-07-07T15:56:11.900. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | emmanuelkubwimana535@gmail.com Tel ; 0791228960 | name: *(none)*<br>email: emmanuelkubwimana535@gmail.com<br>phone: 0791228960 |
| Topic | “Physical Activity Practices Among Breast Cancer Patients Undergoing Treatment | “Physical Activity Practices Among Breast Cancer Patients Undergoing Treatment |
| Supervisor | Dr.Pascal BIHIZIMANA Email: pbihizimana2013@gmail.com | name: Dr.Pascal BIHIZIMANA<br>email: pbihizimana2013@gmail.com<br>phone: *(none)*<br>kind: NAMED |

**Proposed:** Group ID `RG-0017`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = **undecided** (LEADER_NAME_MISSING).

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00064 | 1 | 1. Jean IMANIRUTABYOSE, 222000670 | Jean IMANIRUTABYOSE | 222000670 | UNDECIDED | - |
| M-00065 | 2 | 2. Anitha UWIMPUHWE 222000929 | Anitha UWIMPUHWE | 222000929 | UNDECIDED | - |
| M-00066 | 3 | 3. KUBWIMANA Emmanuel 222000827 | KUBWIMANA Emmanuel | 222000827 | UNDECIDED | - |
| M-00067 | 4 | 4. DUSHIMUMUKIZA Promesse  ⏎        222001061 | DUSHIMUMUKIZA Promesse | 222001061 | UNDECIDED | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V039 | HIGH | `LEADER_NAME_MISSING` | leader.name | No leader name in the leader cell. | emmanuelkubwimana535@gmail.com Tel ; 0791228960 | name = null | Who is the team leader? (The email text resembles member 3 but that is not accepted as proof.) |
| V040 | HIGH | `LEADER_UNIDENTIFIED` | leader / members | Leader cannot be linked to a member because the leader name is missing. | emmanuelkubwimana535@gmail.com Tel ; 0791228960 | member_list_match = none | Which member is the leader? |
| V041 | MEDIUM | `SUPERVISOR_PHONE_MISSING` | supervisor.phone | Supervisor named but no phone given. | Dr.Pascal BIHIZIMANA Email: pbihizimana2013@gmail.com | phone = null | Obtain phone or confirm blank. |
| V042 | LOW | `TOPIC_UNBALANCED_QUOTES` | topic | Unbalanced quotation mark(s) in topic. Not repaired. | “Physical Activity Practices Among Breast Cancer Patients Undergoing Treatment | “Physical Activity Practices Among Breast Cancer Patients Undergoing Treatment | Keep as written or tidy later (cleaning policy). |

**Reviewer decision:** _(blank)_

#### RG-0019 - source row 20 - CORRECTION / DECISION NEEDED

Submitted 2026-07-09T21:58:26.673. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Name:TURIKUMWENAYO Arcade  ⏎ Email:turi.arcade04@gmail.com  ⏎ Phone Contact:0782457324 | name: TURIKUMWENAYO Arcade<br>email: turi.arcade04@gmail.com<br>phone: 0782457324 |
| Topic | Prevelence, Ultrasonographic patterns, and Clinical indications of fatty liver disease among Patients Undergoing Abdominal ultrasound at CHUB. | Prevelence, Ultrasonographic patterns, and Clinical indications of fatty liver disease among Patients Undergoing Abdominal ultrasound at CHUB. |
| Supervisor | Still searcing for him  | name: *(none)*<br>email: *(none)*<br>phone: *(none)*<br>kind: PLACEHOLDER |

**Proposed:** Group ID `RG-0019`; Supervisor Status suggestion `NOT_YET` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00072 | 1 | 1.TURIKUMWENAYO Arcade: 222000818 | TURIKUMWENAYO Arcade | 222000818 | TRUE (proposed) | - |
| M-00073 | 2 | 2.IRADUKUNDA Yves Dieudonne: 222000275 | IRADUKUNDA Yves Dieudonne | 222000275 | FALSE | - |
| M-00074 | 3 | 3.UWIDUHAYE Joyeuse: 222000292 | UWIDUHAYE Joyeuse | 222000292 | FALSE | - |
| M-00075 | 4 | 4.MPANO Terance: 222000994 | MPANO Terance | 222000994 | FALSE | V045 REG_DUPLICATE_ACROSS_GROUPS (HIGH) |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V045 | HIGH | `REG_DUPLICATE_ACROSS_GROUPS` | members[4].reg_no = M-00075 | Registration number 222000994 also given to Chance MUGISHA (row 26). | 4.MPANO Terance: 222000994 | 222000994 | Whose number is it? One of the two is wrong or missing. |
| V044 | LOW | `SUPERVISOR_PLACEHOLDER` | supervisor | No supervisor named; placeholder text: 'Still searcing for him' | Still searcing for him  | kind = PLACEHOLDER; suggested status NOT_YET | Confirm NOT_YET. |

**Reviewer decision:** _(blank)_

#### RG-0025 - source row 26 - CORRECTION / DECISION NEEDED

Submitted 2026-08-10T10:18:44.268 (cells edited after submission: D26, E26). Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Impano Keza Divine , ikezadi2003@gmail.com , +250784976436 | name: Impano Keza Divine<br>email: ikezadi2003@gmail.com<br>phone: +250784976436 |
| Topic | Clinical profile and outcomes of acute poisoning among patients admitted  to the emergency  department at chub  | Clinical profile and outcomes of acute poisoning among patients admitted  to the emergency  department at chub |
| Supervisor | Prof. Twagirumugabe Theogene  twagirumugabe@gmail.com 0788 539 904 | name: Prof. Twagirumugabe Theogene<br>email: twagirumugabe@gmail.com<br>phone: 0788 539 904<br>kind: NAMED |

**Proposed:** Group ID `RG-0025`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 3.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00095 | 1 | 1. Chance MUGISHA 222000994 | Chance MUGISHA | 222000994 | FALSE | V060 REG_DUPLICATE_ACROSS_GROUPS (HIGH) |
| M-00096 | 2 | 2. Uwamahoro clarisse 222000815 | Uwamahoro clarisse | 222000815 | FALSE | - |
| M-00097 | 3 | 3. Impano keza Divine 222000332 | Impano keza Divine | 222000332 | TRUE (proposed) | - |
| M-00098 | 4 | 4. IGIRANEZA Dina 222000395 | IGIRANEZA Dina | 222000395 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V060 | HIGH | `REG_DUPLICATE_ACROSS_GROUPS` | members[1].reg_no = M-00095 | Registration number 222000994 also given to MPANO Terance (row 20). | 1. Chance MUGISHA 222000994 | 222000994 | Whose number is it? One of the two is wrong or missing. |
| V061 | INFO | `EDITED_AFTER_SUBMISSION` | row | Google Forms marks these cells as updated by the responder after the first submission: D26, E26. |  |  | Make sure these are the final versions. |

**Reviewer decision:** _(blank)_

#### RG-0033 - source row 34 - CORRECTION / DECISION NEEDED

Submitted 2026-07-14T17:44:10.695. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Name:ISHIMWE Aime Aimable ⏎ Email:ishimweaimeaimable01@gmail.com ⏎ Phone:0791308684 | name: ISHIMWE Aime Aimable<br>email: ishimweaimeaimable01@gmail.com<br>phone: 0791308684 |
| Topic | Prevalence and pattern of self-medication among medical students in University of Rwanda. | Prevalence and pattern of self-medication among medical students in University of Rwanda. |
| Supervisor | No supervisor yet  | name: *(none)*<br>email: *(none)*<br>phone: *(none)*<br>kind: PLACEHOLDER |

**Proposed:** Group ID `RG-0033`; Supervisor Status suggestion `NOT_YET` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00126 | 1 | 1. ISHIMWE Aime Aimable 222000587 | ISHIMWE Aime Aimable | 222000587 | TRUE (proposed) | - |
| M-00127 | 2 | 2. BIZIMANA Salimin 2220001083 | BIZIMANA Salimin | 2220001083 | FALSE | V082 REG_NOT_9_DIGITS (HIGH) |
| M-00128 | 3 | 3. CYUZUZO Cynthia 222000355 | CYUZUZO Cynthia | 222000355 | FALSE | - |
| M-00129 | 4 | 4. TUYISINGIZE Adolphe 222001019 | TUYISINGIZE Adolphe | 222001019 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V082 | HIGH | `REG_NOT_9_DIGITS` | members[2].reg_no = M-00127 | Registration number has 10 digits; the standard is 9 (133 of the 135 distinct numbers are 9 digits, 126 start 2220). | 2. BIZIMANA Salimin 2220001083 | 2220001083 | Which number is correct? (One digit may have been added; do not auto-trim.) |
| V081 | LOW | `SUPERVISOR_PLACEHOLDER` | supervisor | No supervisor named; placeholder text: 'No supervisor yet' | No supervisor yet  | kind = PLACEHOLDER; suggested status NOT_YET | Confirm NOT_YET. |
| V092 | INFO | `TOPIC_SIMILAR_TO_OTHER_GROUP` | topic | Wording overlaps with row 14 (word overlap 55%). Observation only; not judged a duplicate. | Prevalence and pattern of self-medication among medical students in University of Rwanda. | Prevalence and Risk Factors of Self-Medication Among University Students | - |

**Reviewer decision:** _(blank)_

### 5.2 Correction needed - parser defect

#### RG-0003 - source row 4 - CORRECTION NEEDED (parser defect)

Submitted 2026-10-14T22:25:39.389 (cells edited after submission: C4, D4). Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Protais Mukunzi ; ⏎ protaismukunzi355@gmail.com ;  ⏎ +250789108073 | name: Protais Mukunzi<br>email: protaismukunzi355@gmail.com<br>phone: +250789108073 |
| Topic | Assessing Knowledge, Attitudes, and Practices Toward Cosmetic Surgery Among Healthcare Providers at CHUK, Kigali. | Assessing Knowledge, Attitudes, and Practices Toward Cosmetic Surgery Among Healthcare Providers at CHUK, Kigali. |
| Supervisor | Professor Faustin NTIRENGANYA; fostino21@yahoo.fr; +250788732667 | name: Professor Faustin NTIRENGANYA<br>email: fostino21@yahoo.fr<br>phone: +250788732667<br>kind: NAMED |

**Proposed:** Group ID `RG-0003`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00009 | 1 | 1. Protais MUKUNZI – 222000817 | Protais MUKUNZI – | 222000817 | TRUE (proposed) | V003 PARSE_SEPARATOR_IN_NAME (HIGH) |
| M-00010 | 2 | 2. Divine Kelly TETA – 222001094 | Divine Kelly TETA – | 222001094 | FALSE | V004 PARSE_SEPARATOR_IN_NAME (HIGH) |
| M-00011 | 3 | 3. Ben Shalom BYISHIMO – 222000726 | Ben Shalom BYISHIMO – | 222000726 | FALSE | V005 PARSE_SEPARATOR_IN_NAME (HIGH) |
| M-00012 | 4 | 4. Fabrice Bonheur ARAKIZA – 222000291 | Fabrice Bonheur ARAKIZA – | 222000291 | FALSE | V006 PARSE_SEPARATOR_IN_NAME (HIGH) |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V003 | HIGH | `PARSE_SEPARATOR_IN_NAME` | members[1].name = M-00009 | Parsed name begins/ends with a non-letter character '–': a list separator was left inside the name by the Step 3A parser (tool defect, not a data error). | 1. Protais MUKUNZI – 222000817 | 'Protais MUKUNZI –' | None for the owner: the parser must be fixed (separator set lacks the en dash) and the names regenerated. Original text is unaffected. |
| V004 | HIGH | `PARSE_SEPARATOR_IN_NAME` | members[2].name = M-00010 | Parsed name begins/ends with a non-letter character '–': a list separator was left inside the name by the Step 3A parser (tool defect, not a data error). | 2. Divine Kelly TETA – 222001094 | 'Divine Kelly TETA –' | None for the owner: the parser must be fixed (separator set lacks the en dash) and the names regenerated. Original text is unaffected. |
| V005 | HIGH | `PARSE_SEPARATOR_IN_NAME` | members[3].name = M-00011 | Parsed name begins/ends with a non-letter character '–': a list separator was left inside the name by the Step 3A parser (tool defect, not a data error). | 3. Ben Shalom BYISHIMO – 222000726 | 'Ben Shalom BYISHIMO –' | None for the owner: the parser must be fixed (separator set lacks the en dash) and the names regenerated. Original text is unaffected. |
| V006 | HIGH | `PARSE_SEPARATOR_IN_NAME` | members[4].name = M-00012 | Parsed name begins/ends with a non-letter character '–': a list separator was left inside the name by the Step 3A parser (tool defect, not a data error). | 4. Fabrice Bonheur ARAKIZA – 222000291 | 'Fabrice Bonheur ARAKIZA –' | None for the owner: the parser must be fixed (separator set lacks the en dash) and the names regenerated. Original text is unaffected. |
| V007 | INFO | `EDITED_AFTER_SUBMISSION` | row | Google Forms marks these cells as updated by the responder after the first submission: C4, D4. |  |  | Make sure these are the final versions. |

**Reviewer decision:** _(blank)_

### 5.3 Confirmation needed (MEDIUM)

#### RG-0002 - source row 3 - CONFIRMATION NEEDED

Submitted 2026-06-28T21:46:09.359. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Leonce Hirwa ⏎ Contact: 0781705720 ⏎ Email: leoncehirwa21@gmail.com | name: Leonce Hirwa<br>email: leoncehirwa21@gmail.com<br>phone: 0781705720 |
| Topic | The Spectrum of Autoimmune Blistering Diseases in Patients Visiting CHUK: A Five-Year Retrospective Study, 2022-2026 | The Spectrum of Autoimmune Blistering Diseases in Patients Visiting CHUK: A Five-Year Retrospective Study, 2022-2026 |
| Supervisor | Supervisor: Dr AMANI Uwajeni Alice, Contact: +250 788 455 211 | name: Dr AMANI Uwajeni Alice<br>email: *(none)*<br>phone: +250 788 455 211<br>kind: NAMED |

**Proposed:** Group ID `RG-0002`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00005 | 1 | 1. Leonce HIRWA 222000686 | Leonce HIRWA | 222000686 | TRUE (proposed) | - |
| M-00006 | 2 | 2. Moses NSHIMIYIMANA 222000893 | Moses NSHIMIYIMANA | 222000893 | FALSE | - |
| M-00007 | 3 | 3. Adeline ISHIMWE 222001152 | Adeline ISHIMWE | 222001152 | FALSE | - |
| M-00008 | 4 | 4. Rwibutso Parfait Bonheur 222000371 | Rwibutso Parfait Bonheur | 222000371 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V002 | MEDIUM | `SUPERVISOR_EMAIL_MISSING` | supervisor.email | Supervisor named but no email given. | Supervisor: Dr AMANI Uwajeni Alice, Contact: +250 788 455 211 | email = null | Obtain email or confirm blank. |

**Reviewer decision:** _(blank)_

#### RG-0004 - source row 5 - CONFIRMATION NEEDED

Submitted 2026-06-30T06:33:16.508. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Egide Ndayambaje  | name: Egide Ndayambaje<br>email: *(none)*<br>phone: *(none)* |
| Topic | Prevalence of Prolapsed Lumbar Intervertebral Disc Among Patients Presenting with Low Back Pain at Rwanda Military Referral and Teaching Hospital: A Five-Year Retrospective Study (2021–2025) | Prevalence of Prolapsed Lumbar Intervertebral Disc Among Patients Presenting with Low Back Pain at Rwanda Military Referral and Teaching Hospital: A Five-Year Retrospective Study (2021–2025) |
| Supervisor | Prof Nkusi Agabe Emmanuel  | name: Prof Nkusi Agabe Emmanuel<br>email: *(none)*<br>phone: *(none)*<br>kind: NAMED |

**Proposed:** Group ID `RG-0004`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 2.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00013 | 1 | 1. HABYARIMANA Rafiki:222000394 | HABYARIMANA Rafiki | 222000394 | FALSE | - |
| M-00014 | 2 | 2. Ndayambaje Egide 222000879 | Ndayambaje Egide | 222000879 | TRUE (proposed) | - |
| M-00015 | 3 | 3. UMUGANWA Assumpta 222000577 | UMUGANWA Assumpta | 222000577 | FALSE | - |
| M-00016 | 4 | 4. NABAYO Dieudonné 222000536 | NABAYO Dieudonné | 222000536 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V008 | MEDIUM | `LEADER_EMAIL_MISSING` | leader.email | No leader email in the leader cell. | Egide Ndayambaje  | email = null | Obtain the leader's email, or confirm it is to stay blank. |
| V009 | MEDIUM | `LEADER_PHONE_MISSING` | leader.phone | No leader phone in the leader cell. | Egide Ndayambaje  | phone = null | Obtain the leader's phone, or confirm it is to stay blank. |
| V010 | MEDIUM | `SUPERVISOR_EMAIL_MISSING` | supervisor.email | Supervisor named but no email given. | Prof Nkusi Agabe Emmanuel | email = null | Obtain email or confirm blank. |
| V011 | MEDIUM | `SUPERVISOR_PHONE_MISSING` | supervisor.phone | Supervisor named but no phone given. | Prof Nkusi Agabe Emmanuel | phone = null | Obtain phone or confirm blank. |

**Reviewer decision:** _(blank)_

#### RG-0005 - source row 6 - CONFIRMATION NEEDED

Submitted 2026-06-30T09:15:34.778. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | HIMBAZIMANA Elyse Christian  ⏎ himbazimanaelysechristian@gmail.com  ⏎ +250784296662 | name: HIMBAZIMANA Elyse Christian<br>email: himbazimanaelysechristian@gmail.com<br>phone: +250784296662 |
| Topic | Risk Factors Associated with Postoperative Peritonitis Among Adult Patients Who Underwent Laparotomy at CHUK in 2025. | Risk Factors Associated with Postoperative Peritonitis Among Adult Patients Who Underwent Laparotomy at CHUK in 2025. |
| Supervisor | Dr. Justin BAYISENGA. bayijusbucyana@yahoo.fr   +250 788 641 306 | name: Dr. Justin BAYISENGA<br>email: bayijusbucyana@yahoo.fr<br>phone: +250 788 641 306<br>kind: NAMED |

**Proposed:** Group ID `RG-0005`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 4.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00017 | 1 | 1. IRADUKUNDA Devotha 222000745 | IRADUKUNDA Devotha | 222000745 | FALSE | - |
| M-00018 | 2 | 2.Imanizabayo Chantal 222001093 | Imanizabayo Chantal | 222001093 | FALSE | - |
| M-00019 | 3 | 3.Ahmedelkhatem Abdelgader 224021619 | Ahmedelkhatem Abdelgader | 224021619 | FALSE | V012 REG_PREFIX_UNUSUAL (LOW) |
| M-00020 | 4 | 4. HIMBAZIMANA Elyse Christian 222000137 | HIMBAZIMANA Elyse Christian | 222000137 | TRUE (proposed) | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V087 | MEDIUM | `SUPERVISOR_SHARED_NAME_VARIES` | supervisor | Same supervisor email bayijusbucyana@yahoo.fr in rows 6, 21, name written 'Dr. Justin BAYISENGA' vs 'Dr Justin Abayisenga'. | Dr. Justin BAYISENGA. bayijusbucyana@yahoo.fr   +250 788 641 306 | Dr. Justin BAYISENGA | Confirm it is the same person and which spelling is correct. Check the supervisor's capacity limit, if any. |
| V012 | LOW | `REG_PREFIX_UNUSUAL` | members[3].reg_no = M-00019 | 9 digits but starts '2240', not 2220 (the prefix of 126 of 135 distinct numbers). May be a different intake or a typo. | 3.Ahmedelkhatem Abdelgader 224021619 | 224021619 | Confirm the number is valid. |

**Reviewer decision:** _(blank)_

#### RG-0007 - source row 8 - CONFIRMATION NEEDED

Submitted 2026-06-30T09:51:33.266. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | IRADUKUNDA JEAN DAMOUR ⏎ iradukuundajeandamour@gmail.com ⏎ tel: 0783532213 | name: IRADUKUNDA JEAN DAMOUR<br>email: iradukuundajeandamour@gmail.com<br>phone: 0783532213 |
| Topic | "ASSESSMENT OF HOLISTIC CARE DELIVERY FOR PATIENTS AND CAREGIVERS IN HEALTHY CARE SETTINGS IN RWANDA", PHYSICAL , BIOLOGICAL, PSYCHOLOGICAL, MENTAL, EMOTIONAL , SOCIAL AND SPIRITUAL WELL BEING. | "ASSESSMENT OF HOLISTIC CARE DELIVERY FOR PATIENTS AND CAREGIVERS IN HEALTHY CARE SETTINGS IN RWANDA", PHYSICAL , BIOLOGICAL, PSYCHOLOGICAL, MENTAL, EMOTIONAL , SOCIAL AND SPIRITUAL WELL BEING. |
| Supervisor | NAMES; DR MUKESHIMANA OLIVA ;EMAIL; omukeshimana3@gmail.com,OR omukeshimana@pih.org , CONTACT : +250 788 769 582 | name: DR MUKESHIMANA OLIVA<br>email: omukeshimana3@gmail.com; omukeshimana@pih.org<br>phone: +250 788 769 582<br>kind: NAMED |

**Proposed:** Group ID `RG-0007`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00025 | 1 | 1. IRADUKUNDA JEAN DAMOUR :222000751 | IRADUKUNDA JEAN DAMOUR | 222000751 | TRUE (proposed) | - |
| M-00026 | 2 | 2. UWASE Mariam, 222000347 | UWASE Mariam | 222000347 | FALSE | - |
| M-00027 | 3 | 3. MUHIRWA Parfait, 222001180 | MUHIRWA Parfait | 222001180 | FALSE | - |
| M-00028 | 4 | 4. ISHIMWE Regis 222000531 | ISHIMWE Regis | 222000531 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V015 | MEDIUM | `SUPERVISOR_MULTIPLE_CONTACTS` | supervisor | 2 emails / 1 phones given but the database has one of each. | NAMES; DR MUKESHIMANA OLIVA ;EMAIL; omukeshimana3@gmail.com,OR omukeshimana@pih.org , CONTACT : +250 788 769 582 | emails=['omukeshimana3@gmail.com', 'omukeshimana@pih.org'] phones=['+250 788 769 582'] | Which email/phone is primary? Where do the others go? |
| V016 | MEDIUM | `TOPIC_EXTRA_TEXT` | topic | Title is followed by an appended list of well-being dimensions. | "ASSESSMENT OF HOLISTIC CARE DELIVERY FOR PATIENTS AND CAREGIVERS IN HEALTHY CARE SETTINGS IN RWANDA", PHYSICAL , BIOLOGICAL, PSYCHOLOGICAL, MENTAL, EMOTIONAL , SOCIAL AND SPIRITUAL WELL BEING. | "ASSESSMENT OF HOLISTIC CARE DELIVERY FOR PATIENTS AND CAREGIVERS IN HEALTHY CARE SETTINGS IN RWANDA", PHYSICAL , BIOLOGICAL, PSYCHOLOGICAL, MENTAL, EMOTIONAL , SOCIAL AND SPIRITUAL WELL BEING. | Is the appended list part of the topic? |

**Reviewer decision:** _(blank)_

#### RG-0010 - source row 11 - CONFIRMATION NEEDED

Submitted 2026-07-01T10:55:28.136. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | IZERE HARELIMANA Marie Elyse ⏎  0786 133 752 izerehelyse@gmal.com | name: IZERE HARELIMANA Marie Elyse<br>email: izerehelyse@gmal.com<br>phone: 0786 133 752 |
| Topic | Prevalence and associated factors of surgical site infections after ceasarean section at hospital. | Prevalence and associated factors of surgical site infections after ceasarean section at hospital. |
| Supervisor | MUTABAZI Jean De La Croix   0785089990 cmutabazi@chub.rw | name: MUTABAZI Jean De La Croix<br>email: cmutabazi@chub.rw<br>phone: 0785089990<br>kind: NAMED |

**Proposed:** Group ID `RG-0010`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00037 | 1 | 1. IZERE HARELIMANA Marie Elyse 222001173 | IZERE HARELIMANA Marie Elyse | 222001173 | TRUE (proposed) | - |
| M-00038 | 2 | 2. ITANGISHAKA Sylvie 222000435 | ITANGISHAKA Sylvie | 222000435 | FALSE | - |
| M-00039 | 3 | 3. TWIZERIMANA Odille 222000506 | TWIZERIMANA Odille | 222000506 | FALSE | - |
| M-00040 | 4 | 4. ISEZERANO Albertine UWIMANA 222000505 | ISEZERANO Albertine UWIMANA | 222000505 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V024 | MEDIUM | `LEADER_EMAIL_DOMAIN` | leader.email | Email domain 'gmal.com' is not a common provider and looks like a misspelling of gmail.com. | IZERE HARELIMANA Marie Elyse ⏎  0786 133 752 izerehelyse@gmal.com | izerehelyse@gmal.com | Confirm the email address is deliverable. |
| V025 | INFO | `SUPERVISOR_NO_TITLE` | supervisor.name | Supervisor name has no title (Dr/Prof). Kept as written. | MUTABAZI Jean De La Croix   0785089990 cmutabazi@chub.rw | MUTABAZI Jean De La Croix | - |

**Reviewer decision:** _(blank)_

#### RG-0020 - source row 21 - CONFIRMATION NEEDED

Submitted 2026-07-10T10:16:33.719. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Name: Gisele UMUMARARUNGU  222000439 ⏎ Email: ugisele07@gmail.com ⏎ Phone: ⟦U+202A⟧+250⟦U+00A0⟧783⟦U+00A0⟧644⟦U+00A0⟧358⟦U+202C⟧ | name: Gisele UMUMARARUNGU<br>email: ugisele07@gmail.com<br>phone: +250⟦U+00A0⟧783⟦U+00A0⟧644⟦U+00A0⟧358<br>reg (in cell): 222000439 |
| Topic | Prevalence of Surgical Site Infections in Rwandan hospitals | Prevalence of Surgical Site Infections in Rwandan hospitals |
| Supervisor | Name: Dr Justin Abayisenga Phone: +250 788 641 306 Email: bayijusbucyana@yahoo.fr | name: Dr Justin Abayisenga<br>email: bayijusbucyana@yahoo.fr<br>phone: +250 788 641 306<br>kind: NAMED |

**Proposed:** Group ID `RG-0020`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 4.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00076 | 1 | 1.Christa Mikamiro 222000759 | Christa Mikamiro | 222000759 | FALSE | - |
| M-00077 | 2 | 2.Bonheur Dushimimana 222001279 | Bonheur Dushimimana | 222001279 | FALSE | - |
| M-00078 | 3 | 3.Jean Paul NIYOMUHOZA 222000712 | Jean Paul NIYOMUHOZA | 222000712 | FALSE | - |
| M-00079 | 4 | 4.Gisele UMUMARARUNGU  ⏎ 222000439 | Gisele UMUMARARUNGU | 222000439 | TRUE (proposed) | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V088 | MEDIUM | `SUPERVISOR_SHARED_NAME_VARIES` | supervisor | Same supervisor email bayijusbucyana@yahoo.fr in rows 6, 21, name written 'Dr. Justin BAYISENGA' vs 'Dr Justin Abayisenga'. | Name: Dr Justin Abayisenga Phone: +250 788 641 306 Email: bayijusbucyana@yahoo.fr | Dr Justin Abayisenga | Confirm it is the same person and which spelling is correct. Check the supervisor's capacity limit, if any. |
| V046 | LOW | `LEADER_REG_IN_LEADER_CELL` | leader.reg_no | Leader registration number appears in the leader cell and matches the member list (LEADER_REG_FOUND_AT_MEMBER_4). | Name: Gisele UMUMARARUNGU  222000439 ⏎ Email: ugisele07@gmail.com ⏎ Phone: ⟦U+202A⟧+250⟦U+00A0⟧783⟦U+00A0⟧644⟦U+00A0⟧358⟦U+202C⟧ | 222000439 | None needed beyond confirming the leader's reg no. |
| V047 | LOW | `INVISIBLE_CHAR_IN_CELL` | leader cell | Invisible/special characters U+00A0, U+202A, U+202C in the leader cell (kept in original text). | 'Name: Gisele UMUMARARUNGU  222000439\nEmail: ugisele07@gmail.com\nPhone: \u202a+250\xa0783\xa0644\xa0358\u202c' |  | Cleaning policy for phone numbers (U+202A/U+202C/U+00A0). |

**Reviewer decision:** _(blank)_

#### RG-0021 - source row 22 - CONFIRMATION NEEDED

Submitted 2026-07-10T16:22:34.400. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Fabrice ISHIMWE  ⏎ fabishimwe2k@gmail.com ⏎ +250787702681 | name: Fabrice ISHIMWE<br>email: fabishimwe2k@gmail.com<br>phone: +250787702681 |
| Topic | Academic Stress as a Predictor of Mental Health Challenges and Help-Seeking Behavior Among Students at the College of Medicine and Health Sciences, University of Rwanda. | Academic Stress as a Predictor of Mental Health Challenges and Help-Seeking Behavior Among Students at the College of Medicine and Health Sciences, University of Rwanda. |
| Supervisor | Need an assistant  | name: *(none)*<br>email: *(none)*<br>phone: *(none)*<br>kind: PLACEHOLDER |

**Proposed:** Group ID `RG-0021`; Supervisor Status suggestion `NOT_YET (unconfirmed)` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00080 | 1 | 1. Fabrice ISHIMWE 222000591 | Fabrice ISHIMWE | 222000591 | TRUE (proposed) | - |
| M-00081 | 2 | 2. Nathalie Bukoko ISIMBI 222000454 | Nathalie Bukoko ISIMBI | 222000454 | FALSE | - |
| M-00082 | 3 | 3. Jean Claude Ashimwe MURENZI 218001297 | Jean Claude Ashimwe MURENZI | 218001297 | FALSE | V049 REG_PREFIX_UNUSUAL (LOW) |
| M-00083 | 4 | 4. Wilson NDIZEYE 222000520 | Wilson NDIZEYE | 222000520 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V048 | MEDIUM | `SUPERVISOR_PLACEHOLDER_AMBIGUOUS` | supervisor | Placeholder wording is ambiguous: 'Need an assistant' | Need an assistant  | kind = PLACEHOLDER; suggested status NOT_YET | Row 22: does 'Need an assistant' mean no supervisor yet? Confirm NOT_YET. |
| V049 | LOW | `REG_PREFIX_UNUSUAL` | members[3].reg_no = M-00082 | 9 digits but starts '2180', not 2220 (the prefix of 126 of 135 distinct numbers). May be a different intake or a typo. | 3. Jean Claude Ashimwe MURENZI 218001297 | 218001297 | Confirm the number is valid. |

**Reviewer decision:** _(blank)_

#### RG-0023 - source row 24 - CONFIRMATION NEEDED

Submitted 2026-07-10T19:47:40.999. Members listed: 3.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Mugenga Elyse  ⏎ mugengaelyse96@gmail.com  ⏎ 0722095645 | name: Mugenga Elyse<br>email: mugengaelyse96@gmail.com<br>phone: 0722095645 |
| Topic | Medical Students' Perceptions of the Need for Simulation-Based Training in Trauma Management at Rwandan Teaching Hospitals. | Medical Students' Perceptions of the Need for Simulation-Based Training in Trauma Management at Rwandan Teaching Hospitals. |
| Supervisor | We are still looking for one. | name: *(none)*<br>email: *(none)*<br>phone: *(none)*<br>kind: PLACEHOLDER |

**Proposed:** Group ID `RG-0023`; Supervisor Status suggestion `NOT_YET` (not decided); leader = member 3.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00088 | 1 | 1. Methode Yusufu Abdoulkarim. 222000522 | Methode Yusufu Abdoulkarim | 222000522 | FALSE | - |
| M-00089 | 2 | 2. NIYOGUHIMBAZWA NGOGA PATRICK. 222000472 | NIYOGUHIMBAZWA NGOGA PATRICK | 222000472 | FALSE | - |
| M-00090 | 3 | 3. Mugenga Elyse. 222000549 | Mugenga Elyse | 222000549 | TRUE (proposed) | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V055 | MEDIUM | `MEMBER_COUNT_3` | members | 3 members listed; 32 of 35 groups list 4. | 1. Methode Yusufu Abdoulkarim. 222000522    ⏎ 2. NIYOGUHIMBAZWA NGOGA PATRICK. 222000472 ⏎ 3. Mugenga Elyse. 222000549 | 3 members | Is the group really 3 people, or is a member missing? |
| V054 | LOW | `SUPERVISOR_PLACEHOLDER` | supervisor | No supervisor named; placeholder text: 'We are still looking for one.' | We are still looking for one. | kind = PLACEHOLDER; suggested status NOT_YET | Confirm NOT_YET. |

**Reviewer decision:** _(blank)_

#### RG-0024 - source row 25 - CONFIRMATION NEEDED

Submitted 2026-07-10T20:10:07.171. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Twagirayesu Jean Baptiste,tel: 0786846772, email: tbapisteange@gmail.com | name: Twagirayesu Jean Baptiste<br>email: tbapisteange@gmail.com<br>phone: 0786846772 |
| Topic | prevalence and clinical patterns of Chronic suppurative Otitis Media among patients attending ENT/ OPD at RMTH | prevalence and clinical patterns of Chronic suppurative Otitis Media among patients attending ENT/ OPD at RMTH |
| Supervisor | Gasana Edgar, tel:+250 788 821 357, emails:gedgaki2015@gmail.com | name: Gasana Edgar<br>email: gedgaki2015@gmail.com<br>phone: +250 788 821 357<br>kind: NAMED |

**Proposed:** Group ID `RG-0024`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00091 | 1 | 1.Twgirayesu Jean Baptiste 222000922 | Twgirayesu Jean Baptiste | 222000922 | TRUE (proposed) | - |
| M-00092 | 2 | 2. KWIZERA Mireille Emerance 222000719 | KWIZERA Mireille Emerance | 222000719 | FALSE | - |
| M-00093 | 3 | 3. Ronald NTAGANDA 220018526 | Ronald NTAGANDA | 220018526 | FALSE | V058 REG_PREFIX_UNUSUAL (LOW) |
| M-00094 | 4 | 4. Angelo Dusengiyumva 221032048 | Angelo Dusengiyumva | 221032048 | FALSE | V059 REG_PREFIX_UNUSUAL (LOW) |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V056 | MEDIUM | `LEADER_NAME_SPELLING_DIFFERS` | leader / members | Leader name and member-list name differ in spelling (NAME_FUZZY(0.98)). | leader: Twagirayesu Jean Baptiste \| member: Twgirayesu Jean Baptiste | matched member 1 | Which spelling is correct? Is it the same person? |
| V058 | LOW | `REG_PREFIX_UNUSUAL` | members[3].reg_no = M-00093 | 9 digits but starts '2200', not 2220 (the prefix of 126 of 135 distinct numbers). May be a different intake or a typo. | 3. Ronald NTAGANDA 220018526 | 220018526 | Confirm the number is valid. |
| V059 | LOW | `REG_PREFIX_UNUSUAL` | members[4].reg_no = M-00094 | 9 digits but starts '2210', not 2220 (the prefix of 126 of 135 distinct numbers). May be a different intake or a typo. | 4. Angelo Dusengiyumva 221032048 | 221032048 | Confirm the number is valid. |
| V057 | INFO | `SUPERVISOR_NO_TITLE` | supervisor.name | Supervisor name has no title (Dr/Prof). Kept as written. | Gasana Edgar, tel:+250 788 821 357, emails:gedgaki2015@gmail.com | Gasana Edgar | - |

**Reviewer decision:** _(blank)_

#### RG-0026 - source row 27 - CONFIRMATION NEEDED

Submitted 2026-07-10T21:51:14.328. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Name: Kamanzi Herve TUYISHIME  ⏎ Email: hervetk2@gmail.com   ⏎ Contact: +250789611447  | name: Kamanzi Herve TUYISHIME<br>email: hervetk2@gmail.com<br>phone: +250789611447 |
| Topic | Assessment of Post-Discharge Medication Adherence, Appointment Compliance, and Patient Readiness for mobile Health Reminders in Chronic Care Wards. | Assessment of Post-Discharge Medication Adherence, Appointment Compliance, and Patient Readiness for mobile Health Reminders in Chronic Care Wards. |
| Supervisor | Col Dr John Bukuru, Contact: +25088754769 | name: Col Dr John Bukuru<br>email: *(none)*<br>phone: +25088754769<br>kind: NAMED |

**Proposed:** Group ID `RG-0026`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00099 | 1 | 1. Kamanzi Herve TUYISHIME  222000165 | Kamanzi Herve TUYISHIME | 222000165 | TRUE (proposed) | - |
| M-00100 | 2 | 2. Mizab Babiker Mustafa Abdallah  224021333 | Mizab Babiker Mustafa Abdallah | 224021333 | FALSE | V064 REG_PREFIX_UNUSUAL (LOW) |
| M-00101 | 3 | 3. Jean Pierre KURADUSENGE  222000413 | Jean Pierre KURADUSENGE | 222000413 | FALSE | - |
| M-00102 | 4 | 4. Paul Niyonkuru 222000448 | Paul Niyonkuru | 222000448 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V062 | MEDIUM | `SUPERVISOR_EMAIL_MISSING` | supervisor.email | Supervisor named but no email given. | Col Dr John Bukuru, Contact: +25088754769 | email = null | Obtain email or confirm blank. |
| V063 | MEDIUM | `SUPERVISOR_PHONE_FORMAT` | supervisor.phone | Supervisor phone is not a recognisable Rwandan mobile number (11 digits). | Col Dr John Bukuru, Contact: +25088754769 | +25088754769 | Confirm the correct number (a digit may be missing or extra). |
| V064 | LOW | `REG_PREFIX_UNUSUAL` | members[2].reg_no = M-00100 | 9 digits but starts '2240', not 2220 (the prefix of 126 of 135 distinct numbers). May be a different intake or a typo. | 2. Mizab Babiker Mustafa Abdallah  224021333 | 224021333 | Confirm the number is valid. |

**Reviewer decision:** _(blank)_

#### RG-0027 - source row 28 - CONFIRMATION NEEDED

Submitted 2026-07-10T23:04:19.156. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | IRASUBIZA Antipas, 0787663776, twese5k@gmail.com | name: IRASUBIZA Antipas<br>email: twese5k@gmail.com<br>phone: 0787663776 |
| Topic | Exploring the Role of Artificial Intelligence in Supporting Clinical Reasoning Among Medical Students in Rwanda | Exploring the Role of Artificial Intelligence in Supporting Clinical Reasoning Among Medical Students in Rwanda |
| Supervisor | Dr. Jackson Ndekezi , phone: 07873777077   Email: jkndekezi@gmail.com | name: Dr. Jackson Ndekezi<br>email: jkndekezi@gmail.com<br>phone: 07873777077<br>kind: NAMED |

**Proposed:** Group ID `RG-0027`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00103 | 1 | 1. IRASUBIZA Antipas: 222001155 | IRASUBIZA Antipas | 222001155 | TRUE (proposed) | - |
| M-00104 | 2 | 2. Twese hozana chaste: 222001055 | Twese hozana chaste | 222001055 | FALSE | - |
| M-00105 | 3 | 3. DUSINGIZE Aubin: 222000804 | DUSINGIZE Aubin | 222000804 | FALSE | - |
| M-00106 | 4 | 4.  INGABIRE Letitia : 222000445 | INGABIRE Letitia | 222000445 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V065 | MEDIUM | `SUPERVISOR_PHONE_FORMAT` | supervisor.phone | Supervisor phone is not a recognisable Rwandan mobile number (11 digits). | Dr. Jackson Ndekezi , phone: 07873777077   Email: jkndekezi@gmail.com | 07873777077 | Confirm the correct number (a digit may be missing or extra). |

**Reviewer decision:** _(blank)_

#### RG-0028 - source row 29 - CONFIRMATION NEEDED

Submitted 2026-07-10T23:43:57.188. Members listed: 3.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Name: Divin NDUWIMANA ⏎ Email: nduwimanadivin33@gmail.com ⏎ Phone: +250785571484 ⏎ Reg Number: 222000424 | name: Divin NDUWIMANA<br>email: nduwimanadivin33@gmail.com<br>phone: +250785571484<br>reg (in cell): 222000424 |
| Topic | "Sexual and Reproductive Health Knowledge, Experiences, and Protection Needs of Adolescents with Down Syndrome in Rwanda". | "Sexual and Reproductive Health Knowledge, Experiences, and Protection Needs of Adolescents with Down Syndrome in Rwanda". |
| Supervisor | 1. Prof. Leon MUTESA,  Phone: +250788451013,  Email: l.mutesa@ur.ac.rw  | name: Prof. Leon MUTESA<br>email: l.mutesa@ur.ac.rw<br>phone: +250788451013<br>kind: NAMED |

**Proposed:** Group ID `RG-0028`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00107 | 1 | 1. Divin NDUWIMANA : 222000424 | Divin NDUWIMANA | 222000424 | TRUE (proposed) | - |
| M-00108 | 2 | 2. Simpliste ISANO : 222001033 | Simpliste ISANO | 222001033 | FALSE | - |
| M-00109 | 3 | 3. Olivier NDAYISHIMIYE : 222000870 | Olivier NDAYISHIMIYE | 222000870 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V068 | MEDIUM | `MEMBER_COUNT_3` | members | 3 members listed; 32 of 35 groups list 4. | 1. Divin NDUWIMANA : 222000424 ⏎ 2. Simpliste ISANO : 222001033  ⏎ 3. Olivier NDAYISHIMIYE : 222000870 | 3 members | Is the group really 3 people, or is a member missing? |
| V066 | LOW | `LEADER_REG_IN_LEADER_CELL` | leader.reg_no | Leader registration number appears in the leader cell and matches the member list (LEADER_REG_FOUND_AT_MEMBER_1). | Name: Divin NDUWIMANA ⏎ Email: nduwimanadivin33@gmail.com ⏎ Phone: +250785571484 ⏎ Reg Number: 222000424 | 222000424 | None needed beyond confirming the leader's reg no. |
| V067 | LOW | `SUPERVISOR_LIST_PREFIX` | supervisor | Cell starts '1.' as if one of a list; only one supervisor present. | 1. Prof. Leon MUTESA,  Phone: +250788451013,  Email: l.mutesa@ur.ac.rw | Prof. Leon MUTESA | Was a second supervisor intended? |

**Reviewer decision:** _(blank)_

#### RG-0029 - source row 30 - CONFIRMATION NEEDED

Submitted 2026-07-11T20:48:20.102. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | IZIVUGIRA Theoneste  ⏎ Email: izivugirat@gmail.com  ⏎  | name: IZIVUGIRA Theoneste<br>email: izivugirat@gmail.com<br>phone: *(none)* |
| Topic | Prevalence of diabetic ketoacidosis (DKA)and their associated factors among adult above 40 years old with type 2 diabetes. | Prevalence of diabetic ketoacidosis (DKA)and their associated factors among adult above 40 years old with type 2 diabetes. |
| Supervisor | Email: niyodalph@yahoo.fr   Name: Niyodusenga Alphonse Phone:   +250788581592 | name: Niyodusenga Alphonse<br>email: niyodalph@yahoo.fr<br>phone: +250788581592<br>kind: NAMED |

**Proposed:** Group ID `RG-0029`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00110 | 1 | 1. IZIVUGIRA Theoneste  222001091 | IZIVUGIRA Theoneste | 222001091 | TRUE (proposed) | - |
| M-00111 | 2 | ⟦U+200E⟧2.Murekatete Clarisse 222000342 | Murekatete Clarisse | 222000342 | FALSE | - |
| M-00112 | 3 | 3. IZABAYO Martha 222000655 | IZABAYO Martha | 222000655 | FALSE | - |
| M-00113 | 4 | 4. Uwineza joyeuse  222000788 | Uwineza joyeuse | 222000788 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V069 | MEDIUM | `LEADER_PHONE_MISSING` | leader.phone | No leader phone in the leader cell. | IZIVUGIRA Theoneste  ⏎ Email: izivugirat@gmail.com  ⏎  | phone = null | Obtain the leader's phone, or confirm it is to stay blank. |
| V071 | LOW | `INVISIBLE_CHAR_IN_CELL` | members cell | U+200E before list number (kept). | '1. IZIVUGIRA Theoneste  222001091\n\u200e2.Murekatete Cl' |  | - |
| V070 | INFO | `SUPERVISOR_NO_TITLE` | supervisor.name | Supervisor name has no title (Dr/Prof). Kept as written. | Email: niyodalph@yahoo.fr   Name: Niyodusenga Alphonse Phone:   +250788581592 | Niyodusenga Alphonse | - |

**Reviewer decision:** _(blank)_

#### RG-0030 - source row 31 - CONFIRMATION NEEDED

Submitted 2026-07-11T21:53:55.855 (cells edited after submission: E31). Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | MUNEZERO Dieudonne 0780154874 | name: MUNEZERO Dieudonne<br>email: *(none)*<br>phone: 0780154874 |
| Topic | Assessment of postoperative pain management practices among patients undergoing major surgery in Rwanda. | Assessment of postoperative pain management practices among patients undergoing major surgery in Rwanda. |
| Supervisor | Proposed supervisor we wait for her to reply for Email.   | name: *(none)*<br>email: *(none)*<br>phone: *(none)*<br>kind: PLACEHOLDER |

**Proposed:** Group ID `RG-0030`; Supervisor Status suggestion `NOT_YET (unconfirmed)` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00114 | 1 | 1. MUNEZERO Dieudonne 222000563 | MUNEZERO Dieudonne | 222000563 | TRUE (proposed) | - |
| M-00115 | 2 | 2. ISIRADUHENDA MERC 222000872 | ISIRADUHENDA MERC | 222000872 | FALSE | - |
| M-00116 | 3 | 3. MWIZERWA Patrick  222000438 | MWIZERWA Patrick | 222000438 | FALSE | - |
| M-00117 | 4 | 4. MUJYASIYONI Elisee  222000359 | MUJYASIYONI Elisee | 222000359 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V072 | MEDIUM | `LEADER_EMAIL_MISSING` | leader.email | No leader email in the leader cell. | MUNEZERO Dieudonne 0780154874 | email = null | Obtain the leader's email, or confirm it is to stay blank. |
| V073 | MEDIUM | `SUPERVISOR_PLACEHOLDER_AMBIGUOUS` | supervisor | Placeholder wording is ambiguous: 'Proposed supervisor we wait for her to reply for Email.' | Proposed supervisor we wait for her to reply for Email.   | kind = PLACEHOLDER; suggested status NOT_YET | Row 31: a supervisor seems chosen ('wait for her to reply') but is unnamed; is status NOT_YET? Confirm NOT_YET. |
| V074 | INFO | `EDITED_AFTER_SUBMISSION` | row | Google Forms marks these cells as updated by the responder after the first submission: E31. |  |  | Make sure these are the final versions. |

**Reviewer decision:** _(blank)_

#### RG-0032 - source row 33 - CONFIRMATION NEEDED

Submitted 2026-07-12T12:47:08.051 (cells edited after submission: E33). Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Names: Muzungu shaban kevin.  ⏎ Mail: muzungu.shaban.kevin@gmail.com ⏎ Mobile phone: +250789734755 | name: Muzungu shaban kevin<br>email: muzungu.shaban.kevin@gmail.com<br>phone: +250789734755 |
| Topic | Awareness and perception of pathological anxiety among university students in Kigali | Awareness and perception of pathological anxiety among university students in Kigali |
| Supervisor | Dr MUDENGE charles. Mobile phone: ⟦U+202A⟧+250⟦U+00A0⟧788⟦U+00A0⟧312⟦U+00A0⟧895⟦U+202C⟧ | name: Dr MUDENGE charles<br>email: *(none)*<br>phone: +250⟦U+00A0⟧788⟦U+00A0⟧312⟦U+00A0⟧895<br>kind: NAMED |

**Proposed:** Group ID `RG-0032`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00122 | 1 | 1. MUZUNGU Shaban Kevin 222000916 | MUZUNGU Shaban Kevin | 222000916 | TRUE (proposed) | - |
| M-00123 | 2 | 2. IRUMVA Serge 222000637 | IRUMVA Serge | 222000637 | FALSE | - |
| M-00124 | 3 | 3. SHIMIRWA Honorine 222001277 | SHIMIRWA Honorine | 222001277 | FALSE | - |
| M-00125 | 4 | 4. SANO pascaline 222000673 | SANO pascaline | 222000673 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V078 | MEDIUM | `SUPERVISOR_EMAIL_MISSING` | supervisor.email | Supervisor named but no email given. | Dr MUDENGE charles. Mobile phone: ⟦U+202A⟧+250⟦U+00A0⟧788⟦U+00A0⟧312⟦U+00A0⟧895⟦U+202C⟧ | email = null | Obtain email or confirm blank. |
| V079 | LOW | `INVISIBLE_CHAR_IN_CELL` | supervisor cell | Invisible/special characters U+00A0, U+202A, U+202C in the supervisor cell (kept in original text). | 'Dr MUDENGE charles. Mobile phone: \u202a+250\xa0788\xa0312\xa0895\u202c' |  | Cleaning policy for phone numbers (U+202A/U+202C/U+00A0). |
| V080 | INFO | `EDITED_AFTER_SUBMISSION` | row | Google Forms marks these cells as updated by the responder after the first submission: E33. |  |  | Make sure these are the final versions. |

**Reviewer decision:** _(blank)_

### 5.4 Ready with notes (LOW only)

#### RG-0006 - source row 7 - READY WITH NOTES

Submitted 2026-07-09T19:31:27.864 (cells edited after submission: E7). Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Berayo Giraso Sandrine Erica  ⏎ 0791079828 ⏎ ericasandrineberayogiraso@gmail.com  | name: Berayo Giraso Sandrine Erica<br>email: ericasandrineberayogiraso@gmail.com<br>phone: 0791079828 |
| Topic | Preferences for medical student among surgical and non surgical specialities in residency | Preferences for medical student among surgical and non surgical specialities in residency |
| Supervisor | Not yet | name: *(none)*<br>email: *(none)*<br>phone: *(none)*<br>kind: PLACEHOLDER |

**Proposed:** Group ID `RG-0006`; Supervisor Status suggestion `NOT_YET` (not decided); leader = member 4.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00021 | 1 | 1. Agasaro Lisa 222000048 | Agasaro Lisa | 222000048 | FALSE | - |
| M-00022 | 2 | 2. Izihirwa Hitimana Sandrine 222000290 | Izihirwa Hitimana Sandrine | 222000290 | FALSE | - |
| M-00023 | 3 | 3. Izabayo Martin 222001102 | Izabayo Martin | 222001102 | FALSE | - |
| M-00024 | 4 | 4. Berayo Giraso Sandrine Erica 222000298 | Berayo Giraso Sandrine Erica | 222000298 | TRUE (proposed) | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V013 | LOW | `SUPERVISOR_PLACEHOLDER` | supervisor | No supervisor named; placeholder text: 'Not yet' | Not yet | kind = PLACEHOLDER; suggested status NOT_YET | Confirm NOT_YET. |
| V014 | INFO | `EDITED_AFTER_SUBMISSION` | row | Google Forms marks these cells as updated by the responder after the first submission: E7. |  |  | Make sure these are the final versions. |

**Reviewer decision:** _(blank)_

#### RG-0008 - source row 9 - READY WITH NOTES

Submitted 2026-06-30T10:13:34.857. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Names: MUKUNDWA Anne Barbara ⏎ Email: annebarbaramukundwa@gmail.com ⏎ Phone number: 0786290469 | name: MUKUNDWA Anne Barbara<br>email: annebarbaramukundwa@gmail.com<br>phone: 0786290469 |
| Topic | “Exploring the Knowledge, Attitudes, and Practices related to mosquito net use among University of Rwanda students in 2027" | “Exploring the Knowledge, Attitudes, and Practices related to mosquito net use among University of Rwanda students in 2027" |
| Supervisor | Names:Dr NDUWAYEZU RICHARD.  Email:  nradose@gmail.com.  phone number:   +250 788 610 373                         | name: Dr NDUWAYEZU RICHARD<br>email: nradose@gmail.com<br>phone: +250 788 610 373<br>kind: NAMED |

**Proposed:** Group ID `RG-0008`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00029 | 1 | 1. MUKUNDWA ANNE BARBARA 222000441 | MUKUNDWA ANNE BARBARA | 222000441 | TRUE (proposed) | - |
| M-00030 | 2 | 2. UWURUKUNDO BAZIGA MIREILLE  222000653 | UWURUKUNDO BAZIGA MIREILLE | 222000653 | FALSE | - |
| M-00031 | 3 | 3. KAZIHISE ANGE   222000296 | KAZIHISE ANGE | 222000296 | FALSE | - |
| M-00032 | 4 | 4. MUGISHA FRANCOIS REGIS 222000969 | MUGISHA FRANCOIS REGIS | 222000969 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V017 | LOW | `TOPIC_UNBALANCED_QUOTES` | topic | Unbalanced quotation mark(s) in topic. Not repaired. | “Exploring the Knowledge, Attitudes, and Practices related to mosquito net use among University of Rwanda students in 2027" | “Exploring the Knowledge, Attitudes, and Practices related to mosquito net use among University of Rwanda students in 2027" | Keep as written or tidy later (cleaning policy). |

**Reviewer decision:** _(blank)_

#### RG-0009 - source row 10 - READY WITH NOTES

Submitted 2026-07-10T12:03:06.977 (cells edited after submission: D10, E10). Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Names: Rugambwa Davis ⏎ Email: rugambwadavis@gmail.com ⏎ Tel: 0784785921 | name: Rugambwa Davis<br>email: rugambwadavis@gmail.com<br>phone: 0784785921 |
| Topic | Basic surgical skills Knowledge, Clinical Exposure, and Confidence Among Clinical Year Medical Students from the University of Rwanda: A Cross-Sectional Analytic Study | Basic surgical skills Knowledge, Clinical Exposure, and Confidence Among Clinical Year Medical Students from the University of Rwanda: A Cross-Sectional Analytic Study |
| Supervisor | Not yet acquired  | name: *(none)*<br>email: *(none)*<br>phone: *(none)*<br>kind: PLACEHOLDER |

**Proposed:** Group ID `RG-0009`; Supervisor Status suggestion `NOT_YET` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00033 | 1 | 1. Rugambwa Davis 222000907 | Rugambwa Davis | 222000907 | TRUE (proposed) | - |
| M-00034 | 2 | 2. ⟦U+2060⟧Kwizera Igirukwayo Abel 222000641 | ⟦U+2060⟧Kwizera Igirukwayo Abel | 222000641 | FALSE | V019 INVISIBLE_CHAR_IN_NAME (LOW) |
| M-00035 | 3 | 3. ⟦U+2060⟧Ishimwe Eliane 221008677 | ⟦U+2060⟧Ishimwe Eliane | 221008677 | FALSE | V020 REG_PREFIX_UNUSUAL (LOW); V021 INVISIBLE_CHAR_IN_NAME (LOW) |
| M-00036 | 4 | 4. ⟦U+2060⟧Izihirwe Fiona Orphin 222000328 | ⟦U+2060⟧Izihirwe Fiona Orphin | 222000328 | FALSE | V022 INVISIBLE_CHAR_IN_NAME (LOW) |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V018 | LOW | `SUPERVISOR_PLACEHOLDER` | supervisor | No supervisor named; placeholder text: 'Not yet acquired' | Not yet acquired  | kind = PLACEHOLDER; suggested status NOT_YET | Confirm NOT_YET. |
| V019 | LOW | `INVISIBLE_CHAR_IN_NAME` | members[2].name = M-00034 | Parsed name contains invisible character(s) U+2060. | '2. \u2060Kwizera Igirukwayo Abel 222000641' | '\u2060Kwizera Igirukwayo Abel' | Cleaning policy: strip invisible characters from display fields? Original text stays. |
| V020 | LOW | `REG_PREFIX_UNUSUAL` | members[3].reg_no = M-00035 | 9 digits but starts '2210', not 2220 (the prefix of 126 of 135 distinct numbers). May be a different intake or a typo. | 3. ⟦U+2060⟧Ishimwe Eliane 221008677 | 221008677 | Confirm the number is valid. |
| V021 | LOW | `INVISIBLE_CHAR_IN_NAME` | members[3].name = M-00035 | Parsed name contains invisible character(s) U+2060. | '3. \u2060Ishimwe Eliane 221008677' | '\u2060Ishimwe Eliane' | Cleaning policy: strip invisible characters from display fields? Original text stays. |
| V022 | LOW | `INVISIBLE_CHAR_IN_NAME` | members[4].name = M-00036 | Parsed name contains invisible character(s) U+2060. | '4. \u2060Izihirwe Fiona Orphin 222000328' | '\u2060Izihirwe Fiona Orphin' | Cleaning policy: strip invisible characters from display fields? Original text stays. |
| V023 | INFO | `EDITED_AFTER_SUBMISSION` | row | Google Forms marks these cells as updated by the responder after the first submission: D10, E10. |  |  | Make sure these are the final versions. |

**Reviewer decision:** _(blank)_

#### RG-0015 - source row 16 - READY WITH NOTES

Submitted 2026-07-06T09:06:58.890. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Names: TWIRAGIJIMANA Joseph  ⏎ Email: josephtwiragijimana@gmail.com ⏎ Contact: 0784416562 ⏎  | name: TWIRAGIJIMANA Joseph<br>email: josephtwiragijimana@gmail.com<br>phone: 0784416562 |
| Topic | Knowledge, attitude, and practice toward self-medication among university students. | Knowledge, attitude, and practice toward self-medication among university students. |
| Supervisor | Not found. | name: *(none)*<br>email: *(none)*<br>phone: *(none)*<br>kind: PLACEHOLDER |

**Proposed:** Group ID `RG-0015`; Supervisor Status suggestion `NOT_YET` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00056 | 1 | 1.TWIRAGIJIMANA Joseph      222000092 | TWIRAGIJIMANA Joseph | 222000092 | TRUE (proposed) | - |
| M-00057 | 2 | 2. SHIMWA AIMEE NADEGE     222000485 | SHIMWA AIMEE NADEGE | 222000485 | FALSE | - |
| M-00058 | 3 | 3. UWINGABIRE FLORA             222000302 | UWINGABIRE FLORA | 222000302 | FALSE | - |
| M-00059 | 4 | 4. IGISUBIZO   SAMUEL             222000852 | IGISUBIZO   SAMUEL | 222000852 | FALSE | V037 MEMBER_NAME_EXTRA_SPACES (LOW) |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V036 | LOW | `SUPERVISOR_PLACEHOLDER` | supervisor | No supervisor named; placeholder text: 'Not found.' | Not found. | kind = PLACEHOLDER; suggested status NOT_YET | Confirm NOT_YET. |
| V037 | LOW | `MEMBER_NAME_EXTRA_SPACES` | members[4].name = M-00059 | Name contains repeated spaces (kept as written). | 4. IGISUBIZO   SAMUEL             222000852 | 'IGISUBIZO   SAMUEL' | Cleaning policy. |
| V090 | INFO | `TOPIC_SIMILAR_TO_OTHER_GROUP` | topic | Wording overlaps with row 14 (word overlap 42%). Observation only; not judged a duplicate. | Knowledge, attitude, and practice toward self-medication among university students. | Prevalence and Risk Factors of Self-Medication Among University Students | - |
| V093 | INFO | `TOPIC_SIMILAR_TO_OTHER_GROUP` | topic | Wording overlaps with row 36 (word overlap 46%). Observation only; not judged a duplicate. | Knowledge, attitude, and practice toward self-medication among university students. | Knowledge, Attitude and Practice towards Emergency Contraception among Students of University Of Rwanda | - |

**Reviewer decision:** _(blank)_

#### RG-0022 - source row 23 - READY WITH NOTES

Submitted 2026-07-10T19:16:02.505. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | UWUBUNTU KIMENYI Valentin ⏎ Tel: 0786749513 ⏎ Email: valubuntu2018@gmail.com | name: UWUBUNTU KIMENYI Valentin<br>email: valubuntu2018@gmail.com<br>phone: 0786749513 |
| Topic | Knowledge, Attitudes, and Practices Regarding Breast Self-Examination Among Female Undergraduate Students at the University of Rwanda: A Cross-Sectional Study, 2026/2027 | Knowledge, Attitudes, and Practices Regarding Breast Self-Examination Among Female Undergraduate Students at the University of Rwanda: A Cross-Sectional Study, 2026/2027 |
| Supervisor | Jean luc MWIZERWA Tel: +250⟦U+00A0⟧726⟦U+00A0⟧279⟦U+00A0⟧656 Email: jeanlucmwizerwa@gmail.com | name: Jean luc MWIZERWA<br>email: jeanlucmwizerwa@gmail.com<br>phone: +250⟦U+00A0⟧726⟦U+00A0⟧279⟦U+00A0⟧656<br>kind: NAMED |

**Proposed:** Group ID `RG-0022`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00084 | 1 | 1. UWUBUNTU KIMENYI Valentin 222001301 | UWUBUNTU KIMENYI Valentin | 222001301 | TRUE (proposed) | - |
| M-00085 | 2 | 2. ⟦U+2060⟧ Uyizera Evelyne 222000364 | ⟦U+2060⟧ Uyizera Evelyne | 222000364 | FALSE | V051 INVISIBLE_CHAR_IN_NAME (LOW) |
| M-00086 | 3 | 3. TUYISENGE FIACRE 222000920 | TUYISENGE FIACRE | 222000920 | FALSE | - |
| M-00087 | 4 | 4. ⟦U+2060⟧UWITONZE Ines 222000494 | ⟦U+2060⟧UWITONZE Ines | 222000494 | FALSE | V052 INVISIBLE_CHAR_IN_NAME (LOW) |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V051 | LOW | `INVISIBLE_CHAR_IN_NAME` | members[2].name = M-00085 | Parsed name contains invisible character(s) U+2060. | '2. \u2060 Uyizera Evelyne 222000364' | '\u2060 Uyizera Evelyne' | Cleaning policy: strip invisible characters from display fields? Original text stays. |
| V052 | LOW | `INVISIBLE_CHAR_IN_NAME` | members[4].name = M-00087 | Parsed name contains invisible character(s) U+2060. | '4. \u2060UWITONZE Ines 222000494' | '\u2060UWITONZE Ines' | Cleaning policy: strip invisible characters from display fields? Original text stays. |
| V053 | LOW | `INVISIBLE_CHAR_IN_CELL` | supervisor cell | Invisible/special characters U+00A0 in the supervisor cell (kept in original text). | 'Jean luc MWIZERWA Tel: +250\xa0726\xa0279\xa0656 Email: jeanlucmwizerwa@gmail.com' |  | Cleaning policy for phone numbers (U+202A/U+202C/U+00A0). |
| V050 | INFO | `SUPERVISOR_NO_TITLE` | supervisor.name | Supervisor name has no title (Dr/Prof). Kept as written. | Jean luc MWIZERWA Tel: +250⟦U+00A0⟧726⟦U+00A0⟧279⟦U+00A0⟧656 Email: jeanlucmwizerwa@gmail.com | Jean luc MWIZERWA | - |

**Reviewer decision:** _(blank)_

#### RG-0031 - source row 32 - READY WITH NOTES

Submitted 2026-07-11T22:00:26.345 (cells edited after submission: D32). Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | NSABIMANA Gervais  ⏎ nsabimanagervais0@gmail.com  ⏎ 250786732671 | name: NSABIMANA Gervais<br>email: nsabimanagervais0@gmail.com<br>phone: 250786732671 |
| Topic | Predictors of Mortality and Neurological Outcomes Following Emergency Craniotomy for Traumatic Brain Injury at  Tertiary Hospitals in Rwanda | Predictors of Mortality and Neurological Outcomes Following Emergency Craniotomy for Traumatic Brain Injury at  Tertiary Hospitals in Rwanda |
| Supervisor | We couldn't find a supervisor for our topic. | name: *(none)*<br>email: *(none)*<br>phone: *(none)*<br>kind: PLACEHOLDER |

**Proposed:** Group ID `RG-0031`; Supervisor Status suggestion `NOT_YET` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00118 | 1 | 1. NSABIMANA Gervais 222000279 | NSABIMANA Gervais | 222000279 | TRUE (proposed) | - |
| M-00119 | 2 | 2. IRAKOZE Clovis 222000919 | IRAKOZE Clovis | 222000919 | FALSE | - |
| M-00120 | 3 | 3. ICYITEGETSE Placide 222000987 | ICYITEGETSE Placide | 222000987 | FALSE | - |
| M-00121 | 4 | 4. NIKUZE Claudine 222001314 | NIKUZE Claudine | 222001314 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V075 | LOW | `LEADER_PHONE_NO_PLUS` | leader.phone | Number starts 250 without '+'. Valid length; format variant only. | 250786732671 | 250786732671 | Decide display format in the cleaning policy. |
| V076 | LOW | `SUPERVISOR_PLACEHOLDER` | supervisor | No supervisor named; placeholder text: "We couldn't find a supervisor for our topic." | We couldn't find a supervisor for our topic. | kind = PLACEHOLDER; suggested status NOT_YET | Confirm NOT_YET. |
| V077 | INFO | `EDITED_AFTER_SUBMISSION` | row | Google Forms marks these cells as updated by the responder after the first submission: D32. |  |  | Make sure these are the final versions. |

**Reviewer decision:** _(blank)_

#### RG-0034 - source row 35 - READY WITH NOTES

Submitted 2026-07-17T09:53:20.148. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Mukabalisa Alice ⏎ Email: mukabalisa.b.alice@gmail.com  ⏎ Tel:+250783908888 | name: Mukabalisa Alice<br>email: mukabalisa.b.alice@gmail.com<br>phone: +250783908888 |
| Topic | Barriers to Malaria Treatment Adherence in Rwanda: A Qualitative Study | Barriers to Malaria Treatment Adherence in Rwanda: A Qualitative Study |
| Supervisor | We don't have him/her yet  | name: *(none)*<br>email: *(none)*<br>phone: *(none)*<br>kind: PLACEHOLDER |

**Proposed:** Group ID `RG-0034`; Supervisor Status suggestion `NOT_YET` (not decided); leader = member 2.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00130 | 1 | 1.Gerard MUTAGOMA: 222001013 | Gerard MUTAGOMA | 222001013 | FALSE | - |
| M-00131 | 2 | 2.MUKABALISA  Alice 222000408 | MUKABALISA  Alice | 222000408 | TRUE (proposed) | V084 MEMBER_NAME_EXTRA_SPACES (LOW) |
| M-00132 | 3 | 3. Muhire Thierry 222000973 | Muhire Thierry | 222000973 | FALSE | - |
| M-00133 | 4 | 4. Olga Pamela MUKAMISHA 222001236 | Olga Pamela MUKAMISHA | 222001236 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V083 | LOW | `SUPERVISOR_PLACEHOLDER` | supervisor | No supervisor named; placeholder text: "We don't have him/her yet" | We don't have him/her yet  | kind = PLACEHOLDER; suggested status NOT_YET | Confirm NOT_YET. |
| V084 | LOW | `MEMBER_NAME_EXTRA_SPACES` | members[2].name = M-00131 | Name contains repeated spaces (kept as written). | 2.MUKABALISA  Alice 222000408 | 'MUKABALISA  Alice' | Cleaning policy. |

**Reviewer decision:** _(blank)_

#### RG-0035 - source row 36 - READY WITH NOTES

Submitted 2026-07-25T14:25:48.246. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Uwitonze Viacule  ⏎ uwitonzeviacule11@gmail.com  ⏎ 0781617654 | name: Uwitonze Viacule<br>email: uwitonzeviacule11@gmail.com<br>phone: 0781617654 |
| Topic | Knowledge, Attitude and Practice towards Emergency Contraception among Students of University Of Rwanda  | Knowledge, Attitude and Practice towards Emergency Contraception among Students of University Of Rwanda |
| Supervisor | Mfitumukiza Jerome, Email:jerome.mfitumukiza@yahoo.fr, contact: 0788640509 | name: Mfitumukiza Jerome<br>email: jerome.mfitumukiza@yahoo.fr<br>phone: 0788640509<br>kind: NAMED |

**Proposed:** Group ID `RG-0035`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00134 | 1 | 1. Uwitonze Viacule 222001015 | Uwitonze Viacule | 222001015 | TRUE (proposed) | - |
| M-00135 | 2 | 2. Byiringiro constantin 222000294 | Byiringiro constantin | 222000294 | FALSE | - |
| M-00136 | 3 | 3. Karangwa elyce christella 222000596 | Karangwa elyce christella | 222000596 | FALSE | - |
| M-00137 | 4 | 4. Muhire Pascal 221011192 | Muhire Pascal | 221011192 | FALSE | V086 REG_PREFIX_UNUSUAL (LOW) |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V086 | LOW | `REG_PREFIX_UNUSUAL` | members[4].reg_no = M-00137 | 9 digits but starts '2210', not 2220 (the prefix of 126 of 135 distinct numbers). May be a different intake or a typo. | 4. Muhire Pascal 221011192 | 221011192 | Confirm the number is valid. |
| V085 | INFO | `SUPERVISOR_NO_TITLE` | supervisor.name | Supervisor name has no title (Dr/Prof). Kept as written. | Mfitumukiza Jerome, Email:jerome.mfitumukiza@yahoo.fr, contact: 0788640509 | Mfitumukiza Jerome | - |
| V094 | INFO | `TOPIC_SIMILAR_TO_OTHER_GROUP` | topic | Wording overlaps with row 16 (word overlap 46%). Observation only; not judged a duplicate. | Knowledge, Attitude and Practice towards Emergency Contraception among Students of University Of Rwanda | Knowledge, attitude, and practice toward self-medication among university students. | - |

**Reviewer decision:** _(blank)_

### 5.5 Ready

#### RG-0001 - source row 2 - READY

Submitted 2026-06-28T14:22:24.642. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Name: IRADUKUNDA Emmanuel   ⏎ Email: eiradukunda81@gmail.com ⏎ Phone: 0783045719 | name: IRADUKUNDA Emmanuel<br>email: eiradukunda81@gmail.com<br>phone: 0783045719 |
| Topic | Predictors of In-Hospital Mortality Among Traumatic Brain Injury  ⏎ Patients Admitted at Rwanda Military Teaching Hospital, 2025. | Predictors of In-Hospital Mortality Among Traumatic Brain Injury  ⏎ Patients Admitted at Rwanda Military Teaching Hospital, 2025. |
| Supervisor | Dr. GBADAMOSI Mojeed Akorede; Email: gbmojeed@yahoo.com ; Phone: 0790002177   | name: Dr. GBADAMOSI Mojeed Akorede<br>email: gbmojeed@yahoo.com<br>phone: 0790002177<br>kind: NAMED |

**Proposed:** Group ID `RG-0001`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 4.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00001 | 1 | 1. MWIZERWA Bonheur 222000643 | MWIZERWA Bonheur | 222000643 | FALSE | - |
| M-00002 | 2 | 2. SHAKA Pascale 222000509 | SHAKA Pascale | 222000509 | FALSE | - |
| M-00003 | 3 | 3. IRAGUHA Valens 222000866 | IRAGUHA Valens | 222000866 | FALSE | - |
| M-00004 | 4 | 4. IRADUKUNDA Emmanuel 222000839 | IRADUKUNDA Emmanuel | 222000839 | TRUE (proposed) | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V001 | INFO | `TOPIC_LINE_BREAK` | topic | Line break inside topic (kept). | 'Predictors of In-Hospital Mortality Among Traumatic Brain Injury \nPatients Admitted at Rwanda Military Teaching Hospital, 2025.' |  | - |

**Reviewer decision:** _(blank)_

#### RG-0011 - source row 12 - READY

Submitted 2026-07-01T20:42:48.864. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Merci Nsabyumukiza  ⏎ email: nsabyumukizam100@gmail.com ⏎ Phone: +250 783 164 791 | name: Merci Nsabyumukiza<br>email: nsabyumukizam100@gmail.com<br>phone: +250 783 164 791 |
| Topic | Assessment of Knowledge and Perceived Barriers Regarding Electrocardiogram (ECG) Interpretation Among 3rd, 4th, 5th and 6thYear Medical Students | Assessment of Knowledge and Perceived Barriers Regarding Electrocardiogram (ECG) Interpretation Among 3rd, 4th, 5th and 6thYear Medical Students |
| Supervisor |  Dr Muhumuza Ndamage Stephen  Email: stephen20130@gmail.com   number: +250788671928 | name: Dr Muhumuza Ndamage Stephen<br>email: stephen20130@gmail.com<br>phone: +250788671928<br>kind: NAMED |

**Proposed:** Group ID `RG-0011`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00041 | 1 | 1 Merci NSABYUMUKIZA 222000679 | Merci NSABYUMUKIZA | 222000679 | TRUE (proposed) | - |
| M-00042 | 2 | 2 Umutoni Arlette 222000957 | Umutoni Arlette | 222000957 | FALSE | - |
| M-00043 | 3 | 3 Delice IKIREZI 222000836 | Delice IKIREZI | 222000836 | FALSE | - |
| M-00044 | 4 | 4 Modestin Nahimana 222000283 | Modestin Nahimana | 222000283 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|

**Reviewer decision:** _(blank)_

#### RG-0016 - source row 17 - READY

Submitted 2026-07-09T13:39:54.522 (cells edited after submission: C17, D17, E17). Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Name: SHIMWAYESU Isaac  ⏎ Email: isaacshimwayesu1@gmail.com  ⏎ Telephone: 0790981251 ⏎  | name: SHIMWAYESU Isaac<br>email: isaacshimwayesu1@gmail.com<br>phone: 0790981251 |
| Topic | Factors Associated with Poor Glycemic Control Among Patients with Type 2 Diabetes Mellitus. A Retrospective Study at CHUB Rwanda. | Factors Associated with Poor Glycemic Control Among Patients with Type 2 Diabetes Mellitus. A Retrospective Study at CHUB Rwanda. |
| Supervisor | Name: Dr NIYONSENGA Otto Email: niyot10@gmail.com      Tel: 0788 888 579 | name: Dr NIYONSENGA Otto<br>email: niyot10@gmail.com<br>phone: 0788 888 579<br>kind: NAMED |

**Proposed:** Group ID `RG-0016`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00060 | 1 | 1. SHIMWAYESU Isaac 222000407 | SHIMWAYESU Isaac | 222000407 | TRUE (proposed) | - |
| M-00061 | 2 | 2. NKUNDINTWARI Jean de Dieu 222000647 | NKUNDINTWARI Jean de Dieu | 222000647 | FALSE | - |
| M-00062 | 3 | 3. TUYIZERE Olive  222000639 | TUYIZERE Olive | 222000639 | FALSE | - |
| M-00063 | 4 | 4.NSHIMYUMUKIZA Jean de Dieu,  222000886, | NSHIMYUMUKIZA Jean de Dieu | 222000886 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V038 | INFO | `EDITED_AFTER_SUBMISSION` | row | Google Forms marks these cells as updated by the responder after the first submission: C17, D17, E17. |  |  | Make sure these are the final versions. |

**Reviewer decision:** _(blank)_

#### RG-0018 - source row 19 - READY

Submitted 2026-07-09T19:41:04.759. Members listed: 4.

| Field | ORIGINAL (verbatim) | PARSED (Step 3A) |
|---|---|---|
| Leader | Name:TUYISENGE Jean Paul, ⏎  Email: jeanpault965@gmail.com ⏎ Phone contact: 0786349273 | name: TUYISENGE Jean Paul<br>email: jeanpault965@gmail.com<br>phone: 0786349273 |
| Topic | Burden and associated factors of malnutrition among hospotalized patients in the internal medicine department. | Burden and associated factors of malnutrition among hospotalized patients in the internal medicine department. |
| Supervisor | Name: DUFATANYE Erhard     Email: erhardufatanye@gmail.com    Phone: 0786 686 820 | name: DUFATANYE Erhard<br>email: erhardufatanye@gmail.com<br>phone: 0786 686 820<br>kind: NAMED |

**Proposed:** Group ID `RG-0018`; Supervisor Status suggestion `ASSIGNED` (not decided); leader = member 1.

| Proposed Member ID | Pos | ORIGINAL line | PARSED name | PARSED reg | Leader? | Issues on member |
|---|---|---|---|---|---|---|
| M-00068 | 1 | 1. TUYISENGE Jean Paul 222000831 | TUYISENGE Jean Paul | 222000831 | TRUE (proposed) | - |
| M-00069 | 2 | 2. MUGISHA MUTABAZI Maurin 222001067 | MUGISHA MUTABAZI Maurin | 222001067 | FALSE | - |
| M-00070 | 3 | 3. MISIGARO Jean Claude 222000526 | MISIGARO Jean Claude | 222000526 | FALSE | - |
| M-00071 | 4 | 4. NIYOMUFASHA Solange 222000648 | NIYOMUFASHA Solange | 222000648 | FALSE | - |

**Anomalies for this group**

| ID | Sev | Code | Affects | Finding | ORIGINAL | PARSED | Question |
|---|---|---|---|---|---|---|---|
| V043 | INFO | `SUPERVISOR_NO_TITLE` | supervisor.name | Supervisor name has no title (Dr/Prof). Kept as written. | Name: DUFATANYE Erhard     Email: erhardufatanye@gmail.com    Phone: 0786 686 820 | DUFATANYE Erhard | - |

**Reviewer decision:** _(blank)_
