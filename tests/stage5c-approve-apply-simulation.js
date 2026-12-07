/*
 * Stage 5C simulation: Approve = approve AND apply in one locked request. Every change type, every refusal, a forced failure at EVERY write,
 * duplicate requests and the existing protections. Real .gs files against an IN-MEMORY imitation of Google. NOT real Google.
 *   node tests/stage5c-approve-apply-simulation.js
 */
"use strict";
const assert = require("assert"), crypto = require("crypto");
const { freshDatabase, FakeCache, FakeProperties, Range, callList } = require("./lib/fake-sheets");
let passed = 0;
function check(name, fn) { fn(); passed++; console.log("PASS  " + name); }
const PW = "Test-Only-Passphrase-4821";

// forced failures: fail write number `at` (setValues / setNumberFormat / flush); `sticky` keeps failing afterwards
const fault = { at: 0, n: 0, sticky: false };
const tick = () => { if (!fault.at) return; fault.n++; if (fault.sticky ? fault.n >= fault.at : fault.n === fault.at) throw new Error("forced failure"); };
["setValues", "setNumberFormat"].forEach(m => { const real = Range.prototype[m]; Range.prototype[m] = function (a) { tick(); return real.call(this, a); }; });

function world() {
  const cache = new FakeCache(), props = new FakeProperties({ APPROVER_PASSWORD: PW });
  const { ss, ctx } = freshDatabase({ cache, props });
  ctx.Utilities.sleep = () => {}; ctx.runMigration();
  ctx.SpreadsheetApp.flush = tick;
  let n = 0; const rid = () => "req-" + String(++n).padStart(6, "0") + "-abcdef";
  const post = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ requestId: rid() }, b)) } }).getContent());
  const token = post({ action: "unlock", password: PW }).token;
  const group = id => callList(ctx).groups.find(g => g.groupId === id);
  const G = callList(ctx).groups.find(g => g.members.filter(m => !m.isLeader).length >= 1);
  const member = G.members.find(m => !m.isLeader), leader = G.members.find(m => m.isLeader);
  const FIELD = { TOPIC: "topic", COMMENT: "comments", SUPERVISOR: "supervisor", LEADER_CONTACT: "leader" };
  const request = (type, details, extra) => Object.assign({ action: "suggest", type, groupId: G.groupId, baseVersion: group(G.groupId).version, targetMemberId: null,
    field: FIELD[type] || "member", details, explanation: "A good reason for this change." }, extra);
  const suggest = (type, details, extra) => { const r = post(request(type, details, extra)); assert.strictEqual(r.ok, true, JSON.stringify(r)); return r.suggestionId; };
  const approve = (id, t) => post({ action: "decide", token: t === undefined ? token : t, suggestionId: id, decision: "APPROVE" });
  const sheet = nm => ss.getSheetByName(nm);
  // content only: rows blanked by an undo count as absent
  const data = nm => { const rows = sheet(nm).cells.map(r => Array.from(r || [], v => v === undefined ? "" : v)); while (rows.length && rows[rows.length - 1].every(v => v === "")) rows.pop(); return JSON.stringify(rows); };
  const all = () => ["ResearchGroups", "Members", "Suggestions", "ActivityLog", "Config", "Form Responses 1"].map(data).join("|");
  const col = (nm, h) => sheet(nm).cells[0].indexOf(h);
  const row = (nm, id) => sheet(nm).cells.find(r => r && r[0] === id);
  const val = (nm, id, h) => row(nm, id)[col(nm, h)];
  const logFor = id => sheet("ActivityLog").cells.filter(r => r && r[2] === id).map(r => r[1]);
  return { ss, ctx, cache, post, token, rid, G, member, leader, group, request, suggest, approve, sheet, data, all, col, row, val, logFor };
}

const TYPES = {
  TOPIC: { make: w => w.suggest("TOPIC", { topic: "A completely new research topic" }), done: w => assert.strictEqual(w.val("ResearchGroups", w.G.groupId, "Topic"), "A completely new research topic") },
  COMMENT: { make: w => w.suggest("COMMENT", { comment: "A new group comment" }), done: w => assert.strictEqual(w.val("ResearchGroups", w.G.groupId, "Group Comments"), "A new group comment") },
  SUPERVISOR: { make: w => w.suggest("SUPERVISOR", { name: "Dr Ada Example", email: "ada@example.org", phone: "0788 123 456" }), done: w => { assert.strictEqual(w.val("ResearchGroups", w.G.groupId, "Supervisor Name"), "Dr Ada Example"); assert.strictEqual(w.val("ResearchGroups", w.G.groupId, "Supervisor Email"), "ada@example.org"); } },
  LEADER_CONTACT: { make: w => w.suggest("LEADER_CONTACT", { phone: "+250 788 999 000", email: "lead@example.org" }), done: w => assert.strictEqual(w.val("ResearchGroups", w.G.groupId, "Leader Phone"), "+250 788 999 000") },
  MEMBER_CORRECT: { make: w => w.suggest("MEMBER_CORRECT", { name: "Corrected PERSON" }, { targetMemberId: w.member.memberId }), done: w => assert.strictEqual(w.val("Members", w.member.memberId, "Name"), "Corrected PERSON") },
  MEMBER_ADD: { make: w => w.suggest("MEMBER_ADD", { name: "Jane DOE", regNo: "999000111" }), done: w => assert.strictEqual(w.sheet("Members").cells.filter(r => r && r[w.col("Members", "Reg No")] === "999000111").length, 1) },
  MEMBER_REMOVE: { make: w => w.suggest("MEMBER_REMOVE", {}, { targetMemberId: w.member.memberId }), done: w => assert.strictEqual(w.val("Members", w.member.memberId, "Active"), "FALSE") }
};

Object.keys(TYPES).forEach(type => {
  const T = TYPES[type];
  check(type + ": one Approve request applies it, marks it APPROVED, writes both audit rows, leaves readiness alone", () => {
    const w = world(), id = T.make(w), v = w.group(w.G.groupId).version;
    const config = w.data("Config"), form = w.data("Form Responses 1");
    const r = w.approve(id);
    assert.strictEqual(r.ok, true, JSON.stringify(r)); assert.strictEqual(r.status, "APPROVED"); assert.strictEqual(r.recordsChanged, true); assert.strictEqual(r.version, v + 1);
    assert.match(r.message, /was approved and applied: /);
    T.done(w);
    assert.strictEqual(w.val("Suggestions", id, "Status"), "APPROVED"); assert.ok(w.val("Suggestions", id, "Decided At"));
    assert.deepStrictEqual(w.logFor(id), ["SUGGESTION_SUBMITTED", "SUGGESTION_APPROVED", "SUGGESTION_APPLIED"].map((x, i) => i ? x : w.logFor(id)[0]));
    assert.strictEqual(w.data("Config"), config); assert.strictEqual(w.data("Form Responses 1"), form);
    assert.strictEqual(callList(w.ctx).summary.readiness.READY, 0);
    assert.strictEqual(w.post({ action: "approverList", token: w.token }).approvedUnappliedTotal, 0);
  });

  check(type + ": duplicate Approve, Reject and apply requests are refused and write nothing", () => {
    const w = world(), id = T.make(w); assert.strictEqual(w.approve(id).ok, true);
    const before = w.all();
    assert.strictEqual(w.approve(id).error.code, "ALREADY_DECIDED");
    assert.strictEqual(w.post({ action: "decide", token: w.token, suggestionId: id, decision: "REJECT" }).error.code, "ALREADY_DECIDED");
    assert.strictEqual(w.post({ action: "apply", token: w.token, suggestionId: id }).error.code, "ALREADY_APPLIED");
    assert.strictEqual(w.all(), before);
  });

  check(type + ": a failure at ANY single write undoes everything, the suggestion stays PENDING, and a retry succeeds", () => {
    let at = 1, failures = 0;
    for (; at < 80; at++) {
      const w = world(), id = T.make(w), before = w.all();
      Object.assign(fault, { at, n: 0, sticky: false });
      const r = w.approve(id);
      const fired = fault.n >= at; fault.at = 0;
      if (r.ok) { T.done(w); if (!fired) break; continue; }       // a failure after the commit (final flush) is checked below
      failures++;
      assert.strictEqual(r.error.code, "SERVER_ERROR", "write " + at + ": " + JSON.stringify(r));
      assert.strictEqual(w.all(), before, "write " + at + " left a change behind");
      assert.strictEqual(w.approve(id).ok, true, "retry after write " + at); T.done(w);
    }
    assert.ok(failures >= 6, "only " + failures + " failure points");
    console.log("      " + type + ": " + failures + " failure points undone cleanly");
  });
});

check("the replay of a suggestion request ID after approval returns the original suggestion and adds nothing", () => {
  const w = world(), body = w.request("TOPIC", { topic: "Replay protected topic" }, { requestId: "req-replay-000001" });
  const first = w.post(body); assert.strictEqual(w.approve(first.suggestionId).ok, true);
  const before = w.all(), again = w.post(body);
  assert.strictEqual(again.ok, true); assert.strictEqual(again.suggestionId, first.suggestionId); assert.strictEqual(w.all(), before);
});

check("a second Approve arriving while the first waits for the lock applies nothing twice", () => {
  const w = world(), id = w.suggest("MEMBER_ADD", { name: "Jane DOE", regNo: "999000111" });
  const real = w.ctx.LockService.getScriptLock; let inner = null;
  w.ctx.LockService.getScriptLock = () => ({ waitLock() { if (!inner) { inner = {}; inner = w.approve(id); } }, releaseLock() {} });
  const outer = w.approve(id); w.ctx.LockService.getScriptLock = real;
  assert.strictEqual(inner.ok, true); assert.strictEqual(outer.error.code, "ALREADY_DECIDED"); TYPES.MEMBER_ADD.done(w);
});

function refused(name, code, setup) {
  check("cannot be applied (" + name + "): " + code + ", nothing written, stays PENDING, can still be rejected", () => {
    const w = world(), id = setup(w), before = w.all();
    const r = w.approve(id);
    assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, code, JSON.stringify(r)); assert.match(r.error.message, /still pending\.$/);
    assert.strictEqual(w.all(), before);
    assert.strictEqual(w.post({ action: "decide", token: w.token, suggestionId: id, decision: "REJECT" }).ok, true);
  });
}
const set = (w, nm, id, h, v) => { w.row(nm, id)[w.col(nm, h)] = v; };
const sset = (w, id, h, v) => set(w, "Suggestions", id, h, v);
refused("record changed since", "STALE_VERSION", w => { const a = TYPES.TOPIC.make(w), b = TYPES.COMMENT.make(w); assert.strictEqual(w.approve(a).ok, true); return b; });
refused("member changed since", "STALE_MEMBER", w => { const id = TYPES.MEMBER_CORRECT.make(w); set(w, "Members", w.member.memberId, "Name", "Somebody ELSE"); return id; });
refused("member already removed", "ALREADY_REMOVED", w => { const id = TYPES.MEMBER_REMOVE.make(w); set(w, "Members", w.member.memberId, "Active", "FALSE"); return id; });
refused("member is the leader", "LEADER_REMOVAL", w => w.suggest("MEMBER_REMOVE", {}, { targetMemberId: w.leader.memberId }));
refused("member not found", "MEMBER_NOT_FOUND", w => { const id = TYPES.MEMBER_CORRECT.make(w); sset(w, id, "Target Member ID", "M-99999"); return id; });
refused("duplicate registration number", "DUPLICATE_REG_NO", w => { const id = TYPES.MEMBER_ADD.make(w); set(w, "Members", w.member.memberId, "Reg No", "999000111"); return id; });
refused("group missing", "GROUP_NOT_FOUND", w => { const id = TYPES.TOPIC.make(w); sset(w, id, "Group ID", "RG-9999"); return id; });
refused("unreadable proposal", "BAD_DATA", w => { const id = TYPES.TOPIC.make(w); sset(w, id, "New Value", JSON.stringify({ proposedChange: "x", details: { topic: 5 } })); return id; });
refused("unsupported type", "UNSUPPORTED_TYPE", w => { const id = TYPES.TOPIC.make(w); sset(w, id, "Type", "OTHER"); return id; });

check("damaged ResearchGroups / ActivityLog / Members tab: DATABASE_UNAVAILABLE, nothing written", () => {
  [["ResearchGroups", "TOPIC"], ["ActivityLog", "TOPIC"], ["Members", "MEMBER_ADD"]].forEach(([tab, type]) => {
    const w = world(), id = TYPES[type].make(w); w.sheet(tab).cells[0][0] = "Broken"; const before = w.all();
    assert.strictEqual(w.approve(id).error.code, "DATABASE_UNAVAILABLE"); assert.strictEqual(w.all(), before);
  });
});

check("if the undo itself fails, the reply says so instead of claiming nothing changed", () => {
  const w = world(), id = TYPES.TOPIC.make(w); Object.assign(fault, { at: 2, n: 0, sticky: true });
  const r = w.approve(id); fault.at = 0;
  assert.strictEqual(r.error.code, "SERVER_ERROR"); assert.match(r.error.message, /could not be fully undone/);
});

check("authorization: no / forged / logged-out token, session ending during the lock wait, busy lock and GET all write nothing", () => {
  const w = world(), id = TYPES.TOPIC.make(w), before = w.all(), real = w.ctx.LockService.getScriptLock;
  ["", "f".repeat(64), null].forEach(t => assert.strictEqual(w.approve(id, t).error.code, "UNAUTHORIZED"));
  const t2 = w.post({ action: "unlock", password: PW }).token; w.post({ action: "approverLogout", token: t2 });
  assert.strictEqual(w.approve(id, t2).error.code, "UNAUTHORIZED");
  const t3 = w.post({ action: "unlock", password: PW }).token;
  w.ctx.LockService.getScriptLock = () => ({ waitLock() { delete w.cache.store["AT_" + crypto.createHash("sha256").update(t3).digest("hex")]; }, releaseLock() {} });
  assert.strictEqual(w.approve(id, t3).error.code, "UNAUTHORIZED");
  w.ctx.LockService.getScriptLock = () => ({ waitLock() { throw new Error("busy"); }, releaseLock() {} });
  assert.strictEqual(w.approve(id).error.code, "BUSY"); w.ctx.LockService.getScriptLock = real;
  assert.strictEqual(JSON.parse(w.ctx.doGet({ parameter: { action: "decide", token: w.token, suggestionId: id, decision: "APPROVE" } }).getContent()).ok, false);
  assert.strictEqual(w.all(), before);
});

check("Reject is unchanged: one Suggestions row and one log row, records untouched", () => {
  const w = world(), id = TYPES.TOPIC.make(w), g = w.data("ResearchGroups"), m = w.data("Members");
  const r = w.post({ action: "decide", token: w.token, suggestionId: id, decision: "REJECT", note: "No" });
  assert.strictEqual(r.recordsChanged, false); assert.strictEqual(w.data("ResearchGroups"), g); assert.strictEqual(w.data("Members"), m);
  assert.deepStrictEqual(w.logFor(id).slice(1), ["SUGGESTION_REJECTED"]);
});

check("a leftover from the old two-step process (APPROVED, never applied) is listed and can still be applied once", () => {
  const w = world(), id = TYPES.TOPIC.make(w); sset(w, id, "Status", "APPROVED");
  assert.strictEqual(w.post({ action: "approverList", token: w.token }).approvedUnappliedTotal, 1);
  assert.strictEqual(w.post({ action: "apply", token: w.token, suggestionId: id }).ok, true); TYPES.TOPIC.done(w);
  assert.strictEqual(w.post({ action: "approverList", token: w.token }).approvedUnappliedTotal, 0);
  assert.strictEqual(w.post({ action: "apply", token: w.token, suggestionId: id }).error.code, "ALREADY_APPLIED");
});

check("approval does not change a readiness already set (Ready stays Ready)", () => {
  const w = world(), id = TYPES.TOPIC.make(w);
  assert.strictEqual(w.post({ action: "setReadiness", token: w.token, groupId: w.G.groupId, readiness: "READY" }).ok, true);
  const config = w.data("Config"); assert.strictEqual(w.approve(id).ok, true); assert.strictEqual(w.data("Config"), config);
});

check("write limits still apply: the per-group pending cap and the rate limit refuse further suggestions", () => {
  const w = world(); const codes = [];
  for (let i = 0; i < 40; i++) { const r = w.post(w.request("TOPIC", { topic: "Limit test topic number " + i })); if (!r.ok) codes.push(r.error.code); }
  assert.ok(codes.length && codes.every(c => c === "RATE_LIMITED" || c === "TOO_MANY_PENDING"), codes.join());
});

console.log("\n" + passed + " checks passed (imitation of Google; nothing was run on the real Sheet or web app)");
