/*
 * Browser check of the rejection note (Step 8C): the optional note box in the Reject confirmation, what is sent, and what the page shows afterwards (Playwright + Chromium).
 * The backend is imitated by intercepting the web-app URL. Every approver answer (login, list, detail, logout) is REAL output of the real
 * Approver.gs, Review.gs and Decide.gs running in this process against in-memory imitations of Google's services (a test password, never the real one).
 *
 *   NODE_PATH=$(npm root -g) node tests/step8c-reject-check.js [screenshot-dir]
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
  const sug = t => t.server.ss.getSheetByName("Suggestions");
  const rowOf = (t, id) => sug(t).cells.findIndex(r => r && r[0] === id);
  const cellOf = (t, id, col) => sug(t).cells[rowOf(t, id)][["Suggestion ID","Request ID","Group ID","Type","Target Member ID","Field","Old Value","New Value","Base Version","Status","Submitted At","Decided At","Decision Note"].indexOf(col)];
  const OFFICIAL = t => ["ResearchGroups", "Members", "Config", "Form Responses 1"].map(n => t.server.ss.getSheetByName(n).snapshot()).join("|");
  const openDetailOf = async (p, id) => { await p.click('#ap-list .review-row[data-suggestion="' + id + '"]'); await p.waitForSelector("#ap-detail-title"); };

  for (const mode of [{ name: "desktop", vp: { width: 1280, height: 900 } }, { name: "phone", vp: { width: 375, height: 740 }, mobile: true }]) {
    const t = await open(browser, mode.mobile ? { viewport: mode.vp, isMobile: true, hasTouch: true } : { viewport: mode.vp }), p = t.page, ids = t.server.ids, tag = mode.name + ": ";
    const official0 = OFFICIAL(t);
    await login(p); await listLoaded(p);

    await openDetailOf(p, ids.topic);
    assert.strictEqual(await p.locator("#ap-reject-note").count(), 0); ok(tag + "no note box is shown until Reject is pressed");
    await p.click("#ap-approve");
    assert.strictEqual(await p.locator("#ap-reject-note").count(), 0); ok(tag + "the Approve confirmation has no note box");
    await p.click("#ap-confirm-no");

    await p.click("#ap-reject");
    assert.ok(await visible(p, "#ap-reject-note")); assert.match(await p.textContent(".reject-note-field label"), /Rejection note \(optional\)/);
    assert.strictEqual(await p.getAttribute("#ap-reject-note", "maxlength"), "300"); assert.strictEqual((await p.textContent("#ap-reject-note-count")).trim(), "0 / 300");
    assert.strictEqual(await p.getAttribute("#ap-reject-note", "aria-describedby"), "ap-reject-note-count"); assert.strictEqual(await p.evaluate(() => document.getElementById("ap-reject-note").labels.length), 1);
    ok(tag + "Reject shows a labelled optional note box (300 characters max, live counter)");
    await p.fill("#ap-reject-note", "Duplicate request");
    assert.strictEqual((await p.textContent("#ap-reject-note-count")).trim(), "17 / 300"); ok(tag + "the counter follows what is typed");
    const over = await p.evaluate(() => { const b = document.getElementById("ap-reject-note"); b.value = "x".repeat(400); return b.value.length; });
    assert.ok(over <= 400); ok(tag + "the box is limited by maxlength for typing");
    if (mode.mobile) {
      const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: document.getElementById("ap-confirm-yes").getBoundingClientRect().height, bw: document.getElementById("ap-reject-note").getBoundingClientRect().width, cw2: document.querySelector(".confirm").getBoundingClientRect().width }));
      assert.ok(m.sw <= m.cw + 1 && m.h >= 44 && m.bw <= m.cw2); ok(tag + "the note box fits the phone screen, nothing scrolls sideways, buttons stay 44 px tall");
    }
    await p.fill("#ap-reject-note", "  Duplicate of an earlier request.  ");
    if (process.argv[2]) await p.screenshot({ path: path.join(process.argv[2], "reject-note-" + mode.name + ".png") });
    await p.click("#ap-confirm-yes");
    await p.waitForSelector("#ap-decision-result");
    const posted = act(t, "decide"); assert.strictEqual(posted.length, 1);
    assert.deepStrictEqual(Object.keys(posted[0].body).sort(), ["action", "decision", "note", "requestId", "suggestionId", "token"].filter(k => k in posted[0].body).sort());
    assert.strictEqual(posted[0].body.decision, "REJECT"); assert.strictEqual(posted[0].body.note, "Duplicate of an earlier request."); ok(tag + "exactly one request is sent: REJECT with the trimmed note (and no status, date or group)");
    assert.ok(!("status" in posted[0].body) && !("decidedAt" in posted[0].body) && !("groupId" in posted[0].body));
    assert.strictEqual(cellOf(t, ids.topic, "Status"), "REJECTED"); assert.strictEqual(cellOf(t, ids.topic, "Decision Note"), "Duplicate of an earlier request."); assert.ok(cellOf(t, ids.topic, "Decided At")); ok(tag + "the server recorded REJECTED, the date and the note");
    assert.match(await p.textContent("#ap-decision-result"), new RegExp("Suggestion " + ids.topic + " was rejected with your note")); assert.match(await p.textContent("#ap-detail-title"), /REJECTED/);
    assert.strictEqual(await p.locator("#ap-reject, #ap-approve, #ap-reject-note, #ap-confirm-yes").count(), 0); ok(tag + "the page shows the result, the status tag turns REJECTED, and no buttons or note box remain (cannot be rejected twice)");
    assert.strictEqual(OFFICIAL(t), official0); ok(tag + "official group and member records are unchanged");

    // a rejection without a note
    await p.click("#ap-back"); await listLoaded(p);
    assert.strictEqual(await p.locator('#ap-list .review-row[data-suggestion="' + ids.topic + '"]').count(), 0); ok(tag + "the rejected suggestion left the pending list");
    await openDetailOf(p, ids.comment); await p.click("#ap-reject"); await p.click("#ap-confirm-yes"); await p.waitForSelector("#ap-decision-result");
    assert.ok(!("note" in act(t, "decide")[1].body)); assert.strictEqual(cellOf(t, ids.comment, "Decision Note"), ""); assert.strictEqual(cellOf(t, ids.comment, "Status"), "REJECTED");
    assert.match(await p.textContent("#ap-decision-result"), /was rejected\. The group's record was not changed\./); ok(tag + "rejecting without a note works and sends no note");

    // a note typed then Go back is not sent
    await p.click("#ap-back"); await listLoaded(p); await openDetailOf(p, ids.sup); await p.click("#ap-reject"); await p.fill("#ap-reject-note", "typed but cancelled"); await p.click("#ap-confirm-no");
    assert.strictEqual(act(t, "decide").length, 2); assert.strictEqual(cellOf(t, ids.sup, "Status"), "PENDING"); ok(tag + "typing a note and pressing Go back sends nothing");

    // already rejected elsewhere: the server refuses, the page shows it, no second rejection
    t.server.post({ action: "decide", requestId: "req-777777-abcdef", token: t.server.post({ action: "unlock", requestId: "req-888888-abcdef", password: TEST_PASSWORD }).token, suggestionId: ids.sup, decision: "REJECT", note: "first, from another device" });
    await p.click("#ap-reject"); await p.fill("#ap-reject-note", "second try"); await p.click("#ap-confirm-yes"); await p.waitForSelector("#ap-decision-result");
    assert.match(await p.textContent("#ap-decision-result"), /has already been rejected\. Nothing was changed\./); assert.strictEqual(cellOf(t, ids.sup, "Decision Note"), "first, from another device");
    assert.strictEqual(await p.locator("#ap-reject, #ap-confirm-yes, #ap-reject-note").count(), 0); ok(tag + "a suggestion already rejected elsewhere is refused by the server; the first note is kept and no buttons are offered");

    // note text is shown as text, never as HTML
    await p.click("#ap-back"); await listLoaded(p); await openDetailOf(p, ids.correct); await p.click("#ap-reject"); await p.fill("#ap-reject-note", "<img src=x onerror=window.__x=1> <b>bold</b>"); await p.click("#ap-confirm-yes"); await p.waitForSelector("#ap-decision-result");
    assert.strictEqual(await p.evaluate(() => window.__x), undefined); assert.strictEqual(cellOf(t, ids.correct, "Decision Note"), "<img src=x onerror=window.__x=1> <b>bold</b>"); ok(tag + "a note with HTML in it is stored as plain text and runs nothing");

    // server refuses a bad note: the buttons stay so the person can fix it
    t.state.override.decide = { ok: false, error: { code: "BAD_REQUEST", message: "The rejection note must be at most 300 characters (it is 301)." } };
    await p.click("#ap-back"); await listLoaded(p); await openDetailOf(p, ids.remove); await p.click("#ap-reject"); await p.fill("#ap-reject-note", "ok"); await p.click("#ap-confirm-yes");
    await p.waitForSelector("#ap-decision .notice[role=alert]"); assert.match(await p.textContent("#ap-decision"), /at most 300 characters/); assert.ok(await visible(p, "#ap-reject")); assert.strictEqual(cellOf(t, ids.remove, "Status"), "PENDING"); ok(tag + "a refused note shows the server's message and keeps the buttons");
    t.state.override.decide = null;

    // session ended: back to login, nothing left on the page
    await p.click("#ap-reject"); await p.fill("#ap-reject-note", "secret note text"); Object.keys(t.server.opts.cache.store).filter(k => k.indexOf("AT_") === 0).forEach(k => delete t.server.opts.cache.store[k]);
    await p.click("#ap-confirm-yes"); await p.waitForSelector("#ap-alert"); assert.match(await p.textContent("#ap-alert"), /session has ended/);
    assert.ok(!(await pageHas(p, "secret note text"))); assert.strictEqual(cellOf(t, ids.remove, "Status"), "PENDING"); ok(tag + "an expired session returns to the login: the note is not saved and nothing stays on the page");
    assert.deepStrictEqual(t.errors, []); ok(tag + "no console errors");
    await t.context.close();
  }
  await browser.close();
  console.log("\n" + passed + " checks passed");
})().catch(e => { console.error(e); process.exit(1); });
