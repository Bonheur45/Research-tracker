/**
 * Research Details Tracker — Step 7A: APPROVER LOGIN (POST action "unlock", POST action "approverLogout").
 * Add this file to the same Apps Script project as Code.gs, List.gs, Suggest.gs, Track.gs and Migration*.gs, replace Code.gs
 * with the Step 7A version, set the private password (see below), then redeploy (Deploy → Manage deployments → Edit → New version).
 *
 * WHERE THE PASSWORD LIVES
 *   Only in this Apps Script project's SCRIPT PROPERTIES (Project Settings → Script properties), under the name
 *   APPROVER_PASSWORD. Script properties are private to the people who can edit the script. The password is NOT in this file, in
 *   any other file of the repository, in the website, in a sheet (not even Config) or in the log. The web page never receives it.
 *
 *   POST {action:"unlock", password}
 *     → { ok:true, token, expiresInSeconds }                                   correct password
 *     → { ok:false, error:{ code:"WRONG_PASSWORD",  fields:{ attemptsLeft } } }  wrong password
 *     → { ok:false, error:{ code:"LOCKED",          fields:{ retryAfterSeconds } } }  too many wrong attempts (also while locked,
 *                                                                              even if the password is right)
 *     → { ok:false, error:{ code:"PASSWORD_REQUIRED" } }                       empty password (not counted as an attempt)
 *     → { ok:false, error:{ code:"APPROVER_NOT_CONFIGURED" } }                 the script property has not been set yet
 *   POST {action:"approverLogout", token}  → { ok:true }                        forgets the token at once
 *
 *   Login is POST only, so the password never appears in a URL, browser history or a request log.
 *
 * PROTECTION AGAINST REPEATED WRONG PASSWORDS (there are no user accounts, so the counter is for the whole tracker)
 *   - 5 wrong passwords in a row (counted within 15 minutes of each other) lock login for 15 minutes.
 *   - Each further lock-out doubles the time (15, 30, 60, 120, 240 minutes; 240 is the maximum). The doubling is forgotten after
 *     24 hours without a wrong password, and after a correct login.
 *   - While locked, every password is refused WITHOUT being checked, so a guesser cannot tell whether a guess was right.
 *   - Attempts are serialised with the script lock, so many guesses sent at the same moment cannot beat the limit.
 *   - Each wrong password also waits about one second before the reply.
 *   - The state is kept in Script properties (APPROVER_LOGIN_STATE: counts and times only), which survive restarts and cannot be
 *     read by the web.
 *   Trade-off, by design: because there is no account name, anyone who keeps guessing can keep the real approver locked out for
 *   the lock-out time. The Apps Script owner can clear it with approverClearLockout() (run it from the editor).
 *
 * TOKENS
 *   A correct password returns a random token valid for 30 minutes (TOKEN_TTL_SECONDS). The server keeps only a SHA-256 hash of it,
 *   in the script cache (never in a sheet); the cache may drop it earlier, which simply means signing in again. Step 7B/9 code must
 *   call approverRequireToken_(token) before doing anything for an approver. NOTHING in this file reads or changes the research data.
 */

const APPROVER_PASSWORD_PROPERTY = "APPROVER_PASSWORD";         // the NAME of the script property (not the password)
const APPROVER_STATE_PROPERTY = "APPROVER_LOGIN_STATE";

const APPROVER_MAX_FAILS = 5;                                    // wrong passwords in a row before a lock-out
const APPROVER_FAIL_WINDOW_MS = 15 * 60 * 1000;                  // a gap this long between wrong passwords starts the count again
const APPROVER_LOCK_BASE_MINUTES = 15;
const APPROVER_LOCK_MAX_MINUTES = 240;
const APPROVER_LEVEL_RESET_MS = 24 * 60 * 60 * 1000;             // no wrong password for this long: the doubling starts again
const APPROVER_WRONG_DELAY_MS = 1000;
const APPROVER_PASSWORD_MAX_CHARS = 200;
const APPROVER_TOKEN_TTL_SECONDS = 30 * 60;
const APPROVER_TOKEN_PATTERN = /^[0-9a-f]{64}$/;

function approverNow_() { return Date.now(); }

/* --------------------------------- login ---------------------------------- */

function approverUnlock_(body) {
  const given = body && body.password;
  if (typeof given !== "string" || given === "") {
    throw new ApiError("PASSWORD_REQUIRED", "Enter the approver password.");
  }
  const secret = PropertiesService.getScriptProperties().getProperty(APPROVER_PASSWORD_PROPERTY);
  if (typeof secret !== "string" || secret === "") {
    console.error("approver login: the script property " + APPROVER_PASSWORD_PROPERTY + " is not set.");
    throw new ApiError("APPROVER_NOT_CONFIGURED", "Approver login is not set up yet. Please tell the tracker owner.");
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(CONFIG.LOCK_WAIT_MS);
  } catch (err) {
    throw new ApiError("BUSY", "The tracker is busy. Please try again in a moment.");
  }

  let wrong = null;                                              // set to an ApiError for a wrong password; thrown after the lock is released
  let token = null;
  try {
    const props = PropertiesService.getScriptProperties();
    const now = approverNow_();
    const state = approverReadState_(props);

    if (state.lockUntil > now) {
      throw new ApiError("LOCKED", approverLockedMessage_(state.lockUntil - now), { retryAfterSeconds: Math.ceil((state.lockUntil - now) / 1000) });
    }
    if (state.lastFailAt && now - state.lastFailAt > APPROVER_FAIL_WINDOW_MS) state.fails = 0;
    if (state.lastFailAt && now - state.lastFailAt > APPROVER_LEVEL_RESET_MS) state.level = 0;

    if (given.length <= APPROVER_PASSWORD_MAX_CHARS && approverSamePassword_(given, secret)) {
      approverWriteState_(props, { fails: 0, level: 0, lockUntil: 0, lastFailAt: 0 });
      token = approverIssueToken_();
    } else {
      state.fails++;
      state.lastFailAt = now;
      if (state.fails >= APPROVER_MAX_FAILS) {
        state.level++;
        const minutes = Math.min(APPROVER_LOCK_BASE_MINUTES * Math.pow(2, state.level - 1), APPROVER_LOCK_MAX_MINUTES);
        state.lockUntil = now + minutes * 60 * 1000;
        state.fails = 0;
        console.error("approver login: locked for " + minutes + " minutes after " + APPROVER_MAX_FAILS + " wrong passwords.");
        wrong = new ApiError("LOCKED", approverLockedMessage_(minutes * 60 * 1000), { retryAfterSeconds: minutes * 60 });
      } else {
        console.error("approver login: wrong password (" + state.fails + " of " + APPROVER_MAX_FAILS + ").");
        wrong = new ApiError("WRONG_PASSWORD", "Incorrect password.", { attemptsLeft: APPROVER_MAX_FAILS - state.fails });
      }
      approverWriteState_(props, state);
    }
  } finally {
    lock.releaseLock();
  }

  if (wrong) {
    Utilities.sleep(APPROVER_WRONG_DELAY_MS);                    // after the lock is released: slows guessing without blocking the owner
    throw wrong;
  }
  return { ok: true, token: token, expiresInSeconds: APPROVER_TOKEN_TTL_SECONDS };
}

function approverLockedMessage_(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  return "Too many incorrect attempts. Login is locked. Try again in " + minutes + (minutes === 1 ? " minute." : " minutes.");
}

// Compares SHA-256 digests (equal length) and does not stop at the first difference.
function approverSamePassword_(given, secret) {
  const a = approverSha256Hex_(given), b = approverSha256Hex_(secret);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length && i < b.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function approverSha256Hex_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(function (b) { return ("0" + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join("");
}

/* ----------------------------- lock-out state ------------------------------ */

function approverReadState_(props) {
  let s = {};
  try { s = JSON.parse(props.getProperty(APPROVER_STATE_PROPERTY) || "{}") || {}; } catch (ignore) { s = {}; }
  const n = function (v) { return typeof v === "number" && isFinite(v) && v >= 0 ? v : 0; };
  return { fails: n(s.fails), level: n(s.level), lockUntil: n(s.lockUntil), lastFailAt: n(s.lastFailAt) };
}

function approverWriteState_(props, state) {
  props.setProperty(APPROVER_STATE_PROPERTY, JSON.stringify({ fails: state.fails, level: state.level, lockUntil: state.lockUntil, lastFailAt: state.lastFailAt }));
}

// For the owner, from the Apps Script editor: ends a lock-out and resets the count. Not reachable from the web.
function approverClearLockout() {
  PropertiesService.getScriptProperties().deleteProperty(APPROVER_STATE_PROPERTY);
  console.log("Approver login lock-out cleared.");
}

/* --------------------------------- tokens ---------------------------------- */

function approverIssueToken_() {
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");   // 64 hex characters from two random UUIDs
  CacheService.getScriptCache().put("AT_" + approverSha256Hex_(token), "1", APPROVER_TOKEN_TTL_SECONDS);
  return token;
}

// For Step 7B and later: call this first in every approver-only action. Throws UNAUTHORIZED; returns true otherwise.
function approverRequireToken_(token) {
  if (typeof token === "string" && APPROVER_TOKEN_PATTERN.test(token) &&
      CacheService.getScriptCache().get("AT_" + approverSha256Hex_(token)) !== null) return true;
  throw new ApiError("UNAUTHORIZED", "Your approver session has ended. Please log in again.");
}

function approverLogout_(body) {
  const token = body && body.token;
  if (typeof token === "string" && APPROVER_TOKEN_PATTERN.test(token)) CacheService.getScriptCache().remove("AT_" + approverSha256Hex_(token));
  return { ok: true };
}
