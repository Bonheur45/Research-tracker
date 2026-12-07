/*
 * Step 7A simulation: approver login (apps-script/Approver.gs) against IN-MEMORY imitations of Google's Sheets, Script properties
 * and Script cache. Proves the LOGIC: the password is checked only on the server, wrong passwords are counted, repeated wrong
 * passwords lock login (and a locked login refuses even the right password), the password never reaches a sheet, a reply or the log.
 * Not a test against the real web app.
 *
 * The password used here is a TEST value. The real approver password is never written in this repository.
 *
 *   node tests/step7a-approver-simulation.js
 */
"use strict";
const assert = require("assert");
const { freshDatabase, FakeCache, FakeProperties } = require("./lib/fake-sheets");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("PASS  " + name); }

const TEST_PASSWORD = "Test-Only-Passphrase-4821";
const MIN = 60 * 1000, HOUR = 60 * MIN;

function setup(withPassword) {
  const cache = new FakeCache();
  const props = new FakeProperties(withPassword === false ? {} : { APPROVER_PASSWORD: TEST_PASSWORD });
  const opts = { cache, props };
  const { ss, ctx } = freshDatabase(opts);
  const clock = { now: Date.UTC(2026, 11, 6, 12, 0, 0) };
  ctx.approverNow_ = () => clock.now;
  const logs = [];
  ctx.console = { log: m => logs.push(String(m)), error: m => logs.push(String(m)) };
  const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
  const login = pw => post({ action: "unlock", requestId: "req-000001-abcdef", password: pw });
  return { ss, ctx, cache, props, opts, clock, logs, post, login };
}
const wait = (t, ms) => { t.clock.now += ms; };
const state = t => JSON.parse(t.props.getProperty("APPROVER_LOGIN_STATE") || "{}");

check("password not set yet: a clear 'not set up' error, nothing counted", () => {
  const t = setup(false);
  const r = t.login("anything");
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "APPROVER_NOT_CONFIGURED");
  assert.strictEqual(t.props.getProperty("APPROVER_LOGIN_STATE"), null);
  assert.strictEqual(t.cache.puts.length, 0);
});

check("correct password: ok, 64-hex token, 30-minute lifetime, no password in the reply", () => {
  const t = setup();
  const raw = t.ctx.doPost({ postData: { contents: JSON.stringify({ action: "unlock", requestId: "req-000001-abcdef", password: TEST_PASSWORD }) } }).getContent();
  const r = JSON.parse(raw);
  assert.strictEqual(r.ok, true); assert.match(r.token, /^[0-9a-f]{64}$/); assert.strictEqual(r.expiresInSeconds, 1800);
  assert.deepStrictEqual(Object.keys(r).sort(), ["expiresInSeconds", "ok", "token"]);
  assert(!raw.includes(TEST_PASSWORD));
});

check("the server keeps only a hash of the token (cache, 1800 s); the token itself is not stored anywhere", () => {
  const t = setup();
  const r = t.login(TEST_PASSWORD);
  assert.strictEqual(t.cache.puts.length, 1); assert.strictEqual(t.cache.puts[0].ttl, 1800);
  assert(t.cache.puts[0].k.startsWith("AT_") && !t.cache.puts[0].k.includes(r.token));
  assert(!JSON.stringify(t.cache.store).includes(r.token));
  assert(!JSON.stringify(t.props.store).includes(r.token));
});

check("two logins give two different tokens", () => {
  const t = setup();
  assert.notStrictEqual(t.login(TEST_PASSWORD).token, t.login(TEST_PASSWORD).token);
});

check("wrong password: WRONG_PASSWORD with attempts left 4, 3, 2, 1; each waits ~1 s; no token", () => {
  const t = setup();
  [4, 3, 2, 1].forEach(left => {
    const r = t.login("wrong-" + left);
    assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "WRONG_PASSWORD"); assert.strictEqual(r.error.fields.attemptsLeft, left);
    assert.strictEqual(r.error.message, "Incorrect password."); assert(!("token" in r));
  });
  assert.deepStrictEqual(t.opts.sleeps, [1000, 1000, 1000, 1000]);
  assert.strictEqual(t.cache.puts.length, 0);
});

check("password match is exact: other case, extra space, prefix, longer, empty-ish all fail", () => {
  const t = setup();
  [TEST_PASSWORD.toLowerCase(), TEST_PASSWORD + " ", " " + TEST_PASSWORD, TEST_PASSWORD.slice(0, -1)].forEach(pw => {
    assert.strictEqual(t.login(pw).error.code, "WRONG_PASSWORD"); t.props.setProperty("APPROVER_LOGIN_STATE", "{}");
  });
  assert.strictEqual(t.login("x".repeat(5000)).error.code, "WRONG_PASSWORD");   // over the length limit: refused, counted, never compared
  assert.strictEqual(state(t).fails, 1);
  assert.strictEqual(t.login(TEST_PASSWORD).ok, true);
});

check("5th wrong password in a row locks login for 15 minutes", () => {
  const t = setup();
  for (let i = 0; i < 4; i++) t.login("nope");
  const r = t.login("nope");
  assert.strictEqual(r.error.code, "LOCKED"); assert.strictEqual(r.error.fields.retryAfterSeconds, 900);
  assert.match(r.error.message, /Too many incorrect attempts.*15 minutes/);
});

check("while locked even the CORRECT password is refused, unchecked, with no token and no change to the lock", () => {
  const t = setup();
  for (let i = 0; i < 5; i++) t.login("nope");
  const before = t.props.getProperty("APPROVER_LOGIN_STATE");
  wait(t, 5 * MIN);
  const r = t.login(TEST_PASSWORD);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "LOCKED");
  assert.strictEqual(r.error.fields.retryAfterSeconds, 600);          // 10 minutes left
  assert.strictEqual(t.cache.puts.length, 0);
  assert.strictEqual(t.props.getProperty("APPROVER_LOGIN_STATE"), before);   // asking again does not extend the lock
  assert.strictEqual(t.login("nope").error.code, "LOCKED");
});

check("after the lock ends the right password works and the count is reset", () => {
  const t = setup();
  for (let i = 0; i < 5; i++) t.login("nope");
  wait(t, 15 * MIN + 1000);
  assert.strictEqual(t.login(TEST_PASSWORD).ok, true);
  assert.deepStrictEqual(state(t), { fails: 0, level: 0, lockUntil: 0, lastFailAt: 0 });
});

check("a correct login in the middle resets the wrong-password count", () => {
  const t = setup();
  for (let i = 0; i < 4; i++) t.login("nope");
  assert.strictEqual(t.login(TEST_PASSWORD).ok, true);
  assert.strictEqual(t.login("nope").error.fields.attemptsLeft, 4);
});

check("wrong passwords more than 15 minutes apart do not add up", () => {
  const t = setup();
  for (let i = 0; i < 4; i++) t.login("nope");
  wait(t, 16 * MIN);
  assert.strictEqual(t.login("nope").error.fields.attemptsLeft, 4);
});

check("each further lock-out doubles: 15, 30, 60, 120, 240 minutes, then stays at 240", () => {
  const t = setup();
  const seen = [];
  for (let round = 0; round < 7; round++) {
    let r;
    for (let i = 0; i < 5; i++) r = t.login("nope");
    assert.strictEqual(r.error.code, "LOCKED");
    seen.push(r.error.fields.retryAfterSeconds / 60);
    wait(t, r.error.fields.retryAfterSeconds * 1000 + 1000);
  }
  assert.deepStrictEqual(seen, [15, 30, 60, 120, 240, 240, 240]);
});

check("the doubling is forgotten after 24 hours without a wrong password", () => {
  const t = setup();
  for (let i = 0; i < 5; i++) t.login("nope");
  wait(t, 16 * MIN);
  for (let i = 0; i < 5; i++) t.login("nope");          // second lock-out: 30 minutes
  assert.strictEqual(state(t).level, 2);
  wait(t, 25 * HOUR);
  let r; for (let i = 0; i < 5; i++) r = t.login("nope");
  assert.strictEqual(r.error.fields.retryAfterSeconds, 900);
});

check("empty or missing password: PASSWORD_REQUIRED and NOT counted as an attempt", () => {
  const t = setup();
  [undefined, null, "", 12345, { a: 1 }, ["x"]].forEach(pw => {
    const r = t.post({ action: "unlock", requestId: "req-000001-abcdef", password: pw });
    assert.strictEqual(r.error.code, "PASSWORD_REQUIRED");
  });
  assert.strictEqual(t.post({ action: "unlock", requestId: "req-000001-abcdef" }).error.code, "PASSWORD_REQUIRED");
  assert.strictEqual(t.props.getProperty("APPROVER_LOGIN_STATE"), null);
});

check("login is POST only: GET unlock does nothing, and a password in a URL is ignored and not counted", () => {
  const t = setup();
  const g = JSON.parse(t.ctx.doGet({ parameter: { action: "unlock", password: TEST_PASSWORD } }).getContent());
  assert.strictEqual(g.ok, false); assert.strictEqual(g.error.code, "UNKNOWN_ACTION");
  assert.strictEqual(t.cache.puts.length, 0); assert.strictEqual(t.props.getProperty("APPROVER_LOGIN_STATE"), null);
});

check("the password is never in a sheet, the lock-out state, the log, or any reply (right, wrong or locked)", () => {
  const t = setup();
  const replies = [t.ctx.doPost({ postData: { contents: JSON.stringify({ action: "unlock", password: "guess-ONE-9911" }) } }).getContent()];
  for (let i = 0; i < 5; i++) replies.push(t.ctx.doPost({ postData: { contents: JSON.stringify({ action: "unlock", password: "guess-TWO-7733" }) } }).getContent());
  wait(t, 20 * MIN);
  replies.push(t.ctx.doPost({ postData: { contents: JSON.stringify({ action: "unlock", password: TEST_PASSWORD }) } }).getContent());
  const everything = replies.join("|") + t.logs.join("|") + t.props.getProperty("APPROVER_LOGIN_STATE") + JSON.stringify(t.cache.store) + t.ss.snapshot();
  [TEST_PASSWORD, "guess-ONE-9911", "guess-TWO-7733"].forEach(pw => assert(!everything.includes(pw), "leaked " + pw));
  assert(t.logs.length > 0);                                       // it does log (counts only)
  assert.strictEqual(t.ss.allWrites(), 0);                         // a login writes nothing to any sheet
});

check("the lock-out state holds only counts and times", () => {
  const t = setup();
  for (let i = 0; i < 3; i++) t.login("nope");
  assert.deepStrictEqual(Object.keys(state(t)).sort(), ["fails", "lastFailAt", "level", "lockUntil"]);
  Object.values(state(t)).forEach(v => assert.strictEqual(typeof v, "number"));
});

check("a damaged lock-out property is treated as a clean start (no crash, no lock)", () => {
  const t = setup();
  ["{not json", "null", "[]", '{"fails":"lots","lockUntil":-5}'].forEach(bad => {
    t.props.setProperty("APPROVER_LOGIN_STATE", bad);
    assert.strictEqual(t.login(TEST_PASSWORD).ok, true);
  });
});

check("the script lock is taken for every counted attempt and always released, even on an error; a busy lock gives BUSY", () => {
  const t = setup();
  let waits = 0, releases = 0, fail = false;
  t.ctx.LockService = { getScriptLock: () => ({ waitLock() { waits++; if (fail) throw new Error("busy"); }, releaseLock() { releases++; } }) };
  t.login("nope"); t.login(TEST_PASSWORD); for (let i = 0; i < 4; i++) t.login("nope"); t.login("nope");
  assert.strictEqual(waits, releases); assert(waits >= 7);
  fail = true;
  const r = t.login(TEST_PASSWORD);
  assert.strictEqual(r.error.code, "BUSY"); assert(!("token" in r));
  assert.strictEqual(waits - 1, releases);                          // the failed wait took no lock, so none is released
});

check("approverRequireToken_: accepts a fresh token; refuses missing, malformed, forged, expired and logged-out tokens", () => {
  const t = setup();
  const { token } = t.login(TEST_PASSWORD);
  assert.strictEqual(t.ctx.approverRequireToken_(token), true);
  [undefined, null, "", "abc", 123, "0".repeat(64), token.toUpperCase(), token + "0", { x: 1 }].forEach(bad => {
    assert.throws(() => t.ctx.approverRequireToken_(bad), e => e.code === "UNAUTHORIZED");
  });
  t.cache.store = {};                                               // the cache dropped it (expiry)
  assert.throws(() => t.ctx.approverRequireToken_(token), e => e.code === "UNAUTHORIZED");
});

check("approverLogout forgets the token at once; a bad token is harmless", () => {
  const t = setup();
  const { token } = t.login(TEST_PASSWORD);
  assert.deepStrictEqual(t.post({ action: "approverLogout", token: token }), { ok: true });
  assert.throws(() => t.ctx.approverRequireToken_(token), e => e.code === "UNAUTHORIZED");
  assert.deepStrictEqual(t.post({ action: "approverLogout", token: "junk" }), { ok: true });
  assert.deepStrictEqual(t.post({ action: "approverLogout" }), { ok: true });
});

check("the owner's approverClearLockout() ends a lock-out", () => {
  const t = setup();
  for (let i = 0; i < 5; i++) t.login("nope");
  assert.strictEqual(t.login(TEST_PASSWORD).error.code, "LOCKED");
  t.ctx.approverClearLockout();
  assert.strictEqual(t.login(TEST_PASSWORD).ok, true);
});

check("decide (Step 8B) refuses a request that is not a valid decision, even with a valid token, and writes nothing (full tests: step8b-decide-simulation.js)", () => {
  const t = setup();
  const { token } = t.login(TEST_PASSWORD);
  ["decide"].forEach(a => {
    const r = t.post({ action: a, token: token, id: "S-00001", decision: "APPROVED", requestId: "req-000002-abcdef" });
    assert.strictEqual(r.ok, false); assert.strictEqual(r.error.code, "BAD_REQUEST");
  });
  assert.strictEqual(t.ss.allWrites(), 0);
});

check("public actions are unchanged: ping, list, suggestions still work without any login", () => {
  const t = setup();
  t.ctx.runMigration();
  assert.strictEqual(JSON.parse(t.ctx.doGet({ parameter: { action: "ping" } }).getContent()).ok, true);
  assert.strictEqual(JSON.parse(t.ctx.doGet({ parameter: { action: "list" } }).getContent()).ok, true);
  assert.strictEqual(JSON.parse(t.ctx.doGet({ parameter: { action: "suggestions" } }).getContent()).ok, true);
});

console.log("\n" + passed + " checks passed (simulation only; not real Google Apps Script).");
