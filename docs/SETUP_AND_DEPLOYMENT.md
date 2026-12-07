# Setup and deployment (Step 2: database; Step 4: approved data import, section H; Step 5: dashboard, section I; Step 6B: saving suggestions, section K; Step 6C: tracking suggestions, section L; Step 7A: approver login, section M)

> **Launching? Start with `../DEPLOYMENT_CHECKLIST.md` (Step 10) and `../DEPLOYMENT.md`.** This file is the detailed step-by-step history: its sections H–W say "replace X with the Step N version"; for a first install ignore that wording and paste the **current** file from `apps-script/` (all ten).

Nothing here touches the Presentation Tracker. The Research Tracker has its own spreadsheet and its own Apps Script project.

## A. Prepare the spreadsheet
1. **Back up first.** If you already have the Google Sheet that receives the form responses, use File → Make a copy and keep the copy untouched.
2. Choose where the tracker lives:
   - **Option 1 (recommended if the form is still collecting responses):** add the script to the spreadsheet that already holds `Form Responses 1`, so new responses keep arriving in the same tab.
   - **Option 2:** create a brand-new spreadsheet and import `Research Details (Responses).xlsx` (File → Import → Upload → "Insert new sheet(s)"). The imported tab must be named exactly `Form Responses 1`; rename it only if it came in under another name. Responses are then a frozen copy.
3. Do not edit, sort or delete anything in `Form Responses 1`.

## B. Install the script
1. In the spreadsheet: Extensions → Apps Script.
2. Delete the placeholder code, paste the whole of `apps-script/Code.gs`, and save (name the project "Research Details Tracker").
3. There is no password in `Code.gs` (Step 7A). The approver password is set later as a private **Script property** (section M). It is never typed into the repository, the HTML, or any sheet.
4. Select `runSelfTest` and press Run. Approve the permission prompt (it needs access to this spreadsheet). The log should say "Self-test passed".

## C. Create the database tabs
1. Reload the spreadsheet. A **Research Tracker** menu appears (first load may take a few seconds).
2. Research Tracker → **Set up / verify database**.
3. Expected result: "RESULT: DATABASE READY", five tabs created (ResearchGroups, Members, Suggestions, ActivityLog, Config), each with its header row, and an integrity check that finds no problems. `Form Responses 1` is listed as found and never modified.
4. Running it again is safe: it reports the tabs as already correct and changes nothing.
5. If it says "SETUP STOPPED. NOTHING WAS CHANGED", read the error: a tab named like a database tab has unexpected headers (or content with no header), or Config holds a different schema version. Fix or rename that tab and run again. The setup will never overwrite it.

If the menu does not appear, run `onOpen` once from the editor, or run `initializeDatabase` from the editor and read the result in View → Executions / Logs.

## D. Run the integrity check any time
Research Tracker → **Run integrity check** (read-only). It reports missing tabs, changed headers, duplicate IDs, empty required fields, invalid values and orphan rows. At this stage the database is empty, so it should report OK.

## E. Optional now: deploy the web endpoint
Needed for the dashboard (Step 5, section I); optional before that. To test the connection: Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone. Open `<web-app-url>?action=ping`; it returns `{"ok":true,"service":"research-details-tracker","schemaVersion":1}`. Put the `/exec` URL in `js/config.js` only when you want the page to show "CONNECTING". After you change `Code.gs`, use Deploy → Manage deployments → Edit → New version.

## F. Repository and password
The repository holds no password at all (Step 7A; Step 9B removed the last traces from the verifier scripts): no file contains it, not even as a placeholder. It lives only in the private Apps Script project's Script properties (section M). **Do not make the whole folder public anyway** (Step 9B): `source/`, `review/`, `extraction/`, `validation/`, `migration/` and `apps-script/MigrationData.gs` hold the names, emails, phone numbers and registration numbers of all 35 submitted groups, including the 23 not yet approved. Publish only `index.html`, `css/` and `js/` (see `DEPLOYMENT.md`).

## G. Run the automated simulation (optional, developers)
`node tests/step2-database-simulation.js` runs the real `Code.gs` against an in-memory imitation of Google Sheets (25 checks). It is not a substitute for section C on the real spreadsheet.

## H. Step 4 — import the approved research records
Do sections A–D first (database set up, integrity check OK). This step adds **12 approved groups and 48 members** only. The 23 groups that still need correction or confirmation are **not** imported. `Form Responses 1` is only read.

1. **Back up first**: File → Make a copy.
2. In the Apps Script project, add two more files next to `Code.gs`: `Migration.gs` and `MigrationData.gs` (paste each file's whole content from `apps-script/`). Replace `Code.gs` with the updated copy (only the menu changed). Save.
3. Reload the spreadsheet. The **Research Tracker** menu now has **Migration: check (writes nothing)** and **Migration: import approved groups**.
4. Run **Migration: check**. Expected: "Groups: 12 would import … Members: 48 would import … 0 skipped", verification lists no problems, "Original 'Form Responses 1' unchanged: yes". Nothing is written.
   - "STOPPED": the message says why (integrity problem, missing `Form Responses 1` tab). Nothing was changed. Fix it and run again.
   - "SOURCE MISMATCH" for a group: its row in `Form Responses 1` no longer equals the approved original text (rows sorted, edited or inserted). That group is skipped; do not edit the sheet to force it, ask for help.
5. Run **Migration: import approved groups** and confirm. Expected: 12 groups and 48 members imported, 0 skipped, verification all OK, integrity OK.
6. The full report is also stored in the `ActivityLog` tab (`MIGRATION_REPORT`, `MIGRATION_RUN` and one `MIGRATION_GROUP` row per group). Copy the result into section 7 of `migration/MIGRATION_REPORT.md`.
7. **Running it again is safe**: it reports everything as already present and adds nothing. If a run stops half-way, run it again; it adds only what is missing. A record you edited later is kept and reported as "differs from the approved data", never overwritten.
8. From the editor you can run `runMigrationCheck` or `runMigration` directly (no confirmation dialog appears there; read the result in View → Executions).
9. Finish with **Run integrity check**: it should report OK with 12 rows in ResearchGroups and 48 in Members.

Offline test (developers): `node tests/step4-migration-simulation.js` (18 checks) runs the real scripts against an in-memory imitation of Google Sheets. Data and consistency checks: `python3 -I tools/verify_step4.py`.

## I. Step 5 — show the research groups on the dashboard
Do sections A–D and H first. **Confirm the real import before anything else**: Research Tracker → Run integrity check should report 12 rows in ResearchGroups and 48 in Members. Until then the dashboard correctly says "No research groups have been added yet".

1. **Add `List.gs`**: in the Apps Script project add a new file `List.gs` (paste `apps-script/List.gs`). Replace `Code.gs` with the updated copy (only the `action=list` branch and two comments changed). `Migration.gs` and `MigrationData.gs` stay as they are. Save.
2. **Deploy**: Deploy → New deployment → Web app → Execute as: **Me**, Who has access: **Anyone** (or Manage deployments → Edit → New version if you already deployed in section E). Copy the `/exec` URL.
3. **Test the endpoint**: open `<web-app-url>?action=list` in a browser. Expected: JSON that starts `{"ok":true,"generatedAt":…,"counts":{"groups":12,"members":48},"groups":[…`. It must not contain "Original" text, timestamps or anything from Suggestions, ActivityLog or Config. If it says `DATABASE_UNAVAILABLE`, run Research Tracker → Run integrity check and fix what it reports (the technical detail is in View → Executions).
4. **Connect the page**: paste the `/exec` URL into `API_URL` in `js/config.js` (the only edit), publish the folder (for example GitHub Pages) and open the page. The status under the title should change from NOT CONNECTED to LIVE and show 12 groups and 48 members.
5. **Timing**: the list is cached for 60 seconds on the server, and the page refreshes itself every 60 seconds while it is open. A change made in the sheet can take up to about two minutes to appear.
6. After any change to the script files: Deploy → Manage deployments → Edit → New version.

Offline tests (developers): `node tests/step5-list-simulation.js` (19 checks on the real `List.gs`), `NODE_PATH=$(npm root -g) node tests/browser-check.js` (32 checks in Chromium; needs Playwright), `python3 -I tools/verify_step5.py` (12 checks).

## J. Step 6A — the Suggest a Change form (no setup needed)

The form needs nothing new: no Apps Script change and no redeployment. It uses the groups the dashboard has already loaded, so it works once section I is done. In this step it **only checks the visitor's answers**; nothing is sent to the Sheet (the `Suggestions` tab stays empty) until Step 6B. Offline tests: `NODE_PATH=$(npm root -g) node tests/step6a-form-check.js` (40 checks in Chromium), `python3 -I tools/verify_step6a.py`.

## K. Step 6B — save suggestions to the Sheet

1. In the Apps Script project add a new file **`Suggest.gs`** (paste `apps-script/Suggest.gs`) and replace `Code.gs` with the Step 6B version (two small changes: the `suggest` branch in `doPost`, and `MEMBER_CORRECT` in `SUGGESTION_TYPES`). `List.gs`, `Migration.gs` and `MigrationData.gs` are unchanged.
2. **Redeploy**: Deploy → Manage deployments → Edit (pencil) → Version: **New version** → Deploy. The `/exec` URL stays the same. (Saving the files is not enough.)
3. No setup step: the `Suggestions` and `ActivityLog` tabs already exist with their headers. Run **Check database integrity** once to confirm they are healthy.
4. Check on the real page: open the tracker, Suggest a Change, send one test suggestion. You should see "Suggestion submitted" with `S-00001`. In the Sheet, `Suggestions` has one new row with Status `PENDING` and a Submitted At time, `ActivityLog` has a `SUGGESTION_SUBMITTED` row, and `ResearchGroups` and `Members` are unchanged. Reload the page: the group shows exactly the same details.
5. To remove a test suggestion, delete its row in `Suggestions` (and its `ActivityLog` row if you wish). New IDs continue from the highest number left.

Limits (in `Suggest.gs`, `SUGGEST_LIMITS`): at most 20 suggestions from everyone together in 10 minutes; at most 25 `PENDING` suggestions per group; an identical `PENDING` suggestion for the same group is refused. Offline tests: `node tests/step6b-suggest-simulation.js` (62 checks on the real `Suggest.gs`), `NODE_PATH=$(npm root -g) node tests/step6b-form-check.js` (52 checks in Chromium), `python3 -I tools/verify_step6b.py`.

## L. Step 6C — let visitors track suggestions
1. In the Apps Script project add a new file **`Track.gs`** (paste `apps-script/Track.gs`) and replace `Code.gs` with the Step 6C version (two additions only: a header line and one `suggestions` branch in `doGet`). `List.gs`, `Suggest.gs`, `Migration.gs` and `MigrationData.gs` are unchanged.
2. **Redeploy**: Deploy → Manage deployments → Edit (pencil) → Version: **New version** → Deploy. The `/exec` URL stays the same. Upload the Step 6C website files (`index.html`, `css/style.css`, `js/api.js`, new `js/track.js`) to wherever the page is hosted.
3. Check on the real page: the **Track Suggestions** button (next to Suggest a Change) opens a list. A test suggestion you made in section K should be at the top with `PENDING`, its group, its type and today's date. Opening `<web-app-url>?action=suggestions` in a browser should show only: `suggestionId`, `groupId`, `groupTopic`, `type`, `submittedAt`, `status` for each suggestion — **no suggestion text**. If you see anything else, stop and tell the next session.
4. There is nothing to set up in the Sheet. Status values are only what is in the `Status` column of `Suggestions`. Until approver sign-in and approval are built (Steps 8–9) every suggestion stays `PENDING`. Changing a status by hand in the Sheet is shown as is (`PENDING`, `APPROVED` or `REJECTED`, any letter case); a row with another status, a bad Suggestion ID or a repeated ID is left out of the list and reported in the Apps Script log (the integrity check flags it too).

Who can see the list: the same people who can see the dashboard (everyone with the link). The form collects no name or contact, so the list cannot be limited to "my" suggestions. To keep it safe, it shows no proposed change, explanation, member or contact detail. The newest 300 suggestions are listed; the counts at the top always cover all of them.

Offline tests: `node tests/step6c-track-simulation.js` (18 checks on the real `Track.gs`), `NODE_PATH=$(npm root -g) node tests/step6c-track-check.js` (40 checks in Chromium), `python3 -I tools/verify_step6c.py` (22 checks).

## M. Step 7A — approver login (set the private password)
1. In the Apps Script project add a new file **`Approver.gs`** (paste `apps-script/Approver.gs`) and replace `Code.gs` with the Step 7A version (it no longer has a password line; `unlock` and `approverLogout` are routed from `doPost`). The other `.gs` files are unchanged.
2. **Set the password (once, privately):** Apps Script editor → **Project Settings** (gear icon) → **Script properties** → **Add script property** → Property: `APPROVER_PASSWORD` → Value: the approver password → **Save script properties**. Type it only here. Do not put it in a sheet, in `Config`, in a file, in an email to the whole team, or in the website. To change it later, edit this property; no redeploy is needed.
3. **Redeploy**: Deploy → Manage deployments → Edit (pencil) → Version: **New version** → Deploy. The `/exec` URL stays the same. Upload the Step 7A website files (`index.html`, `css/style.css`, `js/api.js`, `js/approver.js`) to wherever the page is hosted.
4. **Check on the real page:**
   - The **Approver Login** button (next to Track Suggestions) opens a password screen.
   - A wrong password shows "Incorrect password." and how many attempts are left.
   - The 5th wrong password in a row shows "Too many incorrect attempts. Login is locked. Try again in 15 minutes." with a countdown. While locked, even the right password is refused. (If you lock yourself out while testing, run `approverClearLockout` from the Apps Script editor.)
   - The right password opens the Approver Dashboard (Step 7B, section N). Log out, or reload the page, and you are logged out.
   - Opening `<web-app-url>?action=unlock&password=anything` in a browser must answer `UNKNOWN_ACTION` (login is POST only).
   - If you see "Approver login is not set up yet", the script property in step 2 is missing or misspelt.
5. **Nothing is written to the Sheet** by logging in (not even the log tab). Failed attempts and lock-outs are written only to the Apps Script execution log, without any password.

How the lock-out works (in `Approver.gs`): 5 wrong passwords in a row (each within 15 minutes of the last) lock login for 15 minutes; each further lock-out doubles the time (15, 30, 60, 120, 240 minutes at most); the doubling is forgotten after 24 hours without a wrong password. There are no user accounts, so the count is for the whole tracker: someone who keeps guessing can keep the real approver locked out for that time, but cannot get in. Logging in gives a token valid for 30 minutes (`APPROVER_TOKEN_TTL_SECONDS`).

Offline tests: `node tests/step7a-approver-simulation.js` (24 checks on the real `Approver.gs`), `NODE_PATH=$(npm root -g) node tests/step7a-approver-check.js` (51 checks in Chromium, desktop and 375 px phone), `python3 -I tools/verify_step7a.py` (34 checks, including that the password is in no file).

## N. Step 7B — the protected Approver Dashboard
Step 7A (section M) must be done first: the dashboard is what a correct password now opens.
1. In the Apps Script project add a new file **`Review.gs`** (paste `apps-script/Review.gs`) and replace `Code.gs` with the Step 7B version (it routes `approverList` and `approverDetail` from `doPost`). The other `.gs` files are unchanged. No new Script property is needed.
2. **Redeploy**: Deploy → Manage deployments → Edit (pencil) → Version: **New version** → Deploy. The `/exec` URL stays the same. Upload the Step 7B website files (`index.html`, `css/style.css`, `js/api.js`, `js/approver.js` and the new `js/review.js`) to wherever the page is hosted.
3. **Check on the real page:**
   - Log in with the approver password. The **Approver Dashboard** opens by itself and shows the number of pending suggestions (it must equal the "pending" figure in Track Suggestions) and the pending suggestions, oldest first.
   - Select one: its details show what the record says now, the proposed change and the reason. **Back** returns to the list. **Refresh** reloads it.
   - Submit a new suggestion from another browser tab, then press **Refresh**: the count goes up by one.
   - **Log out**: the dashboard closes and no suggestion text is left on the page. Reopen **Approver Login**: it asks for the password again.
   - **Session ends after 30 minutes**: the next Refresh or click returns you to the login screen with "Your approver session has ended. Please log in again."
   - **Without logging in**, open `<web-app-url>?action=approverList` and `<web-app-url>?action=approverDetail&suggestionId=S-00001` in a browser: both must answer `UNKNOWN_ACTION` (the data is POST only and needs the token). Track Suggestions still shows no proposed text.
4. **Nothing is written to the Sheet** by the dashboard: it only reads `Suggestions`, `ResearchGroups` and `Members`. There are no Approve or Reject buttons yet.

Offline tests: `node tests/step7b-review-simulation.js` (37 checks on the real `Review.gs`), `NODE_PATH=$(npm root -g) node tests/step7b-review-check.js` (56 checks in Chromium: desktop, 700 px, 375 px phone), `python3 -I tools/verify_step7b.py` (37 checks).

## O. Step 8A — Approve and Reject buttons (front end only)
No Apps Script change: **do not** redeploy the web app for this step. Upload the Step 8A website files only: `css/style.css` and `js/review.js` (`index.html`, `js/api.js` and `js/approver.js` are unchanged).
1. **Check on the real page:** log in as an approver and open a pending suggestion. **Approve** and **Reject** appear under "Decision".
   - Press **Approve**: a confirmation names the suggestion and the group, with **Yes, approve** and **Go back**. **Go back** returns to the two buttons. Same for **Reject**.
   - Press **Yes**: the page says "Nothing was submitted. This suggestion is still PENDING". Return to the list: the same suggestion is still there, tagged `PENDING`, and the pending count has not changed.
2. **Nothing is written to the Sheet.** Open `Suggestions`, `ResearchGroups` and `Members` before and after: nothing differs, and `ActivityLog` has no new row. The buttons send no request at all.

Offline tests: `NODE_PATH=$(npm root -g) node tests/step8a-approval-buttons-check.js` (28 checks in Chromium, desktop and 375 px phone), `python3 -I tools/verify_step8a.py`.

## P. Step 8B — connect Approve and Reject to the backend
Steps 7A, 7B and 8A (sections M, N, O) must be done first.
1. In the Apps Script project add a new file **`Decide.gs`** (paste `apps-script/Decide.gs`) and replace `Code.gs` with the Step 8B version (one change: `decide` now calls `approverDecide_`). The other `.gs` files are unchanged. No new Script property is needed.
2. **Redeploy**: Deploy → Manage deployments → Edit (pencil) → Version: **New version** → Deploy. The `/exec` URL stays the same. (Saving the files is not enough.) Upload the Step 8B website files: `js/api.js` and `js/review.js` (`index.html`, `css/style.css` and `js/approver.js` are unchanged).
3. **Check on the real page, using TEST suggestions only** (send two from Suggest a Change first; a decision cannot be undone from the page):
   - Log in as the approver, open the first test suggestion, press **Approve**, then **Yes, approve**. The page says "Suggestion S-000xx was approved. The decision is recorded; the group's record has not been updated yet.", the tag reads `APPROVED` and the buttons are gone. **Back**: the pending count is one lower and the suggestion is no longer in the queue.
   - In the Sheet: that row in `Suggestions` has Status `APPROVED` and a Decided At time; `ActivityLog` has a `SUGGESTION_APPROVED` row with Result `RECORDS_NOT_CHANGED`; **`ResearchGroups` and `Members` are unchanged** (Version has not moved). Track Suggestions now shows the suggestion as `APPROVED`.
   - Reject the second test suggestion the same way: Status `REJECTED`, log row `SUGGESTION_REJECTED`.
   - **Decided twice:** open a pending suggestion, and in another browser tab (same approver login) approve it; then press **Yes, reject** in the first tab. The page says "Suggestion S-000xx has already been approved. Nothing was changed." and the Sheet keeps the first decision.
   - **Session ended:** wait 30 minutes (or log out in another tab), then press **Yes**: you are taken to the login screen and nothing is recorded.
4. To undo a test decision, set the row's Status back to `PENDING` and clear Decided At by hand in the Sheet (the page cannot do this), and delete its `ActivityLog` row if you wish.

Offline tests: `node tests/step8b-decide-simulation.js` (30 checks on the real `Decide.gs`), `NODE_PATH=$(npm root -g) node tests/step8b-decision-check.js` (50 checks in Chromium, desktop and 375 px phone), `python3 -I tools/verify_step8b.py`.

## Q. Step 8C — rejection note

1. In Apps Script, replace the contents of `Decide.gs` with the Step 8C version. No other `.gs` file changed. Then **Deploy → Manage deployments → Edit → New version**.
2. Upload `js/api.js`, `js/review.js` and `css/style.css` to the website.
3. Test with a **test suggestion only**: open it as approver, press **Reject**, type a note, press **Yes, reject**. In the `Suggestions` tab the row must show `REJECTED`, a `Decided At` time and your note in `Decision Note`. `ResearchGroups` and `Members` must not change (same `Version`, same `Updated At`). Pressing Reject again on the same suggestion must be refused ("has already been rejected").
4. Not yet tried on the real Sheet: everything so far was tested offline.

## R. Step 8D — approvals (nothing new to deploy)

Step 8D adds tests and a verifier only; `Decide.gs` changed in its header comment only. If you already deployed Step 8C you need to redeploy **nothing**. (Optionally paste the new `Decide.gs` so the Apps Script copy matches the repository.) To try approval on the real Sheet, use **test suggestions only**: approve one in the Approver Dashboard, then check the `Suggestions` row (`Status` `APPROVED`, `Decided At` filled, `Decision Note` empty), the new `SUGGESTION_APPROVED` row in `ActivityLog`, and that the group's row in `ResearchGroups` (topic, supervisor, `Version`, `Updated At`) and `Members` are unchanged. A second attempt on the same suggestion must say it was already approved.

## S. Step 8E1 — apply an approved research topic change (backend only)

1. In the Apps Script project add the new file `Apply.gs`, and replace `Code.gs` with the Step 8E1 version (it only adds the `apply` route). Redeploy (Deploy → Manage deployments → Edit → New version). No website file changed, so nothing needs uploading.
2. There is **no button yet** (Step 8E2). The action can be tried only by a developer who sends `POST {action:"apply", token, suggestionId}` with a valid approver token. On the real Sheet use **test suggestions only**: submit a topic suggestion, approve it, then apply it.
3. Expected result on the real Sheet: the group's `Topic` in `ResearchGroups` is the proposed text, its `Group ID` is the same, `Version` is one higher and `Updated At` is the time of applying; `ActivityLog` has one new `SUGGESTION_APPLIED` row (Before / After show the topic and Version); the `Suggestions` row is unchanged (still `APPROVED`); the dashboard shows the new topic within a moment. Applying the same suggestion again must say it was already applied; applying another suggestion made for the old `Version` must say the record has changed.
4. Not yet tried on the real Sheet: everything so far was tested offline.

## T. Step 8E2 — apply supervisor and group comment changes (backend only)

1. In the Apps Script project replace `Apply.gs` with the Step 8E2 version. Nothing else in the project changed (`Code.gs` is the same as in Step 8E1). Redeploy (Deploy → Manage deployments → Edit → New version). No website file changed.
2. There is still **no button**. A developer can try it with `POST {action:"apply", token, suggestionId}` and a valid approver token. On the real Sheet use **test suggestions only**.
3. Expected result for a **comment** suggestion: `Group Comments` of that group is the proposed text (first comment added, or the old one replaced); `Version` + 1; `Updated At` set; `Group ID` and everything else unchanged.
4. Expected result for a **supervisor** suggestion: the proposed text is read for one email address, one phone number and a name; only the parts found are written to `Supervisor Email`, `Supervisor Phone`, `Supervisor Name`. If a name is written while `Supervisor Status` is `NOT_YET`, the status becomes `ASSIGNED`. Text with two different emails or phones, or nothing recognisable, is refused and nothing is changed. `Original Supervisor Text` is never changed. Check the result in the Sheet before trusting the reading of free text.
5. In both cases `ActivityLog` gets one `SUGGESTION_APPLIED` row, the `Suggestions` row stays `APPROVED`, and applying the same suggestion again says it was already applied.
6. Not yet tried on the real Sheet: everything so far was tested offline.

## U. Step 8E3 — apply member detail corrections (backend only)

1. In the Apps Script project replace `Apply.gs` with the Step 8E3 version. Nothing else changed (`Code.gs` is the same as in Step 8E1). Redeploy (Deploy → Manage deployments → Edit → New version). No website file changed.
2. There is still **no button**. A developer can try it with `POST {action:"apply", token, suggestionId}` and a valid approver token. On the real Sheet use **test suggestions only** (submit a "correct member details" suggestion for a member of a test group, approve it, then apply it).
3. Expected result: on the `Members` tab only `Name` and/or `Reg No` of that one member row change (the `Member ID`, `Group ID`, `Is Leader`, `Position`, `Active` stay); the registration number is stored as digits only. In `ResearchGroups` the group's `Version` is one higher and `Updated At` is set; if the member is the group's leader, `Leader Name` / `Leader Reg No` are corrected too when they held the same value as the member row. `ActivityLog` gets one `SUGGESTION_APPLIED` row; the `Suggestions` row stays `APPROVED`.
4. The proposed text is free text: one registration number (5–15 digits) and/or a name. Two different numbers, stray digits, an email address or nothing recognisable is refused and nothing is changed. A suggestion is also refused when the member's name or number was changed by hand after it was made (`STALE_MEMBER`), when the member is no longer in the group or was removed (`MEMBER_NOT_FOUND`), and when another active member of the group already has the number.
5. Not yet tried on the real Sheet: everything so far was tested offline.

## V. Step 8E4 — apply new member additions (backend only)

1. In the Apps Script project replace `Apply.gs` with the Step 8E4 version. Nothing else changed (`Code.gs` and every other `.gs` file are the same as in Step 8E3). Redeploy (Deploy → Manage deployments → Edit → New version). No website file changed.
2. There is still **no button**. A developer can try it with `POST {action:"apply", token, suggestionId}` and a valid approver token. On the real Sheet use **test suggestions only** (submit an "add a member" suggestion such as `Jane DOE, 222009999` for a test group, approve it, then apply it).
3. Expected result: **one new row** at the bottom of `Members`: the next free `Member ID` (highest `M-` number in the tab, removed members included, plus 1), the suggestion's `Group ID`, the name and the registration number (digits only), `Is Leader` FALSE, `Position` = the group's highest position + 1, `Active` TRUE. In `ResearchGroups` only that group's `Version` (+ 1) and `Updated At` change. `ActivityLog` gets one `SUGGESTION_APPLIED` row (After: `memberId`, `name`, `regNo`, `position`); the `Suggestions` row stays `APPROVED`.
4. The proposed text must hold a name **and** one registration number (5–15 digits). A registration number already in `Members` (any group, active or removed) or used as a group's `Leader Reg No` is refused (`DUPLICATE_REG_NO`). Unreadable text, a missing name or number, two different numbers → `BAD_DATA`. A changed group → `STALE_VERSION`. A second `apply` for the same suggestion → `ALREADY_APPLIED`.
5. Not yet tried on the real Sheet: everything so far was tested offline.

## W. Step 8E5 — apply member removals (backend only)

1. In the Apps Script project replace `Apply.gs` with the Step 8E5 version. Nothing else changed (`Code.gs` and every other `.gs` file are the same as in Step 8E4). Redeploy (Deploy → Manage deployments → Edit → New version). No website file changed.
2. There is still **no button**. A developer can try it with `POST {action:"apply", token, suggestionId}` and a valid approver token. On the real Sheet use **test suggestions only** (submit a "remove a member" suggestion for a test member of a test group, approve it, then apply it).
3. Expected result: on the `Members` tab only `Active` of that one member row changes, from `TRUE` to `FALSE`; the row stays, with the same `Member ID` and `Group ID`. In `ResearchGroups` only that group's `Version` (+ 1) and `Updated At` change. `ActivityLog` gets one `SUGGESTION_APPLIED` row; the `Suggestions` row stays `APPROVED`. The member no longer appears in the dashboard list.
4. Refused, nothing written: a suggestion that is not `APPROVED` (`NOT_APPROVED`); a member who is already inactive (`ALREADY_REMOVED`); the group's leader (`LEADER_REMOVAL`); a member who is not in that group (`MEMBER_NOT_FOUND`); a member whose name or number was changed after the suggestion was made (`STALE_MEMBER`); a changed group (`STALE_VERSION`); a second `apply` for the same suggestion (`ALREADY_APPLIED`).
5. Not yet tried on the real Sheet: everything so far was tested offline.
