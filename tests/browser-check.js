/*
 * Browser check of the Step 5 dashboard (Playwright + Chromium). The backend is imitated by intercepting the web-app URL and
 * answering with tests/fixtures/list_response.json (the real output of List.gs run in the Step 5 simulation).
 * No data is hardcoded in the frontend; this harness is the only place the fixture is used.
 *
 *   node tests/step5-list-simulation.js && node tests/browser-check.js [screenshot-dir]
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

async function open(browser, opts, reply) {
  const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 1 }, opts));
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route("**/js/config.js", route => route.fulfill({ contentType: "text/javascript",
    body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace(/API_URL: "[^"]*"/, 'API_URL: "' + URL_API + '"').replace("REFRESH_INTERVAL_MS: 60000", "REFRESH_INTERVAL_MS: 1500") }));
  await page.route("https://script.google.com/**", route => { requests.push({ method: route.request().method(), url: route.request().url() }); return (reply || (r => r.fulfill({ contentType: "application/json", body: JSON.stringify(fixture) })))(route); });
  await page.goto("file://" + path.join(ROOT, "index.html") + (opts && opts.hash || ""));
  return { ctx, page, errors, requests };
}

(async () => {
  const browser = await chromium.launch();

  /* ---------------- desktop ---------------- */
  let t = await open(browser, { viewport: { width: 1280, height: 900 } });
  let p = t.page;
  await p.waitForSelector(".group-row");
  assert.strictEqual(await p.locator(".group-row").count(), 12); ok("desktop: 12 groups listed from the API");
  assert.strictEqual(await p.textContent("#total-groups"), "12"); assert.strictEqual(await p.textContent("#total-members"), "48"); ok("totals: 12 groups, 48 members");
  assert.strictEqual(await p.textContent("#live-label"), "LIVE"); ok("status shows LIVE");
  assert.ok(t.requests.every(r => r.method === "GET" && /action=list/.test(r.url))); ok("only GET ?action=list requests are made (read-only)");
  if (shots) await p.screenshot({ path: path.join(shots, "desktop-list.png"), fullPage: true });

  await p.fill("#search", "iradukunda"); await p.waitForTimeout(300);
  let n = await p.locator(".group-row").count();
  assert.ok(n >= 1 && n < 12); assert.match(await p.textContent("#summary"), /of 12 groups/); ok("search by leader name filters (" + n + " match)");
  await p.fill("#search", "MWIZERWA bonheur"); await p.waitForTimeout(300);
  assert.ok((await p.locator(".group-row").count()) >= 1); assert.match(await p.textContent(".row-match"), /Member: MWIZERWA Bonheur \(222000643\)/); ok("search by member name (case-insensitive) finds the group and shows the matching member");
  await p.fill("#search", "222000509"); await p.waitForTimeout(300);
  assert.strictEqual(await p.locator(".group-row").count(), 1); assert.match(await p.textContent(".card-group"), /Group 1/); ok("search by registration number finds exactly its group");
  await p.fill("#search", "traumatic brain military"); await p.waitForTimeout(300);
  assert.strictEqual(await p.locator(".group-row").count(), 1); ok("search by research topic words");
  await p.fill("#search", "zzzz-nothing"); await p.waitForTimeout(300);
  assert.match(await p.textContent("#group-list"), /No group matches/); ok("no match shows a clear message");
  await p.click("text=Show all groups"); await p.waitForTimeout(100);
  assert.strictEqual(await p.locator(".group-row").count(), 12); ok("clear search restores all groups");

  await p.click('.group-row[data-group="RG-0001"]');
  await p.waitForSelector("#group-modal:not([hidden])");
  const txt = await p.textContent("#group-detail");
  ["Group 1", "Predictors of In-Hospital Mortality", "IRADUKUNDA Emmanuel", "222000839", "eiradukunda81@gmail.com", "0783045719", "MWIZERWA Bonheur", "222000643",
   "SHAKA Pascale", "Dr. GBADAMOSI Mojeed Akorede", "gbmojeed@yahoo.com", "0790002177", "No comments."].forEach(x => assert.ok(txt.includes(x), "detail missing: " + x));
  assert.ok(!/Injury\s*\n/.test(txt)); ok("detail: leader+contacts, 4 members with reg numbers, topic, supervisor+contacts, comments");
  assert.strictEqual(await p.locator("#group-detail .member-list li").count(), 4);
  assert.strictEqual(await p.getAttribute('#group-detail a[href^="mailto:"]', "href"), "mailto:eiradukunda81@gmail.com");
  assert.ok((await p.getAttribute('#group-detail a[href^="tel:"]', "href")).startsWith("tel:")); ok("email and phone are mailto:/tel: links");
  assert.strictEqual(await p.evaluate(() => location.hash), "#RG-0001"); ok("opening a group sets #RG-0001 in the address");
  if (shots) await p.screenshot({ path: path.join(shots, "desktop-detail.png") });
  await p.keyboard.press("Escape");
  assert.ok(await p.isHidden("#group-modal")); assert.strictEqual(await p.evaluate(() => location.hash), ""); ok("Escape closes the details and clears the address hash");

  // a group with no supervisor, and the +250 NBSP phone
  await p.click('.group-row[data-group="RG-0006"]'); await p.waitForSelector("#group-modal:not([hidden])");
  assert.match(await p.textContent("#group-detail"), /No supervisor proposed yet/); ok("NOT_YET supervisor: plain 'No supervisor proposed yet'");
  if (shots) await p.screenshot({ path: path.join(shots, "desktop-detail-nosupervisor.png") });
  await p.goBack(); await p.waitForTimeout(200);
  assert.ok(await p.isHidden("#group-modal")); ok("browser Back closes the details");
  await p.click('.group-row[data-group="RG-0022"]'); await p.waitForSelector("#group-modal:not([hidden])");
  assert.strictEqual(await p.getAttribute('#group-detail a[href^="tel:"] >> nth=1', "href"), "tel:+250726279656"); ok("no-break-space phone gets a clean tel: link");
  await p.keyboard.press("Escape");

  // no horizontal scroll, no JS errors
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)); ok("desktop: no horizontal scroll");
  assert.deepStrictEqual(t.errors, []); ok("desktop: no console or page errors");

  // auto refresh keeps the open group and the search
  const before = t.requests.length;
  await p.fill("#search", "RG-0001"); await p.waitForTimeout(300);
  await p.click('.group-row[data-group="RG-0001"]'); await p.waitForTimeout(2200);
  assert.ok(t.requests.length > before); assert.ok(await p.isVisible("#group-modal")); assert.strictEqual(await p.inputValue("#search"), "RG-0001"); ok("auto refresh runs and keeps the open group and the search text");
  await t.ctx.close();

  /* ---------------- deep link ---------------- */
  t = await open(browser, { viewport: { width: 1280, height: 900 }, hash: "#RG-0035" });
  await t.page.waitForSelector("#group-modal:not([hidden])");
  assert.match(await t.page.textContent("#group-detail"), /Uwitonze Viacule/); ok("address #RG-0035 opens that group on load");
  await t.ctx.close();

  /* ---------------- mobile ---------------- */
  t = await open(browser, { viewport: { width: 375, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  p = t.page;
  await p.waitForSelector(".group-row");
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)); ok("mobile 375px: no horizontal scroll");
  const box = await p.locator(".group-row").first().boundingBox(); assert.ok(box.height >= 44); ok("mobile: rows are at least 44px tall (touch size)");
  if (shots) await p.screenshot({ path: path.join(shots, "mobile-list.png") });
  await p.tap('.group-row[data-group="RG-0009"]'); await p.waitForSelector("#group-modal:not([hidden])");
  const m = await p.locator("#group-modal .modal").boundingBox(); assert.ok(m.width >= 374 && m.height >= 755); ok("mobile: details fill the screen");
  assert.ok(await p.evaluate(() => { const d = document.querySelector("#group-modal .modal"); return d.scrollWidth <= d.clientWidth; })); ok("mobile: details have no horizontal overflow");
  if (shots) { await p.screenshot({ path: path.join(shots, "mobile-detail.png") }); }
  await p.tap("#group-modal .btn"); assert.ok(await p.isHidden("#group-modal")); ok("mobile: Close works");
  assert.deepStrictEqual(t.errors, []);
  await t.ctx.close();

  /* ---------------- failure and edge states ---------------- */
  t = await open(browser, { viewport: { width: 900, height: 700 } }, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: false, error: { code: "DATABASE_UNAVAILABLE", message: "The research data cannot be read right now. Please tell the tracker owner." } }) }));
  await t.page.waitForSelector(".empty.error");
  assert.match(await t.page.textContent(".empty.error"), /cannot be read right now/); assert.ok(await t.page.isDisabled("#search")); assert.strictEqual(await t.page.textContent("#total-groups"), "–"); ok("server error: clear message, retry button, search disabled, totals not faked");
  await t.ctx.close();
  t = await open(browser, { viewport: { width: 900, height: 700 } }, r => r.abort());
  await t.page.waitForSelector(".empty.error");
  assert.match(await t.page.textContent(".empty.error"), /Could not reach the server/); ok("network failure: clear message");
  await t.ctx.close();
  t = await open(browser, { viewport: { width: 900, height: 700 } }, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, generatedAt: "x", counts: { groups: 0, members: 0 }, groups: [] }) }));
  await t.page.waitForSelector(".empty");
  assert.match(await t.page.textContent("#group-list"), /No research groups have been added yet/); assert.strictEqual(await t.page.textContent("#total-groups"), "0"); ok("empty database: 'No research groups have been added yet', totals 0");
  await t.ctx.close();

  // update failure after a good load keeps the data on screen
  let calls = 0;
  t = await open(browser, { viewport: { width: 900, height: 700 } }, r => (++calls === 1 ? r.fulfill({ contentType: "application/json", body: JSON.stringify(fixture) }) : r.abort()));
  await t.page.waitForSelector(".group-row"); await t.page.waitForTimeout(2300);
  assert.strictEqual(await t.page.locator(".group-row").count(), 12); assert.match(await t.page.textContent("#live-label"), /UPDATE FAILED/); ok("a failed refresh keeps the last data and says so");
  await t.ctx.close();

  // hostile text is shown as text, never as markup
  const evil = JSON.parse(JSON.stringify(fixture)); evil.groups[0].topic = '<img src=x onerror="window.__xss=1">Topic <b>bold</b>'; evil.groups[0].leader.email = 'javascript:alert(1)'; evil.groups[0].comments = "<script>window.__xss=1</script>\nLine two";
  t = await open(browser, { viewport: { width: 900, height: 700 } }, r => r.fulfill({ contentType: "application/json", body: JSON.stringify(evil) }));
  await t.page.waitForSelector(".group-row"); await t.page.click(".group-row >> nth=0"); await t.page.waitForSelector("#group-modal:not([hidden])");
  assert.strictEqual(await t.page.evaluate(() => window.__xss), undefined); assert.strictEqual(await t.page.locator("#group-detail img, #group-detail script, #group-detail b").count(), 0);
  assert.strictEqual(await t.page.locator('#group-detail a[href^="javascript"]').count(), 0); ok("markup in data is displayed as text; javascript: links are never created");
  await t.ctx.close();

  // not configured
  const ctx = await browser.newContext(); const pg = await ctx.newPage();
  await pg.route("**/js/config.js", r => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace(/API_URL: "[^"]*"/, 'API_URL: ""') }));
  await pg.goto("file://" + path.join(ROOT, "index.html")); await pg.waitForSelector(".empty");
  assert.match(await pg.textContent("#live-label"), /NOT CONNECTED/); ok("API_URL empty: 'NOT CONNECTED' message");
  await ctx.close();

  await browser.close();
  console.log("\n" + passed + " browser checks passed");
})().catch(e => { console.error(e); process.exit(1); });
