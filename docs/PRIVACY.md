# Privacy notice for departmental use — Research Details Tracker

This note is for the department staff who run the tracker. It describes what the tracker shows and who should have access. It is not legal advice; check your institution's data-protection rules and ask its data-protection contact if unsure.

## 1. Who should access the tracker

- **Intended audience:** medical students and research coordinators of the department, and the supervisors involved. Share the page link through departmental channels (class group, department site), not publicly.
- **The page has no sign-in.** Anyone who has the link can view everything in section 2, and anyone can submit a suggestion. Treat the link as departmental, and do not post it on open social media or search-indexed pages.
- **Approvers** are a small number of named staff (section 4). Students do not need approver access.
- **Spreadsheet and Apps Script editors** can read every tab and the approver password. Keep this to the owner and, at most, one or two trusted staff.

## 2. Which details are displayed

The page shows **every group in the database**: all 35 once the full data set has been loaded, including incomplete and Unready groups. Everyone with the link can see the following. The cards show the leader's name and phone; the details view shows the rest.

| Person | Details shown |
|---|---|
| Group leader | name, registration number, email, phone |
| Group members | name, registration number (no email or phone is stored for members) |
| Supervisor | name, email, phone, assignment status |
| Group | proposed research topic, group comments |

Not shown on the public page: the original form text, form timestamps, the text of suggestions (**Track Suggestions** shows only ID, group, type, date and status), decision notes, and the activity log.

Also be aware of:

- **Suggestions** can contain personal details (for example a new member's name and registration number, or a changed phone number). They are stored in the `Suggestions` tab and read in full by approvers.
- **Removing a member** hides them from the page but keeps their row in the `Members` sheet, and earlier values remain in `ActivityLog`.
- The original form data (the whole `archive/` folder, and the data files in `apps-script/`) and the Sheet's `Form Responses 1` tab hold details of **all 35 groups**, whether or not it is correct or complete. These files must never be uploaded to the web host.

## 3. Why contact details should only be shared when authorized

Names, registration numbers, emails and phone numbers are personal data. Visible to every link holder, they can be copied, collected into lists or used for unwanted contact, and once copied they cannot be taken back.

- Students and supervisors **should agree** before their details are shown. This consent was recorded as an open launch decision; confirm it before launch.
- A person who asks to have their details corrected or removed should be handled promptly, through a suggestion approved by an approver, and the department should know who to ask.
- If consent is missing for anyone, resolve it with the tracker owner before sharing the link. Do not edit the official tabs by hand, because that skips `Version` and `ActivityLog`.
- Show only what coordination needs. Share the link and any exported details only with people who have a reason to see them.
- Do not paste page contents or sheet data into public chats, emails or documents.

## 4. Why approver access must be restricted

An approver can read every pending suggestion in full, and can change the official records by approving: topics, supervisor details, comments, and the members and registration numbers shown to everyone.

- **One shared password, no accounts.** The system cannot tell which approver acted, so a leaked or widely shared password means anyone can alter official data without being identified.
- **Share it only through a private channel**, with the few people responsible. Never put it in a file, sheet, chat or email, and never in the repository. The password from the Step 7A brief appeared in old files and zips and must not be used.
- **Change the password** (Script property `APPROVER_PASSWORD`) when an approver leaves the role, or at any suspicion of leakage. Sessions end within 30 minutes.
- Approvers should log out when done, avoid shared computers, and check a suggestion's details before approving it, since approval writes it to the official record.
- Repeated wrong passwords lock login for 15 to 240 minutes, so keeping the password private also protects approvers from being locked out. The owner clears a lock-out with `approverClearLockout`.
- Review the `ActivityLog` tab and Apps Script **Executions** regularly for unexpected decisions.

## Quick checklist before launch

- [ ] Consent for displayed details confirmed (or details reduced).
- [ ] Link will be shared only within the department.
- [ ] Only `index.html`, `css/` and `js/` are published.
- [ ] New strong approver password, held by named approvers only.
- [ ] Sheet and Apps Script editors limited to the owner and a few trusted staff.
