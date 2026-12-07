/*
 * Stage 5C browser check: Approve = one request that updates the record; a refusal leaves it PENDING; leftovers keep an Apply button.
 * Harness copied from stage5b-review-check.js; the backend is the real .gs files on an imitation of Google.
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
    body: fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8").replace(/API_URL: "[^"]*"/, 'API_URL: "' + URL_API + '"').replace("REFRESH_INTERVAL_MS: 60000", "REFRESH_INTERVAL_MS: 0") }));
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
  for (const vp of [{ width: 1280, height: 900 }, { width: 360, height: 740 }]) {
    const t = await open(browser, { viewport: vp }), p = t.page, S = t.server, ids = S.ids, tag = vp.width + "px: ";
    const row = id => S.ss.getSheetByName("Suggestions").cells.find(r => r && r[0] === id);
    const openOf = async id => { await p.click('#ap-list .review-row[data-suggestion="' + id + '"]'); await p.waitForSelector("#ap-detail-title"); };
    const result = () => p.textContent("#ap-decision-result");
    await login(p); await p.waitForSelector("#ap-list .review-row");
    await openOf(ids.topic); await p.click("#ap-approve");
    assert.match(await p.textContent("#ap-detail"), /in one step.*stays pending/);
    await p.dblclick("#ap-confirm-yes"); await p.waitForSelector("#ap-decision-result");
    assert.strictEqual(act(t, "decide").length, 1); assert.strictEqual(act(t, "apply").length, 0);
    assert.match(await result(), /was approved and applied: the research topic of Group \d+ was updated\./); assert.strictEqual(row(ids.topic)[9], "APPROVED");
    ok(tag + "Approve sends exactly one request (even double-clicked) and reports the record updated");

    await p.click("#ap-back"); await listLoaded(p); await openOf(ids.comment);
    await p.click("#ap-approve"); await p.click("#ap-confirm-yes"); await p.waitForSelector("#ap-decision [role=alert]");
    const msg = await p.textContent("#ap-decision [role=alert]");
    assert.match(msg, /Group \d+ has changed.*still pending/); assert.ok(!/RG-\d/.test(msg));
    assert.strictEqual(row(ids.comment)[9], "PENDING"); assert.strictEqual(await p.locator("#ap-reject").count(), 1);
    assert.ok(!(await visible(p, "#ap-waiting")));
    ok(tag + "a stale approval is refused, stays PENDING, can be rejected, and no 'not yet applied' entry appears");

    await p.click("#ap-back"); await listLoaded(p); await openOf(ids.g2); t.state.dropReply = "decide";
    await p.click("#ap-approve"); await p.click("#ap-confirm-yes"); await p.waitForSelector("#ap-check-status"); t.state.dropReply = null;
    await p.click("#ap-check-status"); await p.waitForSelector("#ap-detail-title");
    assert.match(await p.textContent("#ap-detail-title"), /APPROVED/); assert.strictEqual(await p.locator("#ap-unapplied, #ap-approve").count(), 0);
    assert.strictEqual(act(t, "decide").filter(x => x.body.suggestionId === ids.g2).length, 1);
    ok(tag + "after a lost reply nothing is resent and the status check shows it fully applied");

    row(ids.sup)[9] = "APPROVED"; row(ids.sup)[8] = S.ss.getSheetByName("ResearchGroups").cells.find(r => r && r[0] === S.G.groupId)[14];
    await p.click("#ap-back"); await p.click("#ap-refresh"); await p.waitForSelector("#ap-waiting [data-apply]");
    assert.match(await p.textContent("#ap-waiting-note"), /earlier two-step process/);
    await p.click("#ap-waiting [data-apply]"); await p.waitForSelector("#ap-waiting", { state: "hidden" });
    assert.match(await p.textContent("#ap-apply-result"), /was applied/);
    ok(tag + "a leftover from the old process can be applied, after which the section disappears");
    assert.deepStrictEqual(t.errors, []); ok(tag + "no page errors");
    await t.context.close();
  }
  await browser.close();
  console.log("\n" + passed + " checks passed (imitation of Google)");
})().catch(e => { console.error(e); process.exit(1); });
