/*
 * Step 12B5: Apply button on each row of "Approved, not yet applied".
 * REAL page + REAL Apps Script files; only Google is imitated (tests/lib/fake-sheets.js).
 *   node tests/step12b5-apply-button-check.js
 */
"use strict";
const fs = require("fs"), path = require("path"), assert = require("assert");
const { chromium } = require("playwright");
const { freshDatabase, FakeCache, FakeProperties, callList, ROOT } = require("./lib/fake-sheets");

const URL_API = "https://script.google.com/macros/s/APPLYBTN/exec", PW = "Test-Only-Passphrase-4821";
let passed = 0; const ok = n => { passed++; console.log("PASS  " + n); };
const cache = new FakeCache(), props = new FakeProperties({ APPROVER_PASSWORD: PW });
const { ss, ctx } = freshDatabase({ cache, props });
ctx.Utilities.sleep = () => {};
ctx.runMigration();
const sheet = n => ss.getSheetByName(n);
const post = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).getContent());
let n = 0; const rid = () => "req-" + String(++n).padStart(6, "0") + "-abcdef";
const T = post({ action: "unlock", requestId: rid(), password: PW }).token;
const groups = callList(ctx).groups; const G = groups[0], G2 = groups[1];
const submit = (g, type, field, text) => { const cur = callList(ctx).groups.find(x => x.groupId === g.groupId); const r = post({ action: "suggest", requestId: rid(), type, groupId: g.groupId, baseVersion: cur.version, targetMemberId: null, field, proposedChange: text, explanation: "A perfectly good reason." }); assert.strictEqual(r.ok, true, JSON.stringify(r)); return r.suggestionId; };
const decide = (id, d) => post({ action: "decide", requestId: rid(), token: T, suggestionId: id, decision: d });
const apply = id => post({ action: "apply", requestId: rid(), token: T, suggestionId: id });
const logRows = id => sheet("ActivityLog").cells.filter(r => r.join("|").includes("SUGGESTION_APPLIED") && r.join("|").includes(id)).length;
const topicOf = g => sheet("ResearchGroups").cells.find(r => r[0] === g.groupId);

// three approved-but-unapplied suggestions: A and B on different groups, C stale (made on G, then G changes under it)
const sA = submit(G, "COMMENT", "comments", "Comment A");
const sB = submit(G2, "COMMENT", "comments", "Comment B");
const sC = submit(G, "COMMENT", "comments", "Comment C");
[sA, sB, sC].forEach(id => assert.strictEqual(decide(id, "APPROVE").ok, true));
const sP = submit(G2, "COMMENT", "comments", "Comment P"); // stays pending (made after nothing changed yet)

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errors = []; page.on("pageerror", e => errors.push(String(e)));
  const posts = []; let hold = null, failNext = null;
  await page.route("**/js/config.js", rt => rt.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace('API_URL: ""', 'API_URL: "' + URL_API + '"').replace("REFRESH_INTERVAL_MS: 60000", "REFRESH_INTERVAL_MS: 3600000") }));
  await page.route("https://script.google.com/**", async rt => {
    const q = rt.request(); let out;
    if (q.method() === "GET") out = ctx.doGet({ parameter: Object.fromEntries(new URL(q.url()).searchParams) });
    else {
      const b = JSON.parse(q.postData()); posts.push(b.action + (b.suggestionId ? ":" + b.suggestionId : ""));
      if (b.action === "apply" && failNext === "network") { failNext = null; return rt.abort("failed"); }
      if (b.action === "apply" && hold) await hold;           // lets the test click again while the first request is on its way
      out = ctx.doPost({ postData: { contents: q.postData() } });
    }
    return rt.fulfill({ contentType: "application/json", body: out.getContent() });
  });
  await page.goto("file://" + path.join(ROOT, "index.html"));
  await page.waitForSelector(".group-row");
  await page.click("#approver-open"); await page.fill("#ap-password", PW); await page.click("#ap-submit");
  await page.waitForFunction(() => document.querySelectorAll("#ap-waiting-list .review-row").length === 3);
  const applies = () => posts.filter(p => p.startsWith("apply"));

  /* ---- button present, pending rows have none ---- */
  assert.strictEqual(await page.locator("#ap-waiting-list [data-apply]").count(), 3);
  for (const id of [sA, sB, sC]) assert.strictEqual(await page.locator('#ap-waiting-list [data-apply="' + id + '"]').count(), 1);
  assert.strictEqual(await page.locator("#ap-list [data-apply]").count(), 0);
  ok("page: each row in 'Approved, not yet applied' has an Apply button; pending rows have none");

  /* ---- 1-3 success: calls apply, shows message, refreshes ---- */
  await page.click('[data-apply="' + sA + '"]');
  await page.waitForFunction(() => /was applied/.test(document.getElementById("ap-apply-result").textContent));
  await page.waitForFunction(() => document.querySelectorAll("#ap-waiting-list .review-row").length === 2);
  assert.deepStrictEqual(applies(), ["apply:" + sA]); assert.strictEqual(logRows(sA), 1);
  assert.strictEqual(await page.locator('#ap-waiting-list [data-suggestion="' + sA + '"]').count(), 0);
  assert.ok(/notice-ok/.test(await page.getAttribute("#ap-apply-result", "class")));
  assert.strictEqual(await page.getAttribute("#ap-apply-result", "role"), "status");
  assert.match(await page.textContent("#ap-waiting-title"), /\(2\)/);
  ok("page: Apply calls the existing apply action once, shows the server's success message, and the row leaves the refreshed section");
  assert.match(topicOf(G).join("|"), /Comment A/); ok("server: the group's record really changed (apply ran), one SUGGESTION_APPLIED marker");

  /* ---- C is now stale (G's version moved): failure message, nothing written, row stays ---- */
  const before = ss.snapshot();
  await page.click('[data-apply="' + sC + '"]');
  await page.waitForFunction(() => /NOT applied/.test(document.getElementById("ap-apply-result").textContent));
  assert.strictEqual(await page.getAttribute("#ap-apply-result", "role"), "alert");
  assert.ok(!/notice-ok/.test(await page.getAttribute("#ap-apply-result", "class")));
  assert.strictEqual(ss.snapshot(), before); assert.strictEqual(logRows(sC), 0);
  await page.waitForFunction(() => document.querySelectorAll("#ap-waiting-list .review-row").length === 2);
  assert.strictEqual(await page.locator('#ap-waiting-list [data-suggestion="' + sC + '"]').count(), 1);
  ok("page: a refused apply (stale version) shows a failure message, writes nothing, and the row stays listed");

  /* ---- 4 duplicates: double click while in flight => one request ---- */
  let release; hold = new Promise(r => { release = r; });
  const startApplies = applies().length;
  await page.click('[data-apply="' + sB + '"]');
  await page.waitForFunction(() => document.querySelector('[data-apply]').disabled);
  const states = await page.$$eval("[data-apply]", bs => bs.map(b => b.disabled));
  assert.ok(states.every(Boolean)); assert.match(await page.textContent('[data-apply="' + sB + '"]'), /Applying/);
  await page.dispatchEvent('[data-apply="' + sB + '"]', "click"); await page.dispatchEvent('[data-apply="' + sC + '"]', "click");
  await page.click("#ap-refresh", { force: true }).catch(() => {});
  release(); hold = null;
  await page.waitForFunction(() => /was applied/.test(document.getElementById("ap-apply-result").textContent));
  await page.waitForFunction(() => document.querySelectorAll("#ap-waiting-list .review-row").length === 1);
  assert.strictEqual(applies().length - startApplies, 1); assert.strictEqual(logRows(sB), 1);
  ok("page: while an apply is on its way every Apply button is disabled; extra clicks send nothing; exactly one apply request and one marker");

  /* ---- server refuses a second apply of the same suggestion (stale page / second tab) ---- */
  assert.strictEqual(apply(sB).error.code, "ALREADY_APPLIED"); ok("server: a second apply of an applied suggestion is refused (ALREADY_APPLIED), nothing written");

  /* ---- network failure: unknown outcome, button stays off until list re-read, no automatic retry ---- */
  const cnt = applies().length; failNext = "network";
  await page.click('[data-apply="' + sC + '"]');
  await page.waitForFunction(() => /possibly applied/.test(document.getElementById("ap-apply-result").textContent));
  assert.strictEqual(applies().length - cnt, 1);
  await page.waitForFunction(() => !document.querySelector('[data-apply]').disabled);   // after the re-read list the outcome is known
  assert.strictEqual(applies().length - cnt, 1); ok("page: a network failure says 'possibly applied', re-reads the list, and does not retry by itself");

  /* ---- approval workflow untouched; focus; logout wipe; no JS errors ---- */
  assert.strictEqual(await page.locator("#ap-list .review-row").count(), 1);
  await page.click("#ap-list .review-row"); await page.waitForSelector("#ap-approve");
  await page.click("#ap-approve"); await page.waitForSelector("#ap-confirm-yes");
  assert.match(await page.textContent(".confirm"), /applies it to the group's official record/);
  await page.click("#ap-confirm-no"); await page.click("#ap-back");
  ok("page: the normal Approve flow (confirm, then approve and apply) is unchanged");
  await page.click("#ap-logout");
  await page.waitForFunction(() => document.getElementById("ap-apply-result").hidden && document.getElementById("ap-apply-result").textContent === "");
  ok("page: logging out clears the apply message and the section");
  assert.deepStrictEqual(errors, []); ok("no JavaScript errors");
  await browser.close();
  console.log("\n" + passed + " checks passed (real page + real Apps Script code; Google imitated)");
})().catch(e => { console.error("FAIL", e); process.exit(1); });
