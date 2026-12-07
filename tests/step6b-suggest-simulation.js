/*
 * Step 6B simulation: POST action "suggest" (apps-script/Suggest.gs) against an IN-MEMORY imitation of Google Sheets.
 * The real Step 4 migration is run first (12 groups / 48 members). This proves the LOGIC of the endpoint and that official
 * records are never written. It does not replace a test against the real deployed web app.
 *
 *   node tests/step6b-suggest-simulation.js
 */
"use strict";
const noPending = g => Object.assign({}, g, { pendingSuggestions: 0, pendingCount: 0 });   // Stage 2: the list also carries a live pending-suggestion count; these checks are about the official records
const assert = require("assert");
const { freshDatabase, callList } = require("./lib/fake-sheets");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("PASS  " + name); }

const { ss, ctx } = freshDatabase();
ctx.runMigration();
const list0 = callList(ctx);
const G = list0.groups[0], G2 = list0.groups[1];                 // RG-0001 and RG-0006
const M = G.members[1], LEADER = G.members[0];
const sug = ss.getSheetByName("Suggestions"), log = ss.getSheetByName("ActivityLog");
const H = ["Suggestion ID", "Request ID", "Group ID", "Type", "Target Member ID", "Field", "Old Value", "New Value", "Base Version", "Status", "Submitted At", "Decided At", "Decision Note"];
const rows = () => sug.cells.slice(1).filter(r => r && r.some(v => v !== "" && v != null));
const rec = r => Object.fromEntries(H.map((h, i) => [h, r[i]]));
const OFFICIAL = ["ResearchGroups", "Members", "Config", "Form Responses 1"];
const officialSnap = () => OFFICIAL.map(n => ss.getSheetByName(n).snapshot()).join("|");
const officialWrites = () => OFFICIAL.reduce((n, s) => n + ss.getSheetByName(s).writes, 0);
ss.sheets.forEach(s => { s.writes = 0; });
const officialBefore = officialSnap();

let n = 0;
const rid = () => "req-" + String(++n).padStart(6, "0") + "-abcdef";
const valid = (over) => Object.assign({ action: "suggest", requestId: rid(), type: "TOPIC", groupId: G.groupId, baseVersion: G.version, targetMemberId: null, field: "topic",
  proposedChange: "Malaria burden among under-five children in Rwanda", explanation: "The topic was changed after the proposal defence." }, over || {});
const post = body => JSON.parse(ctx.doPost({ postData: { contents: typeof body === "string" ? body : JSON.stringify(body) } }).getContent());
const rowsBefore = () => rows().length;

/* ---------------- a valid suggestion ---------------- */
const b1 = valid();
const r1 = post(b1);
check("valid topic suggestion: ok, S-00001, PENDING, group id, submission date returned", () => {
  assert.strictEqual(r1.ok, true); assert.strictEqual(r1.suggestionId, "S-00001"); assert.strictEqual(r1.status, "PENDING");
  assert.strictEqual(r1.groupId, G.groupId); assert.strictEqual(r1.replayed, false); assert.match(r1.submittedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
});
check("one row is saved in Suggestions with every column filled as designed", () => {
  assert.strictEqual(rows().length, 1);
  const r = rec(rows()[0]);
  assert.strictEqual(r["Suggestion ID"], "S-00001"); assert.strictEqual(r["Request ID"], b1.requestId); assert.strictEqual(r["Group ID"], G.groupId);
  assert.strictEqual(r["Type"], "TOPIC"); assert.strictEqual(r["Target Member ID"], ""); assert.strictEqual(r["Field"], "topic");
  assert.deepStrictEqual(JSON.parse(r["Old Value"]), { topic: G.topic });
  assert.deepStrictEqual(JSON.parse(r["New Value"]), { proposedChange: b1.proposedChange, explanation: b1.explanation });
  assert.strictEqual(r["Base Version"], G.version); assert.strictEqual(r["Status"], "PENDING");
  assert.ok(Object.prototype.toString.call(r["Submitted At"]) === "[object Date]" && Math.abs(Date.now() - r["Submitted At"].getTime()) < 60000);
  assert.strictEqual(r["Decided At"], ""); assert.strictEqual(r["Decision Note"], "");
});
check("an ActivityLog row records the submission (no suggestion text in the log)", () => {
  const last = log.cells.filter(r => r && r[1] === "SUGGESTION_SUBMITTED");
  assert.strictEqual(last.length, 1); assert.strictEqual(last[0][2], "S-00001"); assert.strictEqual(last[0][3], G.groupId); assert.strictEqual(last[0][6], "PENDING");
  assert.ok(!JSON.stringify(last[0]).includes("Malaria"));
});
check("ResearchGroups, Members, Config and Form Responses 1 are byte-identical and received zero writes", () => {
  assert.strictEqual(officialSnap(), officialBefore); assert.strictEqual(officialWrites(), 0);
});
check("action=list is unchanged by a suggestion (same groups, same versions, same text)", () => {
  const l = callList(ctx); assert.deepStrictEqual(l.groups.map(noPending), list0.groups.map(noPending));
});

/* ---------------- idempotency ---------------- */
check("retry with the same requestId replays the original result and adds no row", () => {
  const again = post(b1);
  assert.strictEqual(again.ok, true); assert.strictEqual(again.suggestionId, "S-00001"); assert.strictEqual(again.replayed, true); assert.strictEqual(again.submittedAt, r1.submittedAt);
  assert.strictEqual(rows().length, 1);
});
check("the same requestId for a different group or type is refused (REQUEST_ID_REUSED)", () => {
  const r = post(valid({ requestId: b1.requestId, groupId: G2.groupId, baseVersion: G2.version }));
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "REQUEST_ID_REUSED"); assert.strictEqual(rows().length, 1);
});

/* ---------------- every type ---------------- */
check("all six types save: IDs run S-00002… in order, Field and Target Member ID are right, Old Value is read from the sheet", () => {
  const cases = [
    valid({ type: "MEMBER_ADD", field: "member", proposedChange: "Jane DOE, 222009999" }),
    valid({ type: "MEMBER_REMOVE", field: "member", targetMemberId: M.memberId, proposedChange: "" }),
    valid({ type: "MEMBER_CORRECT", field: "member", targetMemberId: M.memberId, proposedChange: "Correct spelling: SHAKA Pascal" }),
    valid({ type: "SUPERVISOR", field: "supervisor", proposedChange: "Dr. Jane Smith, jane.smith@example.org" }),
    valid({ type: "COMMENT", field: "comments", proposedChange: "Group meets every Tuesday." })
  ];
  cases.forEach((c, i) => { const r = post(c); assert.strictEqual(r.ok, true, JSON.stringify(r)); assert.strictEqual(r.suggestionId, "S-0000" + (i + 2)); });
  const all = rows().map(rec);
  assert.deepStrictEqual(all.map(r => r.Type), ["TOPIC", "MEMBER_ADD", "MEMBER_REMOVE", "MEMBER_CORRECT", "SUPERVISOR", "COMMENT"]);
  assert.deepStrictEqual(all.map(r => r.Field), ["topic", "member", "member", "member", "supervisor", "comments"]);
  assert.strictEqual(all[1]["Old Value"], ""); assert.strictEqual(all[2]["Target Member ID"], M.memberId);
  assert.deepStrictEqual(JSON.parse(all[2]["Old Value"]), { memberId: M.memberId, name: M.name, regNo: M.regNo });
  assert.deepStrictEqual(JSON.parse(all[4]["Old Value"]), { name: G.supervisor.name, email: G.supervisor.email, phone: G.supervisor.phone });
  assert.strictEqual(JSON.parse(all[2]["New Value"]).proposedChange, "");
  assert.ok(all.every(r => r.Status === "PENDING"));
});
check("after 6 suggestions the official tabs are still untouched and the integrity check passes", () => {
  assert.strictEqual(officialSnap(), officialBefore); assert.strictEqual(officialWrites(), 0);
  const integ = ctx.checkDatabaseIntegrity(); assert.strictEqual(integ.ok, true, JSON.stringify(integ.errors));
});

/* ---------------- invalid submissions: nothing is written ---------------- */
const before = () => rowsBefore();
function rejects(name, body, code, field) {
  check("rejected: " + name, () => {
    const n0 = before(), snap = officialSnap(), r = post(body);
    assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.strictEqual(r.error.code, code, JSON.stringify(r));
    if (field) assert.ok(r.error.fields && r.error.fields[field], "field " + field + " " + JSON.stringify(r.error));
    assert.strictEqual(rows().length, n0); assert.strictEqual(officialSnap(), snap);
  });
}
rejects("empty body (no action)", {}, "UNKNOWN_ACTION");
rejects("action only", { action: "suggest" }, "BAD_REQUEST");
rejects("not JSON", "this is not json", "BAD_REQUEST");
rejects("missing requestId", valid({ requestId: undefined }), "BAD_REQUEST");
rejects("short requestId", valid({ requestId: "abc" }), "BAD_REQUEST");
rejects("requestId with bad characters", valid({ requestId: "has space and <b>" }), "BAD_REQUEST");
rejects("baseVersion missing", valid({ baseVersion: undefined }), "BAD_REQUEST");
rejects("baseVersion as text", valid({ baseVersion: "1" }), "BAD_REQUEST");
rejects("baseVersion fractional / zero", valid({ baseVersion: 1.5 }), "BAD_REQUEST");
rejects("no type", valid({ type: "" }), "VALIDATION", "type");
rejects("unknown type", valid({ type: "DELETE_GROUP" }), "VALIDATION", "type");
rejects("old schema type MEMBER_NAME is not accepted from the public form", valid({ type: "MEMBER_NAME" }), "VALIDATION", "type");
rejects("prototype name as type", valid({ type: "constructor" }), "VALIDATION", "type");
rejects("type and field disagree", valid({ field: "comments" }), "VALIDATION", "type");
rejects("no group", valid({ groupId: "" }), "VALIDATION", "group");
rejects("malformed group id", valid({ groupId: "RG-1; DROP" }), "VALIDATION", "group");
rejects("remove without a member", valid({ type: "MEMBER_REMOVE", field: "member", proposedChange: "" }), "VALIDATION", "member");
rejects("correct without a member", valid({ type: "MEMBER_CORRECT", field: "member" }), "VALIDATION", "member");
rejects("member id of the wrong shape", valid({ type: "MEMBER_CORRECT", field: "member", targetMemberId: "x" }), "VALIDATION", "member");
rejects("topic naming a member", valid({ targetMemberId: M.memberId }), "VALIDATION", "member");
rejects("empty proposed change", valid({ proposedChange: "" }), "VALIDATION", "change");
rejects("whitespace-only proposed change", valid({ proposedChange: "   \n\t " }), "VALIDATION", "change");
rejects("invisible characters only", valid({ proposedChange: "\u200B\u200B\u200B\u200B" }), "VALIDATION", "change");
rejects("too-short proposed change", valid({ proposedChange: "ab" }), "VALIDATION", "change");
rejects("symbols-only proposed change", valid({ proposedChange: "!!! ???" }), "VALIDATION", "change");
rejects("proposed change over 1000 characters", valid({ proposedChange: "a".repeat(1001) }), "VALIDATION", "change");
rejects("proposed change that is a number / object", valid({ proposedChange: 12345 }), "VALIDATION", "change");
rejects("proposed change that is an object", valid({ proposedChange: { a: 1 } }), "VALIDATION", "change");
rejects("add a member without a name", valid({ type: "MEMBER_ADD", field: "member", proposedChange: "222009999" }), "VALIDATION", "change");
rejects("empty explanation", valid({ explanation: "" }), "VALIDATION", "reason");
rejects("missing explanation", valid({ explanation: undefined }), "VALIDATION", "reason");
rejects("explanation too short", valid({ explanation: "too short" }), "VALIDATION", "reason");
rejects("explanation without words", valid({ explanation: "1234567890 !!" }), "VALIDATION", "reason");
rejects("explanation over 500 characters", valid({ explanation: "word ".repeat(120) }), "VALIDATION", "reason");
check("a body with several mistakes reports every field at once", () => {
  const r = post(valid({ groupId: "", type: "", proposedChange: "", explanation: "" }));
  assert.deepStrictEqual(Object.keys(r.error.fields).sort(), ["change", "group", "reason", "type"]);
});

/* ---------------- checks against the current record ---------------- */
rejects("group that does not exist", valid({ groupId: "RG-9999" }), "GROUP_NOT_FOUND");
rejects("member of another group", valid({ type: "MEMBER_REMOVE", field: "member", targetMemberId: G2.members[0].memberId, proposedChange: "" }), "MEMBER_NOT_FOUND");
rejects("member id that does not exist", valid({ type: "MEMBER_REMOVE", field: "member", targetMemberId: "M-99999", proposedChange: "" }), "MEMBER_NOT_FOUND");
rejects("topic identical to the current topic (case-insensitive)", valid({ proposedChange: G.topic.toUpperCase() }), "VALIDATION", "change");
rejects("add a member whose registration number is already in the group", valid({ type: "MEMBER_ADD", field: "member", proposedChange: "Someone Else " + LEADER.regNo }), "VALIDATION", "change");
rejects("the same suggestion again with a new requestId (duplicate pending)", valid({ proposedChange: "Malaria burden among under-five children in Rwanda" }), "DUPLICATE");
check("a duplicate is allowed again once the earlier one is no longer PENDING", () => {
  const t = sug.cells[1]; assert.strictEqual(t[0], "S-00001"); t[9] = "REJECTED";
  const r = post(valid({ proposedChange: "Malaria burden among under-five children in Rwanda" }));
  assert.strictEqual(r.ok, true); assert.strictEqual(r.suggestionId, "S-00007");
});

/* ---------------- stale version, removed member ---------------- */
{
  const gs = ss.getSheetByName("ResearchGroups"); const headers = gs.cells[0]; const vi = headers.indexOf("Version");
  const row = gs.cells.findIndex((r, i) => i > 0 && r[0] === G2.groupId);
  check("stale baseVersion is refused (STALE_VERSION) and nothing is written", () => {
    const origV = gs.cells[row][vi]; gs.cells[row][vi] = 2;                                                 // pretend an approval bumped the version
    const n0 = rowsBefore(), r = post(valid({ groupId: G2.groupId, baseVersion: G2.version }));
    assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "STALE_VERSION"); assert.strictEqual(rows().length, n0);
    const ok = post(valid({ groupId: G2.groupId, baseVersion: 2, proposedChange: "A different topic for group two" }));
    assert.strictEqual(ok.ok, true); assert.strictEqual(rec(rows().pop())["Base Version"], 2);
    gs.cells[row][vi] = origV;
  });
  const ms = ss.getSheetByName("Members"); const mh = ms.cells[0]; const mrow = ms.cells.findIndex((r, i) => i > 0 && r[0] === M.memberId);
  check("a member who is no longer active cannot be the target", () => {
    const origA = ms.cells[mrow][mh.indexOf("Active")]; ms.cells[mrow][mh.indexOf("Active")] = "FALSE";
    const n0 = rowsBefore(), r = post(valid({ type: "MEMBER_REMOVE", field: "member", targetMemberId: M.memberId, proposedChange: "" }));
    assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "MEMBER_NOT_FOUND"); assert.strictEqual(rows().length, n0);
    ms.cells[mrow][mh.indexOf("Active")] = origA;
  });
}

/* ---------------- stored text is safe ---------------- */
check("text starting with = is stored as plain text; control and invisible characters are removed; line breaks kept", () => {
  const r = post(valid({ groupId: G2.groupId, baseVersion: G2.version, type: "COMMENT", field: "comments", proposedChange: "=HYPERLINK(\"http://x\",\"y\")\u200B\u0007 line one\n\n\n\nline two  ", explanation: "+SUM(1) because the note was wrong." }));
  assert.strictEqual(r.ok, true);
  const last = rec(rows().pop()), nv = JSON.parse(last["New Value"]);
  assert.strictEqual(nv.proposedChange, "=HYPERLINK(\"http://x\",\"y\") line one\n\nline two");
  assert.strictEqual(sug.formats[8], "@"); assert.strictEqual(sug.formats[2], "@"); assert.strictEqual(sug.formats[7], "@"); assert.strictEqual(sug.formats[11], "yyyy-mm-dd hh:mm:ss");
});
check("extra fields in the body are ignored (nothing else is stored)", () => {
  const r = post(valid({ groupId: G2.groupId, baseVersion: G2.version, type: "TOPIC", proposedChange: "Another topic for group two", status: "APPROVED", Status: "APPROVED", version: 99, suggestionId: "S-99999" }));
  assert.strictEqual(r.ok, true); assert.notStrictEqual(r.suggestionId, "S-99999"); assert.strictEqual(rec(rows().pop())["Status"], "PENDING");
});

/* ---------------- damaged database, lock, limits ---------------- */
check("damaged Suggestions headers: DATABASE_UNAVAILABLE, nothing written, technical detail only in the log", () => {
  const saved = sug.cells[0][3]; sug.cells[0][3] = "Kind"; const n0 = rows().length;
  const r = post(valid({ groupId: G2.groupId, baseVersion: G2.version, proposedChange: "Yet another topic for two" }));
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "DATABASE_UNAVAILABLE"); assert.ok(!/header|Kind|Suggestions/.test(r.error.message.replace("Suggestions cannot", "")));
  sug.cells[0][3] = saved; assert.strictEqual(rows().length, n0);
});
check("damaged ResearchGroups headers: DATABASE_UNAVAILABLE and nothing written", () => {
  const gs = ss.getSheetByName("ResearchGroups"); const saved = gs.cells[0][6]; gs.cells[0][6] = "Subject"; const n0 = rows().length;
  const r = post(valid({ groupId: G2.groupId, baseVersion: G2.version, proposedChange: "Yet another topic for three" }));
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "DATABASE_UNAVAILABLE"); gs.cells[0][6] = saved; assert.strictEqual(rows().length, n0);
});
check("a busy tracker (lock not obtained) answers BUSY and writes nothing; the lock is released after success and after errors", () => {
  let waited = 0, released = 0, fail = false;
  ctx.LockService = { getScriptLock: () => ({ waitLock() { waited++; if (fail) throw new Error("timeout"); }, releaseLock() { released++; } }) };
  fail = true; const n0 = rows().length; const r = post(valid({ groupId: G2.groupId, baseVersion: G2.version, proposedChange: "Topic while busy" }));
  assert.strictEqual(r.error.code, "BUSY"); assert.strictEqual(rows().length, n0);
  fail = false; post(valid({ groupId: G2.groupId, baseVersion: G2.version, proposedChange: "Topic after the busy period" })); post(valid({ groupId: "RG-9999" }));
  assert.strictEqual(waited, 3); assert.strictEqual(released, 2);
});
check("rate limit: at most 20 suggestions in 10 minutes from everyone (RATE_LIMITED), then nothing more is saved", () => {
  let last, saved = 0, i = 0;
  const recent = rows().filter(r => Date.now() - new Date(r[10]).getTime() < 600000).length;
  while (i < 40) { i++; last = post(valid({ type: "COMMENT", field: "comments", groupId: list0.groups[2 + (i % 8)].groupId, baseVersion: list0.groups[2 + (i % 8)].version, proposedChange: "Comment number " + i + " for the group" })); if (!last.ok) break; saved++; }
  assert.strictEqual(last.error.code, "RATE_LIMITED"); assert.strictEqual(recent + saved, 20);
});
check("after the window passes (older Submitted At), saving works again", () => {
  sug.cells.forEach((r, i) => { if (i > 0 && r && Object.prototype.toString.call(r[10]) === "[object Date]") r[10] = new Date(Date.now() - 3600000); });
  const g = list0.groups[3]; const r = post(valid({ groupId: g.groupId, baseVersion: g.version, proposedChange: "A topic after the quiet period" }));
  assert.strictEqual(r.ok, true);
});
check("per-group limit: 25 PENDING suggestions in one group stop further ones (TOO_MANY_PENDING)", () => {
  const g = list0.groups[11]; let ok = 0, r;
  sug.cells.forEach((row, i) => { if (i > 0 && row && Object.prototype.toString.call(row[10]) === "[object Date]") row[10] = new Date(Date.now() - 3600000); });
  for (let i = 0; i < 30; i++) {
    if (i % 15 === 0) sug.cells.forEach((row, k) => { if (k > 0 && row && Object.prototype.toString.call(row[10]) === "[object Date]") row[10] = new Date(Date.now() - 3600000); });
    r = post(valid({ groupId: g.groupId, baseVersion: g.version, type: "COMMENT", field: "comments", proposedChange: "Pending comment " + i + " here" })); if (!r.ok) break; ok++;
  }
  assert.strictEqual(r.error.code, "TOO_MANY_PENDING"); assert.strictEqual(ok, 25);
});

/* ---------------- end state ---------------- */
check("after every test above the approved tabs were never written: byte-identical, zero writes, list unchanged", () => {
  assert.strictEqual(officialSnap(), officialBefore); assert.strictEqual(officialWrites(), 0);
  assert.deepStrictEqual(callList(ctx).groups.map(noPending), list0.groups.map(noPending));
});
console.log("\n" + passed + " checks passed (simulation only; not real Google Sheets).");
