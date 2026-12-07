/*
 * Step 8F: END-TO-END check of the whole suggestion approval workflow (submit -> approver login -> approve / reject -> apply) for all six suggestion types,
 * against IN-MEMORY imitations of Google's Sheets, Script properties, cache and lock (NOT real Google). Nothing here is a new feature: it only drives the
 * existing actions "suggest", "unlock", "decide" and "apply" as a visitor and an approver would, and inspects the sheets afterwards.
 *
 *   node tests/step8f-workflow-simulation.js
 */
"use strict";
const assert = require("assert");
const { freshDatabase, FakeCache, FakeProperties, callList } = require("./lib/fake-sheets");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("PASS  " + name); }
const isDate = v => Object.prototype.toString.call(v) === "[object Date]";

const PW = "Test-Only-Passphrase-4821";
const H = ["Suggestion ID", "Request ID", "Group ID", "Type", "Target Member ID", "Field", "Old Value", "New Value", "Base Version", "Status", "Submitted At", "Decided At", "Decision Note"];
const GH = ["Group ID", "Source Row", "Leader Name", "Leader Email", "Leader Phone", "Leader Reg No", "Topic", "Supervisor Name", "Supervisor Email", "Supervisor Phone", "Supervisor Status", "Group Comments", "Original Leader Text", "Original Supervisor Text", "Version", "Created At", "Updated At"];
const MH = ["Member ID", "Group ID", "Name", "Reg No", "Is Leader", "Position", "Active"];
const LH = ["Timestamp", "Action", "Suggestion ID", "Group ID", "Before", "After", "Result"];

const cache = new FakeCache(), props = new FakeProperties({ APPROVER_PASSWORD: PW });
const { ss, ctx } = freshDatabase({ cache, props });
ctx.Utilities.sleep = () => {};
ctx.runMigration();
const GS = callList(ctx).groups;

const post = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).getContent());
let n = 0, made = 0;
const rid = () => "req-" + String(++n).padStart(6, "0") + "-abcdef";
const T = post({ action: "unlock", requestId: rid(), password: PW }).token;
const sheet = nm => ss.getSheetByName(nm);
const sug = sheet("Suggestions"), grp = sheet("ResearchGroups"), mem = sheet("Members"), logS = sheet("ActivityLog");
const SI = H.indexOf("Submitted At");
const age = () => { for (let i = 1; i < sug.cells.length; i++) if (sug.cells[i] && sug.cells[i][SI]) sug.cells[i][SI] = new Date(new Date(sug.cells[i][SI]).getTime() - 3600 * 1000); };
const live = gid => callList(ctx).groups.filter(g => g.groupId === gid)[0];
const filled = r => r && r.some(v => v !== "" && v != null);
const rowOf = (sh, id) => { for (let i = 1; i < sh.cells.length; i++) if (sh.cells[i] && sh.cells[i][0] === id) return i; throw new Error("no row " + id); };
const grow = gid => grp.cells[rowOf(grp, gid)].slice(), gcell = (gid, h) => grp.cells[rowOf(grp, gid)][GH.indexOf(h)];
const mrow = id => mem.cells[rowOf(mem, id)].slice(), mrows = () => mem.cells.slice(1).filter(filled).map(r => r.slice());
const scell = (id, h) => sug.cells[rowOf(sug, id)][H.indexOf(h)];
const logRows = () => logS.cells.slice(1).filter(filled).map(r => r.slice());
const applied = id => logRows().filter(r => r[1] === "SUGGESTION_APPLIED" && r[2] === id);
const val = v => (isDate(v) ? "D" + v.getTime() : "S" + String(v));
const diff = (heads, a, b) => heads.filter((h, i) => val(a[i]) !== val(b[i]));
const recordsSnap = () => JSON.stringify(grp.cells.slice(1)) + "|" + JSON.stringify(mrows());
const dbSnap = () => recordsSnap() + "|" + JSON.stringify(logRows()) + "|" + sug.snapshot() + "|" + sheet("Config").snapshot() + "|" + sheet("Form Responses 1").snapshot();
const apply = function (id, tok) { return post({ action: "apply", requestId: rid(), token: arguments.length < 2 ? T : tok, suggestionId: id }); };
const decide = (id, d, note) => post({ action: "decide", requestId: rid(), token: T, suggestionId: id, decision: d, note });

const used = new Set();
const nonLeader = g => { const m = live(g.groupId).members.filter(x => !x.isLeader && !used.has(x.memberId))[0]; assert.ok(m); used.add(m.memberId); return m; };
const submit = (type, g, extra) => {
  if (++made % 12 === 0) age();
  const spec = { TOPIC: ["topic"], SUPERVISOR: ["supervisor"], COMMENT: ["comments"], MEMBER_CORRECT: ["member"], MEMBER_ADD: ["member"], MEMBER_REMOVE: ["member"] }[type];
  const r = post(Object.assign({ action: "suggest", requestId: rid(), type, groupId: g.groupId, baseVersion: live(g.groupId).version, targetMemberId: null, field: spec[0], proposedChange: "", explanation: "Workflow test." }, extra));
  assert.strictEqual(r.ok, true, JSON.stringify(r)); return r.suggestionId;
};
const regs = new Set(mrows().map(r => String(r[3])));
let regSeq = 810000000;
const newReg = () => String(++regSeq);

// the six scenarios: how to submit each type, and what must be true afterwards
const SC = {};
let SUF = 0;                                                                      // makes every proposal different from what a group already holds
SC.TOPIC = g => { const t = "Workflow test topic " + g.groupId + (SUF ? " v" + SUF : ""); return { text: t, extra: { proposedChange: t }, expect: () => assert.strictEqual(gcell(g.groupId, "Topic"), t) }; };
SC.COMMENT = g => { const t = "Workflow test comment\nsecond line" + (SUF ? " v" + SUF : ""); return { extra: { proposedChange: t }, expect: () => assert.strictEqual(gcell(g.groupId, "Group Comments"), t) }; };
SC.SUPERVISOR = g => { const em = "test.sup" + SUF + "@example.org", ph = "+25078812" + String(3456 + SUF); return { email: em, phone: ph, extra: { proposedChange: "Dr Test Person, " + em + ", " + ph }, expect: () => {
  assert.strictEqual(gcell(g.groupId, "Supervisor Name"), "Dr Test Person"); assert.strictEqual(gcell(g.groupId, "Supervisor Email"), em); assert.strictEqual(gcell(g.groupId, "Supervisor Phone"), ph); } }; };
SC.MEMBER_CORRECT = g => { const m = nonLeader(g); return { member: m, extra: { targetMemberId: m.memberId, proposedChange: "Uwase Test Marie, " + newReg() }, expect: () => { const r = mrow(m.memberId); assert.strictEqual(r[2], "Uwase Test Marie"); assert.ok(/^8\d{8}$/.test(String(r[3]))); } }; };
SC.MEMBER_ADD = g => { const reg = newReg(); return { extra: { proposedChange: "Habimana Test Eric, " + reg }, expect: () => { const rows = mrows().filter(r => String(r[3]) === reg); assert.strictEqual(rows.length, 1); assert.strictEqual(rows[0][1], g.groupId); assert.strictEqual(rows[0][6], "TRUE"); assert.strictEqual(rows[0][4], "FALSE"); } }; };
SC.MEMBER_REMOVE = g => { const m = nonLeader(g); return { member: m, extra: { targetMemberId: m.memberId }, expect: () => { const r = mrow(m.memberId); assert.strictEqual(r[6], "FALSE"); assert.strictEqual(r[1], g.groupId); assert.strictEqual(r[2], m.name); } }; };
const TYPES = ["TOPIC", "SUPERVISOR", "COMMENT", "MEMBER_CORRECT", "MEMBER_ADD", "MEMBER_REMOVE"];
const journeys = {};

/* 1-5: approve + apply, one type per group, everything else compared byte for byte */
TYPES.forEach((type, k) => {
  const g = GS[k];
  check("approved " + type + " is applied to the right group (and only that group); " + { TOPIC: "req 1", SUPERVISOR: "req 2", COMMENT: "req 2", MEMBER_CORRECT: "req 3", MEMBER_ADD: "req 4", MEMBER_REMOVE: "req 5" }[type], () => {
    const sc = SC[type](g), id = submit(type, g, sc.extra); journeys[type] = { g, id, sc };
    assert.strictEqual(decide(id, "APPROVE").ok, true);
    const gBefore = GS.map(x => grow(x.groupId)), mBefore = mrows(), v0 = live(g.groupId).version;
    const r = apply(id); assert.strictEqual(r.ok, true, JSON.stringify(r)); assert.strictEqual(r.groupId, g.groupId); assert.strictEqual(r.type, type);
    sc.expect();
    const gAfter = GS.map(x => grow(x.groupId));
    GS.forEach((x, i) => { if (x.groupId !== g.groupId) assert.deepStrictEqual(gAfter[i], gBefore[i], "group " + x.groupId + " untouched"); });
    assert.strictEqual(gcell(g.groupId, "Version"), v0 + 1);
    const mAfter = mrows(); mBefore.forEach(b => { const a = mAfter.filter(x => x[0] === b[0])[0]; assert.ok(a, "no member row lost"); if (sc.member && b[0] === sc.member.memberId) return; assert.deepStrictEqual(a, b); });
    assert.strictEqual(mAfter.length, mBefore.length + (type === "MEMBER_ADD" ? 1 : 0));
    assert.strictEqual(scell(id, "Status"), "APPROVED");
  });
});

/* 9: the ActivityLog row of every successful change */
TYPES.forEach(type => {
  check("req 9: the ActivityLog row of the " + type + " change holds Suggestion ID, Group ID, timestamp, old value and new value", () => {
    const { g, id } = journeys[type], rows = applied(id); assert.strictEqual(rows.length, 1);
    const r = rows[0]; assert.ok(isDate(r[0]) && Math.abs(Date.now() - r[0].getTime()) < 60000, "timestamp is a real recent date");
    assert.strictEqual(r[2], id); assert.strictEqual(r[3], g.groupId); assert.strictEqual(r[6], "APPLIED");
    assert.ok(isDate(gcell(g.groupId, "Updated At")) && gcell(g.groupId, "Updated At").getTime() === r[0].getTime(), "the log timestamp is the group's Updated At");
    assert.ok(isDate(scell(id, "Decided At")) && scell(id, "Decided At").getTime() <= r[0].getTime(), "decided before applied");
    const b = JSON.parse(r[4]), a = JSON.parse(r[5]);
    assert.strictEqual(typeof b.version, "number"); assert.strictEqual(a.version, b.version + 1);
    const key = { TOPIC: "topic", COMMENT: "comments", MEMBER_CORRECT: "name", MEMBER_REMOVE: "active" }[type];
    if (key) { assert.ok(b.hasOwnProperty(key) && a.hasOwnProperty(key)); assert.notStrictEqual(b[key], a[key]); }
    if (type === "SUPERVISOR") { assert.ok(b.hasOwnProperty("name") && a.name === "Dr Test Person" && a.email === journeys[type].sc.email && a.phone === journeys[type].sc.phone); }
    if (type === "MEMBER_ADD") { assert.ok(/^M-\d{5}$/.test(a.memberId) && a.name === "Habimana Test Eric" && a.groupId === undefined); assert.ok(mrows().some(x => x[0] === a.memberId)); }
    if (type === "TOPIC") assert.strictEqual(a.topic, journeys[type].sc.text);
    if (type === "MEMBER_REMOVE") { assert.strictEqual(b.active, "TRUE"); assert.strictEqual(a.active, "FALSE"); assert.strictEqual(a.memberId, journeys[type].sc.member.memberId); }
    if (type === "MEMBER_CORRECT") assert.strictEqual(b.name, journeys[type].sc.member.name);
  });
});
check("req 9: the log also holds one SUGGESTION_APPROVED row per approval, in order, before its SUGGESTION_APPLIED row", () => {
  TYPES.forEach(type => { const id = journeys[type].id, rows = logRows(), ia = rows.findIndex(r => r[2] === id && r[1] === "SUGGESTION_APPROVED"), ib = rows.findIndex(r => r[2] === id && r[1] === "SUGGESTION_APPLIED"); assert.ok(ia >= 0 && ib > ia, type + " " + ia + " " + ib); });
});

/* 7: never twice */
check("req 7: none of the six applied suggestions can be applied again (same session or a new login): ALREADY_APPLIED, no write, still exactly one marker", () => {
  const T2 = post({ action: "unlock", requestId: rid(), password: PW }).token;
  TYPES.forEach(type => { const id = journeys[type].id, s = dbSnap(); assert.strictEqual(apply(id).error.code, "ALREADY_APPLIED"); assert.strictEqual(apply(id, T2).error.code, "ALREADY_APPLIED"); assert.ok(dbSnap() === s); assert.strictEqual(applied(id).length, 1); });
});
check("req 7: an applied suggestion cannot be approved or rejected again, so it cannot be 'reset' and applied twice", () => {
  TYPES.forEach(type => { const id = journeys[type].id, s = dbSnap(); assert.strictEqual(decide(id, "APPROVE").ok, false); assert.strictEqual(decide(id, "REJECT").ok, false); assert.ok(dbSnap() === s); });
});

/* 6: rejected suggestions never change official records */
check("req 6: a rejected suggestion of each of the six types changes no group and no member, cannot then be applied, nor approved afterwards", () => {
  TYPES.forEach((type, k) => {
    const g = GS[6 + k], sc = SC[type](g), id = submit(type, g, sc.extra), before = recordsSnap(), logB = logRows().length;
    const d = decide(id, "REJECT", "Not accepted in the test"); assert.strictEqual(d.ok, true); assert.strictEqual(d.recordsChanged, false);
    assert.ok(recordsSnap() === before, type + ": records unchanged by the rejection"); assert.strictEqual(scell(id, "Status"), "REJECTED");
    const s = dbSnap(); const r = apply(id); assert.strictEqual(r.error.code, "NOT_APPROVED"); assert.strictEqual(decide(id, "APPROVE").ok, false); assert.ok(dbSnap() === s);
    assert.ok(recordsSnap() === before); assert.strictEqual(applied(id).length, 0); assert.strictEqual(logRows().length, logB + 1, "only the rejection row was logged");
  });
});
check("a PENDING suggestion cannot be applied and nothing changes", () => {
  const g = GS[6], id = submit("TOPIC", g, { proposedChange: "Pending only topic" }), s = dbSnap(); assert.strictEqual(apply(id).error.code, "NOT_APPROVED"); assert.ok(dbSnap() === s);
});

/* 8: failed updates are not marked applied */
const failers = {
  "writing Version (the commit cell of the group row)": () => { const o = grp.getRange.bind(grp); let f = false; grp.getRange = (r, c, nr, nc) => { const rg = o(r, c, nr, nc); if (r > 1 && c === GH.indexOf("Version") + 1) { const real = rg.setValues.bind(rg); rg.setValues = v => { if (!f) { f = true; throw new Error("boom"); } return real(v); }; } return rg; }; return { done: () => { grp.getRange = o; return f; } }; },
  "writing the ActivityLog marker row": () => { const o = logS.getRange.bind(logS); let f = false; logS.getRange = (r, c, nr, nc) => { if (!f && r === logS.getLastRow() + 1) { f = true; throw new Error("quota"); } return o(r, c, nr, nc); }; return { done: () => { logS.getRange = o; return f; } }; }
};
Object.keys(failers).forEach(where => {
  check("req 8: a failure while " + where + " leaves records and log exactly as they were for ALL six types; nothing is marked applied; the retry then works once", () => {
    TYPES.forEach((type, k) => {
      SUF++;
      const g = GS[k], sc = SC[type](g), id = submit(type, g, sc.extra); assert.strictEqual(decide(id, "APPROVE").ok, true);
      const before = recordsSnap(), logB = JSON.stringify(logRows()), f = failers[where](), r = apply(id), hit = f.done();
      assert.ok(hit, type + ": failure was injected"); assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "SERVER_ERROR");
      assert.ok(recordsSnap() === before, type + ": records restored"); assert.strictEqual(JSON.stringify(logRows()), logB, type + ": no log row left"); assert.strictEqual(applied(id).length, 0);
      assert.strictEqual(scell(id, "Status"), "APPROVED");
      const r2 = apply(id); assert.strictEqual(r2.ok, true, type + " " + JSON.stringify(r2)); sc.expect(); assert.strictEqual(applied(id).length, 1); assert.strictEqual(apply(id).error.code, "ALREADY_APPLIED");
    });
  });
});

/* cross-checks of the whole workflow */
check("an approver session is needed for every step of the workflow (decide and apply refuse bad tokens, no write)", () => {
  const g = GS[7], id = submit("TOPIC", g, { proposedChange: "Needs a session" }), s = dbSnap();
  assert.strictEqual(post({ action: "decide", requestId: rid(), token: "x".repeat(64), suggestionId: id, decision: "APPROVE" }).error.code, "UNAUTHORIZED");
  assert.strictEqual(decide(id, "APPROVE").ok, true);
  assert.strictEqual(post({ action: "apply", requestId: rid(), token: "x".repeat(64), suggestionId: id }).error.code, "UNAUTHORIZED");
  assert.strictEqual(applied(id).length, 0); assert.strictEqual(gcell(g.groupId, "Topic") === "Needs a session", false);
  assert.ok(s !== dbSnap());
});
check("a suggestion made before another change to the same group is refused as stale (STALE_VERSION), never applied over the newer record; a fresh one then applies", () => {
  const g = GS[8], a = submit("TOPIC", g, { proposedChange: "First topic" });
  const m = nonLeader(g), b = submit("COMMENT", g, { proposedChange: "Second comment" }) ;
  assert.strictEqual(decide(a, "APPROVE").ok, true); assert.strictEqual(decide(b, "APPROVE").ok, true);
  assert.strictEqual(apply(a).ok, true); const s = dbSnap(); assert.strictEqual(apply(b).error.code, "STALE_VERSION"); assert.ok(dbSnap() === s); assert.strictEqual(applied(b).length, 0);
  const c = submit("COMMENT", g, { proposedChange: "Second comment" }); assert.strictEqual(decide(c, "APPROVE").ok, true); assert.strictEqual(apply(c).ok, true); assert.strictEqual(gcell(g.groupId, "Group Comments"), "Second comment"); assert.strictEqual(gcell(g.groupId, "Topic"), "First topic");
});
check("after the whole run: Member IDs and Group IDs are unique, every applied suggestion has exactly one marker, and every marker belongs to an APPROVED suggestion", () => {
  const ids = mrows().map(r => r[0]); assert.strictEqual(new Set(ids).size, ids.length);
  const gids = grp.cells.slice(1).filter(filled).map(r => r[0]); assert.strictEqual(new Set(gids).size, gids.length);
  const marks = logRows().filter(r => r[1] === "SUGGESTION_APPLIED"), mids = marks.map(r => r[2]); assert.strictEqual(new Set(mids).size, mids.length);
  marks.forEach(r => assert.strictEqual(scell(r[2], "Status"), "APPROVED"));
  assert.ok(mrows().every(r => r[6] === "TRUE" || r[6] === "FALSE"));
});

console.log("\n" + passed + " checks passed (simulation only; not real Google Apps Script).");
