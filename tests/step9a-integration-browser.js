/*
 * Step 9A: FINAL INTEGRATION CHECK. The REAL page (index.html, js/, css/) in Chromium talks to the REAL Apps Script files (apps-script/*.gs) through
 * the web-app URL; only Google itself is imitated (in-memory Sheets / properties / cache, tests/lib/fake-sheets.js). Nothing in the page is mocked.
 * Every click below is a click on the real interface; every assertion about records reads the imitated sheets directly.
 *
 *   node tests/step9a-integration-browser.js [screenshot-dir]
 */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const { chromium } = require("playwright");
const { freshDatabase, FakeCache, FakeProperties, callList, ROOT } = require("./lib/fake-sheets");

const URL_API = "https://script.google.com/macros/s/INTEGRATION/exec";
const PW = "Test-Only-Passphrase-4821";
const shots = process.argv[2];
let passed = 0;
const ok = n => { passed++; console.log("PASS  " + n); };

const cache = new FakeCache(), props = new FakeProperties({ APPROVER_PASSWORD: PW });
const { ss, ctx } = freshDatabase({ cache, props });
ctx.Utilities.sleep = () => {};
ctx.runMigration();
const sheet = n => ss.getSheetByName(n);
const FORM_BEFORE = sheet("Form Responses 1").snapshot();
const posts = [];                                           // every action the page sent, in order
let lastToken = null;

function backend(route) {
  const req = route.request();
  let out;
  if (req.method() === "GET") {
    const params = Object.fromEntries(new URL(req.url()).searchParams);
    out = ctx.doGet({ parameter: params });
  } else {
    const body = JSON.parse(req.postData());
    posts.push(body.action);
    out = ctx.doPost({ postData: { contents: req.postData() } });
    const j = JSON.parse(out.getContent());
    if (body.action === "unlock" && j.ok) lastToken = j.token;
  }
  return route.fulfill({ contentType: "application/json", body: out.getContent() });
}
const post = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).getContent());

const rows = n => sheet(n).cells.slice(1).filter(r => r && r.some(v => v !== "" && v != null));
const GH = rows("ResearchGroups").length;
const recordsSnap = () => JSON.stringify(sheet("ResearchGroups").cells) + "|" + JSON.stringify(sheet("Members").cells);
const suggestion = id => rows("Suggestions").filter(r => r[0] === id)[0];
const logActions = () => rows("ActivityLog").map(r => r[1] + ":" + r[2]);

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route("**/js/config.js", r => r.fulfill({ contentType: "text/javascript",
    body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace(/API_URL: "[^"]*"/, 'API_URL: "' + URL_API + '"').replace("REFRESH_INTERVAL_MS: 60000", "REFRESH_INTERVAL_MS: 3600000") }));
  await page.route("https://script.google.com/**", backend);
  await page.goto("file://" + path.join(ROOT, "index.html"));

  /* ---------- 1. public dashboard ---------- */
  const truth = callList(ctx).groups;                                  // what the sheets hold, through the real list action
  await page.waitForSelector(".group-row");
  assert.strictEqual(await page.locator(".group-row").count(), GH);
  const shown = await page.$$eval(".group-row", els => els.map(e => e.getAttribute("data-group")));
  assert.deepStrictEqual(shown.slice().sort(), rows("ResearchGroups").map(r => r[0]).sort());
  assert.strictEqual(await page.textContent("#total-groups"), String(GH));
  const activeMembers = rows("Members").filter(r => String(r[6]).toUpperCase() === "TRUE").length;
  assert.strictEqual(await page.textContent("#total-members"), String(activeMembers));
  assert.strictEqual(await page.textContent("#live-label"), "LIVE");
  ok("1. dashboard lists exactly the " + GH + " groups in ResearchGroups and " + activeMembers + " active members, status LIVE");
  if (shots) await page.screenshot({ path: path.join(shots, "9a-dashboard.png"), fullPage: true });

  /* ---------- 2. search + details ---------- */
  const g1 = truth[0], lead = g1.leader, mem = g1.members.filter(m => !m.isLeader)[0];
  await page.fill("#search", lead.regNo); await page.waitForTimeout(350);
  assert.ok((await page.locator(".group-row").count()) >= 1);
  assert.ok((await page.$$eval(".group-row", e => e.map(x => x.getAttribute("data-group")))).includes(g1.groupId));
  await page.fill("#search", mem.name.split(" ")[0]); await page.waitForTimeout(350);
  assert.ok((await page.$$eval(".group-row", e => e.map(x => x.getAttribute("data-group")))).includes(g1.groupId));
  await page.fill("#search", g1.supervisor.name.split(/\s+/).pop()); await page.waitForTimeout(350);
  assert.ok((await page.$$eval(".group-row", e => e.map(x => x.getAttribute("data-group")))).includes(g1.groupId));
  await page.fill("#search", "zzzz-no-such"); await page.waitForTimeout(350);
  assert.strictEqual(await page.locator(".group-row").count(), 0);
  await page.fill("#search", ""); await page.waitForTimeout(350);
  assert.strictEqual(await page.locator(".group-row").count(), GH);
  ok("2a. search by leader reg no, member name, supervisor; no-match; clearing restores all");
  await page.click('.group-row[data-group="' + g1.groupId + '"]');
  await page.waitForSelector("#group-modal:not([hidden])");
  const detail = await page.textContent("#group-detail");
  assert.ok(detail.includes(lead.name.trim()) && detail.includes(lead.regNo) && detail.includes(mem.name.trim()) && detail.includes(mem.regNo));
  assert.strictEqual(await page.locator("#group-detail .member-list li").count(), g1.members.length);
  ok("2b. group details show leader, topic block, supervisor and all " + g1.members.length + " members");
  await page.keyboard.press("Escape");

  /* ---------- 3. suggestions: submit + track ---------- */
  async function submitSuggestion(group, type, change, reason, memberId) {
    await page.click("#suggest-open");
    await page.waitForSelector("#suggest-modal:not([hidden])");
    await page.selectOption("#sg-group", group.groupId);
    await page.selectOption("#sg-type", type);
    if (memberId) await page.selectOption("#sg-member", memberId);
    if (change) for (const [box, value] of Object.entries(change)) await page.fill("#sg-" + box, value);   // Stage 4: one box per detail
    await page.fill("#sg-reason", reason);
    await page.click("#sg-submit");
    await page.waitForSelector("#sg-done:not([hidden])", { timeout: 5000 }).catch(async e => { throw new Error("submit failed: alert=" + (await page.textContent("#sg-alert")) + " errors=" + (await page.$$eval("[id^=e-]:not([hidden])", x => x.map(y => y.id + ":" + y.textContent).join(";")))); });
    const note = await page.textContent("#sg-done-note");
    const id = (note.match(/S-\d{5,}/) || [])[0];
    assert.ok(id, note);
    await page.click("#sg-close");
    return id;
  }
  const recs0 = recordsSnap();
  const gA = truth[0], gB = truth[1], gC = truth[2];
  const idA = await submitSuggestion(gA, "TOPIC", { topic: "Integration check topic for group A" }, "Topic was reworded.");
  const idB = await submitSuggestion(gB, "COMMENT", { comment: "Integration check comment for group B" }, "Adding a note.");
  const idC = await submitSuggestion(gC, "TOPIC", { topic: "Integration check topic for group C (to be rejected)" }, "Wrong topic.");
  for (const id of [idA, idB, idC]) {
    const r = suggestion(id); assert.ok(r); assert.strictEqual(r[9], "PENDING"); assert.ok(r[10]);
  }
  assert.strictEqual(suggestion(idA)[8], gA.version);                  // Base Version = the version the visitor saw
  assert.strictEqual(recordsSnap(), recs0);
  ok("3a. three suggestions submitted through the form are saved as PENDING with the right group, type and base version; official records unchanged");

  await page.click("#track-open");
  await page.waitForSelector("#track-modal:not([hidden])");
  await page.waitForSelector(".track-item");
  const trackText = await page.textContent("#track-list");
  [idA, idB, idC].forEach(id => assert.ok(trackText.includes(id)));
  assert.ok(!trackText.includes("Integration check topic"));          // proposed text is never shown publicly
  assert.strictEqual(await page.locator('.track-item[data-suggestion="' + idA + '"] .status').textContent(), "PENDING");
  await page.selectOption("#track-status", "PENDING");
  assert.strictEqual(await page.locator(".track-item").count(), 3);
  await page.keyboard.press("Escape");
  ok("3b. Track Suggestions lists the three suggestions as PENDING, never shows the proposed text, status filter works");

  /* ---------- 4. approver login / logout ---------- */
  await page.click("#approver-open");
  await page.waitForSelector("#approver-modal:not([hidden])");
  await page.fill("#ap-password", "wrong-password"); await page.click("#ap-submit");
  await page.waitForFunction(() => !document.getElementById("ap-alert").hidden || !document.getElementById("e-ap-password").hidden);
  assert.ok(!(await page.isVisible("#ap-list-view")));
  assert.strictEqual(await page.inputValue("#ap-password"), "");
  ok("4a. wrong password is refused and the dashboard stays hidden");
  await page.fill("#ap-password", PW); await page.click("#ap-submit");
  await page.waitForSelector("#ap-list .review-row");
  ok("4b. correct password opens the Approver Dashboard");

  /* ---------- 5. pending in the approval dashboard ---------- */
  assert.strictEqual(await page.textContent("#ap-pending-count"), "3");
  const ids = await page.$$eval("#ap-list .review-row", e => e.map(x => x.getAttribute("data-suggestion")));
  assert.deepStrictEqual(ids, [idA, idB, idC]);                        // oldest first
  await page.click('#ap-list [data-suggestion="' + idA + '"]');
  await page.waitForSelector("#ap-approve");
  const d = await page.textContent("#ap-detail");
  assert.ok(d.includes("Integration check topic for group A") && d.includes("Topic was reworded.") && d.includes("Group " + Number(gA.groupId.slice(3))));
  ok("5. all 3 pending suggestions appear (count 3, oldest first); details show proposed change, reason and the current record");
  if (shots) await page.screenshot({ path: path.join(shots, "9a-approver-detail.png"), fullPage: true });

  /* ---------- 6/7/8. approve + reject ---------- */
  await page.click("#ap-approve"); await page.click("#ap-confirm-yes");
  await page.waitForSelector("#ap-decision-result");
  assert.strictEqual(suggestion(idA)[9], "APPROVED"); assert.ok(suggestion(idA)[11]);
  assert.notStrictEqual(recordsSnap(), recs0);                         // Step 12B2: the page applies the approval at once, so the official record changed
  const recsAfterA = recordsSnap();
  await page.click("#ap-back");
  await page.click('#ap-list [data-suggestion="' + idC + '"]');
  await page.waitForSelector("#ap-reject");
  await page.click("#ap-reject"); await page.fill("#ap-reject-note", "Not supported by the supervisor."); await page.click("#ap-confirm-yes");
  await page.waitForSelector("#ap-decision-result");
  assert.strictEqual(suggestion(idC)[9], "REJECTED"); assert.strictEqual(suggestion(idC)[12], "Not supported by the supervisor.");
  assert.strictEqual(recordsSnap(), recsAfterA);                       // a rejection changes no record
  await page.click("#ap-back");
  await page.waitForFunction(() => document.getElementById("ap-pending-count").textContent === "1");
  ok("6. Approve (A) and Reject with note (C) are recorded through the page; pending count drops to 1; the approval was applied by the page, the rejection changed no record");

  // Step 12B2: Approve in the page already applied idA (the page sent "apply" itself). A second apply is refused by the server.
  const apTok = lastToken; assert.ok(apTok);
  const rApply = post({ action: "apply", requestId: "int-apply-000001", token: apTok, suggestionId: idA });
  assert.strictEqual(rApply.ok, false, JSON.stringify(rApply)); assert.strictEqual(rApply.error.code, "ALREADY_APPLIED");
  const grp = id => rows("ResearchGroups").filter(r => r[0] === id)[0];
  assert.strictEqual(grp(gA.groupId)[6], "Integration check topic for group A");
  assert.strictEqual(grp(gA.groupId)[14], gA.version + 1);
  ok("7a. Approve in the page applied the topic suggestion: it wrote the topic into the correct group, Version + 1");
  assert.strictEqual(rows("ResearchGroups").length, GH);
  const rRej = post({ action: "apply", requestId: "int-apply-000002", token: apTok, suggestionId: idC });
  assert.strictEqual(rRej.ok, false); assert.strictEqual(rRej.error.code, "NOT_APPROVED");
  assert.notStrictEqual(grp(gC.groupId)[6], "Integration check topic for group C (to be rejected)");
  const rPend = post({ action: "apply", requestId: "int-apply-000003", token: apTok, suggestionId: idB });
  assert.strictEqual(rPend.ok, false); assert.strictEqual(rPend.error.code, "NOT_APPROVED");
  assert.notStrictEqual(grp(gB.groupId)[11], "Integration check comment for group B");
  ok("8. a REJECTED and a still-PENDING suggestion are refused by apply (NOT_APPROVED) and never change a record");
  const logs = logActions();
  assert.deepStrictEqual(logs.filter(x => /^SUGGESTION_APPLIED/.test(x)), ["SUGGESTION_APPLIED:" + idA]);
  [idA, idB, idC].forEach(id => assert.ok(logs.some(x => x.endsWith(":" + id) && /SUBMIT|CREATE|SUGGEST/.test(x)), "no submit log row for " + id + " in " + JSON.stringify(logs)));
  assert.ok(logs.includes("SUGGESTION_APPROVED:" + idA) && logs.includes("SUGGESTION_REJECTED:" + idC));
  assert.ok(logs.filter(x => /^SUGGESTION_APPLIED/.test(x)).length === 1);
  ok("9. ActivityLog has SUGGESTION_SUBMITTED/APPROVED/REJECTED rows and exactly one SUGGESTION_APPLIED, for the applied change only");

  /* ---------- the page shows the applied change (public refresh) ---------- */
  await page.click("#ap-logout");
  await page.waitForSelector("#approver-modal", { state: "hidden" });
  await page.reload();
  await page.waitForSelector(".group-row");
  await page.click('.group-row[data-group="' + gA.groupId + '"]');
  await page.waitForSelector("#group-modal:not([hidden])");
  assert.ok((await page.textContent("#group-detail")).includes("Integration check topic for group A"));
  await page.keyboard.press("Escape");
  ok("7b. after the change is applied the public page shows the new topic");

  /* ---------- 7c. the other four types: form payload -> approve in the page -> apply ---------- */
  await page.click("#approver-open");
  await page.fill("#ap-password", PW); await page.click("#ap-submit");
  await page.waitForSelector("#ap-list .review-row");
  const live = gid => callList(ctx).groups.filter(g => g.groupId === gid)[0];
  await page.reload(); await page.waitForSelector(".group-row");                 // fresh versions for the form
  const gS = live(truth[3].groupId), gM = live(truth[4].groupId), gR = live(truth[5].groupId), gAdd = live(truth[6].groupId);
  const mC = gM.members.filter(m => !m.isLeader)[0], mR = gR.members.filter(m => !m.isLeader)[0];
  const idS = await submitSuggestion(gS, "SUPERVISOR", { name: "Dr Integration Check", email: "int.check@example.org", phone: "+250788123456" }, "New supervisor was appointed.");
  const idM = await submitSuggestion(gM, "MEMBER_CORRECT", { name: "Uwase Integration Marie", regNo: "899000111" }, "The name had a typo.", mC.memberId);
  const idR = await submitSuggestion(gR, "MEMBER_REMOVE", null, "Student left the group.", mR.memberId);
  const idN = await submitSuggestion(gAdd, "MEMBER_ADD", { name: "Habimana Integration Eric", regNo: "899000222" }, "Student joined the group.");
  await page.click("#approver-open");
  await page.fill("#ap-password", PW); await page.click("#ap-submit");
  await page.waitForSelector("#ap-list .review-row");
  for (const id of [idS, idM, idR, idN]) {
    await page.click('#ap-list [data-suggestion="' + id + '"]');
    await page.waitForSelector("#ap-approve");
    await page.click("#ap-approve"); await page.click("#ap-confirm-yes");
    await page.waitForSelector("#ap-decision-result");
    await page.click("#ap-back");
  }
  const tok2 = lastToken;
  // Step 12B2: the four approvals above were applied by the page itself (no direct "apply" call here); a second apply is refused.
  [idS, idM, idR, idN].forEach(id => { const r = post({ action: "apply", requestId: "int-" + id + "-aaaa", token: tok2, suggestionId: id }); assert.strictEqual(r.ok, false, id + " " + JSON.stringify(r)); assert.strictEqual(r.error.code, "ALREADY_APPLIED"); });
  assert.strictEqual(grp(gS.groupId)[7], "Dr Integration Check"); assert.strictEqual(grp(gS.groupId)[8], "int.check@example.org"); assert.strictEqual(grp(gS.groupId)[9], "+250788123456");
  const mrow = id => rows("Members").filter(r => r[0] === id)[0];
  assert.strictEqual(mrow(mC.memberId)[2], "Uwase Integration Marie"); assert.strictEqual(String(mrow(mC.memberId)[3]), "899000111");
  assert.strictEqual(mrow(mR.memberId)[6], "FALSE");
  const added = rows("Members").filter(r => String(r[3]) === "899000222");
  assert.strictEqual(added.length, 1); assert.strictEqual(added[0][1], gAdd.groupId);
  const lg = logActions();
  [idS, idM, idR, idN].forEach(id => assert.ok(lg.includes("SUGGESTION_APPLIED:" + id)));
  assert.strictEqual(lg.filter(x => /^SUGGESTION_APPLIED/.test(x)).length, 5);
  await page.keyboard.press("Escape");
  ok("7c. supervisor, member correction, member removal and member addition submitted through the form, approved in the page, which applies each one itself: each updates exactly the right record and logs one SUGGESTION_APPLIED");

  /* ---------- 4c. logout really ends the session ---------- */
  const afterLogout = post({ action: "approverList", requestId: "int-list-0000001", token: apTok });
  assert.strictEqual(afterLogout.ok, false); assert.strictEqual(afterLogout.error.code, "UNAUTHORIZED");
  assert.ok(posts.includes("approverLogout"));
  await page.click("#approver-open");                                  // still logged in from 7c: open, then log out with the real button
  await page.waitForSelector("#ap-logout", { state: "visible" });
  await page.click("#ap-logout");
  await page.waitForSelector("#approver-modal", { state: "hidden" });
  assert.strictEqual(post({ action: "approverList", requestId: "int-list-0000002", token: tok2 }).error.code, "UNAUTHORIZED");
  await page.click("#approver-open");
  await page.waitForSelector("#approver-modal:not([hidden])");
  assert.ok(!(await page.isVisible("#ap-list-view")));               // reload / logout: password asked again
  assert.ok(await page.isVisible("#ap-password"));
  ok("4c. Log out invalidates the token on the server; the page asks for the password again");

  /* ---------- 10. source sheet untouched ---------- */
  assert.strictEqual(sheet("Form Responses 1").snapshot(), FORM_BEFORE);
  assert.strictEqual(sheet("Form Responses 1").writes, 0);
  ok("10. Form Responses 1 is byte-identical and received zero writes");

  assert.deepStrictEqual(errors, []);
  ok("no JavaScript errors in the page during the whole run");
  await browser.close();
  console.log("\n  " + passed + " integration checks passed (real page + real Apps Script code; Google Sheets imitated)");
})().catch(e => { console.error("FAIL", e); process.exit(1); });
