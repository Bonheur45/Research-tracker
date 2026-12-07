/*
 * Browser check of the Approver Login (Step 7A) (Playwright + Chromium).
 * The backend is imitated by intercepting the web-app URL. Login answers are REAL output of the real Approver.gs running in this
 * process against the in-memory imitations of Google's services (a test password, never the real one).
 *
 *   NODE_PATH=$(npm root -g) node tests/step7a-approver-check.js [screenshot-dir]
 */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const { chromium } = require("playwright");
const { freshDatabase, FakeCache, FakeProperties } = require("./lib/fake-sheets");
const ROOT = path.join(__dirname, "..");
const URL_API = "https://script.google.com/macros/s/TEST/exec";
const groupsFixture = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "list_response.json"), "utf8"));
const TEST_PASSWORD = "Test-Only-Passphrase-4821";
const shots = process.argv[2];
let passed = 0;
const ok = name => { passed++; console.log("PASS  " + name); };

function makeServer(configured) {
  const opts = { cache: new FakeCache(), props: new FakeProperties(configured === false ? {} : { APPROVER_PASSWORD: TEST_PASSWORD }) };
  const { ctx } = freshDatabase(opts);
  ctx.Utilities.sleep = () => {};                                   // no real one-second waits in the browser test
  return { ctx, opts };
}

async function open(browser, ctxOpts, cfg) {
  cfg = cfg || {};
  const server = cfg.server || makeServer();
  const context = await browser.newContext(Object.assign({ deviceScaleFactor: 1 }, ctxOpts));
  const page = await context.newPage();
  const errors = [], requests = [], posts = [];
  const state = { unlockReply: null, listReply: null, offline: false };
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route("**/js/config.js", route => route.fulfill({ contentType: "text/javascript",
    body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace(/API_URL: "[^"]*"/, 'API_URL: "' + (cfg.noUrl ? "" : URL_API) + '"').replace("REFRESH_INTERVAL_MS: 60000", "REFRESH_INTERVAL_MS: 0") }));
  await page.route("https://script.google.com/**", async route => {
    const req = route.request(), method = req.method(), url = req.url();
    requests.push({ method, url, type: req.headers()["content-type"] || "" });
    if (method === "POST") {
      const raw = req.postData(); const body = JSON.parse(raw); posts.push({ url, raw, body });
      if (body.action === "unlock" && state.offline) return route.abort();
      if (body.action === "approverList" && state.listReply) return route.fulfill({ contentType: "application/json", body: JSON.stringify(state.listReply) });   // Step 7B: the dashboard asks for its list after a login
      if (body.action === "unlock" && state.unlockReply) return route.fulfill({ contentType: "application/json", body: JSON.stringify(state.unlockReply) });
      return route.fulfill({ contentType: "application/json", body: server.ctx.doPost({ postData: { contents: raw } }).getContent() });
    }
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(groupsFixture) });
  });
  await page.goto("file://" + path.join(ROOT, "index.html"));
  if (!cfg.noUrl) await page.waitForSelector(".group-row");
  return { context, page, errors, requests, posts, state, server };
}
const visible = (p, sel) => p.locator(sel).isVisible();
const unlocks = t => t.posts.filter(x => x.body.action === "unlock");
const login = async (p, pw) => { await p.fill("#ap-password", pw); await p.click("#ap-submit"); };

(async () => {
  const browser = await chromium.launch();

  /* ---------------- desktop: the screen ---------------- */
  let t = await open(browser, { viewport: { width: 1280, height: 900 } });
  let p = t.page;
  assert.strictEqual((await p.textContent("#approver-open")).trim(), "Approver Login"); assert.ok(await p.isEnabled("#approver-open")); ok("the dashboard has an 'Approver Login' button");
  assert.strictEqual(t.posts.length, 0); ok("nothing is sent until someone logs in");
  await p.click("#approver-open");
  assert.ok(await visible(p, "#approver-modal")); assert.strictEqual((await p.textContent("#ap-title")).trim(), "Approver Login");
  assert.strictEqual(await p.getAttribute("#ap-password", "type"), "password"); assert.strictEqual(await p.evaluate(() => document.activeElement.id), "ap-password");
  assert.strictEqual(await p.locator("label[for=ap-password]").count(), 1); ok("a clean password screen opens with the cursor in a masked password field and a label");
  const labels = (await p.locator("#ap-form button").allTextContents()).map(s => s.trim()); assert.deepStrictEqual(labels, ["Show", "Cancel", "Log in"]); ok("buttons: Show, Cancel, Log in");
  if (shots) await p.screenshot({ path: path.join(shots, "approver-desktop.png") });

  /* empty */
  await p.click("#ap-submit"); assert.match(await p.textContent("#e-ap-password"), /Enter the password/); assert.strictEqual(unlocks(t).length, 0); ok("empty password: a message, and nothing is sent");

  /* show / hide */
  await p.fill("#ap-password", "abc"); await p.click("#ap-toggle"); assert.strictEqual(await p.getAttribute("#ap-password", "type"), "text"); assert.strictEqual(await p.getAttribute("#ap-toggle", "aria-pressed"), "true");
  await p.click("#ap-toggle"); assert.strictEqual(await p.getAttribute("#ap-password", "type"), "password"); ok("Show / Hide toggles the field");

  /* wrong password */
  await login(p, "not-the-password");
  await p.waitForFunction(() => /Incorrect password/.test(document.getElementById("e-ap-password").textContent));
  assert.match(await p.textContent("#e-ap-password"), /Incorrect password\. 4 attempts left before login is locked\./); ok("wrong password: a clear 'Incorrect password' message with the attempts left (4)");
  assert.strictEqual(await p.inputValue("#ap-password"), ""); assert.strictEqual(await p.evaluate(() => document.activeElement.id), "ap-password"); ok("the wrong password is cleared from the field and the cursor returns to it");
  assert.strictEqual(await p.getAttribute("#ap-password", "aria-invalid"), "true"); ok("the field is marked invalid for screen readers");
  if (shots) await p.screenshot({ path: path.join(shots, "approver-wrong.png") });
  const u = unlocks(t)[0];
  assert.strictEqual(u.body.password, "not-the-password"); assert.ok(!u.url.includes("password") && !u.url.includes("not-the-password")); assert.strictEqual(t.requests.filter(r => r.method === "GET" && /password|not-the-password/.test(r.url)).length, 0);
  assert.match(t.requests.find(r => r.method === "POST").type, /^text\/plain/); ok("the password travels only in the POST body (not in any URL), to the backend");
  assert.ok(!(await p.content()).includes("not-the-password")); ok("a wrong password is not left anywhere on the page");
  await login(p, "again"); await p.waitForFunction(() => /3 attempts left/.test(document.getElementById("e-ap-password").textContent)); ok("each wrong password counts down (3 attempts left)");
  await login(p, "again"); await login(p, "again"); await p.waitForFunction(() => /1 attempt left/.test(document.getElementById("e-ap-password").textContent));
  assert.match(await p.textContent("#e-ap-password"), /1 attempt left before login is locked/); ok("singular wording: '1 attempt left'");

  /* lock-out */
  await login(p, "last-wrong");
  await p.waitForFunction(() => !document.getElementById("ap-alert").hidden);
  assert.match(await p.textContent("#ap-alert"), /Too many incorrect attempts\. Login is locked\. Try again in 15 minutes\./); ok("5th wrong password: 'Too many incorrect attempts' lock message (from the real server)");
  assert.match(await p.textContent("#ap-countdown"), /You can try again in 1[45]:\d\d/); ok("a countdown shows when login opens again");
  assert.ok(await p.isDisabled("#ap-submit") && await p.isDisabled("#ap-password")); ok("the field and the Log in button are disabled while locked");
  assert.strictEqual(unlocks(t).length, 5); await p.keyboard.press("Enter"); assert.strictEqual(unlocks(t).length, 5); ok("while locked no further attempt is sent");
  if (shots) await p.screenshot({ path: path.join(shots, "approver-locked.png") });
  await p.keyboard.press("Escape"); assert.ok(!(await visible(p, "#approver-modal")));
  await p.click("#approver-open"); assert.ok(await p.isDisabled("#ap-submit")); assert.match(await p.textContent("#ap-countdown"), /try again in/); ok("closing and reopening the dialog does not clear the lock");
  /* the real server refuses even the right password while locked (a second browser, same server) */
  const t2 = await open(browser, { viewport: { width: 1280, height: 900 } }, { server: t.server }); const p2 = t2.page;
  await p2.click("#approver-open"); await login(p2, TEST_PASSWORD);
  await p2.waitForFunction(() => !document.getElementById("ap-alert").hidden);
  assert.match(await p2.textContent("#ap-alert"), /locked/); assert.ok(!(await visible(p2, "#ap-in"))); assert.strictEqual(await p2.evaluate(() => Approver.getToken()), null); ok("the real server refuses even the CORRECT password while locked (another browser, same tracker)");
  await t2.context.close();
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---------------- successful login, logout ---------------- */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  await p.click("#approver-open"); await login(p, TEST_PASSWORD);
  await p.waitForSelector("#ap-in:not([hidden])");
  assert.ok(!(await visible(p, "#ap-form"))); assert.match(await p.textContent("#ap-in"), /Logged in as an approver/); ok("correct password: the logged-in panel opens (Step 7B: it is now the Approver Dashboard)");
  assert.strictEqual((await p.textContent("#ap-in-title")).trim(), "Approver Dashboard"); ok("the logged-in panel is the Approver Dashboard (Step 7B; its own checks are in step7b-review-check.js)");
  assert.strictEqual((await p.textContent("#approver-open")).trim(), "Approver (logged in)"); ok("the dashboard button shows the logged-in state");
  const apBtns = (await p.locator("#ap-in button").allTextContents()).map(s => s.trim()); assert.ok(apBtns.includes("Log out") && apBtns.includes("Close") && !apBtns.some(b => /approve|reject/i.test(b))); assert.strictEqual(await p.locator("#approver-modal textarea, #approver-modal select, #approver-modal table").count(), 0); ok("Log out and Close are there; still no approve or reject control");
  assert.strictEqual(t.posts.filter(x => !["unlock", "approverLogout", "approverList"].includes(x.body.action)).length, 0); ok("the page sent no approver action other than login, the read-only list and logout");
  const token = await p.evaluate(() => Approver.getToken()); assert.match(token, /^[0-9a-f]{64}$/); assert.strictEqual(await p.evaluate(() => Approver.isLoggedIn()), true); ok("the token is held by the page (64 hex characters)");
  const stored = await p.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie, location.href, document.documentElement.outerHTML]));
  assert.ok(!stored.includes(token) && !stored.includes(TEST_PASSWORD)); ok("neither the token nor the password is in localStorage, sessionStorage, cookies, the URL or the page");
  assert.ok(!t.requests.some(r => r.url.includes(token))); ok("the token is never put in a URL");
  if (shots) await p.screenshot({ path: path.join(shots, "approver-in.png") });
  await p.click("#ap-close"); assert.ok(!(await visible(p, "#approver-modal")));
  await p.click("#approver-open"); assert.ok(await visible(p, "#ap-in") && !(await visible(p, "#ap-form"))); ok("closing and reopening keeps the session (no second login needed)");
  await p.click("#ap-logout"); assert.ok(!(await visible(p, "#approver-modal")));
  await p.waitForFunction(() => /Approver Login/.test(document.getElementById("approver-open").textContent));
  assert.strictEqual(await p.evaluate(() => Approver.getToken()), null); ok("Log out forgets the token in the page");
  await p.waitForFunction(() => true); await new Promise(r => setTimeout(r, 200));
  const lo = t.posts.find(x => x.body.action === "approverLogout"); assert.ok(lo && lo.body.token === token); ok("Log out also tells the server to forget the token");
  assert.throws(() => t.server.ctx.approverRequireToken_(token), e => e.code === "UNAUTHORIZED"); ok("the real server no longer accepts that token");
  await p.click("#approver-open"); assert.ok(await visible(p, "#ap-form")); assert.strictEqual(await p.inputValue("#ap-password"), ""); ok("after logout the login screen is back with an empty field");
  /* Escape wipes a half-typed password */
  await p.fill("#ap-password", "half-typed-secret"); await p.keyboard.press("Escape");
  await p.click("#approver-open"); assert.strictEqual(await p.inputValue("#ap-password"), ""); assert.ok(!(await p.content()).includes("half-typed-secret")); ok("closing the dialog (Escape) wipes a half-typed password");
  await p.fill("#ap-password", "typed-then-cancel"); await p.click("#ap-cancel"); await p.click("#approver-open"); assert.strictEqual(await p.inputValue("#ap-password"), ""); ok("Cancel wipes it too");
  /* reload logs out */
  await p.fill("#ap-password", TEST_PASSWORD); await p.click("#ap-submit"); await p.waitForSelector("#ap-in:not([hidden])");
  await p.reload(); await p.waitForSelector(".group-row"); assert.strictEqual(await p.evaluate(() => Approver.getToken()), null); assert.strictEqual((await p.textContent("#approver-open")).trim(), "Approver Login"); ok("reloading the page logs the approver out (token is in memory only)");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---------------- other messages ---------------- */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }, { server: makeServer(false) }); p = t.page;
  await p.click("#approver-open"); await login(p, "whatever"); await p.waitForFunction(() => !document.getElementById("ap-alert").hidden);
  assert.match(await p.textContent("#ap-alert"), /not set up yet/); assert.ok(!(await p.isDisabled("#ap-submit"))); ok("password not configured on the server: 'not set up yet' message (not a wrong-password message)");
  await t.context.close();

  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  await p.click("#approver-open"); t.state.offline = true; await login(p, "x1");
  await p.waitForFunction(() => !document.getElementById("ap-alert").hidden);
  assert.match(await p.textContent("#ap-alert"), /Could not reach the server/); assert.ok(!(await p.isDisabled("#ap-submit"))); assert.strictEqual(unlocks(t).length, 1); ok("network failure: a clear message, the form stays usable, and the login is NOT retried automatically");
  t.state.offline = false;
  t.state.unlockReply = { ok: false, error: { code: "BUSY", message: "The tracker is busy. Please try again in a moment." } };
  await login(p, "x2"); await p.waitForFunction(() => /busy/.test(document.getElementById("ap-alert").textContent)); ok("a server message such as 'busy' is shown as is");
  t.state.unlockReply = { ok: true, token: "short", expiresInSeconds: 1800 };
  await login(p, "x3"); await p.waitForFunction(() => /unreadable/.test(document.getElementById("ap-alert").textContent)); assert.ok(!(await visible(p, "#ap-in"))); ok("a malformed 'success' reply (bad token) is refused, not treated as logged in");
  t.state.unlockReply = { ok: false, error: { code: "WRONG_PASSWORD", message: '<img src=x onerror="window.__xss=1">' } };
  await login(p, "x4"); await p.waitForFunction(() => /Incorrect password/.test(document.getElementById("e-ap-password").textContent));
  t.state.unlockReply = { ok: false, error: { code: "LOCKED", message: '<img src=x onerror="window.__xss=1"> locked', fields: { retryAfterSeconds: 2 } } };
  await login(p, "x5"); await p.waitForFunction(() => !document.getElementById("ap-alert").hidden);
  assert.strictEqual(await p.evaluate(() => window.__xss), undefined); assert.strictEqual(await p.locator("#approver-modal img").count(), 0); ok("markup in a server message is shown as text, never run");
  assert.ok(await p.isDisabled("#ap-submit"));
  await p.waitForFunction(() => !document.getElementById("ap-submit").disabled, null, { timeout: 6000 });
  assert.ok(await p.locator("#ap-alert").isHidden() && await p.locator("#ap-countdown").isHidden()); assert.strictEqual(await p.evaluate(() => document.activeElement.id), "ap-password"); ok("when the lock time passes the form opens again by itself");
  /* session expiry (server says 2 s) */
  t.state.listReply = { ok: true, generatedAt: "x", pendingTotal: 0, truncated: false, suggestions: [] };   // (a made-up token would be refused by the real server once the dashboard asks for its list)
  t.state.unlockReply = { ok: true, token: "a".repeat(64), expiresInSeconds: 2 };
  await login(p, "x6"); await p.waitForSelector("#ap-in:not([hidden])");
  await p.waitForFunction(() => Approver.getToken() === null, null, { timeout: 6000 });
  assert.ok(!(await visible(p, "#ap-in"))); assert.ok(await visible(p, "#ap-form")); assert.match(await p.textContent("#toast"), /session has ended/); assert.strictEqual((await p.textContent("#approver-open")).trim(), "Approver Login"); ok("when the session time runs out the page returns to the login screen with a message");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ---------------- not connected ---------------- */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }, { noUrl: true }); p = t.page;
  await p.waitForSelector(".empty"); assert.ok(await p.isDisabled("#approver-open")); assert.strictEqual(t.requests.length, 0); ok("not connected: the button is disabled and nothing is requested");
  await t.context.close();

  /* ---------------- other features still work ---------------- */
  t = await open(browser, { viewport: { width: 1280, height: 900 } }); p = t.page;
  await p.click("#suggest-open"); assert.ok(await visible(p, "#suggest-modal")); await p.click("#sg-cancel"); await p.keyboard.press("Escape");
  await p.click("#group-list .group-row >> nth=0"); assert.ok(await visible(p, "#group-modal")); await p.keyboard.press("Escape");
  await p.click("#track-open"); assert.ok(await visible(p, "#track-modal")); await p.keyboard.press("Escape");
  ok("Suggest a Change, Track Suggestions and group details still open and close");
  const bar = await p.evaluate(() => { const r = Array.from(document.querySelectorAll(".toolbar-row > *")).map(e => e.getBoundingClientRect()); return { tops: r.map(x => Math.round(x.top)), searchW: r[0].width, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
  assert.ok(new Set(bar.tops).size === 1 && bar.searchW >= 220 && bar.sw <= bar.cw); ok("desktop: the search box and three buttons sit on one row, search stays at least 220 px wide");
  if (shots) await p.screenshot({ path: path.join(shots, "dashboard-desktop.png") });
  await t.context.close();

  /* ---------------- tablet width (the toolbar is at its tightest) ---------------- */
  t = await open(browser, { viewport: { width: 700, height: 900 } }); p = t.page;
  const tab = await p.evaluate(() => { const r = Array.from(document.querySelectorAll(".toolbar-row > *")).map(e => e.getBoundingClientRect()); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, searchW: r[0].width, right: Math.max.apply(null, r.map(x => x.right)), contentRight: document.querySelector(".content").getBoundingClientRect().right }; });
  assert.ok(tab.sw <= tab.cw && tab.right <= tab.contentRight + 1 && tab.searchW >= 200); ok("700 px wide: toolbar fits (wraps if needed), no sideways scrolling (search " + Math.round(tab.searchW) + " px)");
  if (shots) await p.screenshot({ path: path.join(shots, "dashboard-700.png") });
  await t.context.close();

  /* ---------------- phone ---------------- */
  t = await open(browser, { viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true }); p = t.page;
  const pb = await p.evaluate(() => ({ h: document.getElementById("approver-open").getBoundingClientRect().height, w: document.getElementById("approver-open").getBoundingClientRect().width }));
  assert.ok(pb.h >= 44 && pb.w > 300); ok("phone 375 px: the Approver Login button is full width and at least 44 px tall");
  await p.tap("#approver-open");
  const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, w: document.querySelector("#approver-modal .modal").getBoundingClientRect().width,
    inputH: document.getElementById("ap-password").getBoundingClientRect().height, fs: parseFloat(getComputedStyle(document.getElementById("ap-password")).fontSize),
    submitH: document.getElementById("ap-submit").getBoundingClientRect().height, toggleH: document.getElementById("ap-toggle").getBoundingClientRect().height,
    fits: Array.from(document.querySelectorAll("#approver-modal .modal *")).filter(e => e.offsetParent !== null).every(e => e.getBoundingClientRect().right <= document.documentElement.clientWidth + 1) }));
  assert.ok(m.sw <= m.cw && m.w >= 374 && m.inputH >= 44 && m.fs >= 16 && m.submitH >= 44 && m.toggleH >= 44 && m.fits); ok("phone: full-screen login, field and buttons at least 44 px, text 16 px (no zoom on focus), nothing sideways");
  await p.fill("#ap-password", "bad-phone"); await p.tap("#ap-submit"); await p.waitForFunction(() => /Incorrect password/.test(document.getElementById("e-ap-password").textContent));
  const m2 = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(m2.sw <= m2.cw); ok("phone: the error message fits");
  if (shots) await p.screenshot({ path: path.join(shots, "approver-phone.png") });
  for (let i = 0; i < 4; i++) { await p.fill("#ap-password", "bad-phone" + i); await p.tap("#ap-submit"); await p.waitForFunction(n => document.getElementById("ap-countdown").hidden === (n < 3) || true, i); }
  await p.waitForFunction(() => !document.getElementById("ap-alert").hidden);
  assert.ok(await visible(p, "#ap-countdown")); if (shots) await p.screenshot({ path: path.join(shots, "approver-phone-locked.png") }); ok("phone: lock message and countdown show");
  assert.deepStrictEqual(t.errors, []); ok("phone: no page errors");
  await t.context.close();

  await browser.close();
  console.log("\n" + passed + " checks passed");
})().catch(e => { console.error("FAIL", e); process.exit(1); });
