/*
 * Step 7B simulation: the protected approver actions "approverList" and "approverDetail" (apps-script/Review.gs) against IN-MEMORY
 * imitations of Google's Sheets, Script properties and Script cache. The real Step 4 migration, real Step 6B suggestions and the real
 * Step 7A login are run first. Proves the LOGIC: nothing is returned (and no sheet is even read) without a valid token, the token is
 * checked on every call, the data is correct, damaged rows are handled, and nothing is ever written. Not a test of the real web app.
 * The password is a TEST value; the real one is never in this repository.
 *
 *   node tests/step7b-review-simulation.js
 */
"use strict";
const assert = require("assert");
const { freshDatabase, FakeCache, FakeProperties, callList } = require("./lib/fake-sheets");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("PASS  " + name); }

const TEST_PASSWORD = "Test-Only-Passphrase-4821";
const SECRET_CHANGE = "SECRET-PROPOSED-TOPIC about malaria in Kigali", SECRET_WHY = "SECRET-EXPLANATION the topic changed after the defence";
const H = ["Suggestion ID", "Request ID", "Group ID", "Type", "Target Member ID", "Field", "Old Value", "New Value", "Base Version", "Status", "Submitted At", "Decided At", "Decision Note"];

const cache = new FakeCache();
const props = new FakeProperties({ APPROVER_PASSWORD: TEST_PASSWORD });
const { ss, ctx } = freshDatabase({ cache, props });
ctx.Utilities.sleep = () => {};
ctx.runMigration();
const list0 = callList(ctx);
const G = list0.groups[0], G2 = list0.groups[1];
const M = G.members.filter(m => !m.isLeader)[0] || G.members[0];

const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
const raw = body => ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent();
let n = 0;
const rid = () => "req-" + String(++n).padStart(6, "0") + "-abcdef";
const login = () => post({ action: "unlock", requestId: rid(), password: TEST_PASSWORD }).token;
const TOKEN = login();
const aList = (token) => post({ action: "approverList", requestId: rid(), token: token });
const aDetail = (token, id) => post({ action: "approverDetail", requestId: rid(), token: token, suggestionId: id });
const send = over => post(Object.assign({ action: "suggest", requestId: rid(), type: "TOPIC", groupId: G.groupId, baseVersion: G.version, targetMemberId: null, field: "topic",
  proposedChange: SECRET_CHANGE, explanation: SECRET_WHY }, over || {}));

// Real suggestions through the real endpoint (6B).
const s1 = send();                                                                                                   // TOPIC
const s2 = send({ type: "COMMENT", field: "comments", proposedChange: "Comment text one two three", explanation: "A good reason for the comment." });
const s3 = send({ type: "SUPERVISOR", field: "supervisor", proposedChange: "Dr. New Person, new.person@example.org", explanation: "The supervisor changed this term." });
const s4 = send({ type: "MEMBER_CORRECT", field: "member", targetMemberId: M.memberId, proposedChange: "Correct spelling: SHAKA Pascal", explanation: "The name was misspelt on the form." });
const s5 = send({ type: "MEMBER_REMOVE", field: "member", targetMemberId: M.memberId, proposedChange: "", explanation: "This member left the programme." });
const s6 = send({ type: "MEMBER_ADD", field: "member", proposedChange: "Jane DOE, 222009999", explanation: "A new member joined the group." });
const s7 = send({ groupId: G2.groupId, baseVersion: G2.version, proposedChange: "Another group topic about nutrition", explanation: "Second group wants a clearer topic." });
[s1, s2, s3, s4, s5, s6, s7].forEach(s => assert.strictEqual(s.ok, true, JSON.stringify(s)));

const sug = ss.getSheetByName("Suggestions");
const rowOf = id => { for (let i = 1; i < sug.cells.length; i++) if (sug.cells[i] && sug.cells[i][0] === id) return i; throw new Error("no row " + id); };
const setCell = (id, header, v) => { sug.cells[rowOf(id)][H.indexOf(header)] = v; };
const getCell = (id, header) => sug.cells[rowOf(id)][H.indexOf(header)];
const snapshot = () => ss.snapshot();

// Count how often the spreadsheet is opened / a tab is read, to prove nothing is read without a token.
let reads = 0;
const origGet = ss.getSheetByName.bind(ss);
ss.getSheetByName = name => { reads++; return origGet(name); };

check("a valid login gives a token; the suggestions exist as PENDING (set-up for the checks below)", () => {
  assert.match(TOKEN, /^[0-9a-f]{64}$/);
  assert.strictEqual(sug.getLastRow(), 8);
});

/* ------------------------- no token, no data ------------------------- */

const BAD_TOKENS = [
  ["missing", undefined], ["empty", ""], ["null", null], ["a number", 12345], ["an object", { a: 1 }], ["an array", [TOKEN]], ["too short", "abc"],
  ["right shape, never issued", "a".repeat(64)], ["upper case of a real token", TOKEN.toUpperCase()], ["real token plus a space", TOKEN + " "], ["real token cut short", TOKEN.slice(0, 63)],
  ["the password instead of a token", TEST_PASSWORD]
];

check("every invalid token is refused with UNAUTHORIZED by BOTH actions, and no sheet is even read", () => {
  BAD_TOKENS.forEach(pair => {
    ["approverList", "approverDetail"].forEach(action => {
      reads = 0;
      const r = post({ action: action, requestId: rid(), token: pair[1], suggestionId: s1.suggestionId });
      assert.strictEqual(r.ok, false, pair[0] + " " + action); assert.strictEqual(r.error.code, "UNAUTHORIZED", pair[0] + " " + action);
      assert.strictEqual(r.error.message, "Your approver session has ended. Please log in again.");
      assert.deepStrictEqual(Object.keys(r).sort(), ["error", "ok"]);
      assert.strictEqual(reads, 0, pair[0] + " " + action + " must not touch any sheet");
    });
  });
});

check("no token field at all (both actions, also with an empty body): UNAUTHORIZED, nothing read", () => {
  ["approverList", "approverDetail"].forEach(action => {
    reads = 0;
    const r = post({ action: action }); assert.strictEqual(r.error.code, "UNAUTHORIZED"); assert.strictEqual(reads, 0);
  });
});

check("the token is checked BEFORE the request is validated (a bad suggestion ID without a token is UNAUTHORIZED, not BAD_REQUEST / NOT_FOUND)", () => {
  assert.strictEqual(post({ action: "approverDetail", suggestionId: "nonsense" }).error.code, "UNAUTHORIZED");
  assert.strictEqual(post({ action: "approverDetail", suggestionId: "S-99999" }).error.code, "UNAUTHORIZED");
});

check("a refusal carries no suggestion text, no ID, no count", () => {
  const out = [raw({ action: "approverList" }), raw({ action: "approverDetail", suggestionId: s1.suggestionId }), raw({ action: "approverList", token: "b".repeat(64) })].join("\n");
  [SECRET_CHANGE, SECRET_WHY, s1.suggestionId, "pendingTotal", "suggestions", G.groupId, "PENDING"].forEach(x => assert.ok(!out.includes(x), x));
});

check("a token that was logged out is refused at once (both actions)", () => {
  const t = login();
  assert.strictEqual(aList(t).ok, true);
  post({ action: "approverLogout", token: t });
  assert.strictEqual(aList(t).error.code, "UNAUTHORIZED"); assert.strictEqual(aDetail(t, s1.suggestionId).error.code, "UNAUTHORIZED");
});

check("a token that expired (dropped from the cache) is refused", () => {
  const t = login();
  assert.strictEqual(aDetail(t, s1.suggestionId).ok, true);
  Object.keys(cache.store).forEach(k => { delete cache.store[k]; });
  assert.strictEqual(aList(t).error.code, "UNAUTHORIZED"); assert.strictEqual(aDetail(t, s1.suggestionId).error.code, "UNAUTHORIZED");
  assert.strictEqual(aList(TOKEN).error.code, "UNAUTHORIZED");           // the main test token is gone too: log in again
  global.__TOKEN2 = login();
});
const T = global.__TOKEN2;

check("the token is re-checked on EVERY call (a token removed between two calls stops the second one)", () => {
  const t = login();
  assert.strictEqual(aList(t).ok, true); assert.strictEqual(aList(t).ok, true); assert.strictEqual(aDetail(t, s1.suggestionId).ok, true);
  cache.remove("AT_" + ctx.approverSha256Hex_(t));
  assert.strictEqual(aList(t).ok, false); assert.strictEqual(aDetail(t, s1.suggestionId).ok, false);
});

check("GET cannot reach either action, with or without a token in the URL", () => {
  [{ action: "approverList" }, { action: "approverDetail", suggestionId: s1.suggestionId }, { action: "approverlist", token: T }, { action: "approverDetail", token: T, suggestionId: s1.suggestionId }, { action: "decide", token: T }].forEach(p => {
    const out = ctx.doGet({ parameter: p }).getContent();
    const r = JSON.parse(out); assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "UNKNOWN_ACTION");
    assert.ok(!out.includes(SECRET_CHANGE) && !out.includes(s1.suggestionId));
  });
});

check("the public actions still show no proposed text, even to a logged-in browser (action=suggestions has no token mode)", () => {
  const out = ctx.doGet({ parameter: { action: "suggestions", token: T } }).getContent();
  assert.ok(!out.includes(SECRET_CHANGE) && !out.includes(SECRET_WHY));
});

/* ------------------------------- the list ------------------------------- */

check("approverList with a valid token: ok, pendingTotal 7, seven rows, exactly six fields each, newest data not truncated", () => {
  const r = aList(T);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.pendingTotal, 7); assert.strictEqual(r.truncated, false); assert.strictEqual(r.suggestions.length, 7);
  assert.deepStrictEqual(Object.keys(r).sort(), ["approvedUnapplied", "approvedUnappliedTotal", "generatedAt", "ok", "pendingTotal", "suggestions", "truncated"]   /* Step 12B4 added the two approvedUnapplied keys */);
  r.suggestions.forEach(s => { assert.deepStrictEqual(Object.keys(s).sort(), ["groupId", "groupTopic", "status", "submittedAt", "suggestionId", "type"]); assert.strictEqual(s.status, "PENDING"); });
});

check("the list holds no proposed change, no explanation, no Request ID, no member, no old value", () => {
  const out = raw({ action: "approverList", token: T });
  [SECRET_CHANGE, SECRET_WHY, "req-0", "Request ID", "Old Value", "New Value", "proposedChange", "explanation", "targetMemberId"].forEach(x => assert.ok(!out.includes(x), x));
});

check("oldest first (by submission time, then by number)", () => {
  const ids = aList(T).suggestions.map(s => s.suggestionId);
  assert.deepStrictEqual(ids, [s1, s2, s3, s4, s5, s6, s7].map(s => s.suggestionId));
  setCell(s7.suggestionId, "Submitted At", new Date(Date.UTC(2020, 0, 1)));
  setCell(s1.suggestionId, "Submitted At", new Date(Date.UTC(2030, 0, 1)));
  const re = aList(T).suggestions.map(s => s.suggestionId);
  assert.strictEqual(re[0], s7.suggestionId); assert.strictEqual(re[re.length - 1], s1.suggestionId);
  setCell(s7.suggestionId, "Submitted At", new Date()); setCell(s1.suggestionId, "Submitted At", new Date());
});

check("only PENDING rows are listed and counted; approved and rejected are not", () => {
  setCell(s2.suggestionId, "Status", "APPROVED"); setCell(s3.suggestionId, "Status", "REJECTED");
  const r = aList(T);
  assert.strictEqual(r.pendingTotal, 5); assert.strictEqual(r.suggestions.length, 5);
  assert.ok(!r.suggestions.some(s => [s2.suggestionId, s3.suggestionId].includes(s.suggestionId)));
  setCell(s2.suggestionId, "Status", "PENDING"); setCell(s3.suggestionId, "Status", "PENDING");
  assert.strictEqual(aList(T).pendingTotal, 7);
});

check("the count is zero and the list empty when nothing is pending", () => {
  const was = [s1, s2, s3, s4, s5, s6, s7].map(s => [s.suggestionId, getCell(s.suggestionId, "Status")]);
  was.forEach(p => setCell(p[0], "Status", "APPROVED"));
  const r = aList(T); assert.strictEqual(r.ok, true); assert.strictEqual(r.pendingTotal, 0); assert.deepStrictEqual(r.suggestions, []);
  was.forEach(p => setCell(p[0], "Status", p[1]));
});

check("the group topic is shown in the list as a label (shortened when very long)", () => {
  const long = "T".repeat(400);
  const old = ss.getSheetByName("ResearchGroups").cells[1][6];
  ss.getSheetByName("ResearchGroups").cells[1][6] = long;
  const r = aList(T).suggestions.filter(s => s.groupId === G.groupId)[0];
  assert.ok(r.groupTopic.length <= 160 && r.groupTopic.endsWith("…"));
  ss.getSheetByName("ResearchGroups").cells[1][6] = old;
});

check("a list longer than 300 is cut to the oldest 300 but the count stays the true total", () => {
  const rowsBefore = sug.cells.length;
  for (let i = 0; i < 310; i++) {
    const id = "S-" + String(1000 + i).padStart(5, "0");
    sug.cells.push([id, "bulk-req-" + String(i).padStart(6, "0"), G.groupId, "TOPIC", "", "topic", "{}", JSON.stringify({ proposedChange: "bulk " + i, explanation: "bulk" }), G.version, "PENDING", new Date(Date.UTC(2026, 5, 1) + i * 1000), "", ""]);
  }
  const r = aList(T);
  assert.strictEqual(r.pendingTotal, 317); assert.strictEqual(r.suggestions.length, 300); assert.strictEqual(r.truncated, true);
  sug.cells.length = rowsBefore;
  assert.strictEqual(aList(T).pendingTotal, 7);
});

/* ------------------------------- the detail ------------------------------- */

check("approverDetail (TOPIC): proposed change, explanation, what the record says now, version, status, date", () => {
  const r = aDetail(T, s1.suggestionId); assert.strictEqual(r.ok, true);
  const s = r.suggestion;
  assert.strictEqual(s.suggestionId, s1.suggestionId); assert.strictEqual(s.groupId, G.groupId); assert.strictEqual(s.type, "TOPIC"); assert.strictEqual(s.status, "PENDING");
  assert.strictEqual(s.proposedChange, SECRET_CHANGE); assert.strictEqual(s.explanation, SECRET_WHY);
  assert.deepStrictEqual(s.current, [{ label: "Topic", value: G.topic.replace(/\s+/g, " ").trim() }]);
  assert.strictEqual(s.baseVersion, G.version); assert.strictEqual(s.currentVersion, G.version); assert.strictEqual(s.needsFreshReview, false);
  assert.match(s.submittedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/); assert.strictEqual(s.groupMissing, false);
});

check("detail never contains the Request ID, Decision Note, or other columns", () => {
  const out = raw({ action: "approverDetail", token: T, suggestionId: s1.suggestionId });
  ["req-0", "Request ID", "Decision", "Decided", "requestId"].forEach(x => assert.ok(!out.includes(x), x));
  assert.deepStrictEqual(Object.keys(JSON.parse(out).suggestion).sort(),
    ["applied", "atSubmission", "baseVersion", "current", "currentVersion", "explanation", "groupId", "groupMissing", "groupTopic", "needsFreshReview", "proposedChange", "status", "submittedAt", "suggestionId", "type"]);
});

check("the CURRENT value is read live from the sheet, not from the stored Old Value", () => {
  const sheet = ss.getSheetByName("ResearchGroups");
  const old = sheet.cells[1][6];
  sheet.cells[1][6] = "Live topic changed directly in the sheet";
  assert.deepStrictEqual(aDetail(T, s1.suggestionId).suggestion.current, [{ label: "Topic", value: "Live topic changed directly in the sheet" }]);
  sheet.cells[1][6] = old;
});

check("COMMENT, SUPERVISOR, MEMBER_CORRECT, MEMBER_REMOVE and MEMBER_ADD each show the right current record", () => {
  assert.deepStrictEqual(aDetail(T, s2.suggestionId).suggestion.current.map(x => x.label), ["Group comments"]);
  const sup = aDetail(T, s3.suggestionId).suggestion.current; assert.deepStrictEqual(sup.map(x => x.label), ["Name", "Email", "Phone", "Status"]);
  assert.strictEqual(sup[0].value, G.supervisor.name.replace(/\s+/g, " ").trim());
  const mc = aDetail(T, s4.suggestionId).suggestion; assert.deepStrictEqual(mc.current.map(x => x.label), ["Name", "Reg. number", "Status"]);
  assert.strictEqual(mc.current[0].value, M.name.replace(/\s+/g, " ").trim()); assert.strictEqual(mc.current[2].value, "Active member");
  const mr = aDetail(T, s5.suggestionId).suggestion; assert.strictEqual(mr.proposedChange, ""); assert.strictEqual(mr.current[0].value, M.name.replace(/\s+/g, " ").trim());
  const ma = aDetail(T, s6.suggestionId).suggestion; assert.deepStrictEqual(ma.current.map(x => x.label), ["Current members"]);
  assert.strictEqual(ma.current[0].value.split("\n").length, G.members.length); assert.ok(ma.current[0].value.startsWith("1. "));
});

check("a member who was removed since is shown as 'Already removed'; one that no longer exists is said so", () => {
  const msheet = ss.getSheetByName("Members");
  const row = msheet.cells.findIndex(r => r && r[0] === M.memberId);
  const was = msheet.cells[row][6]; msheet.cells[row][6] = "FALSE";
  assert.strictEqual(aDetail(T, s4.suggestionId).suggestion.current.filter(x => x.label === "Status")[0].value, "Already removed");
  msheet.cells[row][6] = was;
  const id = msheet.cells[row][0]; msheet.cells[row][0] = "M-77777";
  assert.match(aDetail(T, s4.suggestionId).suggestion.current[0].value, /not in the group's record/);
  msheet.cells[row][0] = id;
});

check("'needs fresh review': the group's Version moved on since the suggestion (and what it said then is shown)", () => {
  const gs = ss.getSheetByName("ResearchGroups");
  const was = gs.cells[1][14]; gs.cells[1][14] = Number(was) + 1;
  const s = aDetail(T, s1.suggestionId).suggestion;
  assert.strictEqual(s.needsFreshReview, true); assert.strictEqual(s.baseVersion, Number(was)); assert.strictEqual(s.currentVersion, Number(was) + 1);
  assert.strictEqual(s.atSubmission.length, 1); assert.strictEqual(s.atSubmission[0].label, "Topic");
  gs.cells[1][14] = was;
  assert.strictEqual(aDetail(T, s1.suggestionId).suggestion.needsFreshReview, false);
});

check("a suggestion whose group has gone: groupMissing, needsFreshReview, no crash", () => {
  const was = getCell(s1.suggestionId, "Group ID"); setCell(s1.suggestionId, "Group ID", "RG-9999");
  const r = aDetail(T, s1.suggestionId); assert.strictEqual(r.ok, true);
  assert.strictEqual(r.suggestion.groupMissing, true); assert.strictEqual(r.suggestion.needsFreshReview, true); assert.strictEqual(r.suggestion.currentVersion, null); assert.strictEqual(r.suggestion.groupTopic, "");
  assert.strictEqual(aList(T).suggestions.filter(s => s.suggestionId === s1.suggestionId)[0].groupTopic, "");
  setCell(s1.suggestionId, "Group ID", was);
});

check("a New Value cell that is not JSON is shown as the proposed change; empty cells give empty text", () => {
  const was = getCell(s2.suggestionId, "New Value");
  setCell(s2.suggestionId, "New Value", "just some plain words");
  let s = aDetail(T, s2.suggestionId).suggestion; assert.strictEqual(s.proposedChange, "just some plain words"); assert.strictEqual(s.explanation, "");
  setCell(s2.suggestionId, "New Value", "");
  s = aDetail(T, s2.suggestionId).suggestion; assert.strictEqual(s.proposedChange, ""); assert.strictEqual(s.explanation, "");
  setCell(s2.suggestionId, "New Value", "[1,2]"); assert.strictEqual(aDetail(T, s2.suggestionId).ok, true);
  setCell(s2.suggestionId, "New Value", was);
});

check("invisible characters are removed, line breaks kept, very long text cut at 2000", () => {
  const was = getCell(s2.suggestionId, "New Value");
  setCell(s2.suggestionId, "New Value", JSON.stringify({ proposedChange: "Line one\u200b\r\nLine two\u00ad", explanation: "E".repeat(5000) }));
  const s = aDetail(T, s2.suggestionId).suggestion;
  assert.strictEqual(s.proposedChange, "Line one\nLine two"); assert.strictEqual(s.explanation.length, 2000); assert.ok(s.explanation.endsWith("…"));
  setCell(s2.suggestionId, "New Value", was);
});

check("a decided suggestion can still be viewed and shows its status (nothing here changes it)", () => {
  setCell(s3.suggestionId, "Status", "REJECTED");
  const s = aDetail(T, s3.suggestionId).suggestion; assert.strictEqual(s.status, "REJECTED");
  setCell(s3.suggestionId, "Status", "PENDING");
});

check("bad suggestion IDs: BAD_REQUEST (not a number, wrong shape, array, missing); unknown ID: NOT_FOUND", () => {
  ["", "nonsense", "s-00001", "S-1", "S-00001 ", "../S-00001", "S-00001; DROP", 5].forEach(v => {
    const r = aDetail(T, v);
    if (v === "S-00001 ") { assert.strictEqual(r.ok, true); return; }              // surrounding spaces are trimmed
    assert.strictEqual(r.error.code, "BAD_REQUEST", JSON.stringify(v));
  });
  assert.strictEqual(post({ action: "approverDetail", token: T }).error.code, "BAD_REQUEST");
  assert.strictEqual(post({ action: "approverDetail", token: T, suggestionId: ["S-00001"] }).error.code, "BAD_REQUEST");
  assert.strictEqual(aDetail(T, "S-99999").error.code, "NOT_FOUND");
});

check("damaged rows are left out (bad ID, duplicate ID, unknown status) and never counted", () => {
  sug.cells.push(["BAD", "x-req-000001", G.groupId, "TOPIC", "", "topic", "{}", "{}", 1, "PENDING", new Date(), "", ""]);
  sug.cells.push([s1.suggestionId, "x-req-000002", G.groupId, "TOPIC", "", "topic", "{}", JSON.stringify({ proposedChange: "DUPLICATE-ROW-TEXT", explanation: "x" }), 1, "PENDING", new Date(), "", ""]);
  sug.cells.push(["S-88888", "x-req-000003", G.groupId, "TOPIC", "", "topic", "{}", "{}", 1, "MAYBE", new Date(), "", ""]);
  const r = aList(T); assert.strictEqual(r.pendingTotal, 7);
  assert.ok(!raw({ action: "approverDetail", token: T, suggestionId: s1.suggestionId }).includes("DUPLICATE-ROW-TEXT"));
  assert.strictEqual(aDetail(T, "S-88888").error.code, "NOT_FOUND");
  sug.cells.length -= 3;
});

check("a sheet with wrong headers: DATABASE_UNAVAILABLE (a clear message, no data), only for a logged-in approver", () => {
  const gs = ss.getSheetByName("ResearchGroups"); const h = gs.cells[0][0]; gs.cells[0][0] = "Wrong";
  const r = aList(T); assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "DATABASE_UNAVAILABLE"); assert.ok(!JSON.stringify(r).includes("Wrong"));
  assert.strictEqual(aDetail(T, s1.suggestionId).error.code, "DATABASE_UNAVAILABLE");
  assert.strictEqual(post({ action: "approverList" }).error.code, "UNAUTHORIZED");
  gs.cells[0][0] = h;
});

/* ----------------------- read only, no cache, no side effects ----------------------- */

check("both actions are READ ONLY: no cell, format or tab is written, whatever is asked", () => {
  const before = snapshot();
  ss.sheets.forEach(s => { s.writes = 0; });
  for (let i = 0; i < 3; i++) { aList(T); [s1, s2, s3, s4, s5, s6, s7].forEach(s => aDetail(T, s.suggestionId)); }
  aDetail(T, "S-99999"); aDetail(T, "bad"); aList("nope");
  assert.strictEqual(ss.allWrites(), 0); assert.strictEqual(snapshot(), before);
  [s1, s2, s3, s4, s5, s6, s7].forEach(s => assert.strictEqual(getCell(s.suggestionId, "Status"), "PENDING"));
});

check("parameters in the request cannot change a status or a record (decision, status, decide, approve)", () => {
  const before = snapshot();
  const r = post({ action: "approverDetail", token: T, suggestionId: s1.suggestionId, decision: "APPROVED", status: "APPROVED", decide: "APPROVED", note: "x" });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.suggestion.status, "PENDING");
  const l = post({ action: "approverList", token: T, status: "APPROVED", all: true }); assert.strictEqual(l.ok, true); assert.strictEqual(l.suggestions.every(s => s.status === "PENDING"), true);
  assert.strictEqual(snapshot(), before);
});

check("(Step 8B) 'approve' and 'reject' are not actions, and decide refuses a malformed decision (APPROVED instead of APPROVE); nothing changes", () => {
  const before = snapshot();
  ["approve", "reject"].forEach(a => { const r = post({ action: a, token: T, suggestionId: s1.suggestionId, decision: "APPROVED", requestId: rid() }); assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "UNKNOWN_ACTION"); });
  const d = post({ action: "decide", token: T, suggestionId: s1.suggestionId, decision: "APPROVED", requestId: rid() }); assert.strictEqual(d.ok, false); assert.strictEqual(d.error.code, "BAD_REQUEST");
  assert.strictEqual(snapshot(), before);
});

check("the approver actions write NOTHING to the shared cache (no list cache, no suggestion data); only logins add tokens", () => {
  const putsBefore = cache.puts.length, keysBefore = Object.keys(cache.store).sort().join(",");
  aList(T); [s1, s2, s3].forEach(s => aDetail(T, s.suggestionId)); aList("d".repeat(64)); aDetail(T, "S-99999");
  assert.strictEqual(cache.puts.length, putsBefore); assert.strictEqual(Object.keys(cache.store).sort().join(","), keysBefore);
  assert.ok(!JSON.stringify(cache.store).includes(SECRET_CHANGE) && !JSON.stringify(cache.store).includes(SECRET_WHY));
  Object.keys(cache.store).forEach(k => assert.ok(k.startsWith("AT_") || k.startsWith("RT_") || /list/i.test(k), k));   // tokens and the PUBLIC list cache only
});

check("the public list cache is not used to serve approver data: a public list call never contains suggestion text", () => {
  const pub = JSON.stringify(callList(ctx)) + ctx.doGet({ parameter: { action: "suggestions" } }).getContent();
  assert.ok(!pub.includes(SECRET_CHANGE) && !pub.includes(SECRET_WHY));
});

check("the approver token and password never reach a sheet, the property store or the log by way of these actions", () => {
  const logs = []; ctx.console = { log: m => logs.push(String(m)), error: m => logs.push(String(m)) };
  aList(T); aDetail(T, s1.suggestionId); aList("c".repeat(64));
  const others = Object.assign({}, props.store); delete others.APPROVER_PASSWORD;                       // the password property itself is where it belongs
  const all = snapshot() + JSON.stringify(others) + logs.join("\n");
  assert.ok(!all.includes(T) && !all.includes(TEST_PASSWORD));
});

check("public actions are unchanged: ping, list and suggestions work with no login", () => {
  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { action: "ping" } }).getContent()).ok, true);
  assert.strictEqual(callList(ctx).ok, true);
  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { action: "suggestions" } }).getContent()).counts.pending, 7);
});

console.log("\n" + passed + " checks passed (simulation only; not real Google Apps Script).");
