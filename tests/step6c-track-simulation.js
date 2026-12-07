/*
 * Step 6C simulation: GET action "suggestions" (apps-script/Track.gs) against an IN-MEMORY imitation of Google Sheets.
 * The real Step 4 migration and real Step 6B suggestions are run first. Proves the LOGIC of the endpoint: what it returns,
 * what it never returns, ordering, damaged data, and that it writes nothing. Not a test against the real web app.
 *
 *   node tests/step6c-track-simulation.js
 */
"use strict";
const assert = require("assert");
const { freshDatabase, callList } = require("./lib/fake-sheets");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("PASS  " + name); }

const { ss, ctx } = freshDatabase();
ctx.runMigration();
const list = callList(ctx);
const G = list.groups[0], G2 = list.groups[1];
const sug = ss.getSheetByName("Suggestions");
const H = ["Suggestion ID", "Request ID", "Group ID", "Type", "Target Member ID", "Field", "Old Value", "New Value", "Base Version", "Status", "Submitted At", "Decided At", "Decision Note"];
const track = () => JSON.parse(ctx.doGet({ parameter: { action: "suggestions" } }).getContent());
const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
let n = 0;
const rid = () => "req-" + String(++n).padStart(6, "0") + "-abcdef";
const SECRET_CHANGE = "SECRET-PROPOSED-TOPIC about malaria in Kigali", SECRET_WHY = "SECRET-EXPLANATION the topic changed after defence";
const send = (over) => post(Object.assign({ action: "suggest", requestId: rid(), type: "TOPIC", groupId: G.groupId, baseVersion: G.version, targetMemberId: null, field: "topic",
  proposedChange: SECRET_CHANGE, explanation: SECRET_WHY }, over || {}));
const lastRow = () => sug.getLastRow();
const setCell = (row, header, v) => { sug.cells[row - 1][H.indexOf(header)] = v; };
const OFFICIAL = ["ResearchGroups", "Members", "Config", "Form Responses 1", "Suggestions", "ActivityLog"];
const snap = () => OFFICIAL.map(s => ss.getSheetByName(s).snapshot()).join("|");
const writes = () => ss.allWrites();

check("empty Suggestions tab: ok, zero counts, empty list", () => {
  const r = track();
  assert.strictEqual(r.ok, true); assert.deepStrictEqual(r.counts, { total: 0, pending: 0, approved: 0, rejected: 0 });
  assert.deepStrictEqual(r.suggestions, []); assert.strictEqual(r.truncated, false); assert.match(r.generatedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
});

// three real suggestions through the real Suggest.gs
const a = send(), b = send({ type: "COMMENT", field: "comments", proposedChange: "Data collection starts in March " + SECRET_CHANGE });
const c = send({ groupId: G2.groupId, baseVersion: G2.version, type: "MEMBER_REMOVE", field: "member", targetMemberId: G2.members[1].memberId, proposedChange: "", explanation: SECRET_WHY + " (member left)" });
check("three real suggestions were saved by Suggest.gs", () => { assert.ok(a.ok && b.ok && c.ok, JSON.stringify([a, b, c])); assert.strictEqual(c.suggestionId, "S-00003"); });

// set different times and statuses (as the owner / a later approval step would, by hand in the sheet)
setCell(2, "Submitted At", new Date("2026-12-01T08:00:00Z"));
setCell(3, "Submitted At", new Date("2026-12-03T09:30:00Z")); setCell(3, "Status", "APPROVED"); setCell(3, "Decided At", new Date("2026-12-04T10:00:00Z")); setCell(3, "Decision Note", "SECRET-DECISION-NOTE");
setCell(4, "Submitted At", new Date("2026-12-02T12:00:00Z")); setCell(4, "Status", "rejected");   // lower case in the sheet is still understood

const before = snap(), w0 = writes();
const r = track();

check("returns each suggestion with the five required facts (ID, group, type, date, status) plus the group's topic", () => {
  assert.strictEqual(r.ok, true); assert.strictEqual(r.suggestions.length, 3);
  const s1 = r.suggestions.filter(s => s.suggestionId === "S-00001")[0];
  assert.deepStrictEqual(Object.keys(s1).sort(), ["groupId", "groupTopic", "status", "submittedAt", "suggestionId", "type"]);
  assert.strictEqual(s1.groupId, G.groupId); assert.strictEqual(s1.type, "TOPIC"); assert.strictEqual(s1.status, "PENDING"); assert.strictEqual(s1.submittedAt, "2026-12-01T08:00:00Z");
  assert.ok(s1.groupTopic.length > 5 && G.topic.replace(/\s+/g, " ").startsWith(s1.groupTopic.replace(/…$/, "").slice(0, 20)));
});
check("statuses are PENDING, APPROVED, REJECTED as stored (case-insensitive) and counted", () => {
  assert.deepStrictEqual(r.suggestions.map(s => s.status).sort(), ["APPROVED", "PENDING", "REJECTED"]);
  assert.deepStrictEqual(r.counts, { total: 3, pending: 1, approved: 1, rejected: 1 });
});
check("newest first by Submitted At", () => { assert.deepStrictEqual(r.suggestions.map(s => s.suggestionId), ["S-00002", "S-00003", "S-00001"]); });
check("NEVER returns proposed change, explanation, old value, request ID, member ID, decision note, base version or dates of decision", () => {
  const raw = JSON.stringify(r);
  [SECRET_CHANGE, SECRET_WHY, "SECRET-DECISION-NOTE", "SECRET-PROPOSED", "proposedChange", "explanation", "req-0000", "Decision", "decidedAt", "baseVersion", "requestId", "targetMemberId", G2.members[1].memberId, G2.members[1].name, G.leader.email, G.leader.phone].forEach(x => {
    if (!x) return; assert.ok(!raw.includes(x), "leaked: " + x);
  });
});
check("a member-removal suggestion shows its group and type but not the member", () => {
  const s = r.suggestions.filter(x => x.suggestionId === "S-00003")[0];
  assert.strictEqual(s.groupId, G2.groupId); assert.strictEqual(s.type, "MEMBER_REMOVE");
});
check("the endpoint wrote nothing anywhere and every tab is byte-identical", () => { assert.strictEqual(snap(), before); assert.strictEqual(writes(), w0); });

check("tracking does not change official records, and a new suggestion appears at once (no cache)", () => {
  const groupsBefore = ss.getSheetByName("ResearchGroups").snapshot(), membersBefore = ss.getSheetByName("Members").snapshot();
  const d = send({ type: "COMMENT", field: "comments", proposedChange: "Another comment about the supervisor visit", groupId: G2.groupId, baseVersion: G2.version });
  assert.ok(d.ok);
  const r2 = track();
  assert.strictEqual(r2.counts.total, 4); assert.strictEqual(r2.counts.pending, 2);
  assert.strictEqual(r2.suggestions.filter(s => s.suggestionId === d.suggestionId)[0].status, "PENDING");
  assert.strictEqual(ss.getSheetByName("ResearchGroups").snapshot(), groupsBefore); assert.strictEqual(ss.getSheetByName("Members").snapshot(), membersBefore);
});

check("action=suggestions never accepts a status change: parameters and POST bodies cannot approve or reject", () => {
  const b0 = snap();
  const g = JSON.parse(ctx.doGet({ parameter: { action: "suggestions", status: "APPROVED", id: "S-00001", decide: "APPROVED" } }).getContent());
  assert.strictEqual(g.ok, true); assert.strictEqual(snap(), b0);
  ["decide", "approve", "reject", "approverList", "unlock", "track", "suggestions"].forEach(action => {
    const p = post({ action: action, id: "S-00001", decision: "APPROVED", status: "APPROVED", requestId: rid() });
    assert.strictEqual(p.ok, false, action);
  });
  assert.strictEqual(snap(), b0);
  const s1 = track().suggestions.filter(s => s.suggestionId === "S-00001")[0]; assert.strictEqual(s1.status, "PENDING");
});

check("bad rows are left out, not shown: bad ID, duplicate ID, unknown status", () => {
  const rowsNow = lastRow();
  const base = sug.cells[1].slice();
  const addRow = (over) => { const row = base.slice(); Object.keys(over).forEach(k => { row[H.indexOf(k)] = over[k]; }); sug.cells[sug.cells.length] = row; };
  addRow({ "Suggestion ID": "BAD-1", "Request ID": "req-x-1" });
  addRow({ "Suggestion ID": "S-00001", "Request ID": "req-x-2" });          // duplicate ID
  addRow({ "Suggestion ID": "S-00099", "Request ID": "req-x-3", "Status": "MAYBE" });
  const t = track();
  assert.strictEqual(t.ok, true); assert.strictEqual(t.counts.total, 4);
  assert.ok(!t.suggestions.some(s => ["BAD-1", "S-00099"].includes(s.suggestionId)));
  assert.strictEqual(t.suggestions.filter(s => s.suggestionId === "S-00001").length, 1);
  sug.cells.length = rowsNow;                                               // remove the three bad rows again
});
check("an unknown type shows as OTHER; a missing date is returned empty and sorted last; an unknown group has an empty topic", () => {
  const base = sug.cells[1].slice(); const row = base.slice();
  row[H.indexOf("Suggestion ID")] = "S-00050"; row[H.indexOf("Request ID")] = "req-y-1"; row[H.indexOf("Type")] = "ODD"; row[H.indexOf("Submitted At")] = ""; row[H.indexOf("Group ID")] = "RG-0999";
  sug.cells[sug.cells.length] = row;
  const t = track(); const s = t.suggestions[t.suggestions.length - 1];
  assert.strictEqual(s.suggestionId, "S-00050"); assert.strictEqual(s.type, "OTHER"); assert.strictEqual(s.submittedAt, ""); assert.strictEqual(s.groupTopic, "");
  sug.cells.length = sug.cells.length - 1;
});
check("long or odd topics are shortened for display only (160 characters, invisible characters removed)", () => {
  const gs = ss.getSheetByName("ResearchGroups"); const ti = 6; const old = gs.cells[1][ti];
  gs.cells[1][ti] = "A\u200b very   long topic " + "x".repeat(400);
  const s = track().suggestions.filter(x => x.groupId === G.groupId)[0];
  assert.ok(s.groupTopic.length <= 160 && s.groupTopic.endsWith("…") && !s.groupTopic.includes("\u200b") && !/\s{2}/.test(s.groupTopic));
  gs.cells[1][ti] = old;
});
check("only the newest 300 are returned when there are more; counts still cover all of them", () => {
  const base = sug.cells[1].slice(); const keep = sug.cells.length;
  setCell(5, "Submitted At", new Date("2026-11-01T00:00:00Z"));            // S-00004 (real "now" otherwise) is older than the bulk rows
  for (let i = 0; i < 305; i++) { const row = base.slice(); row[0] = "S-" + String(1000 + i).padStart(5, "0"); row[1] = "req-bulk-" + i; row[H.indexOf("Submitted At")] = new Date(Date.UTC(2026, 11, 5, 0, 0, i)); row[H.indexOf("Status")] = "REJECTED"; sug.cells[sug.cells.length] = row; }
  const t = track();
  assert.strictEqual(t.suggestions.length, 300); assert.strictEqual(t.truncated, true); assert.ok(t.counts.total >= 305);
  assert.strictEqual(t.suggestions[0].suggestionId, "S-01304");
  sug.cells.length = keep;
});

check("damaged Suggestions headers: one safe error, no data", () => {
  const old = sug.cells[0][3]; sug.cells[0][3] = "Kind";
  const t = track(); assert.strictEqual(t.ok, false); assert.strictEqual(t.error.code, "DATABASE_UNAVAILABLE"); assert.ok(!JSON.stringify(t).includes("S-0000"));
  assert.ok(!/header|Kind|tab/i.test(t.error.message.replace("tracker owner", "")));
  sug.cells[0][3] = old;
});
check("missing or damaged ResearchGroups: the same safe error", () => {
  const gs = ss.getSheetByName("ResearchGroups"); const old = gs.cells[0][0]; gs.cells[0][0] = "ID";
  const t = track(); assert.strictEqual(t.ok, false); assert.strictEqual(t.error.code, "DATABASE_UNAVAILABLE"); gs.cells[0][0] = old;
  assert.strictEqual(track().ok, true);
});
check("ping, list, unknown actions and every POST action still behave as before", () => {
  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { action: "ping" } }).getContent()).ok, true);
  assert.strictEqual(callList(ctx).ok, true);
  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { action: "nope" } }).getContent()).error.code, "UNKNOWN_ACTION");
  assert.strictEqual(post({ action: "decide" }).error.code, "UNAUTHORIZED");   // Step 8B: decide is real and needs an approver token
  assert.strictEqual(post({ action: "suggestions" }).error.code, "UNKNOWN_ACTION");
});
check("Track.gs is read only (static): no write call, and no Config / Form Responses / log access", () => {
  const code = require("fs").readFileSync(require("path").join(__dirname, "..", "apps-script", "Track.gs"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  assert.ok(!/\.(setValue|setValues|appendRow|appendRows_|clear|clearContent|deleteRow|insertSheet|setFormula|setNumberFormat|sort)\(/.test(code.replace(/items\.sort/, "")));
  assert.ok(!/appendRows_|LockService|CONFIG_SHEET_NAME|SOURCE_SHEET_NAME|LOG_SHEET_NAME|MEMBERS_SHEET_NAME|Old Value|New Value|Decision Note|Request ID/.test(code));
});

console.log("\n" + passed + " checks passed");
