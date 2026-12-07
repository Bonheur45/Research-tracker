/**
 * Research Details Tracker — REPLACE the group and member data (simplified Stage 1).
 * Add this file AND ReplacementData.gs to the same Apps Script project as Code.gs. Nothing else is changed.
 *
 * What it does: makes the data rows of the two tabs "ResearchGroups" and "Members" equal to REPLACEMENT_DATA
 * (all 35 groups and 137 members, in Group ID / Member ID order). Whatever data rows those two tabs hold now are
 * overwritten; rows left over below the new data are emptied. It is NOT an import: nothing is matched, merged or appended.
 *
 * What it never touches
 *   - "Form Responses 1" (only READ; fingerprinted before and after).
 *   - The header row, column order, number formats, frozen rows, validation, sharing and every other tab's content
 *     (Suggestions, Config) — fingerprinted before and after. ActivityLog gets ONE new row (REPLACE_DATA) when a replace runs.
 *   - Script properties, the deployment and the web-app URL.
 * Before writing, the database must pass the existing integrity check and the replacement data must pass its own checks.
 * After writing, everything is read back and compared cell by cell; the report says OK or lists what differs.
 * Created At / Updated At = the time of the run; Version = 1 for every group.
 * Re-running is safe: it always ends in the same state.
 *
 * Entry points (run from the Apps Script editor, or call from a menu you add yourself):
 *   menuReplaceCheck()  - writes nothing; shows what a replace would change, including anything that would be overwritten.
 *   menuReplaceApply()  - asks for confirmation, then replaces.
 *   runReplaceCheck() / runReplace() - same without dialogs (return the report object).
 */

const REPLACE_ACTION = "REPLACE_DATA";
const REPLACE_SOURCE_COLUMNS = { leader: 2, members: 3, topic: 4, supervisor: 5 };   // B..E of "Form Responses 1"
const REPLACE_COMPARED_GROUP_FIELDS = ["Source Row", "Leader Name", "Leader Email", "Leader Phone", "Leader Reg No", "Topic",
  "Supervisor Name", "Supervisor Email", "Supervisor Phone", "Supervisor Status", "Group Comments", "Original Leader Text", "Original Supervisor Text"];
const REPLACE_COMPARED_MEMBER_FIELDS = ["Group ID", "Name", "Reg No", "Is Leader", "Position", "Active"];

/* ------------------------------ entry points ------------------------------ */

function runReplaceCheck() { return replaceData_(true); }
function runReplace() { return replaceData_(false); }

function menuReplaceCheck() {
  showReport_("Replace data: check (nothing written)", formatReplaceReport_(runReplaceCheck()));
}

function menuReplaceApply() {
  try {
    const ui = SpreadsheetApp.getUi();
    const answer = ui.alert("Replace group and member data",
      "This OVERWRITES the data rows of ResearchGroups and Members with the complete set of " + REPLACEMENT_DATA.groups.length + " groups and " +
      REPLACEMENT_DATA.members.length + " members. Anything currently in those two tabs (including approved changes applied since the migration) is replaced. " +
      "Headers, other tabs and 'Form Responses 1' are not modified.\n\nHave you made your backup and run the check? Continue?", ui.ButtonSet.YES_NO);
    if (answer !== ui.Button.YES) return;
  } catch (err) { /* no UI (editor run): the person chose to run runReplace() directly */ }
  showReport_("Replace data", formatReplaceReport_(runReplace()));
}

/* ----------------------------------- core ----------------------------------- */

function replaceData_(dryRun) {
  const D = REPLACEMENT_DATA;
  const report = {
    mode: dryRun ? "CHECK (nothing written)" : "REPLACE", dataVersion: D.version, startedAt: isoUtc_(new Date()), aborted: null,
    expected: { groups: D.groups.length, members: D.members.length },
    before: null, plan: null, errors: [], warnings: [], notices: [], verification: null
  };
  const ss = getSpreadsheet_();
  const lock = LockService.getScriptLock();
  try { lock.waitLock(CONFIG.LOCK_WAIT_MS); }
  catch (err) { report.aborted = "Another setup or migration is running. Wait a moment and try again. Nothing was changed."; return report; }
  try {
    // ---- preflight (read-only) ----
    const dataProblems = replaceValidateData_(D);
    if (dataProblems.length) { report.aborted = "The replacement data failed its own checks, so nothing was done. Problems: " + dataProblems.slice(0, 5).join(" | "); return report; }
    const integrity = checkDatabaseIntegrity();
    if (!integrity.ok) { report.aborted = "The database failed its integrity check, so nothing was done. Nothing was changed. Problems: " + integrity.errors.slice(0, 5).join(" | "); return report; }
    const source = ss.getSheetByName(CONFIG.SOURCE_SHEET_NAME);
    if (!source) { report.aborted = "The original '" + CONFIG.SOURCE_SHEET_NAME + "' tab was not found. Nothing was changed."; return report; }
    const gSheet = ss.getSheetByName(CONFIG.GROUPS_SHEET_NAME), mSheet = ss.getSheetByName(CONFIG.MEMBERS_SHEET_NAME);
    const gEntry = schemaFor_(CONFIG.GROUPS_SHEET_NAME), mEntry = schemaFor_(CONFIG.MEMBERS_SHEET_NAME);
    const gHeaders = headersOf_(gEntry), mHeaders = headersOf_(mEntry);
    const fp = replaceFingerprints_(ss);

    // ---- plan (read-only): what is there now and how it differs from the replacement data ----
    const gRows = replaceReadRows_(gSheet, gHeaders), mRows = replaceReadRows_(mSheet, mHeaders);
    report.before = { groups: gRows.length, members: mRows.length };
    report.plan = replacePlan_(D, gRows, mRows, report);
    replaceInspectOtherTabs_(ss, D, report);
    replaceCheckSourceText_(ss, D, report);

    // ---- apply ----
    const now = new Date();
    if (!dryRun) {
      const gOut = D.groups.map(g => gHeaders.map(h => h === "Created At" || h === "Updated At" ? now : (h === "Version" ? 1 : (g[h] === undefined ? "" : g[h]))));
      const mOut = D.members.map(m => mHeaders.map(h => m[h] === undefined ? "" : m[h]));
      replaceWriteTab_(gSheet, gEntry, gOut, gRows);
      replaceWriteTab_(mSheet, mEntry, mOut, mRows);
      SpreadsheetApp.flush();
    }

    // ---- verify ----
    report.verification = replaceVerify_(ss, D, dryRun, fp, report);

    // ---- log (replace mode only): one ActivityLog row with counts, no personal data ----
    if (!dryRun) {
      const summary = { groups: D.groups.length, members: D.members.length, groupsBefore: report.before.groups, membersBefore: report.before.members, dataVersion: D.version };
      appendRows_(ss.getSheetByName(CONFIG.LOG_SHEET_NAME), schemaFor_(CONFIG.LOG_SHEET_NAME),
        [[now, REPLACE_ACTION, "", "", JSON.stringify({ groups: report.before.groups, members: report.before.members }), JSON.stringify(summary),
          report.errors.length || !report.verification.ok ? "COMPLETED WITH PROBLEMS" : "OK"]]);
      SpreadsheetApp.flush();
    }
    return report;
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    report.aborted = "Unexpected error: " + (err && err.message ? err.message : err) + ". Run the check, then run the replace again; it always ends in the same state.";
    return report;
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------ data self-check ------------------------------ */

function replaceValidateData_(D) {
  const p = [];
  const gIds = {}, mIds = {}, regs = {};
  D.groups.forEach(g => {
    const id = g["Group ID"];
    if (gIds[id]) p.push("duplicate Group ID " + id);
    gIds[id] = true;
    if (!GROUP_ID_PATTERN.test(id)) p.push("bad Group ID " + id);
    if (g["Version"] !== 1) p.push(id + ": Version must be 1");
    if (!g["_source_check"]) p.push(id + ": no source check text");
  });
  const perGroup = {};
  D.members.forEach(m => {
    const id = m["Member ID"];
    if (mIds[id]) p.push("duplicate Member ID " + id);
    mIds[id] = true;
    if (!MEMBER_ID_PATTERN.test(id)) p.push("bad Member ID " + id);
    if (!gIds[m["Group ID"]]) p.push(id + ": group " + m["Group ID"] + " is not in the data");
    if (isEmpty_(m["Name"])) p.push(id + ": empty name");
    if (m["Is Leader"] !== "TRUE" && m["Is Leader"] !== "FALSE") p.push(id + ": Is Leader must be TRUE or FALSE");
    if (m["Active"] !== "TRUE" && m["Active"] !== "FALSE") p.push(id + ": Active must be TRUE or FALSE");
    (perGroup[m["Group ID"]] = perGroup[m["Group ID"]] || []).push(m);
    if (m["Reg No"]) (regs[m["Reg No"]] = regs[m["Reg No"]] || []).push(id);
  });
  Object.keys(perGroup).forEach(gid => {
    const ms = perGroup[gid], pos = ms.map(m => Number(m["Position"])).sort((a, b) => a - b);
    if (pos.some((x, i) => x !== i + 1)) p.push(gid + ": member positions are not 1..n");
    if (ms.filter(m => m["Is Leader"] === "TRUE").length > 1) p.push(gid + ": more than one leader");
  });
  Object.keys(regs).forEach(r => {
    const known = (D.known_duplicate_regs || {})[r];
    if (regs[r].length > 1 && !(known && regs[r].every(id => known.indexOf(id) !== -1))) p.push("registration number " + r + " is used by " + regs[r].join(", "));
  });
  return p;
}

/* ------------------------- comparing with what is there now ------------------------- */

function replacePlan_(D, gRows, mRows, report) {
  const plan = { groups: { same: 0, changed: 0, added: 0, removed: [] }, members: { same: 0, changed: 0, added: 0, removed: [] }, changedGroups: [], changedMembers: [], editedGroups: [] };
  const gById = {}, mById = {};
  gRows.forEach(r => { gById[text_(r.v["Group ID"])] = r; });
  mRows.forEach(r => { mById[text_(r.v["Member ID"])] = r; });
  const dg = {}, dm = {};
  D.groups.forEach(g => {
    dg[g["Group ID"]] = true;
    const r = gById[g["Group ID"]];
    if (!r) { plan.groups.added++; return; }
    const d = replaceDiff_(r.v, g, REPLACE_COMPARED_GROUP_FIELDS);
    if (d.length) { plan.groups.changed++; plan.changedGroups.push(g["Group ID"] + " (" + d.join(", ") + ")"); } else plan.groups.same++;
    if (Number(r.v["Version"]) > 1) plan.editedGroups.push(g["Group ID"] + " (Version " + r.v["Version"] + ")");
  });
  D.members.forEach(m => {
    dm[m["Member ID"]] = true;
    const r = mById[m["Member ID"]];
    if (!r) { plan.members.added++; return; }
    const d = replaceDiff_(r.v, m, REPLACE_COMPARED_MEMBER_FIELDS);
    if (d.length) { plan.members.changed++; plan.changedMembers.push(m["Member ID"] + " (" + d.join(", ") + ")"); } else plan.members.same++;
  });
  gRows.forEach(r => { const id = text_(r.v["Group ID"]); if (!dg[id]) plan.groups.removed.push(id); });
  mRows.forEach(r => { const id = text_(r.v["Member ID"]); if (!dm[id]) plan.members.removed.push(id); });
  if (plan.groups.removed.length) report.warnings.push("ResearchGroups holds " + plan.groups.removed.length + " group(s) that are not in the replacement data and will be removed: " + plan.groups.removed.slice(0, 10).join(", "));
  if (plan.members.removed.length) report.warnings.push("Members holds " + plan.members.removed.length + " member(s) that are not in the replacement data and will be removed: " + plan.members.removed.slice(0, 10).join(", "));
  if (plan.editedGroups.length) report.warnings.push("These groups were changed through approved suggestions (Version above 1); those changes will be overwritten: " + plan.editedGroups.slice(0, 10).join(", "));
  if (plan.changedGroups.length) report.notices.push("Groups whose current values differ from the replacement data (" + plan.changedGroups.length + "; fields shown): " + plan.changedGroups.slice(0, 12).join("; "));
  if (plan.changedMembers.length) report.notices.push("Members whose current values differ from the replacement data (" + plan.changedMembers.length + "; fields shown): " + plan.changedMembers.slice(0, 12).join("; "));
  return plan;
}

// Read-only look at Suggestions and ActivityLog: what the replacement could affect. Nothing here is written.
function replaceInspectOtherTabs_(ss, D, report) {
  const gIds = {}, mById = {};
  D.groups.forEach(g => { gIds[g["Group ID"]] = true; });
  D.members.forEach(m => { mById[m["Member ID"]] = m; });
  const sEntry = schemaFor_(CONFIG.SUGGESTIONS_SHEET_NAME), sRows = replaceReadRows_(ss.getSheetByName(CONFIG.SUGGESTIONS_SHEET_NAME), headersOf_(sEntry));
  const lEntry = schemaFor_(CONFIG.LOG_SHEET_NAME), lRows = replaceReadRows_(ss.getSheetByName(CONFIG.LOG_SHEET_NAME), headersOf_(lEntry));
  const applied = lRows.filter(r => text_(r.v["Action"]) === "SUGGESTION_APPLIED").length;
  report.suggestions = { total: sRows.length, pending: sRows.filter(r => text_(r.v["Status"]) === "PENDING").length, applied: applied };
  if (applied) report.warnings.push(applied + " approved suggestion(s) have been applied to the records. The replacement overwrites those changes.");
  const orphan = sRows.filter(r => !gIds[text_(r.v["Group ID"])]).length;
  if (orphan) report.warnings.push(orphan + " suggestion(s) point to a Group ID that is not in the replacement data.");
  const badTarget = sRows.filter(r => { const t = text_(r.v["Target Member ID"]); return t && (!mById[t] || mById[t]["Group ID"] !== text_(r.v["Group ID"])); }).length;
  if (badTarget) report.warnings.push(badTarget + " suggestion(s) name a member that is not in that group in the replacement data.");
  const staleBase = sRows.filter(r => text_(r.v["Status"]) === "PENDING" && Number(r.v["Base Version"]) !== 1).length;
  if (staleBase) report.warnings.push(staleBase + " pending suggestion(s) were made against a group Version other than 1; every group is set to Version 1, so they will be refused as stale when approved.");
}

// Read-only: the original text kept for each group must still equal the form row it came from. A difference is a warning only.
function replaceCheckSourceText_(ss, D, report) {
  const vals = replaceReadAll_(ss.getSheetByName(CONFIG.SOURCE_SHEET_NAME));
  const keys = Object.keys(REPLACE_SOURCE_COLUMNS), bad = [];
  D.groups.forEach(g => {
    const line = vals[g["Source Row"] - 1];
    if (!line) { bad.push(g["Group ID"] + " (form row " + g["Source Row"] + " missing)"); return; }
    const k = keys.filter(k => replaceNorm_(line[REPLACE_SOURCE_COLUMNS[k] - 1]) !== replaceNorm_(g["_source_check"][k]));
    if (k.length) bad.push(g["Group ID"] + " (" + k.join(", ") + ")");
  });
  report.sourceMismatch = bad;
  if (bad.length) report.warnings.push("'Form Responses 1' no longer equals the text the replacement data was built from for: " + bad.join("; ") + ". The data is still written as prepared; check these groups.");
}

/* ----------------------------------- writing ----------------------------------- */

// Writes `rows` from row 2 down (formatting the target columns as the schema says BEFORE writing, so Text cells keep their exact value),
// then empties any leftover rows below. Row 1 (headers) is never touched. clearContent keeps formats and validation.
function replaceWriteTab_(sheet, entry, rows, oldRows) {
  const cols = entry.columns.length, need = rows.length + 1;
  if (sheet.getMaxRows && sheet.getMaxRows() < need && sheet.insertRowsAfter) sheet.insertRowsAfter(sheet.getMaxRows(), need - sheet.getMaxRows());
  entry.columns.forEach((c, i) => { sheet.getRange(2, i + 1, rows.length, 1).setNumberFormat(c[1]); });
  sheet.getRange(2, 1, rows.length, cols).setValues(rows);
  const oldLast = sheet.getLastRow();
  if (oldLast > need) sheet.getRange(need + 1, 1, oldLast - need, cols).clearContent();
}

/* ----------------------------------- verify ----------------------------------- */

function replaceVerify_(ss, D, dryRun, fp, report) {
  const v = { ok: true, problems: [], groupsInSheet: 0, membersInSheet: 0, groupsMatching: 0, membersMatching: 0,
    originalResponsesUnchanged: null, otherTabsUnchanged: null, headersUnchanged: null, integrity: null };
  const after = replaceFingerprints_(ss);
  v.originalResponsesUnchanged = after.source === fp.source;
  v.otherTabsUnchanged = after.suggestions === fp.suggestions && after.config === fp.config;
  v.headersUnchanged = after.gHeader === fp.gHeader && after.mHeader === fp.mHeader;
  if (!v.originalResponsesUnchanged) v.problems.push("The original 'Form Responses 1' tab changed during the run (it should never).");
  if (!v.otherTabsUnchanged) v.problems.push("Suggestions or Config changed during the run (they should never).");
  if (!v.headersUnchanged) v.problems.push("A header row changed during the run (it should never).");
  if (!dryRun) {
    const gHeaders = headersOf_(schemaFor_(CONFIG.GROUPS_SHEET_NAME)), mHeaders = headersOf_(schemaFor_(CONFIG.MEMBERS_SHEET_NAME));
    const gRows = replaceReadRows_(ss.getSheetByName(CONFIG.GROUPS_SHEET_NAME), gHeaders), mRows = replaceReadRows_(ss.getSheetByName(CONFIG.MEMBERS_SHEET_NAME), mHeaders);
    v.groupsInSheet = gRows.length; v.membersInSheet = mRows.length;
    if (gRows.length !== D.groups.length) v.problems.push("ResearchGroups has " + gRows.length + " rows, expected " + D.groups.length + ".");
    if (mRows.length !== D.members.length) v.problems.push("Members has " + mRows.length + " rows, expected " + D.members.length + ".");
    D.groups.forEach((g, i) => {
      const r = gRows[i];
      if (!r) return;
      const d = replaceDiff_(r.v, g, REPLACE_COMPARED_GROUP_FIELDS.concat(["Group ID"]));
      const meta = Number(r.v["Version"]) === 1 && !isEmpty_(r.v["Created At"]) && !isEmpty_(r.v["Updated At"]);
      if (!d.length && meta) v.groupsMatching++; else v.problems.push(g["Group ID"] + " (row " + (i + 2) + ") differs: " + d.concat(meta ? [] : ["Version/Created At/Updated At"]).join(", "));
    });
    D.members.forEach((m, i) => {
      const r = mRows[i];
      if (!r) return;
      const d = replaceDiff_(r.v, m, REPLACE_COMPARED_MEMBER_FIELDS.concat(["Member ID"]));
      if (!d.length) v.membersMatching++; else v.problems.push(m["Member ID"] + " (row " + (i + 2) + ") differs: " + d.join(", "));
    });
  }
  v.integrity = checkDatabaseIntegrity();
  if (!v.integrity.ok) v.problems.push("Integrity check: " + v.integrity.errors.slice(0, 3).join(" | "));
  v.ok = v.problems.length === 0;
  return v;
}

/* ----------------------------------- helpers ----------------------------------- */

function replaceReadAll_(sheet) {
  const r = sheet.getLastRow(), c = sheet.getLastColumn();
  return r && c ? sheet.getRange(1, 1, r, c).getValues() : [];
}

function replaceReadRows_(sheet, headers) {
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

// Exact comparison (no trimming); numbers and booleans are normalised.
function replaceNorm_(x) {
  if (x === true) return "TRUE";
  if (x === false) return "FALSE";
  return String(x == null ? "" : x).replace(/\r\n/g, "\n");
}
function replaceDiff_(sheetValues, wanted, fields) {
  return fields.filter(f => replaceNorm_(sheetValues[f]) !== replaceNorm_(wanted[f]));
}

function replaceDigest_(value) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(value), Utilities.Charset.UTF_8);
  return bytes.map(b => ("0" + (b < 0 ? b + 256 : b).toString(16)).slice(-2)).join("");
}

// Fingerprints of everything that must not change (plus the two header rows).
function replaceFingerprints_(ss) {
  const g = ss.getSheetByName(CONFIG.GROUPS_SHEET_NAME), m = ss.getSheetByName(CONFIG.MEMBERS_SHEET_NAME);
  return {
    source: replaceDigest_(replaceReadAll_(ss.getSheetByName(CONFIG.SOURCE_SHEET_NAME))),
    suggestions: replaceDigest_(replaceReadAll_(ss.getSheetByName(CONFIG.SUGGESTIONS_SHEET_NAME))),
    config: replaceDigest_(replaceReadAll_(ss.getSheetByName(CONFIG.CONFIG_SHEET_NAME))),
    gHeader: replaceDigest_(g.getRange(1, 1, 1, headersOf_(schemaFor_(CONFIG.GROUPS_SHEET_NAME)).length).getValues()),
    mHeader: replaceDigest_(m.getRange(1, 1, 1, headersOf_(schemaFor_(CONFIG.MEMBERS_SHEET_NAME)).length).getValues())
  };
}

/* ----------------------------------- report ----------------------------------- */

function formatReplaceReport_(r) {
  const L = [];
  L.push("REPLACE DATA " + r.mode + " - data " + r.dataVersion + " - " + r.startedAt);
  if (r.aborted) { L.push("", "RESULT: STOPPED. " + r.aborted); return L.join("\n"); }
  const check = r.mode.indexOf("CHECK") === 0, p = r.plan, v = r.verification;
  L.push(check ? "(Check only: nothing was written.)" : "");
  const clean = v && v.ok && !r.errors.length;
  L.push("RESULT: " + (clean ? "OK" : "COMPLETED WITH PROBLEMS - see below"));
  L.push("", "Replacement data: " + r.expected.groups + " groups, " + r.expected.members + " members.");
  L.push("Now in the sheet: " + r.before.groups + " groups, " + r.before.members + " members.");
  L.push((check ? "A replace would leave " : "Left in the sheet: ") + r.expected.groups + " groups and " + r.expected.members + " members.");
  L.push("Groups: " + p.groups.same + " identical to the data, " + p.groups.changed + " would be overwritten with different values, " + p.groups.added + " new, " + p.groups.removed.length + " removed.");
  L.push("Members: " + p.members.same + " identical to the data, " + p.members.changed + " would be overwritten with different values, " + p.members.added + " new, " + p.members.removed.length + " removed.");
  if (r.suggestions) L.push("Suggestions tab (never modified): " + r.suggestions.total + " rows, " + r.suggestions.pending + " pending; " + r.suggestions.applied + " applied suggestion(s) in ActivityLog.");
  if (r.errors.length) L.push("", "Errors:", bullets_(r.errors));
  if (r.warnings.length) L.push("", "Warnings:", bullets_(r.warnings));
  if (r.notices.length) L.push("", "Details:", bullets_(r.notices));
  if (v) {
    L.push("", "Verification:");
    if (!check) {
      L.push("  • ResearchGroups rows " + v.groupsInSheet + "/" + r.expected.groups + ", identical to the data " + v.groupsMatching);
      L.push("  • Members rows " + v.membersInSheet + "/" + r.expected.members + ", identical to the data " + v.membersMatching);
    }
    L.push("  • 'Form Responses 1' unchanged: " + (v.originalResponsesUnchanged ? "yes" : "NO"));
    L.push("  • Suggestions and Config unchanged: " + (v.otherTabsUnchanged ? "yes" : "NO"));
    L.push("  • Header rows unchanged: " + (v.headersUnchanged ? "yes" : "NO"));
    L.push("  • Integrity check: " + (v.integrity.ok ? "OK" : "PROBLEMS"));
    if (v.problems.length) L.push("Verification problems:", bullets_(v.problems));
  }
  return L.join("\n");
}
