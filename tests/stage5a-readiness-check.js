/*
 * Stage 5A browser check (Playwright + Chromium): approver login in the header, and the Ready / Unready control for each group.
 * The page is the REAL index.html / js / css. The backend is the REAL Code.gs, Approver.gs, Readiness.gs, List.gs ... running in this process
 * against an IN-MEMORY imitation of Google Sheets (35 groups / 137 members). NOT real Google. A test password only.
 *
 *   NODE_PATH=$(npm root -g) node tests/stage5a-readiness-check.js [screenshot-dir]
 */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const { chromium } = require("playwright");
const { ROOT, FakeCache, FakeProperties, Range, freshDatabase } = require("./lib/fake-sheets");
Range.prototype.clearContent = function () {
  this.sheet.writes++;
  for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) { const R = this.r - 1 + i; if (this.sheet.cells[R]) this.sheet.cells[R][this.c - 1 + j] = ""; }
  return this;
};
const URL_API = "https://script.google.com/macros/s/TEST/exec";
const TEST_PASSWORD = "Test-Only-Passphrase-4821";
const shots = process.argv[2];
let passed = 0;
const ok = name => { passed++; console.log("PASS  " + name); };

function makeServer() {
  const cache = new FakeCache(), props = new FakeProperties({ APPROVER_PASSWORD: TEST_PASSWORD });
  const { ss, ctx } = freshDatabase({ cache, props });
  ["ReplacementData.gs", "ReplaceData.gs"].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, "apps-script", f), "utf8"), ctx, { filename: f }));
  assert.strictEqual(ctx.runReplace().verification.ok, true);
  ss.sheets.forEach(s => { s.writes = 0; });
  ctx.Utilities.sleep = () => {};
  return { ss, ctx, cache };
}

async function open(browser, viewport, hooks) {
  const server = makeServer();
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [], posts = [], gets = [];
  const state = Object.assign({ failReadiness: null, unlockSeconds: null, held: null }, hooks || {});
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route("**/js/config.js", route => route.fulfill({ contentType: "text/javascript",
    body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace(/API_URL: "[^"]*"/, 'API_URL: "' + URL_API + '"').replace("REFRESH_INTERVAL_MS: 60000", "REFRESH_INTERVAL_MS: 0") }));
  await page.route("https://script.google.com/**", async route => {
    const req = route.request();
    if (req.method() === "POST") {
      const raw = req.postData(), body = JSON.parse(raw); posts.push(body);
      if (body.action === "setReadiness") {
        if (state.failReadiness === "network") { state.failReadiness = null; return route.abort(); }
        if (state.failReadiness === "unknown") { return route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "UNKNOWN_ACTION", message: "Unknown action." } }) }); }
        if (state.failReadiness === "busy") { state.failReadiness = null; const real = server.ctx.LockService; server.ctx.LockService = { getScriptLock: () => ({ waitLock() { throw new Error("t"); }, releaseLock() {} }) };
          const out = server.ctx.doPost({ postData: { contents: raw } }).getContent(); server.ctx.LockService = real; return route.fulfill({ contentType: "application/json", body: out }); }
        if (state.held) { await state.held; }
      }
      let out = server.ctx.doPost({ postData: { contents: raw } }).getContent();
      if (body.action === "unlock" && state.unlockSeconds) { const j = JSON.parse(out); if (j.ok) { j.expiresInSeconds = state.unlockSeconds; out = JSON.stringify(j); } }
      return route.fulfill({ contentType: "application/json", body: out });
    }
    const q = Object.fromEntries(new URL(req.url()).searchParams); gets.push(q);
    return route.fulfill({ contentType: "application/json", body: server.ctx.doGet({ parameter: q }).getContent() });
  });
  await page.goto("file://" + path.join(ROOT, "index.html"));
  await page.waitForSelector(".group-card");
  return { context, page, errors, posts, gets, state, server };
}
const box = async (p, sel) => { await p.locator(sel).first().waitFor({ state: "visible" }); await p.waitForTimeout(250); return p.locator(sel).first().boundingBox(); };
const readinessPosts = t => t.posts.filter(b => b.action === "setReadiness");
const cfgRows = t => t.server.ss.getSheetByName("Config").cells.slice(1).filter(r => r && String(r[0]).startsWith("readiness:")).map(r => [r[0], r[1]]);
const logRows = t => t.server.ss.getSheetByName("ActivityLog").cells.slice(1).filter(r => r && /^GROUP_MARKED_/.test(r[1])).map(r => r.slice(1));
const login = async p => { await p.click("#approver-open"); await p.fill("#ap-password", TEST_PASSWORD); await p.click("#ap-submit"); await p.waitForSelector("#ap-in:not([hidden])"); };
const closeDialog = async p => { await p.click("#ap-close"); await p.waitForSelector("#approver-modal", { state: "hidden" }); };
const openGroup = async (p, n) => { await p.locator(".group-card").filter({ has: p.locator(".card-group", { hasText: new RegExp("^Group " + n + "$") }) }).click(); await p.waitForSelector("#group-modal:not([hidden])"); };
const closeGroup = async p => { await p.click("#group-modal [data-close-modal]"); await p.waitForSelector("#group-modal", { state: "hidden" }); };
const detailBadge = p => p.locator("#group-detail .detail-head .badge").textContent();
const cardBadge = (p, n) => p.locator(".group-card").filter({ has: p.locator(".card-group", { hasText: new RegExp("^Group " + n + "$") }) }).locator(".badge").textContent();

(async () => {
  const browser = await chromium.launch();

  /* ============================== desktop ============================== */
  let t = await open(browser, { width: 1280, height: 900 });
  let p = t.page;

  assert.strictEqual(await p.locator(".header #approver-open").count(), 1); assert.strictEqual(await p.locator(".toolbar #approver-open").count(), 0);
  assert.strictEqual((await p.textContent("#approver-open")).trim(), "Approver Login"); assert.ok(await p.isEnabled("#approver-open"));
  assert.ok(await p.isHidden("#approver-header-logout")); ok("the Approver Login button is in the dashboard HEADER (no longer in the toolbar); Log out is hidden until logged in");
  assert.deepStrictEqual((await p.locator(".toolbar-row .btn").allTextContents()).map(s => s.trim()), ["Suggest a Change", "Track Suggestions"]); ok("the toolbar still has Suggest a Change and Track Suggestions");
  assert.strictEqual(await p.locator(".group-card").count(), 35); ok("all 35 groups are listed");
  if (shots) await p.screenshot({ path: path.join(shots, "5a-header-loggedout-desktop.png") });

  await openGroup(p, 3);
  assert.strictEqual(await p.locator(".ready-panel").count(), 0); assert.strictEqual(await p.locator("[data-ready-ask]").count(), 0);
  assert.strictEqual(await detailBadge(p), "Unready"); ok("logged out: the group details show Ready/Unready status but NO control (public view is unchanged)");
  await closeGroup(p);

  /* ---- login from the header ---- */
  await p.click("#approver-open");
  assert.ok(await p.isVisible("#approver-modal")); assert.strictEqual((await p.textContent("#ap-title")).trim(), "Approver Login");
  await p.fill("#ap-password", "wrong"); await p.click("#ap-submit");
  await p.waitForFunction(() => /Incorrect password/.test(document.getElementById("e-ap-password").textContent));
  ok("header login uses the existing dialog: a wrong password is refused by the server with the attempts-left message");
  await p.fill("#ap-password", TEST_PASSWORD); await p.click("#ap-submit"); await p.waitForSelector("#ap-in:not([hidden])");
  assert.strictEqual((await p.textContent("#approver-open")).trim(), "Approver (logged in)");
  await closeDialog(p);
  assert.ok(await p.isVisible("#approver-header-logout")); assert.strictEqual((await p.textContent("#approver-header-logout")).trim(), "Log out"); ok("after login the header shows 'Approver (logged in)' and a Log out button");
  assert.strictEqual(readinessPosts(t).length, 0); ok("logging in sends no readiness request");
  if (shots) await p.screenshot({ path: path.join(shots, "5a-header-loggedin-desktop.png") });

  /* ---- the control ---- */
  await openGroup(p, 3);
  assert.strictEqual(await p.locator(".ready-panel").count(), 1);
  assert.strictEqual((await p.textContent(".ready-panel h3")).trim(), "Readiness (approver only)");
  assert.match(await p.textContent(".ready-note"), /This group is Unready\./);
  assert.strictEqual((await p.textContent("[data-ready-ask]")).trim(), "Mark as Ready"); ok("logged in: Group 3's details show 'Mark as Ready' (it is Unready)");
  await p.click("[data-ready-ask]");
  assert.strictEqual((await p.textContent("#ready-ask")).trim(), "Mark Group 3 as Ready?"); assert.strictEqual(await p.evaluate(() => document.activeElement.hasAttribute("data-ready-confirm")), true);
  assert.strictEqual(readinessPosts(t).length, 0); ok("one click only asks 'Mark Group 3 as Ready?' (nothing sent; focus moves to the confirm button)");
  await p.click("[data-ready-cancel]");
  assert.strictEqual((await p.textContent("[data-ready-ask]")).trim(), "Mark as Ready"); assert.strictEqual(readinessPosts(t).length, 0); assert.deepStrictEqual(cfgRows(t), []); ok("Cancel changes nothing and sends nothing");
  if (shots) { await p.click("[data-ready-ask]"); await p.screenshot({ path: path.join(shots, "5a-confirm-desktop.png") }); await p.click("[data-ready-cancel]"); }

  await p.click("[data-ready-ask]");
  await p.dblclick("[data-ready-confirm]");                                   // a double click must still send ONE request
  await p.waitForFunction(() => /is now Ready/.test(document.getElementById("ready-result").textContent));
  assert.strictEqual(readinessPosts(t).length, 1); ok("a double click on Confirm sends exactly one request");
  const body = readinessPosts(t)[0];
  assert.deepStrictEqual(Object.keys(body).sort(), ["action", "groupId", "readiness", "requestId", "token"]);
  assert.strictEqual(body.groupId, "RG-0003"); assert.strictEqual(body.readiness, "READY"); assert(/^[0-9a-f]{64}$/.test(body.token)); ok("the request carries the permanent ID RG-0003 (not 'Group 3'), READY, and the approver token, nothing else");
  assert.strictEqual((await p.textContent("#ready-result")).trim(), "Group 3 is now Ready."); ok("the confirmation uses the friendly name: 'Group 3 is now Ready.'");
  assert.strictEqual(await detailBadge(p), "Ready"); assert.strictEqual(await cardBadge(p, 3), "Ready"); assert.match(await p.textContent(".ready-note"), /This group is Ready\./);
  assert.strictEqual((await p.textContent("[data-ready-ask]")).trim(), "Mark as Unready"); ok("the badge on the details AND on the card turn Ready; the control now offers 'Mark as Unready'");
  assert.deepStrictEqual(cfgRows(t), [["readiness:RG-0003", "READY"]]);
  assert.deepStrictEqual(logRows(t).map(r => [r[0], r[2], r[3], r[4], r[5]]), [["GROUP_MARKED_READY", "RG-0003", "UNREADY", "READY", "OK"]]); ok("the Sheet got exactly one Config row and one ActivityLog row (GROUP_MARKED_READY, Before UNREADY, After READY)");
  await p.waitForTimeout(300);
  assert(t.gets.filter(g => g.action === "list").length >= 2); assert.strictEqual(await cardBadge(p, 3), "Ready"); ok("the list was re-read from the server afterwards and still shows Group 3 Ready");
  const shown = await p.evaluate(() => document.getElementById("group-detail").innerText + document.getElementById("toast").innerText);
  assert(!/RG-\d{4}/.test(shown)); ok("no technical ID (RG-0003) appears in the details or the message");
  if (shots) await p.screenshot({ path: path.join(shots, "5a-ready-desktop.png") });
  await closeGroup(p);
  assert.strictEqual(await p.locator(".group-card").count(), 35);
  await p.click("[data-filter=ready]"); assert.strictEqual(await p.locator(".group-card").count(), 1); await p.click("[data-filter=unready]"); assert.strictEqual(await p.locator(".group-card").count(), 34);
  await p.click("[data-filter=all]"); assert.strictEqual(await p.locator(".group-card").count(), 35); ok("filters follow the change (Ready 1, Unready 34) and All still shows all 35 groups");

  /* ---- back to Unready ---- */
  await openGroup(p, 3); await p.click("[data-ready-ask]"); await p.click("[data-ready-confirm]");
  await p.waitForFunction(() => /is now Unready/.test(document.getElementById("ready-result").textContent));
  assert.strictEqual(await detailBadge(p), "Unready"); assert.deepStrictEqual(cfgRows(t), [["readiness:RG-0003", "UNREADY"]]);
  assert.deepStrictEqual(logRows(t).map(r => [r[0], r[3], r[4]]), [["GROUP_MARKED_READY", "UNREADY", "READY"], ["GROUP_MARKED_UNREADY", "READY", "UNREADY"]]); ok("Ready then Unready again: one Config row updated in place, two ActivityLog rows");

  /* ---- other groups, other data unchanged ---- */
  await closeGroup(p); await openGroup(p, 10);
  assert.match(await p.textContent(".ready-note"), /This group is Unready/); await p.click("[data-ready-ask]"); await p.click("[data-ready-confirm]");
  await p.waitForFunction(() => /Group 10 is now Ready/.test(document.getElementById("ready-result").textContent));
  ["ResearchGroups", "Members", "Suggestions"].forEach(n => assert.strictEqual(t.server.ss.getSheetByName(n).writes, 0, n)); assert.strictEqual(t.server.ss.getSheetByName("Form Responses 1").writes, 0);
  ok("Group 10 works the same; ResearchGroups, Members, Suggestions and Form Responses 1 received 0 writes");
  await closeGroup(p);

  /* ---- an unconfirmed choice never carries over ---- */
  await openGroup(p, 5); await p.click("[data-ready-ask]"); assert.strictEqual(await p.locator("#ready-ask").count(), 1); await closeGroup(p);
  await openGroup(p, 5); assert.strictEqual(await p.locator("#ready-ask").count(), 0); assert.strictEqual((await p.textContent("[data-ready-ask]")).trim(), "Mark as Ready");
  await closeGroup(p); await openGroup(p, 6); assert.strictEqual(await p.locator("#ready-ask").count(), 0); await closeGroup(p);
  assert.strictEqual(readinessPosts(t).length, 3); ok("closing the details or opening another group cancels an unconfirmed choice (no request sent)");

  /* ---- other features are unaffected ---- */
  await openGroup(p, 3); assert.strictEqual(await p.locator("[data-suggest-group]").count(), 1); assert.strictEqual(await p.locator(".member-list li").count() > 0, true); await closeGroup(p);
  await p.click("#suggest-open"); assert.ok(await p.isVisible("#suggest-modal")); await p.click("#sg-cancel"); await p.waitForSelector("#suggest-modal", { state: "hidden" }).catch(() => {});
  ok("details, members, 'Suggest a change' and the Suggest dialog still work");

  /* ---- header logout ---- */
  await p.click("#approver-header-logout");
  await p.waitForFunction(() => document.getElementById("approver-header-logout").hidden);
  assert.strictEqual((await p.textContent("#approver-open")).trim(), "Approver Login");
  await openGroup(p, 3); assert.strictEqual(await p.locator(".ready-panel").count(), 0); await closeGroup(p);
  const old = readinessPosts(t).length; const tok = body.token;
  const res = JSON.parse(t.server.ctx.doPost({ postData: { contents: JSON.stringify({ action: "setReadiness", token: tok, groupId: "RG-0004", readiness: "READY" }) } }).getContent());
  assert.strictEqual(res.error.code, "UNAUTHORIZED"); assert.strictEqual(readinessPosts(t).length, old); ok("header Log out ends the session: the control disappears, and the old token is refused by the server");
  assert.deepStrictEqual(t.errors, []); ok("no page or console errors (desktop)");
  await t.context.close();

  /* ============ the session ends while the details are open ============ */
  t = await open(browser, { width: 1280, height: 900 }); p = t.page;
  await login(p); await closeDialog(p); await openGroup(p, 7); await p.click("[data-ready-ask]");
  Object.keys(t.server.cache.store).filter(k => k.startsWith("AT_")).forEach(k => delete t.server.cache.store[k]);   // the server drops the session
  await p.click("[data-ready-confirm]");
  await p.waitForFunction(() => document.querySelector(".ready-panel") === null);
  assert.strictEqual(readinessPosts(t).length, 1); assert.deepStrictEqual(cfgRows(t), []); assert.deepStrictEqual(logRows(t), []);
  assert.strictEqual(await detailBadge(p), "Unready"); assert.strictEqual((await p.textContent("#approver-open")).trim(), "Approver Login");
  assert.match(await p.textContent("#toast"), /approver session has ended/i); ok("server says UNAUTHORIZED mid-change: nothing is written, the control disappears, the header returns to 'Approver Login', a clear message is shown");
  assert.strictEqual(await p.locator(".group-card").count(), 35); ok("all 35 groups are still shown");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============ client-side session timer ends while details are open ============ */
  t = await open(browser, { width: 1280, height: 900 }, { unlockSeconds: 2 }); p = t.page;
  await login(p); await closeDialog(p); await openGroup(p, 8);
  assert.strictEqual(await p.locator(".ready-panel").count(), 1);
  await p.waitForFunction(() => document.querySelector(".ready-panel") === null, null, { timeout: 6000 });
  assert.strictEqual(readinessPosts(t).length, 0); ok("when the 30-minute session timer runs out while details are open, the control vanishes by itself (no request sent)");
  await t.context.close();

  /* ============ failures ============ */
  t = await open(browser, { width: 1280, height: 900 }, { failReadiness: "network" }); p = t.page;
  await login(p); await closeDialog(p); await openGroup(p, 9); await p.click("[data-ready-ask]"); await p.click("[data-ready-confirm]");
  await p.waitForFunction(() => /Could not confirm whether Group 9 was changed/.test(document.getElementById("ready-result").textContent));
  assert.strictEqual(readinessPosts(t).length, 1); ok("network failure: ONE request only (never retried automatically), message says it could not confirm, using 'Group 9'");
  assert.strictEqual(await p.locator("#ready-result.is-error").count(), 1); assert.ok(await p.isEnabled("[data-ready-ask]")); await p.waitForTimeout(300);
  assert(t.gets.filter(g => g.action === "list").length >= 2); assert.strictEqual(await detailBadge(p), "Unready"); ok("afterwards the real status is re-read from the server (still Unready), the error is shown inline, and the control can be used again");
  await p.click("[data-ready-ask]"); await p.click("[data-ready-confirm]");
  await p.waitForFunction(() => /Group 9 is now Ready/.test(document.getElementById("ready-result").textContent)); assert.deepStrictEqual(cfgRows(t), [["readiness:RG-0009", "READY"]]); ok("trying again after the failure works");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  t = await open(browser, { width: 1280, height: 900 }, { failReadiness: "busy" }); p = t.page;
  await login(p); await closeDialog(p); await openGroup(p, 2); await p.click("[data-ready-ask]"); await p.click("[data-ready-confirm]");
  await p.waitForFunction(() => /busy/i.test(document.getElementById("ready-result").textContent));
  assert.deepStrictEqual(cfgRows(t), []); assert.deepStrictEqual(logRows(t), []); assert.strictEqual(await detailBadge(p), "Unready"); ok("server busy (script lock): the server's message is shown, nothing is written, status unchanged");
  await t.context.close();

  t = await open(browser, { width: 1280, height: 900 }, { failReadiness: "unknown" }); p = t.page;
  await login(p); await closeDialog(p); await openGroup(p, 2); await p.click("[data-ready-ask]"); await p.click("[data-ready-confirm]");
  await p.waitForFunction(() => /has not been updated for Ready/.test(document.getElementById("ready-result").textContent));
  assert.strictEqual(await p.locator(".group-card").count(), 35); ok("an older backend without 'setReadiness': a clear message, nothing changed, the page keeps working");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============ a slow save: the control is locked while it runs ============ */
  let release; const heldPromise = new Promise(r => { release = r; });
  t = await open(browser, { width: 1280, height: 900 }, { held: heldPromise }); p = t.page;
  await login(p); await closeDialog(p); await openGroup(p, 11); await p.click("[data-ready-ask]"); await p.click("[data-ready-confirm]");
  await p.waitForSelector(".ready-actions button[disabled]");
  assert.strictEqual((await p.textContent(".ready-actions button")).trim(), "Saving…"); assert.strictEqual(await p.locator("[data-ready-confirm]").count(), 0);
  await closeGroup(p); await openGroup(p, 12);
  assert.ok(await p.isDisabled(".ready-actions button")); assert.match(await p.textContent(".ready-actions button"), /Saving another group/); ok("while a change is being saved, its button shows 'Saving…' and other groups cannot start a second change");
  release();
  await p.waitForFunction(() => document.querySelector(".ready-actions [data-ready-ask]") !== null);
  assert.strictEqual(readinessPosts(t).length, 1); assert.deepStrictEqual(cfgRows(t), [["readiness:RG-0011", "READY"]]); assert.strictEqual(await cardBadge(p, 11), "Ready"); ok("when it finishes, Group 11 is Ready and Group 12 is available again");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  /* ============================== phone ============================== */
  t = await open(browser, { width: 360, height: 740 }); p = t.page;
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "sideways scroll (logged out)");
  const hb = await box(p, "#approver-open"); assert(hb.height >= 44 && hb.x >= 0 && hb.x + hb.width <= 360, JSON.stringify(hb)); ok("phone (360 px): the header button is fully on screen, at least 44 px tall, no sideways scroll");
  if (shots) await p.screenshot({ path: path.join(shots, "5a-header-loggedout-phone.png") });
  await login(p); await closeDialog(p);
  assert.ok(await p.isVisible("#approver-header-logout")); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "sideways scroll (logged in)");
  const lb = await box(p, "#approver-header-logout"); assert(lb.height >= 44 && lb.x + lb.width <= 360, JSON.stringify(lb));
  await openGroup(p, 4);
  const ab = await box(p, "[data-ready-ask]"); assert(ab.height >= 44 && ab.x >= 0 && ab.x + ab.width <= 360, JSON.stringify(ab));
  await p.click("[data-ready-ask]");
  for (const sel of ["[data-ready-confirm]", "[data-ready-cancel]"]) { const bb = await box(p, sel); assert(bb.height >= 44 && bb.x >= 0 && bb.x + bb.width <= 360, sel + JSON.stringify(bb)); }
  assert.ok(await p.evaluate(() => { const m = document.querySelector("#group-modal .modal"); return m.scrollWidth <= m.clientWidth; }), "sideways scroll in the details");
  if (shots) await p.screenshot({ path: path.join(shots, "5a-confirm-phone.png") });
  await p.click("[data-ready-confirm]"); await p.waitForFunction(() => /Group 4 is now Ready/.test(document.getElementById("ready-result").textContent));
  if (shots) await p.screenshot({ path: path.join(shots, "5a-ready-phone.png") });
  ok("phone: login, the Ready / Unready buttons (ask, confirm, cancel) are all on screen and at least 44 px tall; the change works");
  assert.deepStrictEqual(t.errors, []); await t.context.close();

  await browser.close();
  console.log("\n" + passed + " browser checks passed (Google was imitated, not real).");
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
