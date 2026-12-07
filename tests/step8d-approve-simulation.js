/*
 * Step 8D simulation: APPROVING a suggestion (and keeping rejection working) through the protected "decide" action (apps-script/Decide.gs) against IN-MEMORY imitations of Google's Sheets, Script
 * properties, Script cache and Script lock. The real Step 4 migration, real Step 6B suggestions, the real Step 7A login and the real 7B
 * dashboard are used. Proves the LOGIC: no valid token, no read and no write; only PENDING suggestions are accepted; a suggestion can never
 * be decided twice (also when two decisions race); the official records (ResearchGroups, Members, Config, Form Responses 1) are never
 * touched; failures leave the row PENDING. Not a test of the real web app. The password is a TEST value; the real one is never here.
 *
 *   node tests/step8d-approve-simulation.js
 */
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const { freshDatabase, FakeCache, FakeProperties, callList } = require("./lib/fake-sheets");

const isDate = v => Object.prototype.toString.call(v) === "[object Date]";   // the Date of the sandbox is not this process's Date
let passed = 0;
function check(name, fn) { fn(); passed++; console.log("PASS  " + name); }

const TEST_PASSWORD = "Test-Only-Passphrase-4821";
const SECRET_CHANGE = "SECRET-PROPOSED-TOPIC about malaria in Kigali", SECRET_WHY = "SECRET-EXPLANATION the topic changed after the defence";
const H = ["Suggestion ID", "Request ID", "Group ID", "Type", "Target Member ID", "Field", "Old Value", "New Value", "Base Version", "Status", "Submitted At", "Decided At", "Decision Note"];
const LOG_H = ["Timestamp", "Action", "Suggestion ID", "Group ID", "Before", "After", "Result"];

const cache = new FakeCache();
const props = new FakeProperties({ APPROVER_PASSWORD: TEST_PASSWORD });
const { ss, ctx } = freshDatabase({ cache, props });
ctx.Utilities.sleep = () => {};
ctx.runMigration();
const list0 = callList(ctx);
const G = list0.groups[0], G2 = list0.groups[1];
const M = G.members.filter(m => !m.isLeader)[0] || G.members[0];

const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
let n = 0;
const rid = () => "req-" + String(++n).padStart(6, "0") + "-abcdef";
const login = () => post({ action: "unlock", requestId: rid(), password: TEST_PASSWORD }).token;
const T = login();
const decide = (token, id, decision, extra) => post(Object.assign({ action: "decide", requestId: rid(), token: token, suggestionId: id, decision: decision }, extra || {}));
const aList = token => post({ action: "approverList", requestId: rid(), token: token });
const aDetail = (token, id) => post({ action: "approverDetail", requestId: rid(), token: token, suggestionId: id });
const send = over => post(Object.assign({ action: "suggest", requestId: rid(), type: "TOPIC", groupId: G.groupId, baseVersion: G.version, targetMemberId: null, field: "topic",
  proposedChange: SECRET_CHANGE, explanation: SECRET_WHY }, over || {}));

const ids = [];
const mk = over => { const r = send(over); assert.strictEqual(r.ok, true, JSON.stringify(r)); ids.push(r.suggestionId); return r.suggestionId; };
const s1 = mk(), s2 = mk({ type: "COMMENT", field: "comments", proposedChange: "Comment text one two three", explanation: "A good reason for the comment." });
const s3 = mk({ type: "SUPERVISOR", field: "supervisor", proposedChange: "Dr. New Person, new.person@example.org", explanation: "The supervisor changed this term." });
const s4 = mk({ type: "MEMBER_CORRECT", field: "member", targetMemberId: M.memberId, proposedChange: "Correct spelling: SHAKA Pascal", explanation: "The name was misspelt on the form." });
const s5 = mk({ type: "MEMBER_REMOVE", field: "member", targetMemberId: M.memberId, proposedChange: "", explanation: "This member left the programme." });
const s6 = mk({ type: "MEMBER_ADD", field: "member", proposedChange: "Jane DOE, 222009999", explanation: "A new member joined the group." });
const s7 = mk({ groupId: G2.groupId, baseVersion: G2.version, proposedChange: "Another group topic about nutrition", explanation: "Second group wants a clearer topic." });
const s8 = mk({ type: "COMMENT", field: "comments", proposedChange: "Eighth suggestion for races and failures", explanation: "Used by the failure tests below." });

const sheet = name => ss.getSheetByName(name);
const sug = sheet("Suggestions");
const rowOf = id => { for (let i = 1; i < sug.cells.length; i++) if (sug.cells[i] && sug.cells[i][0] === id) return i; throw new Error("no row " + id); };
const cell = (id, header) => sug.cells[rowOf(id)][H.indexOf(header)];
const setCell = (id, header, v) => { sug.cells[rowOf(id)][H.indexOf(header)] = v; };
const snap = name => sheet(name).snapshot();
const OFFICIAL = ["ResearchGroups", "Members", "Config", "Form Responses 1"];
const officialSnap = () => OFFICIAL.map(snap).join("|");
const logRows = () => sheet("ActivityLog").cells.slice(1).filter(r => r && r[0] !== "" && r[0] != null);
const allSnap = () => ss.snapshot();
const OFFICIAL0 = officialSnap();
const WRITES0 = OFFICIAL.map(nm => sheet(nm).writes);   // write calls so far (the migration wrote them); decisions must add none
const GROUP_ROW0 = JSON.stringify(sheet("ResearchGroups").cells.slice(1));

let reads = 0;
const origGet = ss.getSheetByName.bind(ss);
ss.getSheetByName = name => { reads++; return origGet(name); };
const approve = function (id, token) { return decide(arguments.length < 2 ? T : token, id, "APPROVE"); };
const restore = id => { setCell(id, "Status", "PENDING"); setCell(id, "Decided At", ""); setCell(id, "Decision Note", ""); };
const isoOf = v => new Date(v).toISOString().slice(0, 19) + "Z";

/* req 3: the approver session is verified on the backend */
check("req 3: every invalid token is refused (UNAUTHORIZED) before any sheet is read; nothing is written", () => {
  const before = allSnap();
  [undefined, "", null, 12345, {}, [T], "abc", "a".repeat(64), T.toUpperCase(), T + " ", TEST_PASSWORD].forEach(tok => {
    reads = 0; const r = approve(s1, tok);
    assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "UNAUTHORIZED"); assert.strictEqual(reads, 0);
  });
  assert.strictEqual(allSnap(), before); assert.strictEqual(cell(s1, "Status"), "PENDING");
});
check("req 3: a logged-out token, and a session that ends while waiting for the lock, cannot approve", () => {
  const T2 = login(); post({ action: "approverLogout", requestId: rid(), token: T2 });
  assert.strictEqual(approve(s1, T2).error.code, "UNAUTHORIZED");
  const T3 = login(), before = allSnap(), orig = ctx.LockService.getScriptLock;
  ctx.LockService.getScriptLock = () => ({ waitLock() { post({ action: "approverLogout", requestId: rid(), token: T3 }); }, releaseLock() {} });
  const r = approve(s1, T3); ctx.LockService.getScriptLock = orig;
  assert.strictEqual(r.error.code, "UNAUTHORIZED"); assert.strictEqual(allSnap(), before); assert.strictEqual(cell(s1, "Status"), "PENDING");
});
check("req 3: the public (GET) side cannot approve, and a request that names no token cannot either", () => {
  const before = allSnap();
  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { action: "decide", token: T, suggestionId: s1, decision: "APPROVE" } }).getContent()).error.code, "UNKNOWN_ACTION");
  assert.strictEqual(post({ action: "decide", requestId: rid(), suggestionId: s1, decision: "APPROVE" }).error.code, "UNAUTHORIZED");
  assert.strictEqual(allSnap(), before);
});

/* req 1, 2: approve + date */
let approvedAt;
check("req 1,2: APPROVE of a PENDING suggestion: Status APPROVED and Decided At recorded; nothing else in that row changes; no note is stored", () => {
  const before = sug.cells[rowOf(s1)].slice(), others = ids.filter(i => i !== s1).map(i => JSON.stringify(sug.cells[rowOf(i)]));
  const t0 = Date.now(), r = approve(s1), t1 = Date.now();
  assert.strictEqual(r.ok, true); assert.strictEqual(r.status, "APPROVED"); assert.strictEqual(r.decision, "APPROVE"); assert.strictEqual(r.recordsChanged, false); assert.strictEqual(r.note, "");
  assert.match(r.decidedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.strictEqual(r.message, "Suggestion " + s1 + " was approved. The decision is recorded; the group's record has not been updated yet.");
  assert.strictEqual(cell(s1, "Status"), "APPROVED"); assert.ok(isDate(cell(s1, "Decided At")));
  assert.strictEqual(isoOf(cell(s1, "Decided At")), r.decidedAt); approvedAt = r.decidedAt;
  const t = new Date(cell(s1, "Decided At")).getTime(); assert.ok(t >= t0 - 1000 && t <= t1 + 1000, "the date is the server time of the decision");
  H.forEach((h, i) => { if (["Status", "Decided At"].includes(h)) return; assert.strictEqual(sug.cells[rowOf(s1)][i], before[i], h); });
  assert.strictEqual(cell(s1, "Decision Note"), ""); assert.strictEqual(before[H.indexOf("Status")], "PENDING"); assert.strictEqual(before[H.indexOf("Decided At")], "");
  assert.deepStrictEqual(ids.filter(i => i !== s1).map(i => JSON.stringify(sug.cells[rowOf(i)])), others, "other suggestions untouched");
});
check("req 1,2: the decision date comes from the server, not the browser (a date, status or group sent in the request is ignored)", () => {
  const r = decide(T, s2, "APPROVE", { decidedAt: "2001-01-01T00:00:00Z", status: "REJECTED", groupId: G2.groupId, version: 99, decision_date: "x" });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.status, "APPROVED"); assert.strictEqual(r.groupId, G.groupId);
  assert.ok(new Date(cell(s2, "Decided At")).getFullYear() >= 2024); assert.strictEqual(cell(s2, "Group ID"), G.groupId);
  restore(s2); sheet("ActivityLog").cells.pop();
});

/* req 4: records unchanged */
check("req 5: ResearchGroups, Members, Config and Form Responses 1 are byte-identical and received no write call after approvals (no change applied, no Version bump)", () => {
  assert.strictEqual(officialSnap(), OFFICIAL0); assert.strictEqual(JSON.stringify(sheet("ResearchGroups").cells.slice(1)), GROUP_ROW0);
  assert.deepStrictEqual(OFFICIAL.map(nm => sheet(nm).writes), WRITES0);
  assert.deepStrictEqual(callList(ctx).groups, list0.groups, "the public list is unchanged (same Version, same Updated At)");
});
check("req 5: every suggestion type (topic, comment, supervisor, member correct / remove / add) can be approved; none touches an official record", () => {
  [s2, s3, s4, s5, s6, s7].forEach(id => { const r = approve(id); assert.strictEqual(r.ok, true, id); assert.strictEqual(cell(id, "Status"), "APPROVED"); assert.strictEqual(r.recordsChanged, false); });
  assert.strictEqual(officialSnap(), OFFICIAL0); assert.deepStrictEqual(OFFICIAL.map(nm => sheet(nm).writes), WRITES0);
  [s2, s3, s4, s5, s6, s7].forEach(restore); sheet("ActivityLog").cells.length -= 6;
});
check("req 5: the proposed text is nowhere in the official records after approval (it only stays in Suggestions)", () => {
  assert.ok(!officialSnap().includes("SECRET-PROPOSED-TOPIC")); assert.ok(!officialSnap().includes("Jane DOE"));
});
check("the public list cache is not touched by an approval (nothing changed, so nothing to refresh)", () => {
  callList(ctx); const putsBefore = cache.puts.length, keys = Object.keys(cache.store).filter(k => k.indexOf("list_") === 0).sort().join();
  approve(s8); assert.strictEqual(cache.puts.length, putsBefore); assert.strictEqual(Object.keys(cache.store).filter(k => k.indexOf("list_") === 0).sort().join(), keys);
  restore(s8); sheet("ActivityLog").cells.pop();
});
check("ActivityLog gets one SUGGESTION_APPROVED row (Before PENDING, After APPROVED, RECORDS_NOT_CHANGED); no token, password or suggestion text in it", () => {
  const rows = logRows().filter(r => r[1] === "SUGGESTION_APPROVED"); assert.strictEqual(rows.length, 1);
  assert.deepStrictEqual(rows[0].slice(1), ["SUGGESTION_APPROVED", s1, G.groupId, "PENDING", "APPROVED", "RECORDS_NOT_CHANGED"]);
  const all = JSON.stringify(logRows()); [T, TEST_PASSWORD, SECRET_CHANGE, SECRET_WHY].forEach(x => assert.ok(!all.includes(x)));
});

/* req 4: never twice */
check("req 4: an approved suggestion cannot be approved again (same session, a fresh login, many tries): ALREADY_DECIDED, nothing written, first date kept", () => {
  const before = allSnap(), logBefore = logRows().length, T5 = login();
  [T, T, T5, T5, T].forEach(tok => {
    const r = approve(s1, tok);
    assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "ALREADY_DECIDED"); assert.deepStrictEqual(r.error.fields, { status: "APPROVED" });
    assert.strictEqual(r.error.message, "Suggestion " + s1 + " has already been approved. Nothing was changed.");
  });
  assert.strictEqual(allSnap(), before); assert.strictEqual(logRows().length, logBefore); assert.strictEqual(isoOf(cell(s1, "Decided At")), approvedAt);
});
check("req 4: two approvals at the same moment: the one that gets the lock second is refused; one date, one log row", () => {
  const T6 = login(), orig = ctx.LockService.getScriptLock; let nested = null; const logBefore = logRows().length;
  ctx.LockService.getScriptLock = () => ({ waitLock() { if (nested === null) { nested = "x"; ctx.LockService.getScriptLock = orig; nested = approve(s8, T6); } }, releaseLock() {} });
  const r = approve(s8, T6); ctx.LockService.getScriptLock = orig;
  assert.strictEqual(nested.ok, true); assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "ALREADY_DECIDED"); assert.strictEqual(r.error.fields.status, "APPROVED");
  assert.strictEqual(logRows().length, logBefore + 1); assert.strictEqual(isoOf(cell(s8, "Decided At")), nested.decidedAt);
  restore(s8); sheet("ActivityLog").cells.pop();
});
check("req 4: a suggestion approved by hand in the sheet (also lower case) is refused; so is an approved one when someone tries to reject it, and a rejected one when approving", () => {
  setCell(s8, "Status", "APPROVED"); let before = allSnap(); assert.strictEqual(approve(s8).error.code, "ALREADY_DECIDED"); assert.strictEqual(decide(T, s8, "REJECT", { note: "late" }).error.code, "ALREADY_DECIDED"); assert.strictEqual(allSnap(), before);
  setCell(s8, "Status", "approved"); assert.strictEqual(approve(s8).error.code, "ALREADY_DECIDED");
  setCell(s8, "Status", "REJECTED"); before = allSnap(); const r = approve(s8); assert.strictEqual(r.error.code, "ALREADY_DECIDED"); assert.deepStrictEqual(r.error.fields, { status: "REJECTED" }); assert.strictEqual(allSnap(), before);
  restore(s8);
});
check("a decision that is not exactly APPROVE or REJECT, and an ID that is not exact, is BAD_REQUEST with nothing read or written", () => {
  const before = allSnap();
  ["approve", "Approve", "APPROVED", " APPROVE", "APPROVE ", "", null, 1, true, {}].forEach(d => { reads = 0; assert.strictEqual(decide(T, s8, d).error.code, "BAD_REQUEST", String(d)); assert.strictEqual(reads, 0); });
  [s8 + " ", s8.toLowerCase(), "S-1", "", null, {}].forEach(i => assert.strictEqual(decide(T, i, "APPROVE").error.code, "BAD_REQUEST", String(i)));
  assert.strictEqual(decide(T, "S-99999", "APPROVE").error.code, "NOT_FOUND"); assert.strictEqual(allSnap(), before);
});
check("a note sent with APPROVE is refused (BAD_REQUEST); a blank note is just no note", () => {
  const before = allSnap(); assert.strictEqual(decide(T, s8, "APPROVE", { note: "hi" }).error.code, "BAD_REQUEST"); assert.strictEqual(allSnap(), before);
  assert.strictEqual(decide(T, s8, "APPROVE", { note: "  " }).ok, true); assert.strictEqual(cell(s8, "Decision Note"), ""); restore(s8); sheet("ActivityLog").cells.pop();
});

/* failures */
check("if writing Status fails, the row stays PENDING (Decided At cleared again), no log row; a retry then approves", () => {
  const before = allSnap(), origRange = sug.getRange.bind(sug);
  sug.getRange = (r, c, nr, nc) => { const g = origRange(r, c, nr, nc); if (c === H.indexOf("Status") + 1) g.setValues = () => { throw new Error("Service error"); }; return g; };
  const r = approve(s8); sug.getRange = origRange;
  assert.strictEqual(r.error.code, "SERVER_ERROR"); assert.strictEqual(cell(s8, "Status"), "PENDING"); assert.strictEqual(cell(s8, "Decided At"), ""); assert.strictEqual(allSnap(), before);
  assert.strictEqual(approve(s8).ok, true); restore(s8); sheet("ActivityLog").cells.pop();
});
check("BUSY when the lock cannot be had: nothing written, still PENDING; the log tab missing does not undo an approval", () => {
  const orig = ctx.LockService.getScriptLock, before = allSnap();
  ctx.LockService.getScriptLock = () => ({ waitLock() { throw new Error("timeout"); }, releaseLock() {} });
  const r = approve(s8); ctx.LockService.getScriptLock = orig; assert.strictEqual(r.error.code, "BUSY"); assert.strictEqual(allSnap(), before);
  const logSheet = sheet("ActivityLog"), og = ss.getSheetByName; ss.getSheetByName = n => n === "ActivityLog" ? null : og(n);
  const r2 = approve(s8); ss.getSheetByName = og; assert.strictEqual(r2.ok, true); assert.strictEqual(cell(s8, "Status"), "APPROVED"); restore(s8); assert.ok(logSheet);
});
check("a decision on a suggestion whose group has changed since (stale Base Version) is recorded as APPROVED but the group is not touched", () => {
  const gs = sheet("ResearchGroups"), v = gs.cells[1][14]; gs.cells[1][14] = Number(v) + 1; const groupAfterBump = JSON.stringify(gs.cells);
  assert.strictEqual(aDetail(T, s8).suggestion.needsFreshReview, true);
  const r = approve(s8); assert.strictEqual(r.ok, true); assert.strictEqual(r.status, "APPROVED"); assert.strictEqual(JSON.stringify(gs.cells), groupAfterBump);
  gs.cells[1][14] = v; restore(s8); sheet("ActivityLog").cells.pop(); assert.strictEqual(officialSnap(), OFFICIAL0);
});

/* req 6: rejection still works, alongside approvals */
check("req 6: rejection is preserved: REJECT (with and without a note) still gives REJECTED + date + note; a note is stored only for a rejection", () => {
  const r = decide(T, s3, "REJECT", { note: "Not enough detail." });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.status, "REJECTED"); assert.strictEqual(r.note, "Not enough detail."); assert.strictEqual(r.message, "Suggestion " + s3 + " was rejected with your note. The group's record was not changed.");
  assert.strictEqual(cell(s3, "Decision Note"), "Not enough detail."); assert.ok(isDate(cell(s3, "Decided At")));
  const r2 = decide(T, s4, "REJECT"); assert.strictEqual(r2.status, "REJECTED"); assert.strictEqual(cell(s4, "Decision Note"), "");
  assert.strictEqual(decide(T, s3, "REJECT", { note: "again" }).error.code, "ALREADY_DECIDED"); assert.strictEqual(decide(T, s3, "APPROVE").error.code, "ALREADY_DECIDED");
  assert.strictEqual(decide(T, s5, "REJECT", { note: "x".repeat(301) }).error.code, "BAD_REQUEST");
  assert.strictEqual(officialSnap(), OFFICIAL0); assert.strictEqual(cell(s3, "Decision Note"), "Not enough detail.");
  const rl = logRows().filter(x => x[1] === "SUGGESTION_REJECTED"); assert.strictEqual(rl.length, 2); assert.ok(!JSON.stringify(rl).includes("Not enough detail"));
});
check("what others see: the public tracker shows APPROVED / REJECTED (never the note); the approver list keeps only the PENDING ones; the detail shows the status", () => {
  const t = ctx.doGet({ parameter: { action: "suggestions" } }).getContent(), list = JSON.parse(t).suggestions;
  assert.strictEqual(list.filter(s => s.suggestionId === s1)[0].status, "APPROVED"); assert.strictEqual(list.filter(s => s.suggestionId === s3)[0].status, "REJECTED"); assert.ok(!t.includes("Not enough detail"));
  const pending = aList(T).suggestions.map(s => s.suggestionId); assert.ok(!pending.includes(s1) && !pending.includes(s3) && !pending.includes(s4) && pending.includes(s2));
  assert.ok(JSON.stringify(aDetail(T, s1)).includes("APPROVED"));
});
check("replies never contain the token, the password, a Request ID or suggestion text; errors name no sheet or column", () => {
  const T8 = login(); const reqId = cell(s1, "Request ID"); const outs = [];
  [s1, s2, "S-99999"].forEach(id => outs.push(ctx.doPost({ postData: { contents: JSON.stringify({ action: "decide", requestId: rid(), token: T8, suggestionId: id, decision: "APPROVE" }) } }).getContent()));
  outs.push(ctx.doPost({ postData: { contents: JSON.stringify({ action: "decide", requestId: rid(), token: "x", suggestionId: s1, decision: "APPROVE" }) } }).getContent());
  outs.forEach(o => [T8, TEST_PASSWORD, reqId, SECRET_CHANGE, SECRET_WHY, "Suggestions", "Decision Note", "ResearchGroups", "\n    at "].forEach(x => assert.ok(!o.includes(x), x)));
  restore(s2); sheet("ActivityLog").cells.pop();
});
check("Step 6B still works after approvals: a new suggestion is saved as PENDING with the next number", () => {
  const r = send({ type: "COMMENT", field: "comments", proposedChange: "A fresh comment after approvals", explanation: "Checking that submitting still works." });
  assert.strictEqual(r.ok, true); assert.strictEqual(cell(r.suggestionId, "Status"), "PENDING"); assert.strictEqual(r.suggestionId, "S-" + String(ids.length + 1).padStart(5, "0"));
});

const code = fs.readFileSync(path.join(__dirname, "..", "apps-script", "Decide.gs"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
check("Decide.gs (static): token check first and again under the lock; official tabs, Version and the list cache never named; Status written last; PENDING-only inside the lock", () => {
  const body = code.slice(code.indexOf("function approverDecide_(body) {") + "function approverDecide_(body) {".length).trim();
  assert.ok(body.startsWith("approverRequireToken_(body && body.token);")); assert.strictEqual((code.match(/approverRequireToken_\(/g) || []).length, 2);
  assert.ok(code.indexOf("waitLock") < code.lastIndexOf("approverRequireToken_(") && code.indexOf("waitLock") < code.indexOf("readSuggestionRows_("));
  assert.ok(!/GROUPS_SHEET_NAME|MEMBERS_SHEET_NAME|CONFIG_SHEET_NAME|SOURCE_SHEET_NAME|LIST_CACHE|CacheService|ResearchGroups|Members|Form Responses|Version|Updated At/.test(code));
  assert.ok(code.indexOf("decidedCell.setValues([[now]])") < code.indexOf("statusCell.setValues([[newStatus]])")); assert.ok(/current !== "PENDING"/.test(code));
});

console.log("\n" + passed + " checks passed (simulation only; not real Google Apps Script).");
