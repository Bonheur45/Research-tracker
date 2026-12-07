/*
 * Browser check of the "Suggest a Change" form (Step 6A form + Step 6B saving) (Playwright + Chromium).
 * The backend is imitated: GET ?action=list answers with the fixture (the real List.gs output); POST "suggest" answers as the test
 * decides (success, validation error, stale version, network failure, slow reply). The server logic itself is tested in
 * tests/step6b-suggest-simulation.js.
 *
 *   NODE_PATH=$(npm root -g) node tests/step6b-form-check.js [screenshot-dir]
 */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const URL_API = "https://script.google.com/macros/s/TEST/exec";
const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "list_response.json"), "utf8"));
const shots = process.argv[2];
let passed = 0;
const ok = name => { passed++; console.log("PASS  " + name); };

async function open(browser, opts) {
  const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 1 }, opts));
  const page = await ctx.newPage();
  const errors = [], requests = [], dialogs = [], posts = [];
  const state = { n: 0, reply: null };                                       // state.reply(route, body): the test's own answer to a POST
  const success = body => ({ ok: true, suggestionId: "S-" + String(++state.n).padStart(5, "0"), status: "PENDING", submittedAt: new Date().toISOString().slice(0, 19) + "Z", groupId: body.groupId, replayed: false });
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on("dialog", d => { dialogs.push(d.message()); d.dismiss(); });          // default: answer "Cancel" to confirm()
  await page.route("**/js/config.js", route => route.fulfill({ contentType: "text/javascript",
    body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace(/API_URL: "[^"]*"/, 'API_URL: "' + URL_API + '"').replace("REFRESH_INTERVAL_MS: 60000", "REFRESH_INTERVAL_MS: 1500") }));
  await page.route("https://script.google.com/**", async route => {
    const method = route.request().method();
    requests.push({ method, url: route.request().url() });
    if (method === "POST") {
      const body = JSON.parse(route.request().postData()); posts.push(body);
      if (state.reply) return state.reply(route, body, success);
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(success(body)) });
    }
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(fixture) });
  });
  await page.goto("file://" + path.join(ROOT, "index.html"));
  await page.waitForSelector(".group-row");
  return { ctx, page, errors, requests, dialogs, posts, state };
}
const visible = (p, sel) => p.locator(sel).isVisible();

(async () => {
  const browser = await chromium.launch();

  /* ---------------- desktop ---------------- */
  let t = await open(browser, { viewport: { width: 1280, height: 900 } });
  let p = t.page;
  assert.ok(await p.isEnabled("#suggest-open")); ok("Suggest a Change button is enabled once the groups are loaded");
  await p.click("#suggest-open");
  await p.waitForSelector("#suggest-modal:not([hidden])");
  assert.strictEqual(await p.locator("#sg-group option").count(), 13); ok("group list has a placeholder and the 12 groups");
  const opts = await p.locator("#sg-type option").allTextContents();
  assert.deepStrictEqual(opts.slice(1), ["Add a member", "Remove a member", "Correct member details", "Update research topic", "Update Team Leader contact", "Update supervisor details", "Add or update group comments"]); ok("the six change types are offered, in the requested order");
  assert.ok(!(await visible(p, "#f-member"))); ok("member picker is hidden until a member change is chosen");
  if (shots) await p.screenshot({ path: path.join(shots, "form-desktop-empty.png") });

  // empty submit
  await p.click("#sg-submit");
  assert.match(await p.textContent("#e-group"), /Select your research group/);
  assert.match(await p.textContent("#e-type"), /Select the type of change/);
  assert.ok(await p.isHidden("#e-change") && await p.isHidden("#f-topic"));   // Stage 4: no detail boxes until a type is chosen
  assert.match(await p.textContent("#e-reason"), /Enter a short explanation/);
  assert.strictEqual(await p.evaluate(() => document.activeElement.id), "sg-group");
  assert.ok(await p.isVisible("#sg-alert")); assert.strictEqual(await p.getAttribute("#sg-group", "aria-invalid"), "true"); ok("empty submit: every required field is flagged, focus goes to the first, aria-invalid set");
  if (shots) await p.screenshot({ path: path.join(shots, "form-desktop-errors.png") });

  // member removal
  await p.selectOption("#sg-group", "RG-0001");
  await p.selectOption("#sg-type", "MEMBER_REMOVE");
  assert.ok(await visible(p, "#f-member")); assert.strictEqual(await p.locator("#sg-member option").count(), 5); ok("remove: member picker lists the group's 4 members");
  await p.fill("#sg-reason", "She has left the programme."); await p.click("#sg-submit");
  assert.match(await p.textContent("#e-member"), /Select the member to remove/); assert.ok(await p.isHidden("#e-change")); ok("remove: member is required, the proposed-change text is optional");
  await p.selectOption("#sg-member", { index: 2 });
  assert.match(await p.textContent("#sg-current-text"), /· \d{6,}/); ok("remove: shows what is currently recorded for the chosen member");
  await p.click("#sg-submit");
  await p.waitForSelector("#sg-done:not([hidden])");
  assert.match(await p.textContent("#sg-done-title"), /Suggestion submitted/); assert.match(await p.textContent("#sg-done-note"), /S-00001 was saved on .* and is waiting for review/); assert.match(await p.textContent("#sg-done-note"), /official record has not been changed/); ok("valid remove: 'Suggestion submitted' with the Suggestion ID and the submission date; says the official record is unchanged");
  const sum = await p.textContent("#sg-summary");
  assert.ok(sum.includes("S-00001") && sum.includes("Group 1") && sum.includes("Remove a member") && sum.includes("She has left the programme.")); ok("summary repeats reference, group, change type, member and explanation");
  assert.strictEqual(t.posts.length, 1); const pay1 = t.posts[0];
  assert.strictEqual(pay1.action, "suggest"); assert.strictEqual(pay1.type, "MEMBER_REMOVE"); assert.strictEqual(pay1.groupId, "RG-0001"); assert.strictEqual(pay1.baseVersion, fixture.groups[0].version);
  assert.match(pay1.targetMemberId, /^M-\d{5,}$/); assert.strictEqual(pay1.field, "member"); assert.match(pay1.requestId, /^[0-9a-f]{24}$/);
  assert.strictEqual(pay1.explanation, "She has left the programme."); assert.strictEqual(pay1.proposedChange, ""); ok("POSTed payload: action, type, groupId, baseVersion, targetMemberId, field, explanation, requestId");
  if (shots) await p.screenshot({ path: path.join(shots, "form-desktop-saved.png") });
  await p.click("#sg-edit");
  assert.ok(await visible(p, "#suggest-form")); assert.strictEqual(await p.inputValue("#sg-group"), "RG-0001"); assert.strictEqual(await p.inputValue("#sg-reason"), ""); assert.strictEqual(await p.inputValue("#sg-type"), ""); ok("'Suggest another change' gives a clean form for the same group");
  await p.selectOption("#sg-type", "TOPIC"); await p.fill("#sg-topic", "Predictors of mortality in Rwandan hospitals"); await p.fill("#sg-reason", "The title was shortened.");
  const idNow = await p.evaluate(() => Suggest.buildPayload().requestId);
  assert.notStrictEqual(idNow, pay1.requestId); assert.strictEqual(await p.evaluate(() => Suggest.buildPayload().requestId), idNow); ok("a new requestId for the next suggestion, stable within one form fill");
  await p.selectOption("#sg-type", "MEMBER_REMOVE");
  await p.selectOption("#sg-member", { index: 1 });

  // changing the type clears the member and the old messages
  await p.selectOption("#sg-type", "TOPIC");
  assert.ok(await p.isHidden("#f-member")); assert.match(await p.textContent("#sg-current-label"), /Current research topic/); ok("changing the type hides the member picker and shows the current topic");

  // topic validations
  await p.fill("#sg-topic", "ab"); await p.click("#sg-submit"); assert.match(await p.textContent("#e-topic"), /too short/); ok("too-short change is rejected");
  const currentTopic = (await p.textContent("#sg-current-text")).trim();
  await p.fill("#sg-topic", currentTopic.toUpperCase()); await p.click("#sg-submit"); assert.match(await p.textContent("#e-topic"), /same as the current research topic/); ok("topic identical to the current one is rejected (case-insensitive)");
  await p.fill("#sg-topic", "!!! ???"); await p.click("#sg-submit"); assert.match(await p.textContent("#e-topic"), /letters or numbers/); ok("symbols-only change is rejected");
  await p.fill("#sg-topic", "Malaria burden among under-five children in Rwanda"); await p.fill("#sg-reason", "too short"); await p.click("#sg-submit");
  assert.ok(await p.isHidden("#e-topic")); assert.match(await p.textContent("#e-reason"), /at least 10/); ok("error clears when the field is fixed; short explanation is rejected");
  await p.fill("#sg-reason", "1234567890 !!"); await p.click("#sg-submit"); assert.match(await p.textContent("#e-reason"), /in words/); ok("explanation must contain words");
  await p.fill("#sg-reason", "The title was changed after the proposal defence.");
  assert.strictEqual(await p.textContent("#c-reason"), "49 / 500"); ok("character counter updates live");
  assert.strictEqual(await p.getAttribute("#sg-reason", "maxlength"), "500"); assert.strictEqual(await p.getAttribute("#sg-topic", "maxlength"), "1000"); ok("hard length limits 1000 / 500 on the textareas");

  // add member
  await p.selectOption("#sg-type", "MEMBER_ADD");
  assert.match(await p.textContent("#sg-current-label"), /Current members \(4\)/); assert.ok(await p.isHidden("#e-change")); ok("changing type clears the old messages; add shows current members");
  await p.fill("#sg-name", "Someone Else"); await p.fill("#sg-regNo", "222000509"); await p.click("#sg-submit");
  assert.match(await p.textContent("#e-regNo"), /already in this group/); ok("add: a registration number that is already in the group is rejected");
  await p.fill("#sg-name", "Jane <img src=x onerror=window.__xss=true> DOE"); await p.fill("#sg-regNo", "222009999"); await p.click("#sg-submit");
  await p.waitForSelector("#sg-done:not([hidden])");
  assert.strictEqual(await p.evaluate(() => window.__xss), undefined); assert.ok(await p.locator("#sg-summary img").count() === 0);
  assert.ok((await p.textContent("#sg-summary")).includes("<img src=x")); ok("typed HTML is shown as text and never run");
  assert.strictEqual(t.posts.length, 2); assert.match(await p.textContent("#sg-done-note"), /S-00002/); ok("the second suggestion is a second POST and gets the next ID");
  await p.click("#sg-close"); assert.ok(await p.isHidden("#suggest-modal")); ok("Close leaves the form without a prompt after the success screen");

  // reset after close
  await p.click("#suggest-open");
  assert.strictEqual(await p.inputValue("#sg-reason"), ""); assert.strictEqual(await p.inputValue("#sg-group"), ""); ok("re-opening gives a clean form");
  const idA = await p.evaluate(() => { document.getElementById("sg-group").value = "RG-0001"; document.getElementById("sg-group").dispatchEvent(new Event("change")); document.getElementById("sg-type").value = "TOPIC"; document.getElementById("sg-type").dispatchEvent(new Event("change")); return Suggest.buildPayload().requestId; });
  assert.match(idA, /^[0-9a-f]{24}$/);

  // dirty-form protection
  await p.fill("#sg-reason", "Half written text here");
  await p.keyboard.press("Escape");
  assert.ok(await visible(p, "#suggest-modal")); assert.strictEqual(t.dialogs.length, 1); ok("Escape with typed text asks before discarding; Cancel keeps the form");
  await p.mouse.click(5, 5);
  assert.ok(await visible(p, "#suggest-modal")); ok("tapping outside the form does not close it");
  p.removeAllListeners("dialog"); p.on("dialog", d => d.accept());
  await p.click("#sg-cancel");
  assert.ok(await p.isHidden("#suggest-modal")); ok("Cancel + confirm closes and discards");

  // from the group details
  await p.click('.group-row[data-group="RG-0008"]'); await p.waitForSelector("#group-modal:not([hidden])");
  await p.click("[data-suggest-group]");
  await p.waitForSelector("#suggest-modal:not([hidden])");
  assert.ok(await p.isHidden("#group-modal")); assert.strictEqual(await p.inputValue("#sg-group"), "RG-0008"); assert.strictEqual(await p.evaluate(() => location.hash), ""); ok("'Suggest a change to this group' closes the details and opens the form with that group chosen");
  await p.selectOption("#sg-type", "COMMENT"); await p.fill("#sg-comment", "Group meets every Tuesday.");
  await p.waitForTimeout(3300);                                                  // two automatic refreshes
  assert.ok(await p.isHidden("#group-modal")); assert.strictEqual(await p.inputValue("#sg-comment"), "Group meets every Tuesday."); ok("automatic refresh neither re-opens the details nor wipes the form");
  assert.ok(t.requests.every(r => (r.method === "GET" && /action=list/.test(r.url)) || (r.method === "POST" && r.url === URL_API))); assert.strictEqual(t.posts.length, 2); ok("the session made only GET ?action=list and the two POSTs to the web-app URL; invalid forms and Cancel sent nothing");
  assert.deepStrictEqual(t.errors, []); ok("no console or page errors on desktop");
  await t.ctx.close();

  /* ---------------- phone ---------------- */
  t = await open(browser, { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  p = t.page;
  const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok((await overflow()) <= 0); ok("phone: dashboard has no sideways scrolling");
  const btn = await p.locator("#suggest-open").boundingBox(); assert.ok(btn.height >= 44 && btn.width > 300); ok("phone: Suggest a Change button is full width and at least 44 px tall");
  await p.tap("#suggest-open"); await p.waitForSelector("#suggest-modal:not([hidden])");
  assert.ok((await overflow()) <= 0);
  const box = await p.locator("#suggest-modal .modal").boundingBox(); assert.ok(box.width >= 374 && box.height >= 660); ok("phone: the form fills the screen");
  await p.selectOption("#sg-group", "RG-0001"); await p.selectOption("#sg-type", "TOPIC");
  for (const sel of ["#sg-group", "#sg-type", "#sg-topic", "#sg-reason"]) {
    const fs16 = await p.$eval(sel, e => parseFloat(getComputedStyle(e).fontSize)); const h = (await p.locator(sel).boundingBox()).height;
    assert.ok(fs16 >= 16 && h >= 44, sel + " font " + fs16 + " height " + h);
  }
  ok("phone: fields use 16 px text (no zoom on iPhone) and are at least 44 px tall");
  await p.selectOption("#sg-group", "RG-0001"); await p.selectOption("#sg-type", "SUPERVISOR");
  assert.match(await p.textContent("#sg-current-label"), /Current supervisor/); assert.ok((await overflow()) <= 0);
  if (shots) await p.screenshot({ path: path.join(shots, "form-phone-filled-top.png") });
  await p.tap("#sg-submit");
  const sub = await p.locator("#sg-submit").boundingBox(); assert.ok(sub.y + sub.height <= 667 + 1); ok("phone: Submit stays reachable at the bottom of the screen");
  assert.ok((await overflow()) <= 0);
  if (shots) await p.screenshot({ path: path.join(shots, "form-phone-errors.png") });
  await p.fill("#sg-name", "Dr. Jane Smith"); await p.fill("#sg-email", "jane.smith@example.org"); await p.fill("#sg-phone", "+250 788 000 000"); await p.fill("#sg-reason", "Our supervisor was confirmed last week.");
  await p.tap("#sg-submit"); await p.waitForSelector("#sg-done:not([hidden])");
  assert.ok((await overflow()) <= 0);
  if (shots) await p.screenshot({ path: path.join(shots, "form-phone-saved.png") });
  assert.match(await p.textContent("#sg-done-note"), /S-00001/); ok("phone: complete submission reaches the success screen without sideways scrolling");
  assert.strictEqual(t.posts.length, 1); assert.deepStrictEqual(t.errors, []); ok("phone: exactly one POST, no errors");
  await t.ctx.close();

  /* ---------------- submission: errors, retries, double taps ---------------- */
  async function ready(t, type, change) {
    const p = t.page;
    await p.click("#suggest-open"); await p.waitForSelector("#suggest-modal:not([hidden])");
    await p.selectOption("#sg-group", "RG-0001"); await p.selectOption("#sg-type", type || "TOPIC");
    await p.fill("#sg-topic", change || "Predictors of mortality in Rwandan hospitals"); await p.fill("#sg-reason", "The title was shortened after review.");
    return p;
  }
  // server refuses with field errors
  t = await open(browser, { viewport: { width: 1280, height: 900 } });
  t.state.reply = (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "VALIDATION", message: "Please check the form and try again.", fields: { change: "This is the same as the current research topic." } } }) });
  p = await ready(t); await p.click("#sg-submit");
  await p.waitForSelector("#e-change:not([hidden])");
  assert.match(await p.textContent("#e-change"), /same as the current research topic/); assert.ok(await visible(p, "#suggest-form")); assert.strictEqual(await p.inputValue("#sg-reason"), "The title was shortened after review.");
  assert.ok(await p.isEnabled("#sg-submit")); assert.strictEqual(await p.textContent("#sg-submit"), "Submit suggestion"); ok("server validation error: shown under the field, form and answers kept, Submit available again");
  const firstId = t.posts[0].requestId; await p.click("#sg-submit"); await p.waitForTimeout(300);
  assert.notStrictEqual(t.posts[1].requestId, firstId); ok("after the server refuses a suggestion the next try uses a new requestId");

  // the group changed (stale version): groups are reloaded, answers kept
  t.state.reply = (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "STALE_VERSION", message: "This group was updated after you opened the form. Please check its current details and submit again." } }) });
  const listCalls = () => t.requests.filter(r => r.method === "GET").length; const before = listCalls();
  await p.click("#sg-submit"); await p.waitForSelector("#sg-alert:not([hidden])"); await p.waitForTimeout(400);
  assert.match(await p.textContent("#sg-alert"), /updated after you opened the form/); assert.ok(listCalls() > before); assert.strictEqual(await p.inputValue("#sg-group"), "RG-0001"); assert.strictEqual(await p.inputValue("#sg-reason"), "The title was shortened after review.");
  ok("stale version: clear message, groups reloaded, group and answers kept"); 

  // other server errors show the server's own message
  t.state.reply = (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "RATE_LIMITED", message: "Too many suggestions have been sent in the last few minutes. Please try again later." } }) });
  await p.click("#sg-submit"); await p.waitForTimeout(300);
  assert.match(await p.textContent("#sg-alert"), /Too many suggestions/); ok("rate limit / duplicate / busy: the server's message is shown");
  if (shots) await p.screenshot({ path: path.join(shots, "form-desktop-server-error.png") });

  // network failure on the first try, success on the automatic retry: one suggestion, same requestId
  let calls = 0;
  t.state.reply = (route, body, success) => { calls++; return calls === 1 ? route.abort("connectionreset") : route.fulfill({ contentType: "application/json", body: JSON.stringify(success(body)) }); };
  const postsBefore = t.posts.length;
  await p.click("#sg-submit"); await p.waitForSelector("#sg-done:not([hidden])", { timeout: 8000 });
  const sent = t.posts.slice(postsBefore); assert.strictEqual(sent.length, 2); assert.strictEqual(sent[0].requestId, sent[1].requestId); ok("network failure: one automatic retry with the SAME requestId; the visitor just sees success");
  await t.ctx.close();

  // network down for good: error, answers kept, the second tap reuses the requestId (the server can replay it)
  t = await open(browser, { viewport: { width: 1280, height: 900 } });
  t.state.reply = route => route.abort("connectionreset");
  p = await ready(t); await p.click("#sg-submit"); await p.waitForSelector("#sg-alert:not([hidden])", { timeout: 8000 });
  assert.match(await p.textContent("#sg-alert"), /Could not reach the server.*may not have been saved.*will not be saved twice/); assert.ok(await visible(p, "#suggest-form")); assert.ok(await p.isEnabled("#sg-submit")); ok("server unreachable: honest message (may not have been saved), answers kept");
  const id1 = t.posts[0].requestId; t.state.reply = null; await p.click("#sg-submit"); await p.waitForSelector("#sg-done:not([hidden])", { timeout: 8000 });
  assert.strictEqual(t.posts[t.posts.length - 1].requestId, id1); ok("pressing Submit again after an unknown outcome reuses the requestId (no double save)");
  await t.ctx.close();

  // slow server: busy state, a second tap is ignored, Cancel/Escape are blocked
  t = await open(browser, { viewport: { width: 1280, height: 900 } });
  let release; const gate = new Promise(r => { release = r; });
  t.state.reply = async (route, body, success) => { await gate; return route.fulfill({ contentType: "application/json", body: JSON.stringify(success(body)) }); };
  p = await ready(t); await p.click("#sg-submit");
  await p.waitForFunction(() => document.getElementById("sg-submit").textContent === "Sending…");
  assert.ok(await p.isDisabled("#sg-submit")); assert.ok(await p.isDisabled("#sg-cancel")); assert.strictEqual(await p.getAttribute("#suggest-form", "aria-busy"), "true");
  await p.evaluate(() => document.getElementById("suggest-form").requestSubmit()); await p.keyboard.press("Escape");
  assert.ok(await visible(p, "#suggest-modal")); ok("while sending: button shows 'Sending…' and is disabled, Cancel and Escape are blocked");
  release(); await p.waitForSelector("#sg-done:not([hidden])");
  assert.strictEqual(t.posts.length, 1); ok("a second submit while sending is ignored: exactly one POST");
  await t.ctx.close();

  /* ---------------- before the groups are loaded ---------------- */
  const ctx = await browser.newContext(); const q = await ctx.newPage();
  await q.route("**/js/config.js", r => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace(/API_URL: "[^"]*"/, 'API_URL: ""') }));
  await q.goto("file://" + path.join(ROOT, "index.html")); await q.waitForSelector(".empty");
  assert.ok(await q.isDisabled("#suggest-open")); ok("not connected: the Suggest a Change button stays disabled");
  assert.strictEqual(await q.evaluate(() => Api.submitSuggestion({ requestId: "abcdefgh1234" }).then(() => "sent", e => e.code)), "NOT_CONNECTED".replace("NOT_CONNECTED", "NOT_CONFIGURED")); ok("not connected: Api.submitSuggestion refuses with NOT_CONFIGURED (nothing to send to)");
  await browser.close();
  console.log("\n" + passed + " checks passed");
})().catch(e => { console.error("FAIL", e); process.exit(1); });
