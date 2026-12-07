/* Minimal in-memory imitation of the Google Sheets calls used by the scripts (shared by the Step 5 tests).
 * Same behaviour as the imitation inside tests/step4-migration-simulation.js. NOT real Google Sheets. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const ROOT = path.join(__dirname, "..", "..");

class Range {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr, nc }); }
  getValues() { const out = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) { const v = (this.sheet.cells[this.r - 1 + i] || [])[this.c - 1 + j]; row.push(v === undefined ? "" : v); } out.push(row); } return out; }
  setValues(vals) { this.sheet.writes++; vals.forEach((row, i) => row.forEach((v, j) => { const R = this.r - 1 + i; (this.sheet.cells[R] = this.sheet.cells[R] || [])[this.c - 1 + j] = v; })); return this; }
  setFontWeight() { this.sheet.writes++; return this; }
  setBackground() { this.sheet.writes++; return this; }
  setNumberFormat(f) { this.sheet.writes++; for (let j = 0; j < this.nc; j++) this.sheet.formats[this.c + j] = f; return this; }
}
class Sheet {
  constructor(name) { this.name = name; this.cells = []; this.writes = 0; this.formats = {}; }
  getName() { return this.name; }
  getLastRow() { let l = 0; this.cells.forEach((r, i) => { if (r && r.some(v => v !== "" && v != null)) l = i + 1; }); return l; }
  getLastColumn() { let l = 0; this.cells.forEach(r => (r || []).forEach((v, j) => { if (v !== "" && v != null) l = Math.max(l, j + 1); })); return l; }
  getMaxRows() { return 1000; }
  setFrozenRows() { this.writes++; }
  getRange(r, c, nr, nc) { return new Range(this, r, c, nr || 1, nc || 1); }
  snapshot() { return JSON.stringify(this.cells); }
}
class Spreadsheet {
  constructor() { this.sheets = []; }
  getSheetByName(n) { return this.sheets.filter(s => s.name === n)[0] || null; }
  insertSheet(n) { const s = new Sheet(n); this.sheets.push(s); return s; }
  allWrites() { return this.sheets.reduce((n, s) => n + s.writes, 0); }
  snapshot() { return JSON.stringify(this.sheets.map(s => [s.name, s.cells])); }
}
class FakeCache {
  constructor() { this.store = {}; this.puts = []; }
  get(k) { return k in this.store ? this.store[k] : null; }
  put(k, v, ttl) { this.store[k] = v; this.puts.push({ k, ttl, size: v.length }); }
  remove(k) { delete this.store[k]; }
}
class FakeProperties {                    // imitation of PropertiesService.getScriptProperties() (Step 7A)
  constructor(initial) { this.store = Object.assign({}, initial || {}); this.sets = 0; }
  getProperty(k) { return k in this.store ? this.store[k] : null; }
  setProperty(k, v) { this.store[k] = String(v); this.sets++; }
  deleteProperty(k) { delete this.store[k]; }
}

function load(ss, opts) {
  opts = opts || {};
  const ctx = {
    console: { log() {}, error() {} },
    ContentService: { MimeType: { JSON: "j" }, createTextOutput: s => ({ s, setMimeType() { return this; }, getContent() { return this.s; } }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, flush() {}, getUi() { throw new Error("no UI"); } },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => (opts.props || (opts.props = new FakeProperties())) },
    Utilities: { sleep(ms) { (opts.sleeps = opts.sleeps || []).push(ms); }, getUuid: () => crypto.randomUUID(),
      formatDate: d => d.toISOString().slice(0, 19) + "Z", DigestAlgorithm: { SHA_256: "sha256" }, Charset: { UTF_8: "utf8" },
      computeDigest: (a, s) => Array.from(crypto.createHash("sha256").update(s, "utf8").digest()).map(b => (b > 127 ? b - 256 : b)) }
  };
  if (opts.cache) ctx.CacheService = { getScriptCache: () => opts.cache };
  vm.createContext(ctx);
  ["Code.gs", "MigrationData.gs", "Migration.gs", "List.gs", "Suggest.gs", "Track.gs", "Approver.gs", "Review.gs", "Decide.gs", "Apply.gs", "Readiness.gs"].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, "apps-script", f), "utf8"), ctx, { filename: f }));
  return ctx;
}

function freshDatabase(opts) {
  opts = opts || {};
  const ss = new Spreadsheet();
  const src = ss.insertSheet("Form Responses 1");
  const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "form_responses_rows.json"), "utf8"));
  fixture.forEach((row, i) => row.forEach((v, j) => { (src.cells[i] = src.cells[i] || [])[j] = v == null ? "" : v; }));
  src.writes = 0;
  const ctx = load(ss, opts);
  const setup = ctx.initializeDatabase();
  if (setup.ok !== true) throw new Error("setup failed: " + JSON.stringify(setup.errors));
  ss.sheets.forEach(s => { s.writes = 0; });
  return { ss, ctx };
}

const callList = ctx => JSON.parse(ctx.doGet({ parameter: { action: "list" } }).getContent());

module.exports = { ROOT, Range, Sheet, Spreadsheet, FakeCache, FakeProperties, load, freshDatabase, callList };
