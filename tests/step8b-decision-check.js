/*
 * Browser check of the Approve / Reject buttons, the confirmation (Step 8A) and the connection to the server's "decide" action (Step 8B) (Playwright + Chromium).
 * The backend is imitated by intercepting the web-app URL. Every approver answer (login, list, detail, logout) is REAL output of the real
 * Approver.gs, Review.gs and Decide.gs running in this process against in-memory imitations of Google's services (a test password, never the real one).
 *
 *   NODE_PATH=$(npm root -g) node tests/step8b-decision-check.js [screenshot-dir]
 */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const { chromium } = require("playwright");
const { freshDatabase, FakeCache, FakeProperties, callList } = require("./lib/fake-sheets");
const ROOT = path.join(__dirname, "..");
const URL_API = "https://script.google.com/macros/s/TEST/exec";
const groupsFixture = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "list_response.json"), "utf8"));
const TEST_PASSWORD = "Test-Only-Passphrase-4821";
const SECRET_CHANGE = "SECRET-PROPOSED-TOPIC about malaria in Kigali", SECRET_WHY = "SECRET-EXPLANATION the topic changed after the defence";
const shots = process.argv[2];
let passed = 0;
const ok = name => { passed++; console.log("PASS  " + name); };

function makeServer(seed) {
  const opts = { cache: new FakeCache(), props: new FakeProperties({ APPROVER_PASSWORD: TEST_PASSWORD }) };
  const { ss, ctx } = freshDatabase(opts);
  ctx.Utilities.sleep = () => {};
  ctx.runMigration();
  const list = callList(ctx);
  const G = list.groups[0], G2 = list.groups[1], M = G.members.filter(m => !m.isLeader)[0] || G.members[0];
  const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
  let n = 0; const rid = () => "req-" + String(++n).padStart(6, "0") + "-abcdef";
  const send = over => post(Object.assign({ action: "suggest", requestId: rid(), type: "TOPIC", groupId: G.groupId, baseVersion: G.version, targetMemberId: null, field: "topic", proposedChange: SECRET_CHANGE, explanation: SECRET_WHY }, over || {}));
  const ids = {};
  if (seed !== false) {
    ids.topic = send().suggestionId;
    ids.comment = send({ type: "COMMENT", field: "comments", proposedChange: "Comment text one two three", explanation: "A good reason for the comment." }).suggestionId;
    ids.sup = send({ type: "SUPERVISOR", field: "supervisor", proposedChange: "Dr. New Person, new.person@example.org", explanation: "The supervisor changed this term." }).suggestionId;
    ids.correct = send({ type: "MEMBER_CORRECT", field: "member", targetMemberId: M.memberId, proposedChange: "Correct spelling: SHAKA Pascal", explanation: "The name was misspelt on the form." }).suggestionId;
    ids.remove = send({ type: "MEMBER_REMOVE", field: "member", targetMemberId: M.memberId, proposedChange: "", explanation: "This member left the programme." }).suggestionId;
    ids.add = send({ type: "MEMBER_ADD", field: "member", proposedChange: "Jane DOE, 222009999", explanation: "A new member joined the group." }).suggestionId;
    ids.g2 = send({ groupId: G2.groupId, baseVersion: G2.version, proposedChange: "Another group topic about nutrition", explanation: "Second group wants a clearer topic." }).suggestionId;
  }
  return { ctx, opts, ss, ids, G, G2, M, send, post };
}

async function open(browser, ctxOpts, cfg) {
  cfg = cfg || {};
  const server = cfg.server || makeServer();
  const context = await browser.newContext(Object.assign({ deviceScaleFactor: 1 }, ctxOpts));
  const page = await context.newPage();
  const errors = [], requests = [], posts = [];
  const state = { failAction: null, dropReply: null, hold: null, override: {} };
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route("**/js/config.js", route => route.fulfill({ contentType: "text/javascript",
    body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace('API_URL: ""', 'API_URL: "' + URL_API + '"').replace("REFRESH_INTERVAL_MS: 60000", "REFRESH_INTERVAL_MS: 0") }));
  await page.route("https://script.google.com/**", async route => {
    const req = route.request(), method = req.method(), url = req.url();
    requests.push({ method, url, type: req.headers()["content-type"] || "" });
    if (method === "POST") {
      const rawBody = req.postData(); const body = JSON.parse(rawBody); posts.push({ url, raw: rawBody, body });
      if (state.failAction === body.action) return route.abort();
      if (state.dropReply === body.action) { server.ctx.doPost({ postData: { contents: rawBody } }); return route.abort(); }   // the server saved it, the reply never arrived
      if (state.hold && state.hold.action === body.action) { const reply = server.ctx.doPost({ postData: { contents: rawBody } }).getContent(); await state.hold.promise; return route.fulfill({ contentType: "application/json", body: reply }); }
      if (state.override[body.action]) return route.fulfill({ contentType: "application/json", body: JSON.stringify(state.override[body.action]) });
      return route.fulfill({ contentType: "application/json", body: server.ctx.doPost({ postData: { contents: rawBody } }).getContent() });
    }
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(groupsFixture) });
  });
  await page.goto("file://" + path.join(ROOT, "index.html"));
  await page.waitForSelector(".group-row");
  return { context, page, errors, requests, posts, state, server };
}
const visible = (p, sel) => p.locator(sel).isVisible();
const act = (t, a) => t.posts.filter(x => x.body.action === a);
async function login(p) { if (!(await p.locator("#approver-modal").isVisible())) await p.click("#approver-open"); await p.fill("#ap-password", TEST_PASSWORD); await p.click("#ap-submit"); await p.waitForSelector("#ap-in:not([hidden])"); }
async function listLoaded(p) { await p.waitForSelector("#ap-list .review-row, #ap-list .empty"); }
const dashText = p => p.evaluate(() => document.getElementById("approver-modal").textContent + document.getElementById("ap-list").innerHTML + document.getElementById("ap-detail").innerHTML);
const pageHas = async (p, s) => (await p.content()).includes(s) || (await p.evaluate(() => document.body.textContent)).includes(s);

(async () => {
  const browser = await chromium.launch();
  const sheetsSnap = t => t.server.ss.snapshot();
  const POST_ACTIONS = t => t.posts.map(x => x.body.action);
  const openDetailOf = async (p, id) => { await p.click('#ap-list .review-row[data-suggestion="' + id + '"]'); await p.waitForSelector("#ap-detail-title"); };

  /* ============ desktop ============ */
  let t = await open(browser, { viewport: { width: 1280, height: 900 } }), p = t.page;
  const ids = t.server.ids;
  await login(p); await listLoaded(p);
  assert.strictEqual(await p.locator("#ap-list button").evaluateAll(b => b.filter(x => /approve|reject/i.test(x.textContent)).length), 0);
  assert.strictEqual(await p.locator("#ap-approve, #ap-reject").count(), 0); ok("the pending list has no Approve / Reject buttons (only the details do)");

  const before = sheetsSnap(t);
  await openDetailOf(p, ids.topic);
  assert.ok(await visible(p, "#ap-approve") && await visible(p, "#ap-reject")); assert.strictEqual((await p.textContent("#ap-approve")).trim(), "Approve"); assert.strictEqual((await p.textContent("#ap-reject")).trim(), "Reject"); ok("a pending suggestion's details show an Approve and a Reject button");
  assert.match(await p.textContent("#ap-detail-title"), new RegExp(ids.topic + "\\s+PENDING")); assert.match(await p.textContent("#ap-decision"), /stays PENDING until a decision is submitted/); ok("the suggestion is shown as PENDING and says it stays pending until a decision is submitted");
  assert.strictEqual(await p.locator("#ap-confirm-yes").count(), 0); ok("nothing is asked or done until a button is pressed");
  if (shots) await p.screenshot({ path: path.join(shots, "approve-buttons-desktop.png") });

  /* approve -> confirmation */
  await p.click("#ap-approve");
  assert.ok(await visible(p, "#ap-confirm-yes") && await visible(p, "#ap-confirm-no")); assert.ok(!(await visible(p, "#ap-approve")) && !(await visible(p, "#ap-reject")));
  const ct = await p.textContent("#ap-decision");
  assert.match(ct, new RegExp("Approve suggestion " + ids.topic + "\\?")); assert.match(ct, /RG-\d{4}/); assert.strictEqual((await p.textContent("#ap-confirm-yes")).trim(), "Yes, approve"); assert.strictEqual((await p.textContent("#ap-confirm-no")).trim(), "Go back"); ok("Approve asks for confirmation first, naming the suggestion and the group (Yes, approve / Go back)");
  assert.strictEqual(await p.evaluate(() => document.activeElement.id), "ap-confirm-no"); ok("focus starts on the safe choice (Go back)");
  assert.strictEqual(await p.locator("#ap-decision [role=group]").count(), 1); assert.strictEqual(await p.getAttribute("#ap-decision [role=group]", "aria-labelledby"), "ap-confirm-title"); ok("the confirmation is a labelled group (screen-reader friendly)");
  assert.deepStrictEqual(POST_ACTIONS(t).filter(a => !["unlock", "approverList", "approverDetail"].includes(a)), []); ok("showing the confirmation sends nothing to the server");
  if (shots) await p.screenshot({ path: path.join(shots, "approve-confirm-desktop.png") });

  /* go back */
  await p.click("#ap-confirm-no");
  assert.ok(await visible(p, "#ap-approve") && await visible(p, "#ap-reject") && !(await visible(p, "#ap-confirm-yes"))); assert.strictEqual(await p.evaluate(() => document.activeElement.id), "ap-approve"); ok("Go back cancels: the buttons return and nothing has been decided");

  /* reject -> confirmation, then keyboard */
  await p.click("#ap-reject");
  assert.match(await p.textContent("#ap-decision"), new RegExp("Reject suggestion " + ids.topic + "\\?")); assert.strictEqual((await p.textContent("#ap-confirm-yes")).trim(), "Yes, reject"); ok("Reject asks for confirmation first (Yes, reject / Go back)");
  await p.keyboard.press("Enter");                                  // focus is on Go back: Enter cancels
  assert.ok(await visible(p, "#ap-reject")); await p.focus("#ap-approve"); await p.keyboard.press("Enter");
  assert.ok(await visible(p, "#ap-confirm-yes")); ok("both buttons and the confirmation work from the keyboard");
  await p.click("#ap-confirm-no");

  await p.click("#ap-back");
  /* every suggestion type gets the buttons; opening another suggestion starts clean */
  for (const k of ["comment", "sup", "correct", "remove", "add", "g2"]) {
    await openDetailOf(p, ids[k]);
    assert.ok(await visible(p, "#ap-approve") && await visible(p, "#ap-reject") && (await p.locator("#ap-confirm-yes").count()) === 0, k);
    await p.click("#ap-back");
  }
  ok("all 7 pending suggestions (every type, two groups) show the buttons and open without a confirmation");
  await openDetailOf(p, ids.topic); await p.click("#ap-approve"); await p.click("#ap-back"); await openDetailOf(p, ids.topic);
  assert.strictEqual(await p.locator("#ap-confirm-yes").count(), 0); ok("leaving with a confirmation open and coming back shows the buttons, not a stale confirmation");

  /* a suggestion that is no longer pending gets no buttons */
  const ss = t.server.ss.getSheetByName("Suggestions"); const sc = ss.cells[0].indexOf("Status"); assert.ok(sc >= 0);
  const rowOf = ss.cells.findIndex((r, i) => i > 0 && r && r[0] === ids.comment); assert.ok(rowOf > 0);
  await p.click("#ap-back"); ss.cells[rowOf][sc] = "APPROVED";
  await openDetailOf(p, ids.comment);
  assert.strictEqual(await p.locator("#ap-approve, #ap-reject").count(), 0); assert.match(await p.textContent("#ap-detail"), /was approved, but it has NOT been applied/); ok("a suggestion that is already decided shows no Approve / Reject buttons (Step 12B4: set to APPROVED by hand with no apply marker, it says it was approved but NOT applied)");
  ss.cells[rowOf][sc] = "PENDING";

  /* a stale group record: the warning stays and the confirmation repeats it */
  const gs = t.server.ss.getSheetByName("ResearchGroups"); const v0 = gs.cells[1][14]; gs.cells[1][14] = Number(v0) + 1;
  await p.click("#ap-back"); await openDetailOf(p, ids.topic); await p.waitForSelector("#ap-detail .notice");
  await p.click("#ap-approve");
  assert.match(await p.textContent("#ap-decision"), /record has changed since this was suggested/); ok("if the group's record has changed, the confirmation repeats the warning");
  gs.cells[1][14] = v0; await p.click("#ap-confirm-no");

  /* logout with a confirmation open wipes everything */
  await p.click("#ap-approve"); await p.click("#ap-logout");
  assert.ok(!(await pageHas(p, SECRET_CHANGE)) && !(await pageHas(p, "Yes, approve"))); assert.strictEqual(await p.locator("#ap-decision, #ap-approve, #ap-reject, #ap-confirm-yes").count(), 0); ok("Log out while a confirmation is open removes the buttons, the confirmation and the suggestion from the page");
  assert.ok(!POST_ACTIONS(t).includes("decide")); assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============ Step 8B: the decision is sent to the server ============ */
  const ROW = (srv, id) => { const sh = srv.ss.getSheetByName("Suggestions"); return sh.cells.filter(r => r && r[0] === id)[0]; };
  const statusOf = (srv, id) => ROW(srv, id)[9];
  const groupOf = (srv, id) => ROW(srv, id)[2];
  const OFFICIAL_TABS = ["ResearchGroups", "Members", "Config", "Form Responses 1"];
  const officialOf = srv => OFFICIAL_TABS.map(n => srv.ss.getSheetByName(n).snapshot()).join("|");
  const logCount = srv => srv.ss.getSheetByName("ActivityLog").cells.filter(r => r && r[1] && /^SUGGESTION_(APPROVED|REJECTED)$/.test(r[1])).length;
  const openFresh = async (viewport) => { const tt = await open(browser, viewport || { viewport: { width: 1280, height: 900 } }); await login(tt.page); await listLoaded(tt.page); return tt; };
  const approveFlow = async (pp, id, which) => { await openDetailOf(pp, id); await pp.click(which === "REJECT" ? "#ap-reject" : "#ap-approve"); await pp.click("#ap-confirm-yes"); };

  /* ---- approve ---- */
  t = await openFresh(); p = t.page;
  let srv = t.server; const official0 = officialOf(srv); const official0Groups = srv.ss.getSheetByName("ResearchGroups").snapshot(), official0Rest = srv.ss.getSheetByName("Config").snapshot() + srv.ss.getSheetByName("Form Responses 1").snapshot();
  const listReqs0 = act(t, "approverList").length;
  await approveFlow(p, srv.ids.topic, "APPROVE");
  await p.waitForSelector("#ap-decision-result");
  assert.strictEqual(act(t, "decide").length, 1); const dp = act(t, "decide")[0];
  assert.deepStrictEqual(Object.keys(dp.body).sort(), ["action", "decision", "requestId", "suggestionId", "token"]); assert.strictEqual(dp.body.decision, "APPROVE"); assert.strictEqual(dp.body.suggestionId, srv.ids.topic);
  assert.ok(!dp.url.includes(dp.body.token) && !dp.url.includes(srv.ids.topic) && dp.url === URL_API); assert.match(t.requests.filter(r => r.method === "POST")[t.posts.indexOf(dp)].type, /^text\/plain/); assert.match(dp.body.requestId, /^[0-9a-f]{24}$/); ok("Yes, approve sends ONE 'decide' request by POST: action, token, suggestion ID, the word APPROVE and a request ID; nothing in the URL");
  assert.strictEqual(statusOf(srv, srv.ids.topic), "APPROVED"); ok("the server recorded the decision: the suggestion's Status in the Sheet is APPROVED");
  assert.strictEqual((await p.textContent("#ap-decision-result")).trim(), "Suggestion " + srv.ids.topic + " was applied: the research topic of group " + groupOf(srv, srv.ids.topic) + " was updated."); ok("Step 12B2: after the approval the page asks the server to apply it, and the server's 'was applied' message is shown");
  assert.strictEqual(act(t, "apply").length, 1); const ap = act(t, "apply")[0]; assert.deepStrictEqual(Object.keys(ap.body).sort(), ["action", "requestId", "suggestionId", "token"]); assert.strictEqual(ap.body.suggestionId, srv.ids.topic); assert.ok(!ap.url.includes(ap.body.token) && ap.url === URL_API); ok("Step 12B2: exactly ONE 'apply' request was sent, by POST, after the 'decide' request (token and suggestion ID in the body only)");
  assert.ok(t.posts.indexOf(ap) > t.posts.indexOf(dp)); ok("the 'apply' request is sent after the 'decide' request, never before");
  assert.match(await p.textContent("#ap-detail-title"), new RegExp(srv.ids.topic + "\\s+APPROVED")); assert.ok(await p.locator("#ap-detail-title .status-approved").count() === 1); ok("the status tag now reads APPROVED");
  assert.strictEqual(await p.locator("#ap-approve, #ap-reject, #ap-confirm-yes, #ap-confirm-no").count(), 0); ok("the buttons and the confirmation are gone: it cannot be decided again from this screen");
  assert.strictEqual(await p.evaluate(() => document.activeElement.id), "ap-decision-result"); assert.strictEqual(await p.getAttribute("#ap-decision-result", "role"), "status"); ok("the result is announced to screen readers (role=status) and has focus");
  await p.waitForFunction(() => document.getElementById("ap-pending-count").textContent.trim() === "6");
  assert.strictEqual(act(t, "approverList").length, listReqs0 + 2); ok("the list was reloaded from the server after the decision and again after the apply; the pending count is now 6");
  await p.click("#ap-back");
  assert.strictEqual(await p.locator("#ap-list .review-row").count(), 6); assert.strictEqual(await p.locator('#ap-list [data-suggestion="' + srv.ids.topic + '"]').count(), 0); ok("back on the list: 6 pending, the approved suggestion is gone from the queue");
  assert.strictEqual(logCount(srv), 1); assert.notStrictEqual(srv.ss.getSheetByName("ResearchGroups").snapshot(), official0Groups); assert.strictEqual(srv.ss.getSheetByName("Config").snapshot() + srv.ss.getSheetByName("Form Responses 1").snapshot(), official0Rest); ok("Step 12B2: ResearchGroups now holds the applied change; Config and Form Responses 1 are byte-for-byte unchanged; one SUGGESTION_APPROVED row was added");
  if (shots) await p.screenshot({ path: path.join(shots, "decision-approved-desktop.png") });
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---- reject ---- */
  t = await openFresh(); p = t.page; srv = t.server;
  await approveFlow(p, srv.ids.comment, "REJECT"); await p.waitForSelector("#ap-decision-result");
  assert.strictEqual(act(t, "decide")[0].body.decision, "REJECT"); assert.strictEqual(statusOf(srv, srv.ids.comment), "REJECTED");
  assert.strictEqual((await p.textContent("#ap-decision-result")).trim(), "Suggestion " + srv.ids.comment + " was rejected. The group's record was not changed."); assert.ok(await p.locator("#ap-detail-title .status-rejected").count() === 1);
  assert.strictEqual(await p.locator("#ap-approve, #ap-reject").count(), 0); ok("Yes, reject sends the word REJECT; the Sheet says REJECTED; the message and the tag say rejected; no buttons remain");
  if (shots) await p.screenshot({ path: path.join(shots, "decision-rejected-desktop.png") });
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---- decided by somebody else meanwhile: ALREADY_DECIDED ---- */
  t = await openFresh(); p = t.page; srv = t.server;
  await openDetailOf(p, srv.ids.sup); await p.click("#ap-reject"); await p.waitForSelector("#ap-confirm-yes");
  ROW(srv, srv.ids.sup)[9] = "APPROVED";                                          // another approver decided it while this screen was open
  const snapBefore = srv.ss.snapshot(); await p.click("#ap-confirm-yes"); await p.waitForSelector("#ap-decision-result");
  assert.strictEqual((await p.textContent("#ap-decision-result")).trim(), "Suggestion " + srv.ids.sup + " has already been approved. Nothing was changed."); assert.strictEqual(await p.getAttribute("#ap-decision-result", "role"), "alert"); ok("a suggestion decided meanwhile: the server's 'has already been approved. Nothing was changed.' is shown as an alert");
  assert.strictEqual(await p.locator("#ap-approve, #ap-reject").count(), 0); assert.ok(await p.locator("#ap-detail-title .status-approved").count() === 1); ok("no buttons, and the tag shows the real status (APPROVED)");
  assert.strictEqual(srv.ss.snapshot(), snapBefore); assert.strictEqual(logCount(srv), 0); ok("the refused second decision wrote nothing (Sheet unchanged, no log row)");
  await p.waitForFunction(() => document.getElementById("ap-pending-count").textContent.trim() === "6"); ok("the list is refreshed from the server (count 6)");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---- one click, one request ---- */
  t = await openFresh(); p = t.page; srv = t.server;
  let release2; t.state.hold = { action: "decide", promise: new Promise(r => { release2 = r; }) };
  await openDetailOf(p, srv.ids.correct); await p.click("#ap-approve"); await p.waitForSelector("#ap-confirm-yes");
  await p.click("#ap-confirm-yes"); await p.waitForTimeout(100);
  assert.ok(await p.locator("#ap-confirm-yes").isDisabled() && await p.locator("#ap-confirm-no").isDisabled()); await p.locator("#ap-confirm-yes").click({ force: true, timeout: 1000 }).catch(() => {}); await p.keyboard.press("Enter");
  assert.strictEqual(act(t, "decide").length, 1); ok("while the request is on its way both buttons are disabled; clicking again or pressing Enter sends nothing more (one decide request)");
  release2(); await p.waitForSelector("#ap-decision-result");
  assert.strictEqual(act(t, "decide").length, 1); assert.strictEqual(logCount(srv), 1); assert.strictEqual(statusOf(srv, srv.ids.correct), "APPROVED"); ok("exactly one decision and one log row were recorded");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---- the session has ended on the server ---- */
  t = await openFresh(); p = t.page; srv = t.server;
  await openDetailOf(p, srv.ids.topic); await p.click("#ap-approve"); await p.waitForSelector("#ap-confirm-yes");
  Object.keys(srv.opts.cache.store).filter(k => k.indexOf("AT_") === 0).forEach(k => delete srv.opts.cache.store[k]);   // the server forgets the token
  const sessSnap = srv.ss.snapshot(); await p.click("#ap-confirm-yes"); await p.waitForSelector("#ap-form:not([hidden])");
  assert.match(await p.textContent("#ap-alert"), /session has ended\. Please log in again/); assert.strictEqual(await p.evaluate(() => Approver.getToken()), null); ok("requirement 1: the server refuses a decision from an ended session (UNAUTHORIZED) and the person is taken back to the login");
  assert.ok(!(await pageHas(p, SECRET_CHANGE)) && !(await pageHas(p, srv.ids.topic))); assert.strictEqual(await p.locator("#ap-decision, #ap-approve, #ap-confirm-yes").count(), 0); ok("the dashboard and every suggestion are wiped from the page");
  assert.strictEqual(srv.ss.snapshot(), sessSnap); assert.strictEqual(statusOf(srv, srv.ids.topic), "PENDING"); ok("nothing was recorded: the suggestion is still PENDING");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---- no session at all: nothing is sent ---- */
  t = await openFresh(); p = t.page; srv = t.server;
  await openDetailOf(p, srv.ids.topic); await p.click("#ap-approve"); await p.waitForSelector("#ap-confirm-yes");
  const direct = await p.evaluate(async () => { try { await Api.approverDecide("a".repeat(64), "S-00001", "APPROVE"); return "ACCEPTED"; } catch (e) { return e.code; } });
  assert.strictEqual(direct, "UNAUTHORIZED"); assert.strictEqual(statusOf(srv, srv.ids.topic), "PENDING"); ok("calling the API directly with a made-up token is refused by the server (hiding the buttons is not what protects the data)");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---- the network fails: outcome unknown ---- */
  t = await openFresh(); p = t.page; srv = t.server;
  t.state.failAction = "decide"; await approveFlow(p, srv.ids.topic, "APPROVE"); await p.waitForSelector("#ap-check-status");
  assert.match(await p.textContent("#ap-decision-result"), /could not confirm whether your decision was saved/); assert.strictEqual(await p.locator("#ap-approve, #ap-reject, #ap-confirm-yes").count(), 0); assert.strictEqual(act(t, "decide").length, 1); ok("network failure: it says it could not confirm the outcome, offers no Approve / Reject, and does NOT resend on its own (one request)");
  t.state.failAction = null; await p.click("#ap-check-status"); await p.waitForSelector("#ap-approve");
  assert.match(await p.textContent("#ap-detail-title"), /PENDING/); assert.strictEqual(statusOf(srv, srv.ids.topic), "PENDING"); ok("'Check current status' reloads the suggestion from the server: it is still PENDING (nothing was saved), so the buttons come back");
  assert.strictEqual(act(t, "decide").length, 1); assert.deepStrictEqual(t.errors, []); await t.context.close();

  t = await openFresh(); p = t.page; srv = t.server;
  t.state.dropReply = "decide"; await approveFlow(p, srv.ids.topic, "REJECT"); await p.waitForSelector("#ap-check-status");
  assert.strictEqual(statusOf(srv, srv.ids.topic), "REJECTED"); t.state.dropReply = null;
  await p.click("#ap-check-status"); await p.waitForSelector("#ap-detail-title");
  assert.match(await p.textContent("#ap-detail"), /already been rejected/); assert.strictEqual(await p.locator("#ap-approve, #ap-reject").count(), 0); assert.strictEqual(act(t, "decide").length, 1); ok("the reply is lost but the server DID save it: 'Check current status' shows REJECTED with no buttons, and nothing was sent twice");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---- server errors: the person can try again ---- */
  t = await openFresh(); p = t.page; srv = t.server;
  t.state.override.decide = { ok: false, error: { code: "BUSY", message: "The tracker is busy, so your decision was not saved. Please try again in a moment." } };
  await approveFlow(p, srv.ids.topic, "APPROVE"); await p.waitForSelector("#ap-decision .notice[role=alert]");
  assert.match(await p.textContent("#ap-decision"), /your decision was not saved/); assert.ok(await visible(p, "#ap-approve") && await visible(p, "#ap-reject")); assert.strictEqual(statusOf(srv, srv.ids.topic), "PENDING"); ok("a refused request (BUSY): the server's message is shown, the buttons come back, nothing was saved");
  delete t.state.override.decide; await p.click("#ap-approve"); await p.click("#ap-confirm-yes"); await p.waitForSelector("#ap-decision-result");
  assert.strictEqual(statusOf(srv, srv.ids.topic), "APPROVED"); assert.strictEqual(act(t, "decide").length, 2, "one refused attempt (answered by the test), one real"); assert.strictEqual(logCount(srv), 1); ok("trying again then succeeds (one decision, one log row)");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  t = await openFresh(); p = t.page; srv = t.server;
  t.state.override.decide = { ok: false, error: { code: "NOT_FOUND", message: "That suggestion could not be found." } };
  await approveFlow(p, srv.ids.topic, "APPROVE"); await p.waitForSelector("#ap-decision-result");
  assert.match(await p.textContent("#ap-decision-result"), /could not be found/); assert.strictEqual(await p.locator("#ap-approve, #ap-reject").count(), 0); ok("NOT_FOUND: the server's message is shown and no buttons remain");
  t.state.override.decide = { ok: true, status: "APPROVED" };
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  t = await openFresh(); p = t.page; srv = t.server;
  t.state.override.decide = { ok: true, suggestionId: "S-00099", status: "APPROVED", message: "x" };
  await approveFlow(p, srv.ids.topic, "APPROVE"); await p.waitForSelector("#ap-check-status");
  assert.strictEqual(await p.locator("#ap-approve, #ap-reject").count(), 0); assert.ok(!/was approved/.test(await p.textContent("#ap-decision"))); ok("a reply that does not match the request (another suggestion's ID) is never shown as success: it asks to check the status");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  t = await openFresh(); p = t.page; srv = t.server;
  t.state.override.decide = { ok: true, suggestionId: srv.ids.topic, status: "APPROVED", message: '<img src=x onerror="window.__xss=1"> approved' };
  t.state.override.apply = { ok: true, suggestionId: srv.ids.topic, recordsChanged: true, message: '<img src=x onerror="window.__xss=1"> applied' };   // Step 12B2: an approval's message now comes from the apply reply
  await approveFlow(p, srv.ids.topic, "APPROVE"); await p.waitForSelector("#ap-decision-result");
  assert.strictEqual(await p.locator("#ap-decision-result img").count(), 0); assert.strictEqual(await p.evaluate(() => window.__xss === 1), false); assert.match(await p.textContent("#ap-decision-result"), /<img src=x/); ok("server text is put on the page as text only (markup in a reply is not run)");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---- leaving the screen while the request is on its way ---- */
  t = await openFresh(); p = t.page; srv = t.server;
  let release3; t.state.hold = { action: "decide", promise: new Promise(r => { release3 = r; }) };
  await openDetailOf(p, srv.ids.topic); await p.click("#ap-approve"); await p.click("#ap-confirm-yes"); await p.waitForTimeout(100);
  await p.click("#ap-back"); release3();
  await p.waitForFunction(() => document.getElementById("ap-pending-count").textContent.trim() === "6");
  assert.strictEqual(await p.locator("#ap-list .review-row").count(), 6); assert.strictEqual(await p.locator("#ap-detail").evaluate(n => n.children.length), 0); assert.strictEqual(statusOf(srv, srv.ids.topic), "APPROVED"); ok("pressing Back while the decision is in flight: the decision is still recorded, the list updates (6 pending) and the old details do not reappear");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  t = await openFresh(); p = t.page; srv = t.server;
  let release4; t.state.hold = { action: "decide", promise: new Promise(r => { release4 = r; }) };
  await openDetailOf(p, srv.ids.topic); await p.click("#ap-approve"); await p.click("#ap-confirm-yes"); await p.waitForTimeout(100);
  await p.click("#ap-logout"); release4(); await p.waitForTimeout(300);
  assert.ok(!(await pageHas(p, SECRET_CHANGE))); assert.strictEqual(await p.locator("#ap-decision, #ap-decision-result, #ap-approve").count(), 0); assert.strictEqual(await p.evaluate(() => Approver.getToken()), null); ok("logging out while the decision is in flight: the late reply is ignored and nothing of the suggestion is on the page");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============ a late detail reply after logout never brings the buttons back ============ */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  await login(p); await listLoaded(p);
  let release; t.state.hold = { action: "approverDetail", promise: new Promise(r => { release = r; }) };
  await p.click("#ap-list .review-row >> nth=0"); await p.waitForTimeout(100);
  await p.click("#ap-logout"); release(); await p.waitForTimeout(250);
  assert.strictEqual(await p.locator("#ap-approve, #ap-reject, #ap-decision").count(), 0); assert.ok(!(await pageHas(p, SECRET_CHANGE))); ok("a detail reply that arrives after logout is ignored: no buttons and no suggestion on the page");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============ phone ============ */
  t = await open(browser, { viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true }); p = t.page;
  await p.tap("#approver-open"); await p.fill("#ap-password", TEST_PASSWORD); await p.tap("#ap-submit"); await p.waitForSelector("#ap-in:not([hidden])"); await listLoaded(p);
  await p.tap("#ap-list .review-row >> nth=0"); await p.waitForSelector("#ap-approve");
  const size = () => p.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); const d = document.getElementById("ap-dialog");
    return { sw: d.scrollWidth, cw: d.clientWidth, a: r("ap-approve").height, b: r("ap-reject").height, aw: r("ap-approve").width, bw: r("ap-reject").width }; });
  let m = await size(); assert.ok(m.sw <= m.cw && m.a >= 44 && m.b >= 44 && m.aw > 100 && m.bw > 100, JSON.stringify(m)); ok("phone 375 px: Approve and Reject are at least 44 px tall, easy to tap, and nothing scrolls sideways");
  if (shots) await p.screenshot({ path: path.join(shots, "approve-buttons-phone.png") });
  await p.tap("#ap-reject"); await p.waitForSelector("#ap-confirm-yes");
  m = await p.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); const d = document.getElementById("ap-dialog"); return { sw: d.scrollWidth, cw: d.clientWidth, y: r("ap-confirm-yes").height, n: r("ap-confirm-no").height }; });
  assert.ok(m.sw <= m.cw && m.y >= 44 && m.n >= 44, JSON.stringify(m)); ok("phone: the confirmation fits the screen and its buttons are at least 44 px tall");
  if (shots) await p.screenshot({ path: path.join(shots, "reject-confirm-phone.png") });
  await p.tap("#ap-confirm-yes"); await p.waitForSelector("#ap-decision-result");
  assert.strictEqual(POST_ACTIONS(t).filter(x => x === "decide").length, 1); assert.match(await p.textContent("#ap-decision-result"), /was rejected/);
  m = await p.evaluate(() => { const d = document.getElementById("ap-dialog"); const r = document.getElementById("ap-decision-result").getBoundingClientRect(); return { sw: d.scrollWidth, cw: d.clientWidth, right: r.right, vw: document.documentElement.clientWidth }; });
  assert.ok(m.sw <= m.cw && m.right <= m.vw, JSON.stringify(m)); ok("phone: rejecting works, the result fits the screen and nothing scrolls sideways");
  if (shots) await p.screenshot({ path: path.join(shots, "decision-result-phone.png") });
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  await browser.close();
  console.log("\n" + passed + " checks passed");
})().catch(e => { console.error("FAIL", e); process.exit(1); });
