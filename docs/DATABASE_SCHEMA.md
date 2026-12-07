# Database schema (schema version 1)

One Google spreadsheet holds the original form responses and five database tabs. The headers below are exact: they are defined once in `apps-script/Code.gs` (`SCHEMA`) and checked on every setup and integrity run. Do not rename, reorder or add columns by hand; the setup refuses to run, and the integrity check reports an error, if you do.

Column marks: **R** = required (the integrity check reports a row where it is empty). Format: Text keeps the value exactly as typed (phone numbers and registration numbers never lose zeros or turn into numbers); Number = whole number; Time = `yyyy-mm-dd hh:mm:ss`.

## Form Responses 1 (original, not a database tab)
The imported/collected form answers. **Never written by any script.** Read by Step 3 only. Columns: Timestamp, Research group Team Leader name and Email and phone contact, Members full name and Reg numbers, Proposed Research Topic, Proposed Supervisor name, Email and Phone Contacts.

## ResearchGroups — the approved record, one row per group
| # | Header | R | Format | Purpose |
|---|---|---|---|---|
| A | Group ID | R | Text | Permanent ID, `RG-0001` style. Never reused, never derived from a row number. |
| B | Source Row | | Number | Row of the group in `Form Responses 1` (audit only, never used to find a group). |
| C | Leader Name | | Text | |
| D | Leader Email | | Text | |
| E | Leader Phone | | Text | |
| F | Leader Reg No | | Text | |
| G | Topic | | Text | Approved research topic. |
| H | Supervisor Name | | Text | |
| I | Supervisor Email | | Text | |
| J | Supervisor Phone | | Text | |
| K | Supervisor Status | | Text | `ASSIGNED` or `NOT_YET` (decided in Step 3/4). |
| L | Group Comments | | Text | Starts empty. |
| M | Original Leader Text | | Text | The leader cell exactly as submitted. |
| N | Original Supervisor Text | | Text | The supervisor cell exactly as submitted. |
| O | Version | R | Number | Starts at 1; +1 for every approved change. Used to detect stale suggestions. |
| P | Created At | R | Time | |
| Q | Updated At | R | Time | |

## Members — one row per team member
| # | Header | R | Format | Purpose |
|---|---|---|---|---|
| A | Member ID | R | Text | Permanent ID, `M-00001` style. |
| B | Group ID | R | Text | Must exist in ResearchGroups. |
| C | Name | R | Text | |
| D | Reg No | | Text | Kept as entered (may be blank or irregular in the source). |
| E | Is Leader | R | Text | `TRUE` / `FALSE` |
| F | Position | R | Number | Display order within the group (1, 2, 3 …). |
| G | Active | R | Text | `TRUE` / `FALSE`. Removing a member sets FALSE (history is kept). |

## Suggestions — proposed changes (written from Step 6B; the structure is unchanged since Step 2)
| # | Header | R | Format | Purpose |
|---|---|---|---|---|
| A | Suggestion ID | R | Text | Unique. Step 6B writes `S-00001`, `S-00002` … (the next number is taken under the script lock). |
| B | Request ID | R | Text | The browser's idempotency key; unique, so a retry cannot create a second suggestion. |
| C | Group ID | R | Text | Must exist in ResearchGroups. |
| D | Type | R | Text | `MEMBER_ADD`, `MEMBER_REMOVE`, `MEMBER_CORRECT`, `TOPIC`, `SUPERVISOR`, `COMMENT`. (`MEMBER_NAME` and `MEMBER_REG` stay valid values for the integrity check but the public form does not use them. `MEMBER_CORRECT` was added in Step 6B: the form has one "correct member details" type.) |
| E | Target Member ID | | Text | For `MEMBER_REMOVE` and `MEMBER_CORRECT`; empty otherwise. |
| F | Field | | Text | `member`, `topic`, `supervisor` or `comments`. |
| G | Old Value | | Text | JSON read **by the server** from the sheet at submission time: `{"topic":…}`, `{"comments":…}`, `{"name":…,"email":…,"phone":…}` or `{"memberId":…,"name":…,"regNo":…}`; empty for `MEMBER_ADD`. |
| H | New Value | | Text | JSON `{"proposedChange":"…","explanation":"…"}`. The visitor's explanation is kept here, so no column was added. |
| I | Base Version | R | Number | The group's Version when the suggestion was made. |
| J | Status | R | Text | `PENDING`, `APPROVED`, `REJECTED`. Step 6B always writes `PENDING`. |
| K | Submitted At | R | Time | Set by the server when the row is saved. |
| L | Decided At | | Time | |
| M | Decision Note | | Text | |

**Read by Step 6C (`Track.gs`, public, read only):** only `Suggestion ID`, `Group ID`, `Type`, `Status` and `Submitted At` (plus the group's topic from ResearchGroups, for display). `Request ID`, `Target Member ID`, `Field`, `Old Value`, `New Value`, `Base Version`, `Decided At` and `Decision Note` are never sent to the browser. Rows with an invalid Suggestion ID, a repeated ID or a Status outside `PENDING` / `APPROVED` / `REJECTED` are left out of the list.

## ActivityLog — approvals, rejections and other events (used from Step 4/9)
Timestamp (R, Time) · Action (R, Text) · Suggestion ID · Group ID · Before · After · Result (all optional, Text).

## Config — non-secret settings only
| Key | Value |
|---|---|
| `schema_version` | `1` (the setup refuses to run if this differs from the script's expected version) |
| `project` | `Research Details Tracker` |
| `initialised_at` | UTC time of the first setup |

**Never store the approver password, tokens or any secret in this tab or any other sheet.**

Step 7A: the approver password is the Script property `APPROVER_PASSWORD`, the login lock-out counters are the Script property `APPROVER_LOGIN_STATE` (counts and times only), and token hashes live in the script cache. None of them is a sheet, and the database structure (`SCHEMA_VERSION` 1) did not change.

Step 7B: nothing new is stored anywhere. The approver dashboard (`Review.gs`) only **reads** `Suggestions`, `ResearchGroups` and `Members`, after the session token has been checked, and does not cache what it reads. The `Suggestions` columns `New Value` (the proposed change and the explanation, JSON) and `Old Value` (what the record held at submission, JSON) leave the server only to a valid approver token; `Request ID`, `Decided At` and `Decision Note` are never returned.

Step 8B: nothing new in the structure (`SCHEMA_VERSION` 1). The action `decide` (`Decide.gs`) writes, for one `PENDING` suggestion, `Decided At` (time) and `Status` (`APPROVED` or `REJECTED`), and appends one `ActivityLog` row: Action `SUGGESTION_APPROVED` or `SUGGESTION_REJECTED`, Suggestion ID, Group ID, Before `PENDING`, After the new status, Result `RECORDS_NOT_CHANGED`. `Decision Note` stays empty. It never writes `ResearchGroups`, `Members` or `Config`: **an `APPROVED` suggestion means "approved, not yet applied"** until Step 8C applies it (and bumps the group's `Version`).

## What the integrity check verifies
All five tabs exist · headers match exactly (no extra, missing or reordered columns) · no duplicate Group IDs, Member IDs, Suggestion IDs, Request IDs or Config keys · required fields are filled · ID shapes (`RG-####`, `M-#####`), Version/Position whole numbers, TRUE/FALSE flags, Suggestion Type and Status values are valid · every Members and Suggestions row points to an existing Group ID · Config has exactly one `schema_version` row matching the script. It also reports (read-only) how many response rows `Form Responses 1` has. It changes nothing.

Step 8C: nothing new in the structure (`SCHEMA_VERSION` 1). `decide` with `REJECT` may now also store an optional rejection note in `Decision Note` (plain text, at most 300 characters after cleaning; the column is formatted as text so a note can never become a formula). Order of writes for a rejection: `Decided At`, then `Decision Note` (only if a note was given), then `Status` last (the commit point); if the `Status` write fails, `Decided At` and `Decision Note` are cleared again. An `APPROVE` cannot carry a note. The note is not copied into `ActivityLog` and is never returned by any read action (public or approver). `ResearchGroups`, `Members`, `Config` and `Form Responses 1` are not touched by a rejection.

Step 8D: nothing new in the structure and no code change. An approval writes `Decided At` (server time), then `Status` = `APPROVED` (last, the commit point) for one `PENDING` suggestion and appends one `SUGGESTION_APPROVED` `ActivityLog` row (Result `RECORDS_NOT_CHANGED`); `Decision Note` stays empty. A suggestion that is `APPROVED` or `REJECTED` is never decided again. `ResearchGroups`, `Members`, `Config` and `Form Responses 1` are not touched. (Applying an approved suggestion is Step 8E.)

Step 8E1: no change in the structure (`SCHEMA_VERSION` still 1). Applying an approved topic suggestion writes three cells of one `ResearchGroups` row (`Topic`, `Updated At`, `Version` + 1) and appends one `ActivityLog` row: Action `SUGGESTION_APPLIED`, the Suggestion ID, the Group ID, Before `{"topic":…,"version":…}`, After `{"topic":…,"version":…}`, Result `APPLIED`. That row is the only record that a suggestion was applied (the `Suggestions` tab has no column for it); an `APPROVED` suggestion without such a row has not been applied.

Step 8E2: no change in the structure (`SCHEMA_VERSION` still 1). Applying an approved COMMENT suggestion writes `Group Comments`, `Updated At` and `Version` + 1 of one `ResearchGroups` row. Applying an approved SUPERVISOR suggestion writes the found ones of `Supervisor Name`, `Supervisor Email`, `Supervisor Phone` (and `Supervisor Status` = `ASSIGNED` when a name is written to a `NOT_YET` group), plus `Updated At` and `Version` + 1. `Original Supervisor Text` and `Original Leader Text` are never written. The `ActivityLog` row (`SUGGESTION_APPLIED`) has Before / After JSON with only the changed values, e.g. `{"comments":"…","version":1}` or `{"email":"…","version":1}`.

Step 8E3: no change in the structure (`SCHEMA_VERSION` still 1). Applying an approved MEMBER_CORRECT suggestion writes `Name` and/or `Reg No` of the one `Members` row whose `Member ID` equals the suggestion's `Target Member ID` (the row must be in the suggestion's group and `Active` TRUE), and in the group's `ResearchGroups` row `Updated At` and `Version` + 1 (plus `Leader Name` / `Leader Reg No` when the member is the leader and those cells held the same value as the member row). `Member ID`, `Group ID`, `Is Leader`, `Position`, `Active` and the `Original ... Text` columns are never written. The `ActivityLog` row (`SUGGESTION_APPLIED`) has Before / After JSON with `memberId` and the changed values, e.g. `{"memberId":"M-00002","name":"…","version":1}`. `Members` has no version column: the suggestion's stored `Old Value` (name and registration number at submission) is compared with the row at apply time.

Step 8E4: no change in the structure (`SCHEMA_VERSION` still 1). Applying an approved MEMBER_ADD suggestion appends ONE row to `Members` (`Member ID` = `M-` + highest existing number + 1, 5 digits; `Group ID` = the suggestion's; `Name`, `Reg No` (digits only) from the proposed text; `Is Leader` FALSE; `Position` = the group's highest + 1; `Active` TRUE) and writes `Updated At` and `Version` + 1 of that group's `ResearchGroups` row. No existing `Members` row and no other group column is written. The `ActivityLog` row (`SUGGESTION_APPLIED`) has Before `{"version":n}` and After `{"memberId","name","regNo","position","version":n+1}`.

Step 8E5: no change in the structure (`SCHEMA_VERSION` still 1). Applying an approved MEMBER_REMOVE suggestion writes ONE cell of `Members`: `Active` of the row whose `Member ID` is the suggestion's `Target Member ID` goes from `TRUE` to `FALSE`. The row is never deleted; `Member ID`, `Group ID`, `Name`, `Reg No`, `Is Leader` and `Position` are not written. The group's `ResearchGroups` row gets `Updated At` and `Version` + 1. The `ActivityLog` row (`SUGGESTION_APPLIED`) has Before `{"memberId","name","regNo","active":"TRUE","version":n}` and After `{... "active":"FALSE","version":n+1}`. A removed member keeps counting for the next `Member ID`, the group's next `Position` and the duplicate registration number check.

Stage 4: no change in the structure (`SCHEMA_VERSION` still 1). New suggestion `Type` `LEADER_CONTACT` (`Field` `leader`; `Old Value` `{email, phone}`). A suggestion made with the structured form stores `New Value` as `{"proposedChange", "explanation", "details"}`; older rows have no `details` and stay as they are. Applying `LEADER_CONTACT` writes `Leader Phone` and/or `Leader Email`, `Updated At` and `Version` + 1 of one `ResearchGroups` row.

## Current behaviour (Stage 5C; replaces the older notes above where they differ)
- Approving applies the change in the same locked request. It writes the official record, `Decided At`, `Status` = `APPROVED`, and two `ActivityLog` rows: `SUGGESTION_APPROVED` (Result `RECORDS_CHANGED`) and `SUGGESTION_APPLIED`. If it cannot be applied, the suggestion stays `PENDING`.
- An `APPROVED` row with no `SUGGESTION_APPLIED` log row is a leftover of the earlier two-step approval.
- Readiness is stored in `Config`: Key `readiness:RG-0003`, Value `READY` or `UNREADY`. No row means Unready. Changes are logged as `GROUP_MARKED_READY` / `GROUP_MARKED_UNREADY`.
