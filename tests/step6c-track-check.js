/*
 * Browser check of the "Track Suggestions" dialog (Step 6C) (Playwright + Chromium).
 * The backend is imitated by intercepting the web-app URL. Its answers are REAL output of the real Track.gs (and Suggest.gs),
 * produced in this process against the in-memory Sheets imitation; the fixture for the group list is the Step 5 one.
 *
 *   NODE_PATH=$(npm root -g) node tests/step6c-track-check.js [screenshot-dir]
 */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const { chromium } = require("playwright");
const { freshDatabase, callList } = require("./lib/fake-sheets");
const ROOT = path.join(__dirname, "..");
const URL_API = "https://script.google.com/macros/s/TEST/exec";
const groupsFixture = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "list_response.json"), "utf8"));
const shots = process.argv[2];
let passed = 0;
const ok = name => { passed++; console.log("PASS  " + name); };

/* ---- real server output ---- */
const { ss, ctx: gs } = freshDatabase();
gs.runMigration();
const live = callList(gs), G = live.groups[0], G2 = live.groups[1];
const SECRET = "SECRET-PROPOSED-TEXT-12345", SECRET_WHY = "SECRET-EXPLANATION-67890";
const send = over => gs.doPost({ postData: { contents: JSON.stringify(Object.assign({ action: "suggest", requestId: "rq-" + Math.random().toString(16).slice(2, 12) + "abc", type: "TOPIC", groupId: G.groupId, baseVersion: G.version, targetMemberId: null, field: "topic", proposedChange: SECRET + " topic", explanation: SECRET_WHY + " because" }, over || {})) } }).getContent();
send(); send({ type: "COMMENT", field: "comments", proposedChange: SECRET + " comment" });
send({ groupId: G2.groupId, baseVersion: G2.version, type: "MEMBER_REMOVE", field: "member", targetMemberId: G2.members[1].memberId, proposedChange: "" });
send({ groupId: G2.groupId, baseVersion: G2.version, type: "SUPERVISOR", field: "supervisor", proposedChange: SECRET + " supervisor" });
const sug = ss.getSheetByName("Suggestions"), H = sug.cells[0];
const setCell = (row, header, v) => { sug.cells[row - 1][H.indexOf(header)] = v; };
setCell(2, "Submitted At", new Date("2026-12-01T08:00:00Z"));
setCell(3, "Submitted At", new Date("2026-12-02T09:30:00Z")); setCell(3, "Status", "APPROVED");
setCell(4, "Submitted At", new Date("2026-12-03T12:00:00Z")); setCell(4, "Status", "REJECTED");
setCell(5, "Submitted At", new Date("2026-12-05T07:15:00Z"));
const serverReply = () => gs.doGet({ parameter: { action: "suggestions" } }).getContent();
const REAL = JSON.parse(serverReply());
assert.strictEqual(REAL.ok, true); assert.strictEqual(REAL.suggestions.length, 4);
assert.ok(!serverReply().includes(SECRET) && !serverReply().includes(SECRET_WHY));

async function open(browser, opts, cfg) {
  cfg = cfg || {};
  const context = await browser.newContext(Object.assign({ deviceScaleFactor: 1 }, opts));
  const page = await context.newPage();
  const errors = [], requests = [], posts = [];
  const state = { trackReply: null };
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on("dialog", d => d.dismiss());
  await page.route("**/js/config.js", route => route.fulfill({ contentType: "text/javascript",
    body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace(/API_URL: "[^"]*"/, 'API_URL: "' + (cfg.noUrl ? "" : URL_API) + '"').replace("REFRESH_INTERVAL_MS: 60000", "REFRESH_INTERVAL_MS: 0") }));
  await page.route("https://script.google.com/**", async route => {
    const req = route.request(), method = req.method(), url = req.url();
    requests.push({ method, url });
    if (method === "POST") {
      const body = JSON.parse(req.postData()); posts.push(body);
      return route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, suggestionId: "S-00099", status: "PENDING", submittedAt: "2026-12-06T10:00:00Z", groupId: body.groupId, replayed: false }) });
    }
    if (/action=suggestions/.test(url)) return state.trackReply ? state.trackReply(route) : route.fulfill({ contentType: "application/json", body: serverReply() });
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(groupsFixture) });
  });
  await page.goto("file://" + path.join(ROOT, "index.html"));
  if (!cfg.noUrl) await page.waitForSelector(".group-row");
  return { context, page, errors, requests, posts, state };
}
const trackGets = t => t.requests.filter(r => /action=suggestions/.test(r.url)).length;
const visible = (p, sel) => p.locator(sel).isVisible();

(async () => {
  const browser = await chromium.launch();

  /* ---------------- desktop ---------------- */
  let t = await open(browser, { viewport: { width: 1280, height: 900 } });
  let p = t.page;
  assert.ok(await p.isEnabled("#track-open")); assert.strictEqual(trackGets(t), 0); ok("desktop: Track Suggestions button is enabled and nothing is fetched until it is used");
  await p.click("#track-open"); await p.waitForSelector(".track-item");
  assert.strictEqual(trackGets(t), 1); assert.strictEqual(await p.locator(".track-item").count(), 4); ok("opening the dialog fetches the list once and shows 4 suggestions");

  const first = p.locator(".track-item").first();
  const txt = await first.textContent();
  assert.match(txt, /S-00004/); assert.match(txt, new RegExp("Supervisor|Update supervisor details")); assert.match(txt, /Group 6/); assert.match(txt, /Submitted 5 Dec 2026/); assert.match(txt, /PENDING/);
  ok("each row shows Suggestion ID, group, type of change, submission date and status (newest first)");
  const ids = await p.locator(".track-id").allTextContents(); assert.deepStrictEqual(ids, ["S-00004", "S-00003", "S-00002", "S-00001"]); ok("order is newest first");
  const statuses = await p.locator(".status").allTextContents(); assert.deepStrictEqual(statuses, ["PENDING", "REJECTED", "APPROVED", "PENDING"]); ok("statuses are shown as PENDING, REJECTED, APPROVED in words (not colour alone)");
  const types = await p.locator(".track-type").allTextContents(); assert.deepStrictEqual(types, ["Update supervisor details", "Remove a member", "Add or update group comments", "Update research topic"]); ok("types use the same wording as the Suggest a Change form");
  assert.match(await p.textContent("#track-summary"), /4 suggestions · 2 pending · 1 approved · 1 rejected/); ok("summary counts: 4 suggestions · 2 pending · 1 approved · 1 rejected");
  const topicShown = await p.locator(".track-group").nth(3).textContent(); assert.ok(topicShown.startsWith("Group 1 · ") && topicShown.length > 20); ok("the group is shown as Group ID and its topic");
  if (shots) await p.screenshot({ path: path.join(shots, "track-desktop.png") });

  /* nothing in the dialog can change anything */
  const buttons = await p.locator("#track-modal button").allTextContents(); assert.deepStrictEqual(buttons.map(s => s.trim()), ["Close"]); ok("the dialog has one button only (Close): no approve, reject or edit control");
  assert.strictEqual(await p.locator("#track-modal textarea, #track-modal a, #track-modal [contenteditable], #track-modal input:not([type=search])").count(), 0); ok("no text area, link, editable field or other input in the dialog (only the search box and the status filter)");
  const html = await p.content(); assert.ok(!html.includes(SECRET) && !html.includes(SECRET_WHY)); ok("the proposed change and explanation are nowhere on the page");
  assert.strictEqual(t.posts.length, 0); ok("viewing the suggestions sends no POST");

  /* filter + search */
  await p.selectOption("#track-status", "PENDING"); assert.strictEqual(await p.locator(".track-item").count(), 2); assert.match(await p.textContent("#track-summary"), /^2 of 4 shown/); ok("status filter: Pending shows 2 of 4");
  await p.selectOption("#track-status", "APPROVED"); assert.deepStrictEqual(await p.locator(".track-id").allTextContents(), ["S-00002"]); ok("status filter: Approved shows S-00002");
  await p.selectOption("#track-status", ""); await p.fill("#track-search", "s-00003"); await p.waitForFunction(() => document.querySelectorAll(".track-item").length === 1);
  assert.deepStrictEqual(await p.locator(".track-id").allTextContents(), ["S-00003"]); ok("search by Suggestion ID (any case)");
  await p.fill("#track-search", "RG-0006"); await p.waitForFunction(() => document.querySelectorAll(".track-item").length === 2); ok("search by group ID");
  await p.fill("#track-search", "remove member"); await p.waitForFunction(() => document.querySelectorAll(".track-item").length === 1); ok("search by type wording");
  await p.fill("#track-search", "zzzz"); await p.waitForSelector(".empty"); assert.match(await p.textContent("#track-list"), /No suggestion matches your search/); ok("no match: a plain message");
  await p.fill("#track-search", ""); await p.waitForFunction(() => document.querySelectorAll(".track-item").length === 4); ok("clearing the search restores the list");
  assert.strictEqual(trackGets(t), 1); ok("filtering and searching happen in the browser (no further requests)");

  /* close: Escape, backdrop, button; reopen refreshes */
  await p.keyboard.press("Escape"); assert.ok(!(await visible(p, "#track-modal"))); ok("Escape closes the dialog");
  await p.click("#track-open"); await p.waitForSelector(".track-item"); assert.strictEqual(trackGets(t), 2); ok("opening it again fetches fresh data");
  await p.mouse.click(5, 5); assert.ok(!(await visible(p, "#track-modal"))); ok("a click outside closes the dialog");
  await p.click("#track-open"); await p.click("#track-modal [data-close-modal]"); assert.ok(!(await visible(p, "#track-modal"))); ok("the Close button closes the dialog");
  assert.deepStrictEqual(t.errors, []); ok("no page errors");
  await t.context.close();

  /* ---------------- from the "Suggestion submitted" screen ---------------- */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  await p.click("#suggest-open"); await p.selectOption("#sg-group", "RG-0001"); await p.selectOption("#sg-type", "TOPIC");
  await p.fill("#sg-topic", "Predictors of mortality in Rwandan hospitals"); await p.fill("#sg-reason", "The title was shortened.");
  await p.click("#sg-submit"); await p.waitForSelector("#sg-done:not([hidden])");
  setCell(5, "Status", "PENDING");
  await p.click("#sg-track"); await p.waitForSelector(".track-item");
  assert.ok(!(await visible(p, "#suggest-modal"))); assert.ok(await visible(p, "#track-modal")); assert.strictEqual(trackGets(t), 1); ok("'Track suggestions' on the success screen closes the form and shows the list");
  assert.strictEqual(t.posts.length, 1); ok("only the one suggestion POST was made; the tracker adds none");
  await p.click("#track-modal [data-close-modal]"); await p.click("#suggest-open");
  assert.strictEqual(await p.inputValue("#sg-topic"), ""); assert.ok(await visible(p, "#suggest-form")); ok("the form is clean when opened again afterwards");
  await t.context.close();

  /* ---------------- errors, empty, odd data ---------------- */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  let n = 0;
  t.state.trackReply = route => (++n === 1 ? route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "DATABASE_UNAVAILABLE", message: "Suggestions cannot be shown right now. Please tell the tracker owner." } }) }) : route.fulfill({ contentType: "application/json", body: serverReply() }));
  await p.click("#track-open"); await p.waitForSelector(".empty.error");
  assert.match(await p.textContent("#track-list"), /cannot be shown right now/); ok("server error: the server's message and a Try again button");
  await p.click("#track-list .btn"); await p.waitForSelector(".track-item"); assert.strictEqual(await p.locator(".track-item").count(), 4); ok("Try again loads the list");
  await p.keyboard.press("Escape");
  t.state.trackReply = route => route.abort("connectionreset");
  await p.click("#track-open"); await p.waitForTimeout(300);
  assert.ok(await p.locator(".track-item").count() === 4 && /could not update/.test(await p.textContent("#track-summary"))); ok("a failed refresh keeps the last list and says so");
  await t.context.close();

  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  t.state.trackReply = route => route.abort("connectionreset");
  await p.click("#track-open"); await p.waitForSelector(".empty.error"); assert.match(await p.textContent("#track-list"), /Could not reach the server/); ok("network down: a clear message, nothing else");
  await t.context.close();

  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  t.state.trackReply = route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, generatedAt: "2026-12-06T00:00:00Z", counts: { total: 0, pending: 0, approved: 0, rejected: 0 }, truncated: false, suggestions: [] }) });
  await p.click("#track-open"); await p.waitForSelector("text=No suggestions have been submitted yet"); assert.match(await p.textContent("#track-list"), /No suggestions have been submitted yet/); ok("no suggestions yet: a plain message");
  await t.context.close();

  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  const odd = JSON.parse(serverReply()); odd.suggestions[0].groupTopic = '<img src=x onerror="window.__xss=1"> topic'; odd.suggestions[1].type = "OTHER"; odd.suggestions[2].submittedAt = ""; odd.suggestions[3].status = "APPROVED"; odd.truncated = true;
  t.state.trackReply = route => route.fulfill({ contentType: "application/json", body: JSON.stringify(odd) });
  await p.click("#track-open"); await p.waitForSelector(".track-item");
  assert.strictEqual(await p.evaluate(() => window.__xss), undefined); assert.strictEqual(await p.locator("#track-list img").count(), 0); assert.match(await p.textContent(".track-item"), /<img src=x/); ok("markup in server text is shown as text, never run");
  assert.match(await p.textContent("#track-list"), /Other change/); assert.match(await p.textContent("#track-list"), /Date not recorded/); assert.match(await p.textContent("#track-list"), /Showing the newest 4 suggestions/); ok("unknown type, missing date and a truncated list are handled");
  await t.context.close();

  /* ---------------- not connected ---------------- */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }, { noUrl: true }); p = t.page;
  await p.waitForSelector(".empty"); assert.ok(await p.isDisabled("#track-open")); assert.strictEqual(t.requests.length, 0); ok("not connected: the button is disabled and nothing is requested");
  await t.context.close();

  /* ---------------- phone ---------------- */
  t = await open(browser, { viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true }); p = t.page;
  await p.tap("#track-open"); await p.waitForSelector(".track-item");
  const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, w: document.querySelector("#track-modal .modal").getBoundingClientRect().width,
    selectH: document.getElementById("track-status").getBoundingClientRect().height, searchH: document.getElementById("track-search").getBoundingClientRect().height,
    closeH: document.querySelector("#track-modal [data-close-modal]").getBoundingClientRect().height, rowsFit: Array.from(document.querySelectorAll(".track-item")).every(r => r.scrollWidth <= r.clientWidth + 1) }));
  assert.ok(m.sw <= m.cw); assert.ok(m.w >= 374); assert.ok(m.selectH >= 44 && m.searchH >= 40 && m.closeH >= 44); assert.ok(m.rowsFit); ok("phone 375 px: full-screen dialog, no sideways scrolling, controls at least 44 px, rows fit");
  assert.notStrictEqual(await p.evaluate(() => document.activeElement && document.activeElement.id), "track-search"); ok("phone: opening the dialog does not put the cursor in the search box (no keyboard pop-up)");
  if (shots) await p.screenshot({ path: path.join(shots, "track-phone.png") });
  await p.selectOption("#track-status", "REJECTED"); assert.strictEqual(await p.locator(".track-item").count(), 1); ok("phone: filter works");
  assert.deepStrictEqual(t.errors, []); ok("phone: no page errors");
  await t.context.close();

  await browser.close();
  console.log("\n" + passed + " checks passed");
})().catch(e => { console.error("FAIL", e); process.exit(1); });
