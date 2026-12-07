/**
 * Research Details Tracker — Step 4: ACTUAL MIGRATION of the approved research records.
 * Add this file to the same Apps Script project as Code.gs and MigrationData.gs.
 *
 * What it imports: ONLY the groups and members in MIGRATION_DATA (the 12 groups / 48 members the Step 3C review
 * marked READY or READY WITH NOTES). The 23 groups that need correction or confirmation are never imported,
 * never approved and never deleted: they stay in "Form Responses 1" and in the review files.
 *
 * Safety rules
 *   - "Form Responses 1" is only READ. It is fingerprinted before and after and the report states whether it changed.
 *   - Re-runnable: a record is identified by its permanent ID. Existing records are never overwritten, duplicated
 *     or deleted; if an existing record differs from the approved data it is kept and reported.
 *   - A group is imported only if its original text still matches the form row, nothing clashes (Group ID, Source
 *     Row, Member ID, Position, registration number) and the database passes the integrity check first.
 *   - Values are written exactly as approved (no cleaning); text columns are formatted as plain text before writing.
 *   - Groups are written before their members. If a run stops half-way, running it again adds only what is missing.
 *   - One script lock; every result and error is recorded in the report, in the ActivityLog tab and in the execution log.
 *
 * Entry points: menuMigrationCheck() (writes nothing), menuMigrationImport() (asks for confirmation),
 * runMigrationCheck() / runMigration() for the editor.
 */

const MIGRATION_ACTIONS = { RUN: "MIGRATION_RUN", GROUP: "MIGRATION_GROUP", REPORT: "MIGRATION_REPORT" };
const MIGRATED_GROUP_FIELDS = ["Source Row", "Leader Name", "Leader Email", "Leader Phone", "Leader Reg No", "Topic", "Supervisor Name",
  "Supervisor Email", "Supervisor Phone", "Supervisor Status", "Original Leader Text", "Original Supervisor Text"];
const MIGRATED_MEMBER_FIELDS = ["Group ID", "Name", "Reg No", "Is Leader", "Position", "Active"];
const SOURCE_COLUMNS = { leader: 2, members: 3, topic: 4, supervisor: 5 };   // B..E of "Form Responses 1"

/* ------------------------------ public entry points ------------------------------ */

function runMigrationCheck() { return migrateApprovedRecords_(true); }
function runMigration() { return migrateApprovedRecords_(false); }

function menuMigrationCheck() {
  showReport_("Migration check (nothing written)", formatMigrationReport_(runMigrationCheck()));
}

function menuMigrationImport() {
  const groups = MIGRATION_DATA.groups.length, members = MIGRATION_DATA.members.length;
  try {
    const ui = SpreadsheetApp.getUi();
    const answer = ui.alert("Import approved records",
      "This adds " + groups + " approved groups and " + members + " members to ResearchGroups and Members (records already present are skipped). " +
      MIGRATION_DATA.held_back.length + " groups that still need correction or confirmation are NOT imported. " +
      "'Form Responses 1' is not modified.\n\nRun the check first if you have not. Continue?", ui.ButtonSet.YES_NO);
    if (answer !== ui.Button.YES) return;
  } catch (err) { /* no UI (editor run): the person chose to run runMigration() directly */ }
  showReport_("Migration import", formatMigrationReport_(runMigration()));
}

/* ------------------------------------ core ------------------------------------ */

function migrateApprovedRecords_(dryRun) {
  const report = {
    mode: dryRun ? "CHECK (nothing written)" : "IMPORT", dataVersion: MIGRATION_DATA.version, startedAt: isoUtc_(new Date()), aborted: null,
    approved: { groups: MIGRATION_DATA.groups.length, members: MIGRATION_DATA.members.length }, heldBack: MIGRATION_DATA.held_back.slice(),
    groups: [], counts: { groupsImported: 0, groupsAlreadyPresent: 0, groupsSkipped: 0, membersImported: 0, membersAlreadyPresent: 0, membersSkipped: 0, differences: 0 },
    errors: [], warnings: [], verification: null
  };
  const ss = getSpreadsheet_();
  const lock = LockService.getScriptLock();
  try { lock.waitLock(CONFIG.LOCK_WAIT_MS); }
  catch (err) { report.aborted = "Another setup or migration is running. Wait a moment and try again. Nothing was changed."; return report; }
  try {
    // ---- preflight (read-only) ----
    const integrity = checkDatabaseIntegrity();
    if (!integrity.ok) { report.aborted = "The database failed its integrity check, so the migration did not start. Nothing was changed. Problems: " + integrity.errors.slice(0, 5).join(" | "); return report; }
    const source = ss.getSheetByName(CONFIG.SOURCE_SHEET_NAME);
    if (!source) { report.aborted = "The original '" + CONFIG.SOURCE_SHEET_NAME + "' tab was not found, so the approved records cannot be checked against it. Nothing was changed."; return report; }
    const sourceBefore = fingerprintSheet_(source);
    const groupsSheet = ss.getSheetByName(CONFIG.GROUPS_SHEET_NAME), membersSheet = ss.getSheetByName(CONFIG.MEMBERS_SHEET_NAME);
    const gHeaders = headersOf_(schemaFor_(CONFIG.GROUPS_SHEET_NAME)), mHeaders = headersOf_(schemaFor_(CONFIG.MEMBERS_SHEET_NAME));
    const srcValues = readAll_(source);

    const gRows = readRows_(groupsSheet, gHeaders), mRows = readRows_(membersSheet, mHeaders);
    const gById = {}, gByRow = {}, mById = {}, mByGroup = {}, mByReg = {};
    gRows.forEach(r => { gById[text_(r.v["Group ID"])] = r; (gByRow[text_(r.v["Source Row"])] = gByRow[text_(r.v["Source Row"])] || []).push(r); });
    mRows.forEach(r => {
      mById[text_(r.v["Member ID"])] = r;
      (mByGroup[text_(r.v["Group ID"])] = mByGroup[text_(r.v["Group ID"])] || []).push(r);
      if (!isEmpty_(r.v["Reg No"])) (mByReg[text_(r.v["Reg No"])] = mByReg[text_(r.v["Reg No"])] || []).push(r);
    });

    // ---- plan (read-only) ----
    const newGroupRows = [], newMemberRows = [], now = new Date();
    MIGRATION_DATA.groups.forEach(g => {
      const gid = g["Group ID"], ms = MIGRATION_DATA.members.filter(m => m["Group ID"] === gid);
      const entry = { groupId: gid, sourceRow: g["Source Row"], action: "", reason: "", members: { imported: 0, alreadyPresent: 0, skipped: 0 }, differences: [] };
      report.groups.push(entry);
      const skip = reason => { entry.action = "SKIPPED"; entry.reason = reason; entry.members.skipped = ms.length; report.counts.groupsSkipped++; report.counts.membersSkipped += ms.length; report.errors.push(gid + ": " + reason); };

      // 1. the original text must still match the form row
      const srcMismatch = sourceMismatch_(srcValues, g);
      const existing = gById[gid];
      if (srcMismatch && !existing) return skip("SOURCE MISMATCH: " + srcMismatch + " Not imported.");
      if (srcMismatch) report.warnings.push(gid + " (already present): " + srcMismatch);

      // 2. clashes (nothing from a clashing group is written)
      if (!existing) {
        const sameRow = (gByRow[String(g["Source Row"])] || []).filter(r => text_(r.v["Group ID"]) !== gid);
        if (sameRow.length) return skip("CONFLICT: Source Row " + g["Source Row"] + " is already used by " + text_(sameRow[0].v["Group ID"]) + ". Not imported.");
        if ((mByGroup[gid] || []).length) return skip("CONFLICT: Members already exist for " + gid + " but the group row does not. Not imported (needs a person).");
      }
      let clash = null;
      ms.forEach(m => {
        const byId = mById[m["Member ID"]];
        if (byId && text_(byId.v["Group ID"]) !== gid) clash = clash || "Member ID " + m["Member ID"] + " already belongs to " + text_(byId.v["Group ID"]) + ".";
        if (!byId) {
          if ((mByGroup[gid] || []).some(r => String(r.v["Position"]) === String(m["Position"]))) clash = clash || "Position " + m["Position"] + " in " + gid + " is already taken by another member ID.";
          const sameReg = (mByReg[m["Reg No"]] || []).filter(r => text_(r.v["Member ID"]) !== m["Member ID"]);
          if (sameReg.length) clash = clash || "Registration number " + m["Reg No"] + " already exists as " + text_(sameReg[0].v["Member ID"]) + ".";
        }
      });
      if (clash) return skip("CONFLICT: " + clash + " Not imported.");

      // 3. group
      if (existing) {
        const diffs = diffFields_(existing.v, g, MIGRATED_GROUP_FIELDS);
        entry.differences = diffs.map(d => "group " + d);
        entry.action = diffs.length ? "PRESENT_DIFFERENT" : "ALREADY_IMPORTED";
        report.counts.groupsAlreadyPresent++;
      } else {
        entry.action = "IMPORT";
        newGroupRows.push(gHeaders.map(h => h === "Created At" || h === "Updated At" ? now : (h === "Version" ? 1 : (g[h] === undefined ? "" : g[h]))));
        report.counts.groupsImported++;
      }
      // 4. members (independent, so an interrupted earlier run is completed, never duplicated)
      ms.forEach(m => {
        const byId = mById[m["Member ID"]];
        if (byId) {
          const diffs = diffFields_(byId.v, m, MIGRATED_MEMBER_FIELDS);
          diffs.forEach(d => entry.differences.push(m["Member ID"] + " " + d));
          entry.members.alreadyPresent++; report.counts.membersAlreadyPresent++;
        } else {
          newMemberRows.push(mHeaders.map(h => m[h] === undefined ? "" : m[h]));
          entry.members.imported++; report.counts.membersImported++;
        }
      });
      if (entry.differences.length) { report.counts.differences += entry.differences.length; report.warnings.push(gid + ": existing record differs from the approved data and was kept as is: " + entry.differences.slice(0, 4).join("; ")); }
      if (entry.action === "IMPORT" && entry.members.alreadyPresent) entry.reason = "group added; " + entry.members.alreadyPresent + " member(s) were already present";
      if (entry.action !== "IMPORT" && entry.members.imported) entry.reason = "group already present; " + entry.members.imported + " missing member(s) added";
    });

    // ---- apply (groups first, then members, then log) ----
    if (!dryRun) {
      appendRows_(groupsSheet, schemaFor_(CONFIG.GROUPS_SHEET_NAME), newGroupRows);
      appendRows_(membersSheet, schemaFor_(CONFIG.MEMBERS_SHEET_NAME), newMemberRows);
      SpreadsheetApp.flush();
    }

    // ---- verify: read everything back and compare with the approved data ----
    report.verification = verifyMigrated_(ss, report, dryRun, sourceBefore);

    // ---- log (import mode only) ----
    if (!dryRun) {
      const logRows = report.groups.filter(e => e.action === "IMPORT" || e.members.imported || e.action === "SKIPPED" || e.action === "PRESENT_DIFFERENT")
        .map(e => [now, MIGRATION_ACTIONS.GROUP, "", e.groupId, "", "source row " + e.sourceRow + "; " + e.action + (e.reason ? " - " + e.reason : "") + "; members imported " + e.members.imported + ", already present " + e.members.alreadyPresent + ", skipped " + e.members.skipped, e.action === "SKIPPED" ? "SKIPPED" : "OK"]);
      logRows.push([now, MIGRATION_ACTIONS.RUN, "", "", "", JSON.stringify(report.counts), report.errors.length || !report.verification.ok ? "COMPLETED WITH PROBLEMS" : "OK"]);
      logRows.push([now, MIGRATION_ACTIONS.REPORT, "", "", "", formatMigrationReport_(report).slice(0, 45000), ""]);
      appendRows_(ss.getSheetByName(CONFIG.LOG_SHEET_NAME), schemaFor_(CONFIG.LOG_SHEET_NAME), logRows);
      SpreadsheetApp.flush();
    }
    return report;
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    report.aborted = "Unexpected error: " + (err && err.message ? err.message : err) + ". Running the migration again is safe; it adds only what is missing.";
    return report;
  } finally {
    lock.releaseLock();
  }
}

/* ----------------------------------- verify ----------------------------------- */

function verifyMigrated_(ss, report, dryRun, sourceBefore) {
  const v = { ok: true, expectedGroups: MIGRATION_DATA.groups.length, expectedMembers: MIGRATION_DATA.members.length, groupsPresent: 0, membersPresent: 0,
    groupsMatching: 0, membersMatching: 0, problems: [], duplicateGroupIds: [], duplicateMemberIds: [], duplicateRegNumbers: [], orphanMembers: [], heldBackPresent: [],
    originalResponsesUnchanged: null, integrity: null };
  const gHeaders = headersOf_(schemaFor_(CONFIG.GROUPS_SHEET_NAME)), mHeaders = headersOf_(schemaFor_(CONFIG.MEMBERS_SHEET_NAME));
  const gRows = readRows_(ss.getSheetByName(CONFIG.GROUPS_SHEET_NAME), gHeaders), mRows = readRows_(ss.getSheetByName(CONFIG.MEMBERS_SHEET_NAME), mHeaders);
  const gIds = {}, mIds = {}, regs = {};
  gRows.forEach(r => { const id = text_(r.v["Group ID"]); if (gIds[id]) v.duplicateGroupIds.push(id); gIds[id] = r; });
  mRows.forEach(r => {
    const id = text_(r.v["Member ID"]); if (mIds[id]) v.duplicateMemberIds.push(id); mIds[id] = r;
    const reg = text_(r.v["Reg No"]); if (reg) { if (regs[reg]) v.duplicateRegNumbers.push(reg + " (" + regs[reg] + ", " + id + ")"); else regs[reg] = id; }
    if (!gIds[text_(r.v["Group ID"])]) v.orphanMembers.push(id);
  });
  MIGRATION_DATA.groups.forEach(g => {
    const r = gIds[g["Group ID"]];
    if (!r) { if (!dryRun) v.problems.push("Approved group " + g["Group ID"] + " is not in ResearchGroups" + (groupSkipped_(report, g["Group ID"]) ? " (skipped, see errors)." : ".")); return; }
    v.groupsPresent++;
    const d = diffFields_(r.v, g, MIGRATED_GROUP_FIELDS);
    if (!d.length && Number(r.v["Version"]) >= 1) v.groupsMatching++; else if (d.length) v.problems.push(g["Group ID"] + " differs from the approved data: " + d.join("; "));
  });
  MIGRATION_DATA.members.forEach(m => {
    const r = mIds[m["Member ID"]];
    if (!r) { if (!dryRun && !groupSkipped_(report, m["Group ID"])) v.problems.push("Approved member " + m["Member ID"] + " is not in Members."); return; }
    v.membersPresent++;
    const d = diffFields_(r.v, m, MIGRATED_MEMBER_FIELDS);
    if (!d.length) v.membersMatching++; else v.problems.push(m["Member ID"] + " differs from the approved data: " + d.join("; "));
  });
  MIGRATION_DATA.held_back.forEach(h => { if (gIds[h.group_id]) v.heldBackPresent.push(h.group_id); });
  if (v.heldBackPresent.length) v.problems.push("Held-back (unapproved) groups are present in ResearchGroups: " + v.heldBackPresent.join(", "));
  if (v.duplicateGroupIds.length) v.problems.push("Duplicate Group IDs: " + v.duplicateGroupIds.join(", "));
  if (v.duplicateMemberIds.length) v.problems.push("Duplicate Member IDs: " + v.duplicateMemberIds.join(", "));
  if (v.duplicateRegNumbers.length) v.problems.push("Duplicate registration numbers in Members: " + v.duplicateRegNumbers.join("; "));
  if (v.orphanMembers.length) v.problems.push("Members without a group: " + v.orphanMembers.join(", "));
  v.integrity = checkDatabaseIntegrity();
  if (!v.integrity.ok) v.problems.push("Integrity check: " + v.integrity.errors.slice(0, 3).join(" | "));
  const sourceAfter = fingerprintSheet_(ss.getSheetByName(CONFIG.SOURCE_SHEET_NAME));
  v.originalResponsesUnchanged = sourceAfter === sourceBefore;
  if (!v.originalResponsesUnchanged) v.problems.push("The original 'Form Responses 1' tab changed during the run (it should never).");
  v.ok = v.problems.length === 0;
  return v;
}

function groupSkipped_(report, gid) { return report.groups.some(e => e.groupId === gid && e.action === "SKIPPED"); }

/* ----------------------------------- helpers ----------------------------------- */

function readAll_(sheet) {
  const r = sheet.getLastRow(), c = sheet.getLastColumn();
  return r && c ? sheet.getRange(1, 1, r, c).getValues() : [];
}

function readRows_(sheet, headers) {
  const last = sheet.getLastRow();
  const values = last >= 2 ? sheet.getRange(2, 1, last - 1, headers.length).getValues() : [];
  const rows = [];
  values.forEach((r, i) => {
    if (r.every(c => c === "" || c == null)) return;
    const v = {}; headers.forEach((h, k) => { v[h] = r[k] == null ? "" : r[k]; });
    rows.push({ n: i + 2, v: v });
  });
  return rows;
}

// Exact comparison (no trimming) of the approved value with the sheet value; numbers and booleans are normalised.
function norm_(x) {
  if (x === true) return "TRUE";
  if (x === false) return "FALSE";
  return String(x == null ? "" : x).replace(/\r\n/g, "\n");
}
function diffFields_(sheetValues, approved, fields) {
  const out = [];
  fields.forEach(f => { if (norm_(sheetValues[f]) !== norm_(approved[f])) out.push(f + ": sheet " + JSON.stringify(norm_(sheetValues[f])) + " vs approved " + JSON.stringify(norm_(approved[f]))); });
  return out;
}

// Returns "" when the approved group's original text equals the form row, else a description of the first mismatch.
function sourceMismatch_(srcValues, g) {
  const row = g["Source Row"], line = srcValues[row - 1];
  if (!line) return "Form Responses 1 has no row " + row + ".";
  const names = { leader: "leader cell", members: "members cell", topic: "topic cell", supervisor: "supervisor cell" };
  const keys = Object.keys(SOURCE_COLUMNS);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (norm_(line[SOURCE_COLUMNS[k] - 1]) !== norm_(g._source_check[k])) return "row " + row + " " + names[k] + " in Form Responses 1 no longer equals the approved original text.";
  }
  return "";
}

function fingerprintSheet_(sheet) {
  const json = JSON.stringify(readAll_(sheet));
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, json, Utilities.Charset.UTF_8);
  return bytes.map(b => ("0" + (b < 0 ? b + 256 : b).toString(16)).slice(-2)).join("");
}

// Appends rows below the last used row; formats the target columns as the schema says (Text keeps values exactly) BEFORE writing.
function appendRows_(sheet, entry, rows) {
  if (!rows.length) return;
  const start = sheet.getLastRow() + 1;
  entry.columns.forEach((c, i) => { sheet.getRange(start, i + 1, rows.length, 1).setNumberFormat(c[1]); });
  sheet.getRange(start, 1, rows.length, entry.columns.length).setValues(rows);
}

/* ----------------------------------- report ----------------------------------- */

function formatMigrationReport_(r) {
  const L = [];
  L.push("MIGRATION " + r.mode + " - data " + r.dataVersion + " - " + r.startedAt);
  if (r.aborted) { L.push("", "RESULT: STOPPED. " + r.aborted); return L.join("\n"); }
  const c = r.counts, v = r.verification;
  const clean = !r.errors.length && v && v.ok;
  L.push(r.mode.indexOf("CHECK") === 0 ? "(Check only: nothing was written. 'would import' = what an import would add.)" : "");
  L.push("RESULT: " + (clean ? "OK" : "COMPLETED WITH PROBLEMS - see below"));
  L.push("", "Approved: " + r.approved.groups + " groups, " + r.approved.members + " members. Held back (not approved, not imported): " + r.heldBack.length + " groups.");
  const w = r.mode.indexOf("CHECK") === 0 ? "would import" : "imported";
  L.push("Groups: " + c.groupsImported + " " + w + ", " + c.groupsAlreadyPresent + " already present, " + c.groupsSkipped + " skipped.");
  L.push("Members: " + c.membersImported + " " + w + ", " + c.membersAlreadyPresent + " already present, " + c.membersSkipped + " skipped.");
  if (r.errors.length) L.push("", "Errors:", bullets_(r.errors));
  if (r.warnings.length) L.push("", "Warnings:", bullets_(r.warnings));
  L.push("", "Per group:");
  r.groups.forEach(e => L.push("  • " + e.groupId + " (row " + e.sourceRow + "): " + e.action + (e.reason ? " - " + e.reason : "") + " [members: " + e.members.imported + " new, " + e.members.alreadyPresent + " present, " + e.members.skipped + " skipped]"));
  if (v) {
    L.push("", "Verification (sheet read back against the approved data):");
    L.push("  • Groups present " + v.groupsPresent + "/" + v.expectedGroups + ", identical to approved data " + v.groupsMatching);
    L.push("  • Members present " + v.membersPresent + "/" + v.expectedMembers + ", identical to approved data " + v.membersMatching);
    L.push("  • Duplicate Group IDs: " + v.duplicateGroupIds.length + "; duplicate Member IDs: " + v.duplicateMemberIds.length + "; duplicate registration numbers: " + v.duplicateRegNumbers.length + "; members without a group: " + v.orphanMembers.length);
    L.push("  • Held-back groups present in ResearchGroups: " + v.heldBackPresent.length);
    L.push("  • Original 'Form Responses 1' unchanged: " + (v.originalResponsesUnchanged ? "yes" : "NO"));
    L.push("  • Integrity check: " + (v.integrity.ok ? "OK" : "PROBLEMS"));
    if (v.problems.length) L.push("Verification problems:", bullets_(v.problems));
  }
  L.push("", "Held back, not imported (need correction or confirmation): " + r.heldBack.map(h => h.group_id).join(", "));
  return L.join("\n");
}
