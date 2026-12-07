/**
 * Research Details Tracker — Google Apps Script backend (Step 2: DATABASE SETUP)
 *
 * Deployed as a web app from a NEW Google Sheet's Extensions → Apps Script. This is a separate project from
 * the Presentation Tracker and must never share its spreadsheet or URL.
 *
 * What works now:
 *   GET  <web-app-url>?action=ping   → health check { ok, service, schemaVersion }   (reads no sheet)
 *   GET  <web-app-url>?action=list   → Step 5: approved groups + active members (apps-script/List.gs, read only)
 *   GET  <web-app-url>?action=suggestions → Step 6C: suggestion tracking: ID, group, type, date, status (apps-script/Track.gs, read only)
 *   POST action "unlock" / "approverLogout" → Step 7A: approver login (apps-script/Approver.gs): password check on the server only
 *   POST action "approverList" / "approverDetail" → Step 7B: protected approver dashboard data (apps-script/Review.gs): a valid approver token is
 *                                      checked on the server for EVERY call; nothing is returned without it. Read only.
 *   POST action "decide"             → Step 8B: records Approve / Reject of a PENDING suggestion (apps-script/Decide.gs); approver token checked
 *                                      on the server. Writes only the suggestion's Status / Decided At and one ActivityLog row; official records untouched.
 *   POST action "setReadiness"       → Stage 2: marks a group READY or UNREADY; approver token checked on the server (apps-script/Readiness.gs). Readiness is never calculated.
 *   everything else                  → { ok:false, error:{ code:"UNKNOWN_ACTION" } }
 *   Sheet menu "Research Tracker"    → Set up / verify database, Run integrity check
 *
 * Step 2 adds ONLY the database structure: five tabs with exact headers, a safe re-runnable initialiser and
 * an integrity checker. It does NOT migrate data, parse registration numbers, or implement suggestions,
 * approvals, the approver password check or any web action.
 *
 * HARD RULES
 *   - The original "Form Responses 1" tab is never written, renamed, cleared, formatted or deleted. The
 *     only thing done to it is a read-only row count in the integrity report.
 *   - Initialisation never overwrites data. It checks every existing tab's headers BEFORE changing anything and
 *     stops with a clear error (changing nothing at all) if any tab has unexpected headers.
 *   - The approver password is NOT in any file. It is set only as the Script property APPROVER_PASSWORD in the private Apps
 *     Script project (Step 7A, apps-script/Approver.gs) and is NEVER stored in a sheet (including Config).
 *
 * Planned, by step:
 *   Step 3  dryRunMigration(): parse the 35 responses into a review table + anomaly flags. Writes nothing.
 *   Step 4  DONE in Migration.gs + MigrationData.gs: idempotent import of the approved (READY) groups only.
 *   Step 5  DONE in List.gs: action "list" (public read).        Step 6B DONE in Suggest.gs: action "suggest" (lock, requestId replay, limits).
 *   Step 7A DONE in Approver.gs: action "unlock" (server-side password check, short-lived token, lock-out after repeated wrong passwords).
 *   Step 7B DONE in Review.gs: actions "approverList" and "approverDetail" (token required on every call, read only).
 *   Step 8B DONE in Decide.gs: action "decide" (token required, PENDING only, never twice). Records the decision only.
 *   Step 8E1 DONE in Apply.gs: action "apply" (token required, APPROVED + TOPIC only, never twice, stale refused). Changes the group's Topic.
 *   Step 8C applying an approved suggestion to ResearchGroups / Members (stale-version check, Version bump, log).
 */

/* ============================== CONFIGURATION ============================== */

const CONFIG = {
  // Leave "" when this script is created from the spreadsheet (Extensions → Apps Script).
  SPREADSHEET_ID: "",
  SOURCE_SHEET_NAME: "Form Responses 1",   // original form responses: read by Step 3, NEVER written
  GROUPS_SHEET_NAME: "ResearchGroups",
  MEMBERS_SHEET_NAME: "Members",
  SUGGESTIONS_SHEET_NAME: "Suggestions",
  LOG_SHEET_NAME: "ActivityLog",
  CONFIG_SHEET_NAME: "Config",
  LOCK_WAIT_MS: 20000,
  MAX_BODY_CHARS: 20000,
  MAX_REPORTED_PROBLEMS: 40                // per tab, so a badly damaged sheet gives a readable report
};

const SERVICE_NAME = "research-details-tracker";
const SCHEMA_VERSION = 1;                  // bump (and write an upgrade step) whenever the schema below changes

/* ================================== SCHEMA ================================= */

// Number formats. Text ("@") keeps IDs, phone numbers and registration numbers exactly as typed (no lost
// leading zeros, no date or scientific-notation conversion).
const FMT_TEXT = "@";
const FMT_INT = "0";
const FMT_TIME = "yyyy-mm-dd hh:mm:ss";

// Each column: [header, number format, required?]. "Required" means the integrity check reports a row that
// leaves it empty. Optional columns (e.g. Leader Email) may legitimately be blank in the source data.
const SCHEMA = [
  { name: CONFIG.GROUPS_SHEET_NAME, columns: [
    ["Group ID", FMT_TEXT, true], ["Source Row", FMT_INT, false],
    ["Leader Name", FMT_TEXT, false], ["Leader Email", FMT_TEXT, false], ["Leader Phone", FMT_TEXT, false],
    ["Leader Reg No", FMT_TEXT, false], ["Topic", FMT_TEXT, false],
    ["Supervisor Name", FMT_TEXT, false], ["Supervisor Email", FMT_TEXT, false], ["Supervisor Phone", FMT_TEXT, false],
    ["Supervisor Status", FMT_TEXT, false], ["Group Comments", FMT_TEXT, false],
    ["Original Leader Text", FMT_TEXT, false], ["Original Supervisor Text", FMT_TEXT, false],
    ["Version", FMT_INT, true], ["Created At", FMT_TIME, true], ["Updated At", FMT_TIME, true]
  ] },
  { name: CONFIG.MEMBERS_SHEET_NAME, columns: [
    ["Member ID", FMT_TEXT, true], ["Group ID", FMT_TEXT, true], ["Name", FMT_TEXT, true], ["Reg No", FMT_TEXT, false],
    ["Is Leader", FMT_TEXT, true], ["Position", FMT_INT, true], ["Active", FMT_TEXT, true]
  ] },
  { name: CONFIG.SUGGESTIONS_SHEET_NAME, columns: [
    ["Suggestion ID", FMT_TEXT, true], ["Request ID", FMT_TEXT, true], ["Group ID", FMT_TEXT, true], ["Type", FMT_TEXT, true],
    ["Target Member ID", FMT_TEXT, false], ["Field", FMT_TEXT, false], ["Old Value", FMT_TEXT, false], ["New Value", FMT_TEXT, false],
    ["Base Version", FMT_INT, true], ["Status", FMT_TEXT, true], ["Submitted At", FMT_TIME, true],
    ["Decided At", FMT_TIME, false], ["Decision Note", FMT_TEXT, false]
  ] },
  { name: CONFIG.LOG_SHEET_NAME, columns: [
    ["Timestamp", FMT_TIME, true], ["Action", FMT_TEXT, true], ["Suggestion ID", FMT_TEXT, false], ["Group ID", FMT_TEXT, false],
    ["Before", FMT_TEXT, false], ["After", FMT_TEXT, false], ["Result", FMT_TEXT, false]
  ] },
  { name: CONFIG.CONFIG_SHEET_NAME, columns: [
    ["Key", FMT_TEXT, true], ["Value", FMT_TEXT, true]
  ] }
];

// Fixed vocabularies and ID shapes (used by the integrity check now and by later steps).
const GROUP_ID_PATTERN = /^RG-\d{4,}$/;     // RG-0001
const MEMBER_ID_PATTERN = /^M-\d{5,}$/;     // M-00001
const SUGGESTION_TYPES = ["MEMBER_ADD", "MEMBER_REMOVE", "MEMBER_CORRECT", "MEMBER_NAME", "MEMBER_REG", "TOPIC", "SUPERVISOR", "COMMENT", "LEADER_CONTACT"];   // LEADER_CONTACT added in Stage 4; MEMBER_CORRECT added in Step 6B (the form has one "correct member details" type)
const SUGGESTION_STATUSES = ["PENDING", "APPROVED", "REJECTED"];

// Config tab keys. NEVER add a password, token or secret here.
const CONFIG_KEY_SCHEMA = "schema_version";
const CONFIG_KEY_PROJECT = "project";
const CONFIG_KEY_INITIALISED = "initialised_at";

function schemaFor_(name) {
  return SCHEMA.filter(s => s.name === name)[0];
}
function headersOf_(entry) {
  return entry.columns.map(c => c[0]);
}

/* ================================ ERRORS / OUTPUT ========================== */

function ApiError(code, message, fields) {
  this.code = code;
  this.message = message;
  this.fields = fields || null;
}

function errorPayload_(err) {
  if (err instanceof ApiError) {
    const e = { code: err.code, message: err.message };
    if (err.fields) e.fields = err.fields;
    return { ok: false, error: e };
  }
  console.error(err && err.stack ? err.stack : err);   // details stay in the Apps Script log
  return { ok: false, error: { code: "SERVER_ERROR", message: "Something went wrong on the server. Please try again." } };
}

// Apps Script cannot set HTTP status codes: every reply is HTTP 200, so clients MUST check "ok".
function output_(payload) {
  const json = JSON.stringify(payload).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function isoUtc_(date) {
  return Utilities.formatDate(date, "UTC", "yyyy-MM-dd'T'HH:mm:ss'Z'");
}

/* ============================== WEB ENDPOINTS ============================== */

function doGet(e) {
  let payload;
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || "ping").toLowerCase();
    if (action === "ping") {
      payload = { ok: true, service: SERVICE_NAME, schemaVersion: SCHEMA_VERSION };
    } else if (action === "list") {
      payload = listGroups_();                 // Step 5: public read-only list (apps-script/List.gs)
    } else if (action === "suggestions") {
      payload = listSuggestions_();            // Step 6C: public read-only suggestion tracking (apps-script/Track.gs)
    } else {
      throw new ApiError("UNKNOWN_ACTION", "Unknown action.");
    }
  } catch (err) {
    payload = errorPayload_(err);
  }
  return output_(payload);
}

function doPost(e) {
  let payload;
  try {
    const body = parseBody_(e);
    const action = String(body.action || "").toLowerCase();
    if (action === "suggest") {
      return output_(submitSuggestion_(body));    // Step 6B: save a PENDING suggestion (apps-script/Suggest.gs)
    }
    if (action === "unlock") {
      return output_(approverUnlock_(body));       // Step 7A: approver login (apps-script/Approver.gs)
    }
    if (action === "approverlogout") {
      return output_(approverLogout_(body));       // Step 7A: forget the token
    }
    if (action === "approverlist") {
      return output_(approverList_(body));         // Step 7B: pending suggestions for a logged-in approver (apps-script/Review.gs)
    }
    if (action === "approverdetail") {
      return output_(approverDetail_(body));       // Step 7B: one suggestion's details for a logged-in approver
    }
    if (action === "decide") {
      return output_(approverDecide_(body));       // Step 8B: record Approve / Reject for a logged-in approver (apps-script/Decide.gs)
    }
    if (action === "apply") {
      return output_(approverApply_(body));        // Step 8E1: apply an APPROVED research topic change for a logged-in approver (apps-script/Apply.gs)
    }
    if (action === "setreadiness") {
      return output_(approverSetReadiness_(body)); // Stage 2: mark a group READY / UNREADY, approver token required (apps-script/Readiness.gs)
    }
    throw new ApiError("UNKNOWN_ACTION", "Unknown action.");
  } catch (err) {
    payload = errorPayload_(err);
  }
  return output_(payload);
}

// Accepts a JSON string (Content-Type text/plain) or ordinary form fields.
function parseBody_(e) {
  if (!e) throw new ApiError("BAD_REQUEST", "Empty request.");
  const raw = e.postData && e.postData.contents;
  if (raw) {
    if (raw.length > CONFIG.MAX_BODY_CHARS) throw new ApiError("BAD_REQUEST", "Request is too large.");
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch (ignore) { /* fall through to form parameters */ }
  }
  if (e.parameter && Object.keys(e.parameter).length) return e.parameter;
  throw new ApiError("BAD_REQUEST", "Request body must be JSON or form fields.");
}

/* ============================ SPREADSHEET ACCESS =========================== */

function getSpreadsheet_() {
  const ss = CONFIG.SPREADSHEET_ID
    ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("No spreadsheet found. Create this script from the spreadsheet or set CONFIG.SPREADSHEET_ID.");
  return ss;
}

// Looks at the header row (row 1) of an existing tab WITHOUT changing it.
// Returns { state: "blank" | "match" | "mismatch", problems: [text, ...] }.
//   blank    = the tab has no content at all (safe to give it headers)
//   match    = row 1 is exactly the expected headers, nothing extra
//   mismatch = anything else (renamed/reordered/missing/extra column, or content with no header)
function inspectHeaders_(sheet, expected) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow === 0 || lastCol === 0) return { state: "blank", problems: [] };

  const width = Math.max(lastCol, expected.length);
  const found = sheet.getRange(1, 1, 1, width).getValues()[0].map(v => String(v == null ? "" : v).trim());
  const problems = [];
  for (let i = 0; i < width; i++) {
    const want = i < expected.length ? expected[i] : "";
    if (found[i] !== want) {
      problems.push("column " + columnLetter_(i + 1) + ": expected " + (want ? "'" + want + "'" : "nothing") +
        " but found " + (found[i] ? "'" + found[i] + "'" : "an empty cell"));
    }
  }
  if (!problems.length) return { state: "match", problems: [] };
  if (lastRow === 1 && found.every(v => v === "")) return { state: "blank", problems: [] };
  return { state: "mismatch", problems: problems };
}

function columnLetter_(n) {
  let s = "";
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/* ============================ DATABASE INITIALISATION ====================== */

/**
 * Safe, re-runnable database setup. Run it from the sheet menu or the Apps Script editor.
 *
 *   1. CHECK everything first (no changes): every existing database tab must be empty or have exactly the
 *      expected headers, and an existing Config must carry the schema version this script expects.
 *   2. If any problem is found, report it and change NOTHING.
 *   3. Otherwise create the missing tabs, write headers into empty ones, apply formats to the tabs created or
 *      initialised in this run, and add any missing Config rows. Existing rows and tabs with data are never
 *      overwritten, reformatted or reordered.
 *
 * Returns a report: { ok, created[], verified[], errors[], warnings[], integrity }.
 */
function initializeDatabase() {
  const report = { ok: false, created: [], verified: [], errors: [], warnings: [], integrity: null };
  const ss = getSpreadsheet_();

  // Safety net: the source tab must never be a database tab.
  SCHEMA.forEach(s => { if (s.name === CONFIG.SOURCE_SHEET_NAME) throw new Error("Configuration error: a database tab has the source tab's name."); });

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(CONFIG.LOCK_WAIT_MS);
  } catch (err) {
    report.errors.push("Another setup or update is running. Wait a moment and try again.");
    return report;
  }

  try {
    // ---- Phase 1: inspect only ----
    const plan = [];
    SCHEMA.forEach(entry => {
      const sheet = ss.getSheetByName(entry.name);
      if (!sheet) { plan.push({ entry: entry, sheet: null, state: "missing" }); return; }
      const result = inspectHeaders_(sheet, headersOf_(entry));
      if (result.state === "mismatch") {
        report.errors.push("Tab '" + entry.name + "' has unexpected headers (" + result.problems.join("; ") +
          "). Fix or rename that tab, then run setup again. Nothing was changed.");
      }
      plan.push({ entry: entry, sheet: sheet, state: result.state });
    });

    const configPlan = plan.filter(p => p.entry.name === CONFIG.CONFIG_SHEET_NAME)[0];
    if (configPlan.state === "match") {
      const rows = readConfigRows_(configPlan.sheet);
      const stored = rows.filter(r => r.key === CONFIG_KEY_SCHEMA);
      if (stored.length > 1) report.errors.push("Config has more than one '" + CONFIG_KEY_SCHEMA + "' row. Remove the duplicates. Nothing was changed.");
      else if (stored.length === 1 && stored[0].value !== String(SCHEMA_VERSION)) {
        report.errors.push("Config says the database schema is version " + stored[0].value + " but this script expects version " +
          SCHEMA_VERSION + ". An upgrade is needed before setup can run. Nothing was changed.");
      }
    }
    if (report.errors.length) return report;

    // ---- Phase 2: apply (only reached when Phase 1 found no problem) ----
    plan.forEach(p => {
      const name = p.entry.name;
      if (p.state === "match") { report.verified.push(name); return; }
      const sheet = p.sheet || ss.insertSheet(name);
      writeHeadersAndFormats_(sheet, p.entry);
      report.created.push(name + (p.sheet ? " (existing empty tab: headers added)" : ""));
    });

    seedConfig_(ss.getSheetByName(CONFIG.CONFIG_SHEET_NAME));
    SpreadsheetApp.flush();

    // ---- Phase 3: confirm ----
    report.integrity = checkDatabaseIntegrity();
    report.ok = report.integrity.ok;
    if (!report.integrity.ok) report.warnings.push("Setup finished but the integrity check found problems (see below).");
    return report;
  } finally {
    lock.releaseLock();
  }
}

// Headers + styling + number formats for a tab that is new or empty. Never called on a tab that has data.
function writeHeadersAndFormats_(sheet, entry) {
  const headers = headersOf_(entry);
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold").setBackground("#e9f3ed");
  sheet.setFrozenRows(1);
  const dataRows = Math.max(sheet.getMaxRows() - 1, 1);
  entry.columns.forEach((c, i) => { sheet.getRange(2, i + 1, dataRows, 1).setNumberFormat(c[1]); });
}

function readConfigRows_(sheet) {
  const last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, 2).getValues()
    .map(r => ({ key: String(r[0] == null ? "" : r[0]).trim(), value: String(r[1] == null ? "" : r[1]).trim() }))
    .filter(r => r.key !== "");
}

// Adds only the Config rows that are missing. Existing rows are never changed. Non-secret values only.
function seedConfig_(sheet) {
  const have = {};
  readConfigRows_(sheet).forEach(r => { have[r.key] = true; });
  const wanted = [
    [CONFIG_KEY_SCHEMA, String(SCHEMA_VERSION)],
    [CONFIG_KEY_PROJECT, "Research Details Tracker"],
    [CONFIG_KEY_INITIALISED, isoUtc_(new Date())]
  ].filter(r => !have[r[0]]);
  if (!wanted.length) return;
  sheet.getRange(sheet.getLastRow() + 1, 1, wanted.length, 2).setValues(wanted);
}

/* ============================== INTEGRITY CHECKS =========================== */

/**
 * Read-only check of the whole database. Changes nothing.
 * Checks: required tabs exist; headers match exactly; no duplicate Group IDs, Member IDs, Suggestion IDs or
 * Request IDs; required fields are filled; ID shapes and fixed vocabularies are valid; every Members and
 * Suggestions row points to an existing Group ID; Config carries the expected schema version.
 * Returns { ok, errors[], warnings[], info[], counts{} }.
 */
function checkDatabaseIntegrity() {
  const ss = getSpreadsheet_();
  const result = { ok: false, errors: [], warnings: [], info: [], counts: {} };
  const data = {};      // tab name → { headers, rows: [{ n: sheet row number, v: {header: value} }] }

  SCHEMA.forEach(entry => {
    const sheet = ss.getSheetByName(entry.name);
    if (!sheet) { result.errors.push("Missing tab: '" + entry.name + "'. Run 'Set up / verify database'."); return; }
    const headers = headersOf_(entry);
    const inspected = inspectHeaders_(sheet, headers);
    if (inspected.state !== "match") {
      result.errors.push("Tab '" + entry.name + "' headers are " + (inspected.state === "blank" ? "missing" : "unexpected") +
        (inspected.problems.length ? " (" + inspected.problems.join("; ") + ")" : "") + ".");
      return;
    }
    const last = sheet.getLastRow();
    const values = last >= 2 ? sheet.getRange(2, 1, last - 1, headers.length).getValues() : [];
    const rows = [];
    values.forEach((r, i) => {
      if (r.every(cell => cell === "" || cell == null)) return;      // blank row: ignore
      const v = {};
      headers.forEach((h, c) => { v[h] = r[c] == null ? "" : r[c]; });
      rows.push({ n: i + 2, v: v });
    });
    data[entry.name] = { headers: headers, rows: rows };
    result.counts[entry.name] = rows.length;
  });

  // Required fields (per tab, capped so a damaged sheet still gives a readable report).
  SCHEMA.forEach(entry => {
    const d = data[entry.name];
    if (!d) return;
    const problems = [];
    d.rows.forEach(row => {
      entry.columns.forEach(c => {
        if (c[2] && isEmpty_(row.v[c[0]])) problems.push(entry.name + " row " + row.n + ": required field '" + c[0] + "' is empty.");
      });
    });
    pushCapped_(result.errors, problems, entry.name);
  });

  // Duplicates and shapes.
  const groups = data[CONFIG.GROUPS_SHEET_NAME], members = data[CONFIG.MEMBERS_SHEET_NAME];
  const suggestions = data[CONFIG.SUGGESTIONS_SHEET_NAME], config = data[CONFIG.CONFIG_SHEET_NAME];
  const groupIds = {};

  if (groups) {
    const p = [];
    findDuplicates_(groups.rows, "Group ID", CONFIG.GROUPS_SHEET_NAME, p);
    groups.rows.forEach(r => {
      const id = text_(r.v["Group ID"]);
      if (id) groupIds[id] = true;
      if (id && !GROUP_ID_PATTERN.test(id)) p.push("ResearchGroups row " + r.n + ": Group ID '" + id + "' should look like RG-0001.");
      const ver = r.v["Version"];
      if (!isEmpty_(ver) && !isWholeNumber_(ver, 1)) p.push("ResearchGroups row " + r.n + ": Version must be a whole number of 1 or more.");
    });
    pushCapped_(result.errors, p, CONFIG.GROUPS_SHEET_NAME);
  }
  if (members) {
    const p = [];
    findDuplicates_(members.rows, "Member ID", CONFIG.MEMBERS_SHEET_NAME, p);
    members.rows.forEach(r => {
      const id = text_(r.v["Member ID"]);
      if (id && !MEMBER_ID_PATTERN.test(id)) p.push("Members row " + r.n + ": Member ID '" + id + "' should look like M-00001.");
      ["Is Leader", "Active"].forEach(f => {
        if (!isEmpty_(r.v[f]) && !isBooleanText_(r.v[f])) p.push("Members row " + r.n + ": '" + f + "' must be TRUE or FALSE.");
      });
      if (!isEmpty_(r.v["Position"]) && !isWholeNumber_(r.v["Position"], 1)) p.push("Members row " + r.n + ": Position must be a whole number of 1 or more.");
      const gid = text_(r.v["Group ID"]);
      if (groups && gid && !groupIds[gid]) p.push("Members row " + r.n + ": Group ID '" + gid + "' does not exist in ResearchGroups.");
    });
    pushCapped_(result.errors, p, CONFIG.MEMBERS_SHEET_NAME);
  }
  if (suggestions) {
    const p = [];
    findDuplicates_(suggestions.rows, "Suggestion ID", CONFIG.SUGGESTIONS_SHEET_NAME, p);
    findDuplicates_(suggestions.rows, "Request ID", CONFIG.SUGGESTIONS_SHEET_NAME, p);
    suggestions.rows.forEach(r => {
      const type = text_(r.v["Type"]), status = text_(r.v["Status"]), gid = text_(r.v["Group ID"]);
      if (type && SUGGESTION_TYPES.indexOf(type) === -1) p.push("Suggestions row " + r.n + ": unknown Type '" + type + "'.");
      if (status && SUGGESTION_STATUSES.indexOf(status) === -1) p.push("Suggestions row " + r.n + ": Status must be PENDING, APPROVED or REJECTED.");
      if (groups && gid && !groupIds[gid]) p.push("Suggestions row " + r.n + ": Group ID '" + gid + "' does not exist in ResearchGroups.");
    });
    pushCapped_(result.errors, p, CONFIG.SUGGESTIONS_SHEET_NAME);
  }
  if (config) {
    const stored = config.rows.filter(r => text_(r.v["Key"]) === CONFIG_KEY_SCHEMA);
    if (stored.length === 0) result.errors.push("Config has no '" + CONFIG_KEY_SCHEMA + "' row. Run 'Set up / verify database'.");
    else if (stored.length > 1) result.errors.push("Config has more than one '" + CONFIG_KEY_SCHEMA + "' row.");
    else if (text_(stored[0].v["Value"]) !== String(SCHEMA_VERSION)) {
      result.errors.push("Config schema version is " + text_(stored[0].v["Value"]) + " but this script expects " + SCHEMA_VERSION + ".");
    }
    findDuplicates_(config.rows, "Key", CONFIG.CONFIG_SHEET_NAME, result.errors);
  }

  // The original responses tab: reported, read-only (a row count and nothing else).
  const source = ss.getSheetByName(CONFIG.SOURCE_SHEET_NAME);
  if (source) result.info.push("Original '" + CONFIG.SOURCE_SHEET_NAME + "' tab found with " + Math.max(source.getLastRow() - 1, 0) + " response row(s). It is never modified.");
  else result.warnings.push("The original '" + CONFIG.SOURCE_SHEET_NAME + "' tab was not found. It is needed for the Step 3 migration dry run.");

  result.ok = result.errors.length === 0;
  return result;
}

function isEmpty_(v) { return v === "" || v == null || (typeof v === "string" && v.trim() === ""); }
function text_(v) { return String(v == null ? "" : v).trim(); }
function isWholeNumber_(v, min) {
  const n = typeof v === "number" ? v : (/^\d+$/.test(text_(v)) ? Number(text_(v)) : NaN);
  return Number.isInteger(n) && n >= min;
}
function isBooleanText_(v) {
  return v === true || v === false || /^(TRUE|FALSE)$/i.test(text_(v));
}
function findDuplicates_(rows, header, tab, out) {
  const seen = {};
  rows.forEach(r => {
    const id = text_(r.v[header]);
    if (!id) return;
    if (seen[id]) out.push(tab + ": duplicate " + header + " '" + id + "' (rows " + seen[id] + " and " + r.n + ").");
    else seen[id] = r.n;
  });
}
function pushCapped_(target, problems, tab) {
  problems.slice(0, CONFIG.MAX_REPORTED_PROBLEMS).forEach(x => target.push(x));
  if (problems.length > CONFIG.MAX_REPORTED_PROBLEMS) {
    target.push(tab + ": " + (problems.length - CONFIG.MAX_REPORTED_PROBLEMS) + " more problem(s) not listed.");
  }
}

/* ================================ MENU + REPORTS =========================== */

function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu("Research Tracker")
      .addItem("Set up / verify database", "menuSetUpDatabase")
      .addItem("Run integrity check", "menuCheckIntegrity")
      .addSeparator()
      .addItem("Migration: check (writes nothing)", "menuMigrationCheck")
      .addItem("Migration: import approved groups", "menuMigrationImport")
      .addToUi();
  } catch (err) { /* no UI available (e.g. run from a trigger or the editor): nothing to add */ }
}

function menuSetUpDatabase() {
  showReport_("Set up / verify database", formatSetupReport_(initializeDatabase()));
}

function menuCheckIntegrity() {
  showReport_("Integrity check", formatIntegrityReport_(checkDatabaseIntegrity()));
}

function showReport_(title, text) {
  console.log(title + "\n" + text);
  try { SpreadsheetApp.getUi().alert(title, text, SpreadsheetApp.getUi().ButtonSet.OK); }
  catch (err) { /* no UI: the report is in the execution log */ }
}

function bullets_(list) { return list.map(x => "  • " + x).join("\n"); }

function formatIntegrityReport_(r) {
  const lines = [r.ok ? "RESULT: OK — no problems found." : "RESULT: PROBLEMS FOUND (" + r.errors.length + ")."];
  const counts = Object.keys(r.counts).map(k => k + ": " + r.counts[k] + " row(s)");
  if (counts.length) lines.push("", "Rows: " + counts.join("; "));
  if (r.errors.length) lines.push("", "Errors:", bullets_(r.errors));
  if (r.warnings.length) lines.push("", "Warnings:", bullets_(r.warnings));
  if (r.info.length) lines.push("", "Notes:", bullets_(r.info));
  return lines.join("\n");
}

function formatSetupReport_(r) {
  const lines = [r.ok ? "RESULT: DATABASE READY." : (r.integrity ? "RESULT: SETUP RAN, BUT PROBLEMS REMAIN." : "RESULT: SETUP STOPPED. NOTHING WAS CHANGED.")];
  if (r.created.length) lines.push("", "Created or initialised:", bullets_(r.created));
  if (r.verified.length) lines.push("", "Already correct (left untouched):", bullets_(r.verified));
  if (r.errors.length) lines.push("", "Errors:", bullets_(r.errors));
  if (r.warnings.length) lines.push("", "Warnings:", bullets_(r.warnings));
  if (r.integrity) lines.push("", "Integrity check:", formatIntegrityReport_(r.integrity));
  return lines.join("\n");
}

/* ================================ SELF TEST ================================ */

// Run from the Apps Script editor to confirm the script loads. Touches no spreadsheet.
function runSelfTest() {
  const reply = JSON.parse(doGet({ parameter: { action: "ping" } }).getContent());
  if (!reply.ok || reply.service !== SERVICE_NAME) throw new Error("Self-test failed: ping did not answer correctly.");
  console.log("Self-test passed. Schema version " + reply.schemaVersion + ".");
}
