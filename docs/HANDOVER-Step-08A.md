# Handover — Step 8A complete (Approval buttons), for Step 8B

Earlier handovers are in `docs/` (`HANDOVER-Step-02.md` … `-07A`, and `-07B`, the previous one). Their rules still apply: never write to `Form Responses 1`, no secrets in the repository, do not touch the Presentation Tracker, nothing is migrated without approval, and **a suggestion never changes `ResearchGroups` or `Members`** until Step 8B builds the approver-only action.

## 1. What is and is not done

- **Built (8A), front end only.** In the Approver Dashboard, the details of a suggestion whose status is `PENDING` now end with a **Decision** section:
  1. **Approve** (green) and **Reject** (red outline) buttons, plus the line "This suggestion stays PENDING until a decision is submitted."
  2. Pressing either replaces the buttons with a **confirmation**: "Approve suggestion S-00001?" / "You are about to approve this suggestion for group RG-0001. Please confirm.", then **Yes, approve** (or **Yes, reject**) and **Go back**. Focus starts on Go back. If the group's record changed since the suggestion, the confirmation repeats that warning.
  3. **Yes** calls `submitDecision()`, which currently sends nothing. The page then says "Nothing was submitted. This suggestion is still PENDING, and no record was changed…" and the two buttons come back.
  4. A suggestion that is not `PENDING` (only reachable through the detail call) shows "This suggestion has already been approved/rejected" and no buttons.
  5. The old line "Approving and rejecting suggestions is not available yet" is removed.
- **Unchanged and still true:** the status stays `PENDING` everywhere (list, tag, count) because nothing is sent; no `decide` request exists; `decide` on the server still answers `NOT_IMPLEMENTED`; `api.js` has no decide wrapper; no Apps Script file, `index.html`, `api.js` or `approver.js` was touched (all byte-identical to 7B, checked by the verifier). Official group and member records are not touched by anything in this step.
- **Not yet connected to your real Sheet / Google.** Everything was tested offline (same method as 7B: the real `.gs` files against in-memory imitations of Google's services, the real page in Chromium). This step needs **no redeploy**: upload `css/style.css` and `js/review.js` (see `docs/SETUP_AND_DEPLOYMENT.md`, section O).
- **Still held back (unchanged):** 23 groups / 89 members are not imported (12 groups / 48 members are live). Every real suggestion stays `PENDING`.

## 2. Where Step 8B plugs in

All the decision screens are in `js/review.js`, in the block "the decision (Step 8A)":

| Function | Role |
|---|---|
| `decisionSection(s)` | Builds the Decision section; buttons only when `s.status === "PENDING"`. |
| `showChoice(box, s, message)` | The two buttons (and an optional result message above them). |
| `showConfirm(box, s, decision)` | The confirmation. `decision` is `"APPROVE"` or `"REJECT"`. Disables both buttons on **Yes**, calls `submitDecision`, ignores the reply if the session changed or the screen was cleared meanwhile, and sends `UNAUTHORIZED` through `sessionEnded()` like the rest of the dashboard. |
| **`submitDecision(decision, s)`** | **The one stub.** Today: checks the token is still held (`Approver.getToken()`, else `Approver.expire()`), returns `Promise.resolve({ submitted: false })`. |

To finish: add `Api.approverDecide(token, suggestionId, decision[, note])` to `js/api.js` (POST `decide`, a fresh `requestId`, never auto-retried; `api.js` has only a comment about it today), call it from `submitDecision`, and change the `.then` in `showConfirm` so it shows the real outcome (approved / rejected / "already decided" / "record has changed, review again") and reloads the list (`loadList()`), then goes back to it. The success path must stop offering the buttons for that suggestion. The "Nothing was submitted" message and the confirmation line "Deciding is not switched on yet, so confirming will not change anything." must be removed or replaced. Because `review.js` is now allowed to call a third `Api` function, update the verifier's `Api.\w+` count check.

Server side, from the 7B handover (unchanged advice): POST `decide` `{token, suggestionId, decision, note}` must call `approverRequireToken_(body.token)` as its first statement; take the script lock; re-read the suggestion and **refuse anything not `PENDING`**; re-check `Base Version` against the group's current `Version` and refuse a stale **approval** with a clear message (a rejection may still be allowed); on approve apply exactly one change by type, bump `Version` and `Updated At`; set `Status`, `Decided At`, `Decision Note`; write `ActivityLog` (Before / After); invalidate the public list cache (`LIST_CACHE_KEY`, `list_v1`); use the request-ID replay pattern of `Suggest.gs`. `Code.gs` comments call this "Step 9"; that is the same work.

## 3. Decisions made (please review)

| Decision | Why | If you disagree |
|---|---|---|
| **Buttons only in the details screen**, not on each list row. | The approver sees the proposed change, the reason and any stale warning before deciding; the list carries no suggestion text by design (7B). | Add buttons to rows (the stale warning would then be missing). |
| **Confirmation is inline** (replaces the buttons), not a second pop-up. | One dialog, simpler on a phone, nothing to trap focus in, closes with the dashboard. | A separate confirm dialog. |
| **Confirming sends nothing, not even a request that fails.** | Brief: no backend approval or rejection logic yet. A real call to the `NOT_IMPLEMENTED` stub would only test an error. | Call `decide` now and show its error (one line in `submitDecision`). |
| **After "Yes", the page says nothing was submitted and re-offers the buttons.** | So the screen cannot be mistaken for having decided. | Hide the buttons after the first confirm. |
| **No note / reason field yet.** | Brief: keep the interface simple. | Add an optional note box in 8B (the server field `Decision Note` exists). |
| **Buttons show on a suggestion even when its group record has changed.** The warning above and in the confirmation remains. | An approver may still reject, or approve after checking the current record. Step 8B's server decides what is refused. | Hide Approve when `needsFreshReview`. |
| **Focus starts on "Go back"** in the confirmation. | The safe choice is the default for keyboard users. | — |
| **Reject is a red outline, Approve the normal green button.** | Distinguishable without relying on colour alone (the words differ), existing colour tokens only. | — |

## 4. Files

| File | Change |
|---|---|
| `js/review.js` | Decision section, buttons, confirmation, `submitDecision()` stub; the "not available yet" line removed; header comments. |
| `css/style.css` | New block "APPROVAL BUTTONS (Step 8A)" (existing colour tokens, no gradients); the unused `.review-note` rule removed. |
| `tests/step8a-approval-buttons-check.js` | **New.** 28 Chromium checks (desktop and 375 px phone). Compares the whole fake Sheet before and after confirming, and checks that no `decide` request is sent. |
| `tests/step7b-review-check.js` | Two assertions changed on purpose (list has no buttons; details now have them). |
| `tools/verify_step8a.py`, `migration/frozen_step8a_sha256.json` | **New.** The verifier, and the 8A state of the files Step 8B will touch (use as the baseline for a Step 8B verifier). |
| `README.md`, `docs/SETUP_AND_DEPLOYMENT.md` (section O), `docs/HANDOVER-Step-07B.md` (the previous handover) | Updated / added. |

**Older verifiers.** `verify_step7b.py` now reports **one** FAIL, on purpose: "review.js takes the token from `Approver.getToken()` … exactly twice" (the stub is a third caller). The failures listed in the 7B handover for `verify_step4/5/6b/6c/7a` are unchanged. **`verify_step8a.py` is the one to run now.**

Checks run before delivery: all seven Node simulations pass with the same counts as in 7B (25, 18, 19, 62, 18, 24, 37); all six browser checks pass (32, 52, 40, 51, 56, and 28 new); `python3 -I tools/verify_step8a.py`. Running the Step 4 and Step 5 simulations rewrites `migration/simulation_results.json` and `tests/fixtures/list_response.json`; both were restored to the delivered versions.

## 5. Open questions for the owner (needed before or during 8B)

1. Must a **rejection** carry a note? Should an approval?
2. What does a **member-add** suggestion's free text become (name + registration number parsing)? Who corrects it when it cannot be parsed?
3. After one approval, the other pending suggestions for that group become "needs fresh review" automatically (the group's `Version` moves). Is that enough, or should they be flagged in the list?
4. The 30-minute fixed session (7A): long review batches may need a longer or sliding session before decisions go live.

## 6. Not done

The decision itself (server and client), the note field, `ActivityLog` entries, real-Sheet deployment and check of any dashboard step, real phones and other browsers (Safari, Firefox), approval of the 23 held-back groups. Step 8B was not started.
