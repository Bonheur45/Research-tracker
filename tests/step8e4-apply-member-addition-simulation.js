/*
 * Step 8E4 simulation: APPLYING approved MEMBER_ADD suggestions (add a new member to an existing group) through the protected "apply" action
 * (apps-script/Apply.gs) against IN-MEMORY imitations of Google's Sheets, Script properties, Script cache and Script lock. Real migration, real suggestions,
 * real login, real decisions. Proves the LOGIC: only APPROVED suggestions; token checked on the server; new row in the right group with the group's Group ID;
 * unique Member ID in the existing M-00001 format; duplicate registration numbers refused database-wide; never applied twice; marker only after the insertion
 * (failures take the new row out again); unrelated cells, rows and tabs untouched.
 *
 *   node tests/step8e4-apply-member-addition-simulation.js
 */
"use strict";
const assert = require("assert");
const { freshDatabase, FakeCache, FakeProperties, callList } = require("./lib/fake-sheets");

const isDate = v => Object.prototype.toString.call(v) === "[object Date]";
let passed = 0;
function check(name, fn) { fn(); passed++; console.log("PASS  " + name); }

const TEST_PASSWORD = "Test-Only-Passphrase-4821";
const H = ["Suggestion ID", "Request ID", "Group ID", "Type", "Target Member ID", "Field", "Old Value", "New Value", "Base Version", "Status", "Submitted At", "Decided At", "Decision Note"];
const GH = ["Group ID", "Source Row", "Leader Name", "Leader Email", "Leader Phone", "Leader Reg No", "Topic", "Supervisor Name", "Supervisor Email", "Supervisor Phone", "Supervisor Status", "Group Comments", "Original Leader Text", "Original Supervisor Text", "Version", "Created At", "Updated At"];
const MH = ["Member ID", "Group ID", "Name", "Reg No", "Is Leader", "Position", "Active"];

const cache = new FakeCache(), props = new FakeProperties({ APPROVER_PASSWORD: TEST_PASSWORD });
const { ss, ctx } = freshDatabase({ cache, props });
ctx.Utilities.sleep = () => {};
ctx.runMigration();
const list0 = callList(ctx);
const GS = list0.groups;
const [G1, G2, G3, G4, G5, G6, G7, G8] = GS;

const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
let n = 0, made = 0, regSeq = 700000;
const rid = () => "req-" + String(++n).padStart(6, "0") + "-abcdef";
const login = () => post({ action: "unlock", requestId: rid(), password: TEST_PASSWORD }).token;
const T = login();
const decide = (id, d) => post({ action: "decide", requestId: rid(), token: T, suggestionId: id, decision: d });
const applyT = function (id, token) { return post({ action: "apply", requestId: rid(), token: arguments.length < 2 ? T : token, suggestionId: id }); };
const sheet = name => ss.getSheetByName(name);
const sug = sheet("Suggestions"), grp = sheet("ResearchGroups"), mem = sheet("Members"), logSheet = sheet("ActivityLog");
const SI = H.indexOf("Submitted At");
const ageSubmissions = () => { for (let i = 1; i < sug.cells.length; i++) if (sug.cells[i] && sug.cells[i][SI]) sug.cells[i][SI] = new Date(new Date(sug.cells[i][SI]).getTime() - 3600 * 1000); };
const current = gid => callList(ctx).groups.filter(g => g.groupId === gid)[0];
const newReg = () => String(++regSeq).padStart(9, "2");          // a 9-digit number nobody has
const mkSug = (g, text, over) => {                                                  // always made against the CURRENT version of the group
  if (++made % 12 === 0) ageSubmissions();                                          // the form allows 20 per 10 minutes; this test sends more
  const r = post(Object.assign({ action: "suggest", requestId: rid(), type: "MEMBER_ADD", groupId: g.groupId, baseVersion: current(g.groupId).version, targetMemberId: null, field: "member",
    proposedChange: text, explanation: "A new member joined the group." }, over || {}));
  assert.strictEqual(r.ok, true, JSON.stringify(r)); return r.suggestionId;
};
const mkOK = (g, text) => { const id = mkSug(g, text); assert.strictEqual(decide(id, "APPROVE").ok, true); return id; };

const rowOf = (sh, id) => { for (let i = 1; i < sh.cells.length; i++) if (sh.cells[i] && sh.cells[i][0] === id) return i; throw new Error("no row " + id); };
const filled = r => r && r.some(v => v !== "" && v != null);
const mrows = () => mem.cells.slice(1).filter(filled);                              // a blanked row (after a roll-back) is not a record
const mrow = id => mem.cells[rowOf(mem, id)].slice();
const grow = gid => grp.cells[rowOf(grp, gid)].slice();
const gcell = (gid, h) => grp.cells[rowOf(grp, gid)][GH.indexOf(h)];
const scell = (id, h) => sug.cells[rowOf(sug, id)][H.indexOf(h)];
const setS = (id, h, v) => { sug.cells[rowOf(sug, id)][H.indexOf(h)] = v; };
const logRows = () => logSheet.cells.slice(1).filter(filled);
const appliedRows = () => logRows().filter(r => r[1] === "SUGGESTION_APPLIED");
const val = v => (isDate(v) ? "D" + v.getTime() : "S" + String(v));
const diffCols = (heads, a, b) => heads.filter((h, i) => val(a[i]) !== val(b[i]));
const memberSnap = () => JSON.stringify(mrows());
const groupSnap = () => JSON.stringify(grp.cells.slice(1));
const otherTabs = () => ["Suggestions", "Config", "Form Responses 1"].map(nm => sheet(nm).snapshot()).join("|");
const dbSnap = () => memberSnap() + "|" + groupSnap() + "|" + JSON.stringify(logRows()) + "|" + otherTabs();
const maxMemberNumber = () => Math.max.apply(null, mrows().map(r => Number(String(r[0]).slice(2))));
const idFor = k => "M-" + String(k).padStart(5, "0");

/* ---- the free text of a new member ---- */
const parse = t => { const r = ctx.applyParseMemberAddition_(t); return { name: r.name, regNo: r.regNo }; };
const refuse = t => { try { ctx.applyParseMemberAddition_(t); } catch (e) { return e.code; } return "NO ERROR"; };
check("new member text: a name AND one registration number are read from common ways of writing them", () => {
  assert.deepStrictEqual(parse("Jane DOE, 222009999"), { name: "Jane DOE", regNo: "222009999" });
  assert.deepStrictEqual(parse("Add Jane DOE 222-009-999"), { name: "Jane DOE", regNo: "222009999" });
  assert.deepStrictEqual(parse("Name: NIYONZIMA Jean-Paul\nReg No: 222 009 999"), { name: "NIYONZIMA Jean-Paul", regNo: "222009999" });
  assert.deepStrictEqual(parse("Please add the new member O'BRIEN Mary, registration number 222009999"), { name: "O'BRIEN Mary", regNo: "222009999" });
});
check("new member text: no registration number, no name, two different numbers, an email or unreadable text are refused (BAD_DATA)", () => {
  ["Jane DOE", "222009999", "Jane DOE 222009999 222009998", "Jane DOE, 1234", "Jane a@b.rw 222009999", "Add 222009999", "--- ;;;"].forEach(t => assert.strictEqual(refuse(t), "BAD_DATA", t));
});

/* ---- guards ---- */
const sPending = mkSug(G2, "Pending Person, " + newReg());
const sRejected = mkSug(G2, "Rejected Person, " + newReg()); decide(sRejected, "REJECT");
const sRemove = (() => { const id = post({ action: "suggest", requestId: rid(), type: "MEMBER_REMOVE", groupId: G3.groupId, baseVersion: 1, targetMemberId: G3.members.filter(m => !m.isLeader)[0].memberId, field: "member", proposedChange: "", explanation: "This member left the programme." }).suggestionId; decide(id, "APPROVE"); return id; })();
const sFirst = mkOK(G1, "NIYONZIMA Jean-Paul, 222-009-001");                          // used right below
let reads = 0; const origGet = ss.getSheetByName.bind(ss); ss.getSheetByName = nm => { reads++; return origGet(nm); };
check("the approver session is verified on the backend: bad, empty, logged-out and mid-lock-expired tokens get UNAUTHORIZED, no sheet is read, nothing is written", () => {
  const before = dbSnap();
  [undefined, "", null, 12345, {}, "abc", "a".repeat(64), T.toUpperCase(), T + " ", TEST_PASSWORD].forEach(tok => { reads = 0; const r = applyT(sFirst, tok); assert.strictEqual(r.error.code, "UNAUTHORIZED"); assert.strictEqual(reads, 0); });
  const T2 = login(); post({ action: "approverLogout", requestId: rid(), token: T2 }); assert.strictEqual(applyT(sFirst, T2).error.code, "UNAUTHORIZED");
  const T3 = login(), orig = ctx.LockService.getScriptLock;
  ctx.LockService.getScriptLock = () => ({ waitLock() { post({ action: "approverLogout", requestId: rid(), token: T3 }); }, releaseLock() {} });
  const r = applyT(sFirst, T3); ctx.LockService.getScriptLock = orig; assert.strictEqual(r.error.code, "UNAUTHORIZED");
  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { action: "apply", token: T, suggestionId: sFirst } }).getContent()).error.code, "UNKNOWN_ACTION");
  ["garbage", undefined, 5, "S-99999"].forEach(x => assert.strictEqual(applyT(x, "bad").error.code, "UNAUTHORIZED", "the token is checked before the request is even validated"));
  assert.ok(dbSnap() === before, "nothing was written");
});
check("only APPROVED: PENDING and REJECTED are refused (NOT_APPROVED); a type that cannot be applied is refused (UNSUPPORTED_TYPE); nothing written", () => {
  const before = dbSnap();
  assert.deepStrictEqual(applyT(sPending).error.fields, { status: "PENDING" });
  assert.deepStrictEqual(applyT(sRejected).error.fields, { status: "REJECTED" });
  { const TI = H.indexOf("Type"), r0 = rowOf(sug, sRemove), keep = sug.cells[r0][TI]; sug.cells[r0][TI] = "MEMBER_NAME";      // a type nothing can apply (member remove became applicable in Step 8E5)
    assert.deepStrictEqual(applyT(sRemove).error.fields, { type: "MEMBER_NAME" }); sug.cells[r0][TI] = keep; }
  assert.strictEqual(applyT("S-99999").error.code, "NOT_FOUND"); assert.strictEqual(applyT("nonsense").error.code, "BAD_REQUEST");
  assert.ok(dbSnap() === before);
});

/* ---- the happy path ---- */
check("ADD: a new row is added to Members for the suggestion's group; Group ID kept; Member ID is the next M-number; Position is the group's next; Is Leader FALSE; Active TRUE", () => {
  callList(ctx); assert.ok(cache.store["list_v1"]);
  const gB = grow(G1.groupId), membersB = mrows(), otherG = JSON.stringify(grp.cells.slice(1).filter(r => r[0] !== G1.groupId)), tabs = otherTabs(), t0 = Date.now();
  const expectId = idFor(maxMemberNumber() + 1), expectPos = Math.max.apply(null, membersB.filter(r => r[1] === G1.groupId).map(r => r[5])) + 1;
  const r = applyT(sFirst), t1 = Date.now();
  assert.strictEqual(r.ok, true, JSON.stringify(r)); assert.strictEqual(r.type, "MEMBER_ADD"); assert.strictEqual(r.groupId, G1.groupId); assert.strictEqual(r.memberId, expectId);
  assert.deepStrictEqual(r.changed, ["New Member"]); assert.strictEqual(r.recordsChanged, true); assert.strictEqual(r.previousVersion, 1); assert.strictEqual(r.version, 2);
  assert.strictEqual(r.message, "Suggestion " + sFirst + " was applied: member " + expectId + " (NIYONZIMA Jean-Paul) was added to group " + G1.groupId + ".");
  const rowsA = mrows(); assert.strictEqual(rowsA.length, membersB.length + 1);
  assert.deepStrictEqual(rowsA.slice(0, membersB.length), membersB, "every existing Members row is byte-identical, in the same order");
  assert.deepStrictEqual(mrow(expectId), [expectId, G1.groupId, "NIYONZIMA Jean-Paul", "222009001", "FALSE", expectPos, "TRUE"]);
  assert.strictEqual(typeof mrow(expectId)[5], "number"); assert.ok(/^M-\d{5,}$/.test(expectId));
  const gA = grow(G1.groupId); assert.deepStrictEqual(diffCols(GH, gB, gA), ["Version", "Updated At"]); assert.strictEqual(gA[GH.indexOf("Version")], 2); assert.strictEqual(gA[0], G1.groupId);
  const t = gA[GH.indexOf("Updated At")].getTime(); assert.ok(t >= t0 - 1000 && t <= t1 + 1000);
  assert.strictEqual(JSON.stringify(grp.cells.slice(1).filter(x => x[0] !== G1.groupId)), otherG, "every other group row is byte-identical"); assert.ok(otherTabs() === tabs, "Suggestions, Config, Form Responses 1 unchanged");
  const log = appliedRows().filter(x => x[2] === sFirst); assert.strictEqual(log.length, 1); assert.strictEqual(log[0][3], G1.groupId); assert.strictEqual(log[0][6], "APPLIED");
  assert.deepStrictEqual(JSON.parse(log[0][5]), { memberId: expectId, name: "NIYONZIMA Jean-Paul", regNo: "222009001", position: expectPos, version: 2 }); assert.deepStrictEqual(JSON.parse(log[0][4]), { version: 1 });
  assert.strictEqual(cache.store["list_v1"], undefined, "the list cache was cleared");
  const g = current(G1.groupId), m = g.members.filter(x => x.memberId === expectId)[0]; assert.ok(m && m.name === "NIYONZIMA Jean-Paul" && m.isLeader === false && m.position === expectPos, "the dashboard list shows the new member");
  assert.strictEqual(g.leader.name, list0.groups[0].leader.name); assert.strictEqual(g.topic, list0.groups[0].topic);
  assert.strictEqual(scell(sFirst, "Status"), "APPROVED");
});

/* ---- never twice ---- */
check("NEVER TWICE: the same suggestion again (same session, a new login, a racing request) is ALREADY_APPLIED; no second row, no second marker, no Version change", () => {
  const before = dbSnap(), count = mrows().length;
  let r = applyT(sFirst); assert.strictEqual(r.error.code, "ALREADY_APPLIED");
  r = applyT(sFirst, login()); assert.strictEqual(r.error.code, "ALREADY_APPLIED");
  assert.ok(dbSnap() === before); assert.strictEqual(mrows().length, count);
  const s = mkOK(G4, "Racing Person, " + newReg()); let nested = false, inner = null; const orig = ctx.LockService.getScriptLock;
  ctx.LockService.getScriptLock = () => ({ waitLock() { if (!nested) { nested = true; inner = applyT(s); } }, releaseLock() {} });
  const outer = applyT(s); ctx.LockService.getScriptLock = orig;
  assert.strictEqual(inner.ok, true); assert.strictEqual(outer.error.code, "ALREADY_APPLIED");
  assert.strictEqual(mrows().length, count + 1); assert.strictEqual(appliedRows().filter(x => x[2] === s).length, 1);
  assert.strictEqual(mrows().filter(x => x[2] === "Racing Person").length, 1, "exactly one row for the racing suggestion");
});

/* ---- unique Member IDs ---- */
check("MEMBER ID: each new member gets the next free number, even when the highest Member ID belongs to a REMOVED member or the numbers have gaps; Position follows the group's highest", () => {
  const top = maxMemberNumber();
  mem.cells.push([idFor(top + 5), G5.groupId, "Removed Person", "299999999", "FALSE", 9, "FALSE"]);                    // the highest ID is a removed member (a gap of 4)
  const s1 = mkOK(G5, "After Gap, " + newReg()), r1 = applyT(s1);
  assert.strictEqual(r1.ok, true, JSON.stringify(r1)); assert.strictEqual(r1.memberId, idFor(top + 6)); assert.strictEqual(mrow(r1.memberId)[5], 10, "Position is the group's highest (9, a removed member's) + 1");
  const s2 = mkOK(G6, "Second Person, " + newReg()), r2 = applyT(s2); assert.strictEqual(r2.memberId, idFor(top + 7));
  const ids = mrows().map(r => r[0]); assert.strictEqual(new Set(ids).size, ids.length, "every Member ID is unique");
  assert.ok(ids.every(i => /^M-\d{5,}$/.test(i)));
});
check("MEMBER ID: ten additions in a row give ten different consecutive IDs", () => {
  const first = maxMemberNumber() + 1, got = [];
  for (let i = 0; i < 10; i++) { const g = GS[i % GS.length]; const r = applyT(mkOK(g, "Bulk Person " + String.fromCharCode(65 + i) + ", " + newReg())); assert.strictEqual(r.ok, true, JSON.stringify(r)); got.push(r.memberId); }
  assert.deepStrictEqual(got, Array.from({ length: 10 }, (x, i) => idFor(first + i)));
});

/* ---- duplicate registration numbers ---- */
check("DUPLICATE REG NO: a number already held by any member (same group, another group, a removed member, written with separators) or by a group's Leader Reg No is refused (DUPLICATE_REG_NO); nothing written; not marked applied", () => {
  // each case: the suggestion is approved with a fresh number, then the record changes by hand (as if another member had been added meanwhile) so that the number is taken
  const spaced = r => r.slice(0, 3) + "-" + r.slice(3, 6) + "-" + r.slice(6);
  const memberCase = (label, group, member, textOf) => {
    const reg = newReg(), s = mkOK(G7, "Dup Candidate, " + textOf(reg)), row = mem.cells[rowOf(mem, member.memberId)], saved = row[3];
    const before = dbSnap(); row[3] = reg; const afterEdit = dbSnap(), r = applyT(s); const afterApply = dbSnap(); row[3] = saved;
    assert.strictEqual(r.ok, false, label); assert.strictEqual(r.error.code, "DUPLICATE_REG_NO", label);
    assert.strictEqual(r.error.fields.memberId, member.memberId, label); assert.strictEqual(r.error.fields.groupId, group.groupId, label);
    assert.ok(afterApply === afterEdit && afterEdit !== before, label + ": the refused request wrote nothing");
    assert.strictEqual(appliedRows().filter(x => x[2] === s).length, 0, label + ": not marked applied");
  };
  memberCase("same group", G7, G7.members[1], r => r);
  memberCase("another group", G8, G8.members[1], r => r);
  memberCase("separators in the suggestion", G8, G8.members[3] || G8.members[1], spaced);
  // a REMOVED member's number is also taken
  const regR = newReg(), sR = mkOK(G7, "Dup Removed Person, " + regR);
  mem.cells.push([idFor(maxMemberNumber() + 1), G8.groupId, "Gone Person", regR, "FALSE", 20, "FALSE"]);
  let before = dbSnap(), r = applyT(sR); assert.strictEqual(r.error.code, "DUPLICATE_REG_NO"); assert.ok(/removed member/.test(r.error.message)); assert.ok(dbSnap() === before);
  mem.cells.pop();
  // a group row's Leader Reg No is also taken (hand-edited copy that differs from the member row)
  const regL = newReg(), sL = mkOK(G6, "Dup Leader Copy, " + regL), gRow = grp.cells[rowOf(grp, G8.groupId)], savedL = gRow[GH.indexOf("Leader Reg No")];
  gRow[GH.indexOf("Leader Reg No")] = regL; before = dbSnap(); r = applyT(sL);
  assert.strictEqual(r.error.code, "DUPLICATE_REG_NO"); assert.strictEqual(r.error.fields.groupId, G8.groupId); assert.strictEqual(r.error.fields.memberId, undefined); assert.ok(dbSnap() === before);
  assert.strictEqual(appliedRows().filter(x => x[2] === sL).length, 0);
  gRow[GH.indexOf("Leader Reg No")] = savedL;
  // once the clash is gone the same suggestions apply (each in its own group, so neither is stale)
  assert.strictEqual(applyT(sL).ok, true); assert.strictEqual(applyT(sR).ok, true);
});
check("DUPLICATE REG NO: two approved suggestions for the SAME person in two groups: the first is applied, the second is refused and changes nothing", () => {
  const reg = newReg(), a = mkOK(G2, "Same Person, " + reg), b = mkOK(G3, "Same Person Again, " + reg);
  assert.strictEqual(applyT(a).ok, true);
  const before = dbSnap(), r = applyT(b); assert.strictEqual(r.error.code, "DUPLICATE_REG_NO"); assert.ok(dbSnap() === before);
  assert.strictEqual(mrows().filter(x => x[3] === reg).length, 1);
});
check("DUPLICATE REG NO: the registration number of an existing member can never be added again (checked at the database, whatever the form allowed)", () => {
  const victim = G8.members[2];
  const s = mkOK(G4, "Someone Else, " + victim.regNo); const before = dbSnap(), r = applyT(s);
  assert.strictEqual(r.error.code, "DUPLICATE_REG_NO"); assert.strictEqual(r.error.fields.memberId, victim.memberId); assert.ok(dbSnap() === before);
});

/* ---- refusals that write nothing ---- */
check("BAD_DATA / not found / stale: unreadable or incomplete proposal, a named member, a missing group, a changed group are refused; nothing written", () => {
  const before = () => dbSnap();
  let s = mkOK(G2, "Missing Number Person, " + newReg()); setS(s, "New Value", JSON.stringify({ proposedChange: "Missing Number Person" })); let b = before(); assert.strictEqual(applyT(s).error.code, "BAD_DATA"); assert.ok(before() === b);
  setS(s, "New Value", "not json"); b = before(); assert.strictEqual(applyT(s).error.code, "BAD_DATA"); assert.ok(before() === b);
  setS(s, "New Value", JSON.stringify({ proposedChange: "222009123" })); b = before(); assert.strictEqual(applyT(s).error.code, "BAD_DATA"); assert.ok(before() === b);        // no name
  setS(s, "New Value", JSON.stringify({ proposedChange: "Two Numbers 222009123 222009124" })); b = before(); assert.strictEqual(applyT(s).error.code, "BAD_DATA"); assert.ok(before() === b);
  s = mkOK(G2, "Named Member Person, " + newReg()); setS(s, "Target Member ID", G2.members[0].memberId); b = before(); assert.strictEqual(applyT(s).error.code, "BAD_DATA"); assert.ok(before() === b);
  s = mkOK(G2, "Ghost Group Person, " + newReg()); setS(s, "Group ID", "RG-9999"); b = before(); assert.strictEqual(applyT(s).error.code, "GROUP_NOT_FOUND"); assert.ok(before() === b);
  s = mkOK(G2, "Stale Person, " + newReg()); const other = mkOK(G2, "First Winner, " + newReg()); assert.strictEqual(applyT(other).ok, true);
  b = before(); const r = applyT(s); assert.strictEqual(r.error.code, "STALE_VERSION"); assert.deepStrictEqual(r.error.fields, { baseVersion: r.error.fields.baseVersion, currentVersion: r.error.fields.baseVersion + 1 }); assert.ok(before() === b);
});

/* ---- failures take the new row out again ---- */
const mkFresh = (g, name) => mkOK(g, name + ", " + newReg());
check("a failure while writing Version (the commit cell of the group) takes the new Members row out again and restores the group; nothing is marked; a retry then works with the same ID", () => {
  const g = GS[3], s = mkFresh(g, "Rollback One"), mB = memberSnap(), gB = groupSnap(), logBefore = logRows().length, origG = grp.getRange.bind(grp); let failed = false;
  const expectId = idFor(maxMemberNumber() + 1);
  grp.getRange = (r, c, nr, nc) => { const rg = origG(r, c, nr, nc); if (r > 1 && c === GH.indexOf("Version") + 1) { const real = rg.setValues.bind(rg); rg.setValues = v => { if (!failed) { failed = true; throw new Error("boom"); } return real(v); }; } return rg; };
  const r = applyT(s); grp.getRange = origG; assert.ok(failed); assert.strictEqual(r.error.code, "SERVER_ERROR");
  assert.ok(memberSnap() === mB && groupSnap() === gB); assert.strictEqual(logRows().length, logBefore); assert.strictEqual(mem.getLastRow(), mrows().length + 1, "no stray row is left below the data");
  const again = applyT(s); assert.strictEqual(again.ok, true); assert.strictEqual(again.memberId, expectId); assert.strictEqual(appliedRows().filter(x => x[2] === s).length, 1);
});
check("a failure while inserting the member row (nothing, or half a row, was written) leaves Members and the group as they were; a retry works", () => {
  const g = GS[4], s = mkFresh(g, "Rollback Two"), mB = memberSnap(), gB = groupSnap(), logBefore = logRows().length, origM = mem.getRange.bind(mem); let failed = false;
  mem.getRange = (r, c, nr, nc) => { const rg = origM(r, c, nr, nc); if (r > 1 && nc === 7) { const real = rg.setValues.bind(rg); rg.setValues = v => { if (!failed) { failed = true; real([v[0].map((x, i) => (i < 3 ? x : ""))]); throw new Error("half written"); } return real(v); }; } return rg; };
  const r = applyT(s); mem.getRange = origM; assert.ok(failed); assert.strictEqual(r.error.code, "SERVER_ERROR");
  assert.ok(memberSnap() === mB && groupSnap() === gB); assert.strictEqual(logRows().length, logBefore); assert.strictEqual(applyT(s).ok, true);
});
check("if the marker row cannot be written, the new member row is taken out and the group put back exactly; the list cache stays; no marker; the suggestion can then be applied once", () => {
  const g = GS[5], s = mkFresh(g, "Rollback Three"); callList(ctx); const cacheBefore = cache.store["list_v1"]; assert.ok(cacheBefore);
  const mB = memberSnap(), gB = groupSnap(), logBefore = logRows().length, origL = logSheet.getRange.bind(logSheet);
  logSheet.getRange = (r, c, nr, nc) => { if (r === logSheet.getLastRow() + 1) throw new Error("log quota"); return origL(r, c, nr, nc); };
  const r = applyT(s); logSheet.getRange = origL;
  assert.strictEqual(r.error.code, "SERVER_ERROR"); assert.ok(memberSnap() === mB && groupSnap() === gB); assert.strictEqual(logRows().length, logBefore); assert.strictEqual(cache.store["list_v1"], cacheBefore);
  assert.strictEqual(applyT(s).ok, true); assert.strictEqual(appliedRows().filter(x => x[2] === s).length, 1);
  const ids = mrows().map(x => x[0]); assert.strictEqual(new Set(ids).size, ids.length);
});
check("damaged Members headers or damaged ActivityLog headers: DATABASE_UNAVAILABLE, nothing applied", () => {
  const s = mkFresh(GS[6], "Damaged Tab");
  const head = mem.cells[0].slice(); mem.cells[0][2] = "Full name"; let before = dbSnap(), r = applyT(s); assert.strictEqual(r.error.code, "DATABASE_UNAVAILABLE"); assert.ok(dbSnap() === before); mem.cells[0] = head;
  const lh = logSheet.cells[0].slice(); logSheet.cells[0][1] = "Renamed"; before = dbSnap(); r = applyT(s); assert.strictEqual(r.error.code, "DATABASE_UNAVAILABLE"); assert.ok(dbSnap() === before); logSheet.cells[0] = lh;
  assert.strictEqual(applyT(s).ok, true);
});

/* ---- everything else stays as it was ---- */
check("write counts: one addition appends ONE Members row, writes 2 group cells (Updated At, Version) and one log row; Suggestions, Config and Form Responses 1 receive no write", () => {
  const s = mkFresh(GS[7], "Write Count"), w = ["Suggestions", "Config", "Form Responses 1"].map(nm => sheet(nm).writes), g0 = grp.writes, l0 = logSheet.writes, tabs = otherTabs(), count = mrows().length;
  assert.strictEqual(applyT(s).ok, true); assert.strictEqual(grp.writes - g0, 2); assert.ok(logSheet.writes > l0); assert.strictEqual(mrows().length, count + 1);
  assert.deepStrictEqual(["Suggestions", "Config", "Form Responses 1"].map(nm => sheet(nm).writes), w); assert.ok(otherTabs() === tabs);
});
check("unrelated records unchanged at the end: no member was changed or removed, leaders, topics, supervisors and comments are exactly as migrated; every group only gained members", () => {
  const l = callList(ctx).groups;
  l.forEach(g => { const o = list0.groups.filter(x => x.groupId === g.groupId)[0];
    assert.strictEqual(g.topic, o.topic); assert.deepStrictEqual(g.supervisor, o.supervisor); assert.strictEqual(g.comments, o.comments); assert.deepStrictEqual(g.leader, o.leader);
    o.members.forEach(om => { const m = g.members.filter(x => x.memberId === om.memberId)[0]; assert.deepStrictEqual(m, om); });
    g.members.filter(m => !o.members.some(om => om.memberId === m.memberId)).forEach(m => assert.strictEqual(m.isLeader, false)); });
  const migrated = list0.groups.reduce((k, g) => k + g.members.length, 0);
  assert.strictEqual(mem.cells.slice(1).filter(r => r[6] === "TRUE" && filled(r)).length, callList(ctx).groups.reduce((k, g) => k + g.members.length, 0));
  assert.ok(callList(ctx).groups.reduce((k, g) => k + g.members.length, 0) > migrated);
  const regs = mrows().map(r => String(r[3]).replace(/\D/g, "")).filter(Boolean); assert.strictEqual(new Set(regs).size, regs.length, "no registration number appears twice in Members");
  const ids = mrows().map(r => r[0]); assert.strictEqual(new Set(ids).size, ids.length);
  mrows().forEach(r => { assert.ok(/^M-\d{5,}$/.test(r[0])); assert.ok(r[4] === "TRUE" || r[4] === "FALSE"); assert.ok(r[6] === "TRUE" || r[6] === "FALSE"); assert.ok(GS.some(g => g.groupId === r[1])); });
});
check("applying decides nothing: Status, Decided At and Decision Note are as decided; no secret in the log", () => {
  assert.strictEqual(scell(sPending, "Status"), "PENDING"); assert.strictEqual(scell(sRejected, "Status"), "REJECTED"); assert.strictEqual(scell(sFirst, "Status"), "APPROVED"); assert.ok(isDate(scell(sFirst, "Decided At"))); assert.strictEqual(scell(sFirst, "Decision Note"), "");
  assert.ok(!JSON.stringify(logRows()).includes(T) && !JSON.stringify(logRows()).includes(TEST_PASSWORD));
});
check("the Step 8E1 to 8E3 types still apply (topic, comment, supervisor, member correction)", () => {
  const g = GS[1], mk2 = (type, field, text, tid) => { ageSubmissions(); const r = post({ action: "suggest", requestId: rid(), type, groupId: g.groupId, baseVersion: current(g.groupId).version, targetMemberId: tid || null, field, proposedChange: text, explanation: "A good reason for this." }); assert.strictEqual(r.ok, true, JSON.stringify(r)); assert.strictEqual(decide(r.suggestionId, "APPROVE").ok, true); return r.suggestionId; };
  assert.deepStrictEqual(applyT(mk2("TOPIC", "topic", "A regression topic for the member add step")).changed, ["Topic"]);
  assert.deepStrictEqual(applyT(mk2("COMMENT", "comments", "A regression comment")).changed, ["Group Comments"]);
  assert.deepStrictEqual(applyT(mk2("SUPERVISOR", "supervisor", "Email: regression@example.org")).changed, ["Supervisor Email"]);
  const m = current(g.groupId).members.filter(x => !x.isLeader)[0];
  assert.deepStrictEqual(applyT(mk2("MEMBER_CORRECT", "member", "Name: Regression Corrected", m.memberId)).changed, ["Member Name"]);
});

console.log("\n" + passed + " checks passed");
