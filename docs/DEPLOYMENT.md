# Deployment (update of the existing installation)

**Nothing here has been done. Each step needs the owner's approval.** Keep the same Apps Script project, Script ID, Sheet, Script Properties and `/exec` URL. Never choose "New deployment".

## 1. Before changing anything
1. File → Make a copy of the Sheet. Do not touch `Form Responses 1`.
2. Download or copy every current `.gs` file from the live project.
3. Note the current deployment version number, and keep a copy of the published website files.
4. Privately note `APPROVER_PASSWORD` (a Sheet copy does not include it).
5. Ask approvers not to approve anything until step 3 is finished.

## 2. Backend
1. In the existing project, create or replace: `Code`, `List`, `Track`, `Suggest`, `Approver`, `Review`, `Decide`, `Apply`, `Readiness`, `Migration`, `MigrationData` (`.gs`). Save.
2. Deploy → Manage deployments → Edit the existing one → Version: **New version**.

## 3. Website
Publish `index.html`, `css/` and `js/` only. Confirm `js/config.js` still has the same URL. Approvers reload the page.

## 4. Only if the Sheet does not yet hold 35 groups
`ReplaceData.gs` **overwrites** all rows of `ResearchGroups` and `Members` and resets each Version to 1. **Do not run it if any suggestion has been applied** or anyone has edited those tabs: those changes would be lost.
1. Add `ReplaceData.gs` and `ReplacementData.gs`. Save.
2. In the editor run `menuReplaceCheck` (writes nothing) and read the whole report.
3. Only with approval of that report, run `menuReplaceApply`, then Research Tracker → Run integrity check.

The new data is public within about a minute. Afterwards, do not use the old "Migration:" menu items. Background: `archive/REPLACE_HANDOVER.md`.

## 5. Live check
- [ ] 35 groups, 137 members (or the expected current counts); search "Group 3" works.
- [ ] Integrity check passes; `Form Responses 1` unchanged.
- [ ] A test suggestion appears as Pending, and its text is not public.
- [ ] Login works; logout works.
- [ ] Reject one test suggestion: the record is unchanged.
- [ ] Approve one harmless test correction: record changed, `SUGGESTION_APPROVED` and `SUGGESTION_APPLIED` logged, Ready status unchanged.
- [ ] Mark one group Ready, then Unready.
- [ ] A phone number starting `+250` keeps its `+` after approval.

Test changes are real data: correct them with a further suggestion.

## Leftover approvals
Suggestions approved by the earlier two-step version and never applied appear under "Approved, not yet applied". Apply them individually. One whose group has since changed cannot be applied and stays listed.

## Rollback
1. Deploy → Manage deployments → Edit → select the previous version, and restore the saved `.gs` files in the editor.
2. Republish the saved website files.
3. Data: approved changes remain; the `SUGGESTION_APPLIED` log row holds the previous values. Restore from the Sheet copy only if necessary, as it discards everything since.

For Stage 5C alone, the previous files are in `archive/backup/stage5c/`.
Old code cannot handle Team Leader contact suggestions: reject pending ones before rolling back to before Stage 4.
