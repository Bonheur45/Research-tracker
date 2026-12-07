/*
 * Step 2 simulation: runs apps-script/Code.gs against an IN-MEMORY imitation of Google Sheets.
 *
 * This is NOT real Google Sheets. It proves the LOGIC of database setup and integrity checking (what gets
 * created, what is refused, that existing data and the original responses tab are never touched). It does not
 * replace running the setup on a real spreadsheet (see docs/SETUP_AND_DEPLOYMENT.md).
 *
 *   node tests/step2-database-simulation.js
 */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

/* ------------------------------ in-memory Apps Script ------------------------------ */
class Range {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = [];
      for (let j = 0; j < this.nc; j++) { const v = (this.sheet.cells[this.r - 1 + i] || [])[this.c - 1 + j]; row.push(v === undefined ? "" : v); }
      out.push(row);
    }
    return out;
  }
  setValues(vals) {
    this.sheet.writes++;
    vals.forEach((row, i) => row.forEach((v, j) => {
      const R = this.r - 1 + i; (this.sheet.cells[R] = this.sheet.cells[R] || [])[this.c - 1 + j] = v;
    }));
    return this;
  }
  setFontWeight() { this.sheet.writes++; return this; }
  setBackground() { this.sheet.writes++; return this; }
  setNumberFormat(f) { this.sheet.writes++; for (let j = 0; j < this.nc; j++) this.sheet.formats[this.c + j] = f; return this; }
}
class Sheet {
  constructor(name) { this.name = name; this.cells = []; this.writes = 0; this.formats = {}; this.frozen = 0; }
  getName() { return this.name; }
  getLastRow() { let l = 0; this.cells.forEach((r, i) => { if (r && r.some(v => v !== "" && v != null)) l = i + 1; }); return l; }
  getLastColumn() { let l = 0; this.cells.forEach(r => (r || []).forEach((v, j) => { if (v !== "" && v != null) l = Math.max(l, j + 1); })); return l; }
  getMaxRows() { return 1000; }
  setFrozenRows(n) { this.writes++; this.frozen = n; }
  getRange(r, c, nr, nc) { return new Range(this, r, c, nr || 1, nc || 1); }
  set(r, c, v) { (this.cells[r - 1] = this.cells[r - 1] || [])[c - 1] = v; }
  snapshot() { return JSON.stringify(this.cells); }
}
class Spreadsheet {
  constructor() { this.sheets = []; }
  getSheetByName(n) { return this.sheets.filter(s => s.name === n)[0] || null; }
  insertSheet(n) { assert(!this.getSheetByName(n), "insertSheet on existing name " + n); const s = new Sheet(n); this.sheets.push(s); return s; }
  deleteSheet(s) { this.sheets = this.sheets.filter(x => x !== s); }
}

function load(ss) {
  const ctx = {
    console: { log() {}, error() {} },
    ContentService: { MimeType: { JSON: "j" }, createTextOutput: s => ({ s, setMimeType() { return this; }, getContent() { return this.s; } }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, flush() {}, getUi() { throw new Error("no UI"); } },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { formatDate: d => d.toISOString().slice(0, 19) + "Z" }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "apps-script", "Code.gs"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "apps-script", "List.gs"), "utf8"), ctx);   // Step 5: action=list lives here
  return ctx;
}

// The exact headers from the Step 2 specification, typed independently of Code.gs.
const EXPECTED = {
  ResearchGroups: ["Group ID", "Source Row", "Leader Name", "Leader Email", "Leader Phone", "Leader Reg No", "Topic", "Supervisor Name",
    "Supervisor Email", "Supervisor Phone", "Supervisor Status", "Group Comments", "Original Leader Text", "Original Supervisor Text",
    "Version", "Created At", "Updated At"],
  Members: ["Member ID", "Group ID", "Name", "Reg No", "Is Leader", "Position", "Active"],
  Suggestions: ["Suggestion ID", "Request ID", "Group ID", "Type", "Target Member ID", "Field", "Old Value", "New Value", "Base Version",
    "Status", "Submitted At", "Decided At", "Decision Note"],
  ActivityLog: ["Timestamp", "Action", "Suggestion ID", "Group ID", "Before", "After", "Result"],
  Config: ["Key", "Value"]
};

function freshSpreadsheet() {
  const ss = new Spreadsheet();
  const src = ss.insertSheet("Form Responses 1");
  src.set(1, 1, "Timestamp"); src.set(1, 2, "Research group Team Leader name and \nEmail and phone contact ");
  src.set(2, 1, new Date("2026-06-28T14:22:24Z")); src.set(2, 2, "Name: A\nEmail: a@example.com\nPhone: 0780000000");
  src.set(3, 1, new Date("2026-06-30T06:33:16Z")); src.set(3, 2, "B");
  src.writes = 0;
  return ss;
}
const rowOf = (sheet, r, n) => sheet.getRange(r, 1, 1, n).getValues()[0];
const all = ss => JSON.stringify(ss.sheets.map(s => [s.name, s.cells]));

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("  ok  " + name); }

/* ------------------------------------ tests ------------------------------------ */
console.log("Step 2 database setup simulation");

test("fresh spreadsheet: creates exactly the five tabs with the exact headers", () => {
  const ss = freshSpreadsheet(); const ctx = load(ss);
  const rep = ctx.initializeDatabase();
  assert.strictEqual(rep.ok, true, JSON.stringify(rep));
  assert.strictEqual(rep.created.length, 5);
  assert.deepStrictEqual(ss.sheets.map(s => s.name).sort(), ["ActivityLog", "Config", "Form Responses 1", "Members", "ResearchGroups", "Suggestions"]);
  Object.keys(EXPECTED).forEach(n => {
    const s = ss.getSheetByName(n);
    assert.deepStrictEqual(rowOf(s, 1, EXPECTED[n].length), EXPECTED[n], n + " headers");
    assert.strictEqual(s.getLastColumn(), EXPECTED[n].length, n + " has no extra columns");
    assert.strictEqual(s.frozen, 1);
  });
});

test("no research data is created: only header rows (Config holds 3 non-secret rows)", () => {
  const ss = freshSpreadsheet(); load(ss).initializeDatabase();
  ["ResearchGroups", "Members", "Suggestions", "ActivityLog"].forEach(n => assert.strictEqual(ss.getSheetByName(n).getLastRow(), 1, n));
  const cfg = ss.getSheetByName("Config"); assert.strictEqual(cfg.getLastRow(), 4);
  const keys = [2, 3, 4].map(r => cfg.getRange(r, 1, 1, 1).getValues()[0][0]);
  assert.deepStrictEqual(keys, ["schema_version", "project", "initialised_at"]);
  assert.strictEqual(cfg.getRange(2, 2, 1, 1).getValues()[0][0], "1");
});

test("the approver password is never written to any sheet", () => {
  const ss = freshSpreadsheet(); load(ss).initializeDatabase();
  const dump = all(ss).toLowerCase();
  assert(!dump.includes("replace_with_private_password") && !dump.includes("password"));
});

test("the original Form Responses 1 tab is untouched (zero writes, identical content)", () => {
  const ss = freshSpreadsheet(); const src = ss.getSheetByName("Form Responses 1"); const before = src.snapshot();
  const ctx = load(ss); ctx.initializeDatabase(); ctx.initializeDatabase(); ctx.checkDatabaseIntegrity();
  assert.strictEqual(src.writes, 0); assert.strictEqual(src.snapshot(), before);
});

test("text formats are applied to ID, phone and reg-number columns; Version is a number", () => {
  const ss = freshSpreadsheet(); load(ss).initializeDatabase();
  const g = ss.getSheetByName("ResearchGroups");
  assert.strictEqual(g.formats[1], "@"); assert.strictEqual(g.formats[5], "@"); assert.strictEqual(g.formats[6], "@");
  assert.strictEqual(g.formats[15], "0"); assert.strictEqual(g.formats[16], "yyyy-mm-dd hh:mm:ss");
  assert.strictEqual(ss.getSheetByName("Members").formats[4], "@");
});

test("running setup twice changes nothing (idempotent)", () => {
  const ss = freshSpreadsheet(); const ctx = load(ss); ctx.initializeDatabase();
  const before = all(ss); const rep = ctx.initializeDatabase();
  assert.strictEqual(rep.ok, true); assert.strictEqual(rep.created.length, 0); assert.strictEqual(rep.verified.length, 5);
  assert.strictEqual(all(ss), before);
});

test("existing data survives a re-run untouched", () => {
  const ss = freshSpreadsheet(); const ctx = load(ss); ctx.initializeDatabase();
  const g = ss.getSheetByName("ResearchGroups"); g.set(2, 1, "RG-0001"); g.set(2, 15, 1); g.set(2, 16, "2026-12-01 10:00:00"); g.set(2, 17, "2026-12-01 10:00:00");
  const m = ss.getSheetByName("Members"); m.set(2, 1, "M-00001"); m.set(2, 2, "RG-0001"); m.set(2, 3, "Name"); m.set(2, 5, "TRUE"); m.set(2, 6, 1); m.set(2, 7, "TRUE");
  const before = all(ss); const rep = ctx.initializeDatabase();
  assert.strictEqual(rep.ok, true, JSON.stringify(rep)); assert.strictEqual(all(ss), before);
});

test("an existing tab with wrong headers stops setup and changes NOTHING (even for other tabs)", () => {
  const ss = freshSpreadsheet(); const ctx = load(ss);
  ctx.initializeDatabase();
  ss.deleteSheet(ss.getSheetByName("Suggestions"));                       // a missing tab that setup would normally recreate
  ss.getSheetByName("Members").set(1, 4, "Registration Number");          // renamed header
  const before = all(ss); const rep = ctx.initializeDatabase();
  assert.strictEqual(rep.ok, false);
  assert(rep.errors.some(e => e.includes("Members") && e.includes("column D") && e.includes("Registration Number")), rep.errors.join("|"));
  assert.strictEqual(all(ss), before, "nothing may change");
  assert.strictEqual(ss.getSheetByName("Suggestions"), null, "missing tab must not be created when another tab is wrong");
});

test("an extra column or a reordered header is refused", () => {
  let ss = freshSpreadsheet(); let ctx = load(ss); ctx.initializeDatabase();
  ss.getSheetByName("ActivityLog").set(1, 8, "Notes");
  assert.strictEqual(ctx.initializeDatabase().ok, false);
  ss = freshSpreadsheet(); ctx = load(ss); ctx.initializeDatabase();
  const c = ss.getSheetByName("Config"); c.set(1, 1, "Value"); c.set(1, 2, "Key");
  assert.strictEqual(ctx.initializeDatabase().ok, false);
});

test("a tab with content but no header row is refused, not overwritten", () => {
  const ss = freshSpreadsheet(); const rogue = ss.insertSheet("Members"); rogue.set(1, 1, "M-1"); rogue.set(1, 2, "someone");
  const before = rogue.snapshot(); const rep = load(ss).initializeDatabase();
  assert.strictEqual(rep.ok, false); assert.strictEqual(rogue.snapshot(), before);
});

test("an existing EMPTY tab with a database name gets its headers", () => {
  const ss = freshSpreadsheet(); ss.insertSheet("Suggestions");
  const rep = load(ss).initializeDatabase();
  assert.strictEqual(rep.ok, true, JSON.stringify(rep));
  assert.deepStrictEqual(rowOf(ss.getSheetByName("Suggestions"), 1, 13), EXPECTED.Suggestions);
  assert(rep.created.some(x => x.includes("Suggestions") && x.includes("existing empty tab")));
});

test("a Config with a different schema version blocks setup and is not overwritten", () => {
  const ss = freshSpreadsheet(); const ctx = load(ss); ctx.initializeDatabase();
  ss.getSheetByName("Config").set(2, 2, "7"); const before = all(ss);
  const rep = ctx.initializeDatabase();
  assert.strictEqual(rep.ok, false); assert(rep.errors[0].includes("version 7")); assert.strictEqual(all(ss), before);
});

test("missing Config rows are added without changing existing ones", () => {
  const ss = freshSpreadsheet(); const ctx = load(ss); ctx.initializeDatabase();
  const cfg = ss.getSheetByName("Config"); const initAt = cfg.getRange(4, 2, 1, 1).getValues()[0][0];
  cfg.set(3, 1, ""); cfg.set(3, 2, "");                                   // remove the 'project' row
  assert.strictEqual(ctx.initializeDatabase().ok, true);
  const keys = cfg.getRange(2, 1, cfg.getLastRow() - 1, 1).getValues().map(r => r[0]).filter(Boolean);
  assert(keys.includes("project")); assert.strictEqual(cfg.getRange(4, 2, 1, 1).getValues()[0][0], initAt);
});

function ready() { const ss = freshSpreadsheet(); const ctx = load(ss); ctx.initializeDatabase(); return { ss, ctx }; }
function addGroup(ss, n, id) { const g = ss.getSheetByName("ResearchGroups"); g.set(n, 1, id); g.set(n, 15, 1); g.set(n, 16, "2026-12-01 10:00:00"); g.set(n, 17, "2026-12-01 10:00:00"); }
function addMember(ss, n, id, gid, name) { const m = ss.getSheetByName("Members"); [id, gid, name, "", "FALSE", 1, "TRUE"].forEach((v, i) => m.set(n, i + 1, v)); }

test("integrity: a clean empty database passes and reports the response count", () => {
  const { ctx } = ready(); const r = ctx.checkDatabaseIntegrity();
  assert.strictEqual(r.ok, true, JSON.stringify(r)); assert(r.info[0].includes("2 response row(s)"));
});

test("integrity: duplicate Group IDs are reported", () => {
  const { ss, ctx } = ready(); addGroup(ss, 2, "RG-0001"); addGroup(ss, 3, "RG-0001");
  const r = ctx.checkDatabaseIntegrity(); assert.strictEqual(r.ok, false);
  assert(r.errors.some(e => e.includes("duplicate Group ID 'RG-0001'")));
});

test("integrity: duplicate Member IDs are reported", () => {
  const { ss, ctx } = ready(); addGroup(ss, 2, "RG-0001"); addMember(ss, 2, "M-00001", "RG-0001", "A"); addMember(ss, 3, "M-00001", "RG-0001", "B");
  const r = ctx.checkDatabaseIntegrity(); assert(r.errors.some(e => e.includes("duplicate Member ID 'M-00001'")));
});

test("integrity: missing required fields are reported with the row number", () => {
  const { ss, ctx } = ready(); addGroup(ss, 2, "RG-0001"); ss.getSheetByName("ResearchGroups").set(2, 15, "");
  addMember(ss, 2, "M-00001", "RG-0001", "");
  const r = ctx.checkDatabaseIntegrity();
  assert(r.errors.some(e => e.includes("ResearchGroups row 2") && e.includes("'Version'")));
  assert(r.errors.some(e => e.includes("Members row 2") && e.includes("'Name'")));
});

test("integrity: optional fields may be blank (leader name/email/phone, reg no, supervisor)", () => {
  const { ss, ctx } = ready(); addGroup(ss, 2, "RG-0001"); addMember(ss, 2, "M-00001", "RG-0001", "A");
  assert.strictEqual(ctx.checkDatabaseIntegrity().ok, true);
});

test("integrity: bad ID shape, orphan member, bad status/type are reported", () => {
  const { ss, ctx } = ready(); addGroup(ss, 2, "GROUP-1"); addMember(ss, 2, "M-00001", "RG-0099", "A");
  const s = ss.getSheetByName("Suggestions"); ["S-1", "req00001", "RG-0099", "NOPE", "", "", "", "", 1, "MAYBE", "2026-12-01 10:00:00"].forEach((v, i) => s.set(2, i + 1, v));
  const r = ctx.checkDatabaseIntegrity().errors.join("\n");
  assert(r.includes("should look like RG-0001")); assert(r.includes("does not exist in ResearchGroups"));
  assert(r.includes("unknown Type 'NOPE'")); assert(r.includes("Status must be PENDING"));
});

test("integrity: duplicate Request IDs are reported", () => {
  const { ss, ctx } = ready(); addGroup(ss, 2, "RG-0001");
  const s = ss.getSheetByName("Suggestions");
  [2, 3].forEach(n => ["S-" + n, "samereq01", "RG-0001", "TOPIC", "", "", "", "", 1, "PENDING", "2026-12-01 10:00:00"].forEach((v, i) => s.set(n, i + 1, v)));
  assert(ctx.checkDatabaseIntegrity().errors.some(e => e.includes("duplicate Request ID")));
});

test("integrity: a missing tab, a changed header and a wrong Config version are reported", () => {
  const { ss, ctx } = ready();
  ss.deleteSheet(ss.getSheetByName("ActivityLog")); ss.getSheetByName("Members").set(1, 3, "Full Name"); ss.getSheetByName("Config").set(2, 2, "9");
  const e = ctx.checkDatabaseIntegrity().errors.join("\n");
  assert(e.includes("Missing tab: 'ActivityLog'")); assert(e.includes("Members") && e.includes("Full Name")); assert(e.includes("schema version is 9"));
});

test("integrity check is read-only", () => {
  const { ss, ctx } = ready(); addGroup(ss, 2, "RG-0001"); addGroup(ss, 3, "RG-0001");
  const before = all(ss); ctx.checkDatabaseIntegrity(); assert.strictEqual(all(ss), before);
});

test("missing source tab is a warning, not an error", () => {
  const { ss, ctx } = ready(); ss.deleteSheet(ss.getSheetByName("Form Responses 1"));
  const r = ctx.checkDatabaseIntegrity(); assert.strictEqual(r.ok, true); assert(r.warnings[0].includes("Form Responses 1"));
});

test("reports are readable text; menu handlers do not crash without a UI", () => {
  const { ctx } = ready();
  assert(ctx.formatSetupReport_(ctx.initializeDatabase()).startsWith("RESULT: DATABASE READY"));
  ctx.menuSetUpDatabase(); ctx.menuCheckIntegrity(); ctx.onOpen();
});

test("web endpoints: ping works, unknown POST actions are refused (decide is tested from Step 8B on), list (Step 5) refuses a database that is not set up", () => {
  const ctx = load(freshSpreadsheet());
  assert.deepStrictEqual(JSON.parse(ctx.doGet({ parameter: { action: "ping" } }).getContent()), { ok: true, service: "research-details-tracker", schemaVersion: 1 });
  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { action: "list" } }).getContent()).error.code, "DATABASE_UNAVAILABLE");   // was NOT_IMPLEMENTED before Step 5
  assert.strictEqual(JSON.parse(ctx.doPost({ postData: { contents: '{"action":"nope"}' } }).getContent()).error.code, "UNKNOWN_ACTION");
  ctx.runSelfTest();
});

console.log("\n" + passed + " checks passed (simulation only; not real Google Sheets).");
