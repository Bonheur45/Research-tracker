# Handover — Step 7A complete (Approver Login), for Step 7B

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md`, `-03A`, `-03B`, `-03C`, `-04`, `-05`, `-06A`, `-06B`, `-06C`). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval, and **a suggestion never changes `ResearchGroups` or `Members`** (only an approver's approval will, and that action is not built yet).

## 1. Read this first: what is and is not done

- **Built (7A):** an **Approver Login** button on the dashboard (beside Track Suggestions) opens a password screen. The password is checked **only** by the Apps Script backend (`apps-script/Approver.gs`, `POST action "unlock"`).
  - Wrong password → "Incorrect password." and how many attempts are left.
  - 5 wrong passwords in a row → login is locked for 15 minutes ("Too many incorrect attempts. Login is locked. Try again in 15 minutes.", with a countdown). Each further lock-out doubles (15, 30, 60, 120, 240 minutes at most). While locked, even the right password is refused without being checked.
  - Right password → a random token (valid 30 minutes) and a plain "You are logged in as an approver" panel with **Log out** and **Close**. The dashboard button then reads "Approver (logged in)". The token is held in a JavaScript variable only, so a reload logs out.
- **The password is in no file.** It is set only as the private Script property `APPROVER_PASSWORD` (`docs/SETUP_AND_DEPLOYMENT.md`, section M). `Code.gs` no longer has any password line, not even the old placeholder. `tools/verify_step7a.py` searches every file (and the inside of the `.xlsx` files) for the password and fails if it is found. It is also not in any sheet, not in `Config`, not in the log and never in a reply.
- **Not built, on purpose (Step 7B and later):** the approval dashboard, the list of suggestions for approvers, approve / reject, anything that reads a suggestion's proposed text, any change to an official record. `approverList` and `decide` still answer `NOT_IMPLEMENTED`. The "logged in" panel says the approval dashboard comes next. I did not start Step 7B.
- **Not yet connected to your real Sheet / Google.** I cannot reach it. Everything was tested offline: the real `Approver.gs` against in-memory imitations of Google's Sheets, Script properties, Script cache and Script lock, and the real page in Chromium against a fake of the web-app URL whose login answers come from the real `Approver.gs`. Google's own behaviour (a real script property, cache expiry, the real lock, response time including the 1-second pause after a wrong password) and real phones are untested. **To go live:** follow section M (add `Approver.gs`, replace `Code.gs`, set the script property, **redeploy as a new version**, upload the website files, run the checks listed there).
- **Still held back (unchanged):** 23 groups / 89 members are not imported (12 groups / 48 members are live). Every real suggestion stays `PENDING`.

## 2. How it works

1. **Browser (`js/approver.js`):** the button is disabled while the page is not connected (`API_URL` empty). Submitting sends `Api.approverUnlock(password)`, a POST with `Content-Type: text/plain` and the password in the body only (never in a URL). The password is cleared from the field the moment it is sent, and wiped if the dialog is closed by any route (Escape, Cancel, a tap outside). An empty password is stopped in the browser ("Enter the password.") and is not sent. A login is **never retried automatically** (a repeat would count as a second wrong attempt); a network failure just shows "Could not reach the server" and the form stays usable. Server text is shown with `textContent` only. The lock countdown in the page mirrors the server's lock; the server enforces it (reloading the page does not unlock anything).
2. **Server (`Approver.gs`):**
   - Order inside the script lock: read counters → if locked, refuse (password not compared) → compare SHA-256 digests of given and stored password (no early exit) → on success reset counters and issue a token; on failure count, maybe lock, and answer after a 1-second pause (taken after the lock is released).
   - Replies: `{ok:true, token, expiresInSeconds:1800}`; errors `WRONG_PASSWORD` (`fields.attemptsLeft`), `LOCKED` (`fields.retryAfterSeconds`), `PASSWORD_REQUIRED` (not counted), `APPROVER_NOT_CONFIGURED`, `BUSY`.
   - Lock-out state: Script property `APPROVER_LOGIN_STATE` = `{fails, level, lockUntil, lastFailAt}` (numbers only). Wrong passwords more than 15 minutes apart do not add up; the doubling resets after 24 hours without a wrong password and after a correct login.
   - Token: 64 hex characters from two random UUIDs. Only its SHA-256 hash is stored, in the script cache under `AT_<hash>` for 1800 s (never a sheet). The cache may drop it earlier; that just means logging in again.
   - `approverLogout` (POST, `{token}`) removes the cache entry. Always answers ok.
   - Logging goes only to the Apps Script log, counts only, never a password.
3. **For Step 7B and later:** every approver-only server action must start with `approverRequireToken_(body.token)` (throws `UNAUTHORIZED`: "Your approver session has ended. Please log in again."). In the browser use `Approver.getToken()` (null unless logged in right now) and `Approver.isLoggedIn()`. If a call answers `UNAUTHORIZED`, return the person to the login screen.

## 3. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| **Password in a Script property**, not in `Code.gs`. | Keeps it out of every file you might share or commit, and out of the sheet. You can change it without redeploying. | Paste it into a constant in the private project (the old design); you lose the guarantee that no copy of `Code.gs` holds it. |
| **One shared counter for the whole tracker** (no accounts). | There is no user identity to count against. | Count per browser (weak: an attacker simply varies it). Not recommended. |
| **Lock-out:** 5 wrong in a row, 15 minutes, doubling to 4 hours. | Makes guessing impractical (about 5 tries per 15 minutes at the start, fewer later) while a mistyped password is forgiven. | Change the `APPROVER_*` constants at the top of `Approver.gs`. |
| **Trade-off: anyone can lock the real approver out** for the lock time by guessing. | Unavoidable without accounts. They still cannot get in. The owner can clear it with `approverClearLockout()` from the Apps Script editor. | Add an owner-only unlock or an email alert (later). |
| **A locked login refuses even the right password.** | A guesser must not learn whether a guess was right during a lock. | — |
| **Attempts left are shown** ("4 attempts left"). | Clear to the person; gives a guesser nothing they would not get anyway. | Show a generic message only. |
| **Token valid 30 minutes, fixed (not extended by activity), kept in memory.** | Short, simple, no browser storage. | Sliding expiry or a longer time: change `APPROVER_TOKEN_TTL_SECONDS` / add a refresh in 7B. |
| **Login writes nothing to any sheet** (no `ActivityLog` row). | Nothing to leak, no sheet to fill up under attack. | Log successful logins and lock-outs (not wrong attempts) to `ActivityLog` in 7B. |
| **Toolbar wraps** on mid-size screens (about 650–800 px) now that there are three buttons. | Otherwise the search box was squeezed. | — |
| **`Approver (logged in)`** replaces the button label while logged in. | Shows state at a glance. | — |

## 4. Files

| File | Change |
|---|---|
| `apps-script/Approver.gs` | **New.** Login, lock-out, tokens, `approverRequireToken_`, `approverClearLockout`. No sheet access at all. |
| `apps-script/Code.gs` | Four small edits: header lines, the password constant and its comment **removed**, `unlock` and `approverlogout` routed in `doPost`. `verify_step7a.py` proves that undoing them gives back the Step 6C file byte for byte. |
| `js/approver.js` | **Rewritten** (was a Step 1 shell): the dialog logic. Now loaded by `index.html`. |
| `js/api.js` | `Api.approverUnlock(password)`, `Api.approverLogout(token)`. Still `suggest` is the only write that retries. |
| `index.html`, `css/style.css` | The button, the dialog (login form and "logged in" panel), toolbar wrap, password field styles. Same tokens, no inline styles, Content Security Policy unchanged. |
| `tests/step7a-approver-simulation.js` | **New.** 24 checks on the real `Approver.gs` (test password only). |
| `tests/step7a-approver-check.js` | **New.** 51 Chromium checks (desktop, 700 px, 375 px phone). |
| `tests/lib/fake-sheets.js` | Adds imitations of Script properties, `Utilities.sleep` / `getUuid`, cache `remove`; loads `Approver.gs`. |
| `tests/step5-list-simulation.js` | One check changed: `unlock` is no longer `NOT_IMPLEMENTED` (it now answers `PASSWORD_REQUIRED` without a password). |
| `tools/verify_step7a.py`, `migration/frozen_step6c_sha256.json` | **New.** 34 checks. `migration/frozen_step7a_sha256.json` lists the 7A state of the files 7B is likely to touch, for a Step 7B verifier. |
| `README.md`, `docs/SETUP_AND_DEPLOYMENT.md` (section M), `docs/DATABASE_SCHEMA.md`, `docs/HANDOVER-Step-06C.md` (the previous handover) | Updated / added. |

**Older verifiers now fail on purpose.** Each guards an older state that Step 7A deliberately changed (`approver.js`, `Code.gs`, `api.js`, one older test): `verify_step4.py`, `verify_step5.py`, `verify_step6b.py` and `verify_step6c.py` report FAIL on those lines only (for example "no real password in the repository" now fails because the placeholder is gone, which is the point). `verify_step3a/3b/3c.py` still pass. `verify_step7a.py` is the one to run now, and a Step 7B verifier should freeze from `frozen_step7a_sha256.json`.

Checks run before delivery: `node tests/step2-database-simulation.js` (25), `step4-migration-simulation.js` (18), `step5-list-simulation.js` (19), `step6b-suggest-simulation.js` (62), `step6c-track-simulation.js` (18), `step7a-approver-simulation.js` (24); `NODE_PATH=$(npm root -g) node tests/browser-check.js` (32), `step6b-form-check.js` (52), `step6c-track-check.js` (40), `step7a-approver-check.js` (51); `python3 -I tools/verify_step7a.py` (34, all pass). Running the Step 4 and Step 5 simulations rewrites `migration/simulation_results.json` and `tests/fixtures/list_response.json` (timestamps); both were restored to the Step 6C versions, and the verifiers fail if they differ, so restore them from the zip after running those simulations.

## 5. What Step 7B could be (the owner must say)

Step 7A's brief ended at "login only", so 7B has no written brief yet. My suggestion, smallest safe step first:

1. **Go live and check first** (not code): section M on the real Sheet. Confirm a wrong password, the lock-out, a right password, and that `?action=unlock` in a browser answers `UNKNOWN_ACTION`.
2. **Approval dashboard, read only:** `POST action "approverList"` with `token` (call `approverRequireToken_` first), returning each suggestion with what approvers need and the public tracker deliberately hides: group, type, the **current** value (read from `ResearchGroups` / `Members`, not just the stored `Old Value`), the proposed change and the explanation, submission date, status and whether the group's `Version` still matches `Base Version` ("needs fresh review"). Frontend: a screen inside the logged-in panel (replace the placeholder text) using `Approver.getToken()`. Still no decision buttons. This is the first time suggestion text leaves the server, so only token holders may receive it, and a test must prove an invalid or expired token gets nothing.
3. **Approve / reject (the step after):** the only code allowed to change `ResearchGroups` / `Members`. It must re-check the token, re-check `Base Version`, take the script lock, bump the group's `Version`, set `Status`, `Decided At`, `Decision Note`, write `ActivityLog`, and refuse anything already decided.
4. **Small polish, only if asked:** log successful logins and lock-outs in `ActivityLog`; an owner alert on lock-out; a longer or sliding session.

**Parallel owner work (not a step):** the 23 held-back groups still need the owner's answers (`review/decisions_template.csv`, rows 13 and 18 first) and the row 4 parser fix (decision G6).

## 6. Not done

Real-Sheet deployment and check of login (script property, cache expiry, lock, timing), real phones and other browsers (Safari, Firefox), the approval dashboard, any approval or rejection, ActivityLog entries for logins, any approval of the 23 held-back groups. Step 7B was not started.
