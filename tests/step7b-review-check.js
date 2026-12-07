/*
 * Browser check of the protected Approver Dashboard (Step 7B) (Playwright + Chromium).
 * The backend is imitated by intercepting the web-app URL. Every approver answer (login, list, detail, logout) is REAL output of the real
 * Approver.gs and Review.gs running in this process against in-memory imitations of Google's services (a test password, never the real one).
 *
 *   NODE_PATH=$(npm root -g) node tests/step7b-review-check.js [screenshot-dir]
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
  const state = { failAction: null, hold: null, override: {} };
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route("**/js/config.js", route => route.fulfill({ contentType: "text/javascript",
    body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace(/API_URL: "[^"]*"/, 'API_URL: "' + URL_API + '"').replace("REFRESH_INTERVAL_MS: 60000", "REFRESH_INTERVAL_MS: 0") }));
  await page.route("https://script.google.com/**", async route => {
    const req = route.request(), method = req.method(), url = req.url();
    requests.push({ method, url, type: req.headers()["content-type"] || "" });
    if (method === "POST") {
      const rawBody = req.postData(); const body = JSON.parse(rawBody); posts.push({ url, raw: rawBody, body });
      if (state.failAction === body.action) return route.abort();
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

  /* ============ before login: nothing ============ */
  let t = await open(browser, { viewport: { width: 1280, height: 900 } });
  let p = t.page;
  assert.strictEqual(t.posts.length, 0); assert.ok(!(await pageHas(p, SECRET_CHANGE)) && !(await pageHas(p, t.server.ids.topic))); ok("before login: nothing sent, and no suggestion data anywhere on the page");
  await p.click("#approver-open");
  assert.ok(await visible(p, "#ap-form") && !(await visible(p, "#ap-in"))); assert.strictEqual(act(t, "approverList").length, 0); ok("the login screen is all that opens; the dashboard is not shown and no list is requested");
  assert.strictEqual(await p.locator("#ap-list .review-row").count(), 0); ok("no pending suggestion is in the page");
  /* the server itself refuses the same calls the dashboard makes (backend enforcement, not just a hidden screen) */
  const direct = await p.evaluate(async () => {
    const out = {};
    for (const tok of [null, "", "x", "a".repeat(64)]) {
      try { await Api.approverList(tok); out["list:" + tok] = "OPENED"; } catch (e) { out["list:" + tok] = e.code; }
      try { await Api.approverDetail(tok, "S-00001"); out["detail:" + tok] = "OPENED"; } catch (e) { out["detail:" + tok] = e.code; }
    }
    return out;
  });
  assert.ok(Object.values(direct).every(v => v === "UNAUTHORIZED"), JSON.stringify(direct)); ok("calling the protected actions from the page without a valid token: the SERVER answers UNAUTHORIZED every time");
  assert.ok(!(await pageHas(p, SECRET_CHANGE))); assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============ after login: the dashboard ============ */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  const ids = t.server.ids;
  await login(p); await listLoaded(p);
  assert.strictEqual((await p.textContent("#ap-in-title")).trim(), "Approver Dashboard"); ok("a correct password opens the Approver Dashboard automatically");
  assert.strictEqual((await p.textContent("#ap-pending-count")).trim(), "7"); assert.match(await p.textContent("#ap-pending-label"), /Pending suggestions/); ok("the total number of pending suggestions is shown (7)");
  assert.strictEqual(await p.locator("#ap-list .review-row").count(), 7); ok("all 7 pending suggestions are in the list");
  const order = await p.$$eval("#ap-list .review-row", rows => rows.map(r => r.getAttribute("data-suggestion")));
  assert.deepStrictEqual(order, [ids.topic, ids.comment, ids.sup, ids.correct, ids.remove, ids.add, ids.g2]); ok("oldest first");
  const row0 = await p.textContent("#ap-list .review-row >> nth=0");
  assert.match(row0, new RegExp(ids.topic)); assert.match(row0, /PENDING/); assert.match(row0, /Update research topic/); assert.match(row0, /Group \d+/); assert.match(row0, /Submitted \d/); ok("each row shows the ID, status, type, group and submission date");
  assert.ok(!(await dashText(p)).includes(SECRET_CHANGE)); ok("the list does not contain the proposed text (that is only in the details)");
  assert.strictEqual((await p.textContent("#approver-open")).trim(), "Approver (logged in)");
  const btns = (await p.locator("#ap-in button").allTextContents()).map(s => s.trim()).filter(Boolean);
  assert.ok(!btns.some(b => /approve|reject|decline|accept/i.test(b))); assert.strictEqual(await p.locator("#approver-modal textarea, #approver-modal select").count(), 0); ok("no approve / reject control on the list screen (" + btns.slice(0, 3).join(", ") + (btns.length > 3 ? ", …" : "") + ")");
  assert.ok(await visible(p, "#ap-logout")); assert.strictEqual((await p.textContent("#ap-logout")).trim(), "Log out"); ok("a Log out button is visible");
  const lp = act(t, "approverList")[0];
  assert.match(lp.body.token, /^[0-9a-f]{64}$/); assert.ok(!lp.url.includes(lp.body.token) && !lp.url.includes("token")); assert.match(t.requests.find(r => r.method === "POST" && r.url).type, /^text\/plain/);
  assert.ok(!t.requests.some(r => r.method === "GET" && /approver|token/i.test(r.url))); ok("the list is requested by POST with the token in the body only (never in a URL, never by GET)");
  assert.strictEqual(act(t, "approverList").length, 1); ok("one list request on login (no polling)");
  if (shots) await p.screenshot({ path: path.join(shots, "dashboard-list-desktop.png") });

  /* details */
  await p.click('#ap-list .review-row[data-suggestion="' + ids.topic + '"]');
  await p.waitForSelector("#ap-detail-title");
  assert.ok(!(await visible(p, "#ap-list-view")) && await visible(p, "#ap-detail-view")); assert.match(await p.textContent("#ap-detail-title"), new RegExp(ids.topic + "\\s+PENDING")); ok("selecting a suggestion opens its details");
  const dt = await p.textContent("#ap-detail");
  assert.ok(dt.includes(SECRET_CHANGE) && dt.includes(SECRET_WHY)); assert.match(dt, /Proposed change/); assert.match(dt, /Reason given/); assert.match(dt, /What the record says now/); assert.match(dt, /Update research topic/); assert.match(dt, /Submitted/); ok("the details show the proposed change, the reason, the current record, type, group and date");
  assert.strictEqual(await p.evaluate(() => document.activeElement.id), "ap-detail-title"); ok("focus moves to the details heading (keyboard and screen-reader friendly)");
  assert.strictEqual(await p.locator("#ap-detail .notice").count(), 0); ok("no 'record has changed' warning when the group's version still matches");
  assert.ok(await visible(p, "#ap-approve") && await visible(p, "#ap-reject")); ok("(Step 8A) a pending suggestion's details show Approve and Reject buttons; the 'not available yet' line is gone");
  assert.match(act(t, "approverDetail")[0].raw, new RegExp('"suggestionId":"' + ids.topic + '"')); assert.ok(!t.requests.some(r => r.url.includes(ids.topic))); ok("the detail is requested by POST (the ID and token are not in any URL)");
  if (shots) await p.screenshot({ path: path.join(shots, "dashboard-detail-desktop.png") });
  await p.click("#ap-back");
  assert.ok(await visible(p, "#ap-list-view") && !(await visible(p, "#ap-detail-view"))); assert.strictEqual(await p.evaluate(() => document.activeElement.getAttribute("data-suggestion")), ids.topic); ok("Back returns to the list with the cursor on the suggestion that was open");
  assert.strictEqual((await p.textContent("#ap-detail")).trim(), ""); ok("the details are removed from the page when closed");
  assert.strictEqual(await p.locator("#ap-list .review-row").count(), 7); assert.strictEqual(act(t, "approverList").length, 1); ok("the list is not reloaded needlessly");

  /* other types */
  const expectIn = async (id, re) => { await p.click('#ap-list .review-row[data-suggestion="' + id + '"]'); await p.waitForSelector("#ap-detail-title"); const x = await p.textContent("#ap-detail"); await p.click("#ap-back"); assert.match(x, re, id); };
  await expectIn(ids.comment, /Group comments[\s\S]*Comment text one two three/);
  await expectIn(ids.sup, /Email[\s\S]*Dr\. New Person/);
  await expectIn(ids.correct, /Reg\. number[\s\S]*Active member[\s\S]*Correct spelling/);
  await expectIn(ids.remove, /Remove this member from the group[\s\S]*left the programme/);
  await expectIn(ids.add, /Current members[\s\S]*1\.[\s\S]*Jane DOE/);
  ok("every type of suggestion opens with its own current record and proposed change (comment, supervisor, correct, remove, add)");

  /* stale version */
  const gs = t.server.ss.getSheetByName("ResearchGroups"); const v0 = gs.cells[1][14]; gs.cells[1][14] = Number(v0) + 1;
  await p.click('#ap-list .review-row[data-suggestion="' + ids.topic + '"]'); await p.waitForSelector("#ap-detail .notice");
  assert.match(await p.textContent("#ap-detail .notice"), /changed since this was suggested[\s\S]*version \d+, now version \d+/); assert.match(await p.textContent("#ap-detail"), /said when it was suggested/); ok("if the group's record changed after the suggestion, a clear warning and the earlier text are shown");
  if (shots) await p.screenshot({ path: path.join(shots, "dashboard-detail-stale.png") });
  gs.cells[1][14] = v0; await p.click("#ap-back");

  /* refresh picks up new suggestions */
  t.server.send({ proposedChange: "Brand new suggestion text", explanation: "Added while the dashboard was open." });
  await p.click("#ap-refresh"); await p.waitForFunction(() => document.getElementById("ap-pending-count").textContent.trim() === "8");
  assert.strictEqual(await p.locator("#ap-list .review-row").count(), 8); ok("Refresh updates the count and the list (8 now)");

  /* closing and reopening keeps the session and reloads */
  await p.click("#ap-close"); assert.ok(!(await visible(p, "#approver-modal")));
  await p.click("#approver-open"); await listLoaded(p);
  assert.ok(await visible(p, "#ap-in") && !(await visible(p, "#ap-form"))); assert.strictEqual(act(t, "unlock").length, 1); assert.strictEqual(act(t, "approverList").length, 3); ok("Close and reopen: still logged in (no second password) and the list is loaded again");

  /* storage */
  const token = await p.evaluate(() => Approver.getToken());
  const stored = await p.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie, location.href]));
  assert.ok(!stored.includes(token) && !stored.includes(ids.topic) && !stored.includes(SECRET_CHANGE)); ok("no token or suggestion data in localStorage, sessionStorage, cookies or the address");

  /* log out */
  await p.click("#ap-logout"); assert.ok(!(await visible(p, "#approver-modal")));
  assert.strictEqual(await p.evaluate(() => Approver.getToken()), null);
  assert.ok(!(await pageHas(p, SECRET_CHANGE)) && !(await pageHas(p, ids.topic)) && !(await pageHas(p, "Brand new suggestion"))); assert.strictEqual(await p.locator("#ap-list *").count(), 0); ok("Log out removes every suggestion from the page");
  assert.strictEqual((await p.textContent("#ap-pending-count")).trim(), "–"); ok("and the pending count is cleared");
  await p.waitForTimeout(150);
  assert.strictEqual(act(t, "approverLogout").length, 1); assert.throws(() => t.server.ctx.approverRequireToken_(token), e => e.code === "UNAUTHORIZED"); ok("the server forgets the token on logout");
  const stale = await p.evaluate(async tk => { try { await Api.approverList(tk); return "OPENED"; } catch (e) { return e.code; } }, token);
  assert.strictEqual(stale, "UNAUTHORIZED"); ok("replaying the old token after logout: the SERVER refuses it");
  await p.click("#approver-open"); assert.ok(await visible(p, "#ap-form") && !(await visible(p, "#ap-in"))); assert.strictEqual(await p.locator("#ap-list .review-row").count(), 0); ok("reopening after logout shows only the login screen");
  const listCountBefore = act(t, "approverList").length;
  await p.keyboard.press("Escape"); assert.strictEqual(act(t, "approverList").length, listCountBefore); ok("no list request is made while logged out");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============ server says the session is over ============ */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  await login(p); await listLoaded(p);
  Object.keys(t.server.opts.cache.store).forEach(k => { delete t.server.opts.cache.store[k]; });     // the token is dropped on the server
  await p.click("#ap-refresh");
  await p.waitForSelector("#ap-form:not([hidden])");
  assert.ok(!(await visible(p, "#ap-in"))); assert.match(await p.textContent("#ap-alert"), /session has ended\. Please log in again/); assert.strictEqual(await p.evaluate(() => Approver.getToken()), null); ok("expired session (server side): the next request returns the person to the login screen with a clear message");
  assert.ok(!(await pageHas(p, SECRET_CHANGE)) && !(await pageHas(p, t.server.ids.topic))); assert.strictEqual((await p.textContent("#approver-open")).trim(), "Approver Login"); ok("and the dashboard data is wiped from the page");
  assert.strictEqual(await p.evaluate(() => document.activeElement.id), "ap-password"); await login(p); await listLoaded(p);
  assert.strictEqual(await p.locator("#ap-list .review-row").count(), 7); ok("logging in again works and shows the list");
  /* expiry while looking at a detail */
  await p.click("#ap-list .review-row >> nth=0"); await p.waitForSelector("#ap-detail-title"); await p.click("#ap-back");
  Object.keys(t.server.opts.cache.store).forEach(k => { delete t.server.opts.cache.store[k]; });
  await p.click("#ap-list .review-row >> nth=1"); await p.waitForSelector("#ap-form:not([hidden])");
  assert.ok(!(await pageHas(p, SECRET_WHY))); assert.match(await p.textContent("#ap-alert"), /session has ended/); ok("expiry while opening a suggestion: back to the login screen, nothing left on the page");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============ a late reply after logout is ignored ============ */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  await p.click("#approver-open"); await p.fill("#ap-password", TEST_PASSWORD); await p.click("#ap-submit"); await p.waitForSelector("#ap-in:not([hidden])"); await listLoaded(p);
  let release; t.state.hold = { action: "approverList", promise: new Promise(r => { release = r; }) };
  await p.click("#ap-refresh"); await p.waitForTimeout(100);
  await p.click("#ap-logout"); release(); await p.waitForTimeout(400);
  assert.ok(!(await pageHas(p, SECRET_CHANGE)) && !(await pageHas(p, t.server.ids.topic))); assert.strictEqual(await p.locator("#ap-list .review-row").count(), 0); ok("a list reply that arrives AFTER logout is ignored (no data reappears)");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============ errors, empty, hostile text ============ */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  t.state.failAction = "approverList";
  await login(p); await p.waitForSelector("#ap-list .empty.error");
  assert.match(await p.textContent("#ap-list"), /Could not reach the server/); assert.ok(await visible(p, "#ap-list .btn")); assert.ok(await visible(p, "#ap-in")); ok("network failure: a clear message with Try again, and the person stays logged in");
  t.state.failAction = null; await p.click("#ap-list .btn"); await p.waitForSelector("#ap-list .review-row");   // (the old error box is still there for an instant, so wait for a row)
  assert.strictEqual(await p.locator("#ap-list .review-row").count(), 7); ok("Try again loads the list");
  t.state.failAction = "approverDetail"; await p.click("#ap-list .review-row >> nth=0"); await p.waitForSelector("#ap-detail .empty.error");
  assert.match(await p.textContent("#ap-detail"), /Could not reach the server/); t.state.failAction = null; await p.click("#ap-detail .btn"); await p.waitForSelector("#ap-detail-title"); ok("detail failure: message, Try again works");
  t.state.override.approverDetail = { ok: false, error: { code: "NOT_FOUND", message: "That suggestion could not be found." } };
  await p.click("#ap-back"); await p.click("#ap-list .review-row >> nth=1"); await p.waitForSelector("#ap-detail .empty.error"); assert.match(await p.textContent("#ap-detail"), /could not be found/); ok("a server error message is shown as is");
  t.state.override.approverDetail = { ok: true, generatedAt: "x", suggestion: { suggestionId: "S-00099", groupId: "RG-0001", groupTopic: '<img src=x onerror="window.__xss=1">', type: "TOPIC", status: "PENDING", submittedAt: "2026-12-01T10:00:00Z", baseVersion: 1, currentVersion: 1, needsFreshReview: false, groupMissing: false,
    proposedChange: '<script>window.__xss=2</script><b>bold</b>', explanation: '<img src=x onerror="window.__xss=3">', current: [{ label: '<i>x</i>', value: '<img src=x onerror="window.__xss=4">' }], atSubmission: [] } };
  await p.click("#ap-back"); await p.click("#ap-list .review-row >> nth=2"); await p.waitForSelector("#ap-detail-title");
  assert.strictEqual(await p.evaluate(() => window.__xss), undefined); assert.strictEqual(await p.locator("#ap-detail img, #ap-detail script, #ap-detail b, #ap-detail i").count(), 0); assert.match(await p.textContent("#ap-detail"), /<script>window\.__xss=2<\/script>/); ok("markup inside suggestion text is shown as plain text and never run");
  t.state.override.approverDetail = { ok: true, suggestion: { suggestionId: "S-00099" } };
  await p.click("#ap-back"); await p.click("#ap-list .review-row >> nth=2"); await p.waitForSelector("#ap-detail .empty.error"); assert.match(await p.textContent("#ap-detail"), /unreadable/); ok("a malformed detail reply is refused, not shown half-built");
  t.state.override = {};
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  t = await open(browser, { viewport: { width: 1280, height: 900 } }, { server: makeServer(false) }); p = t.page;
  await login(p); await listLoaded(p);
  assert.strictEqual((await p.textContent("#ap-pending-count")).trim(), "0"); assert.match(await p.textContent("#ap-list"), /no pending suggestions/); assert.match(await p.textContent("#ap-pending-label"), /Pending suggestions/); ok("nothing pending: the count is 0 and the list says so");
  if (shots) await p.screenshot({ path: path.join(shots, "dashboard-empty.png") });
  await t.context.close();
  const one = makeServer(false); one.send();
  t = await open(browser, { viewport: { width: 1280, height: 900 } }, { server: one }); p = t.page;
  await login(p); await listLoaded(p);
  assert.strictEqual((await p.textContent("#ap-pending-label")).trim(), "Pending suggestion"); ok("one pending: singular wording");
  await t.context.close();

  /* reload logs out */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  await login(p); await listLoaded(p); await p.reload(); await p.waitForSelector(".group-row");
  assert.ok(!(await pageHas(p, SECRET_CHANGE))); assert.strictEqual(await p.evaluate(() => Approver.getToken()), null); await p.click("#approver-open"); assert.ok(await visible(p, "#ap-form")); ok("reloading the page logs out and leaves no suggestion on screen");
  await t.context.close();

  /* ============ keyboard ============ */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  await login(p); await listLoaded(p);
  await p.focus("#ap-list .review-row >> nth=0"); await p.keyboard.press("Enter"); await p.waitForSelector("#ap-detail-title");
  assert.ok(await visible(p, "#ap-detail-view")); await p.keyboard.press("Escape"); assert.ok(!(await visible(p, "#approver-modal")));
  await p.click("#approver-open"); await listLoaded(p); assert.ok(await visible(p, "#ap-list-view")); ok("keyboard: Enter opens a suggestion, Escape closes the dashboard, reopening shows the list again");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============ tablet ============ */
  t = await open(browser, { viewport: { width: 700, height: 900 } }); p = t.page;
  await login(p); await listLoaded(p);
  let m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(m.sw <= m.cw); ok("700 px: the dashboard fits with no sideways scrolling");
  if (shots) await p.screenshot({ path: path.join(shots, "dashboard-list-700.png") });
  await t.context.close();

  /* ============ phone ============ */
  t = await open(browser, { viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true }); p = t.page;
  await p.tap("#approver-open"); await p.fill("#ap-password", TEST_PASSWORD); await p.tap("#ap-submit"); await p.waitForSelector("#ap-in:not([hidden])"); await listLoaded(p);
  const fits = () => p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, w: document.querySelector("#approver-modal .modal").getBoundingClientRect().width,
    all: Array.from(document.querySelectorAll("#approver-modal .modal *")).filter(e => e.offsetParent !== null).every(e => e.getBoundingClientRect().right <= document.documentElement.clientWidth + 1) }));
  m = await fits(); assert.ok(m.sw <= m.cw && m.w >= 374 && m.all); ok("phone 375 px: full-screen dashboard, nothing sideways");
  const sizes = await p.evaluate(() => ({ row: document.querySelector("#ap-list .review-row").getBoundingClientRect().height, logout: document.getElementById("ap-logout").getBoundingClientRect().height,
    refresh: document.getElementById("ap-refresh").getBoundingClientRect().height, close: document.getElementById("ap-close").getBoundingClientRect().height }));
  assert.ok(sizes.row >= 44 && sizes.logout >= 44 && sizes.refresh >= 44 && sizes.close >= 44, JSON.stringify(sizes)); ok("phone: rows and buttons (Log out, Refresh, Close) are at least 44 px tall");
  if (shots) await p.screenshot({ path: path.join(shots, "dashboard-list-phone.png") });
  await p.tap("#ap-list .review-row >> nth=0"); await p.waitForSelector("#ap-detail-title");
  m = await fits(); assert.ok(m.sw <= m.cw && m.all); const back = await p.evaluate(() => document.getElementById("ap-back").getBoundingClientRect().height); ok("phone: the details fit the screen");
  if (shots) await p.screenshot({ path: path.join(shots, "dashboard-detail-phone.png") });
  await p.tap("#ap-back"); await p.tap("#ap-logout"); assert.ok(!(await pageHas(p, SECRET_CHANGE))); ok("phone: Back and Log out work and clear the data");
  assert.deepStrictEqual(t.errors, []); ok("phone: no page errors");
  await t.context.close();

  /* ============ the rest of the site still works ============ */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  await p.click("#suggest-open"); assert.ok(await visible(p, "#suggest-modal")); await p.click("#sg-cancel"); await p.keyboard.press("Escape");
  await p.click("#group-list .group-row >> nth=0"); assert.ok(await visible(p, "#group-modal")); await p.keyboard.press("Escape");
  await p.click("#track-open"); assert.ok(await visible(p, "#track-modal")); await p.keyboard.press("Escape");
  ok("Suggest a Change, Track Suggestions and group details still open and close");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  await browser.close();
  console.log("\n" + passed + " checks passed");
})().catch(e => { console.error("FAIL", e); process.exit(1); });
