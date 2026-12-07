/**
 * Research Details Tracker — Step 8B: RECORD A DECISION (POST action "decide"). Step 8C adds the optional rejection note (see below). Step 8D: approval verified and tested as its own step; this file's behaviour is unchanged.
 * Add this file to the same Apps Script project as Code.gs, Approver.gs, Review.gs, List.gs, Suggest.gs, Track.gs and Migration*.gs,
 * replace Code.gs with the Step 8B version, then redeploy the web app (Deploy → Manage deployments → Edit → New version).
 *
 *   POST { action:"decide", token, suggestionId, decision:"APPROVE" | "REJECT", note?: string }
 *   → { ok:true, suggestionId, groupId, decision, status:"APPROVED"|"REJECTED", decidedAt, note, recordsChanged, message }
 *   STEP 8C: "note" is an optional short rejection note (max DECIDE_NOTE_MAX characters after cleaning). It is allowed ONLY with REJECT
 *   (an APPROVE that carries a note is refused, BAD_REQUEST, nothing written) and is stored in "Decision Note". Too long or not text → BAD_REQUEST.
 *   A note is stored as plain text (the column is formatted as text), never trimmed to fit, and never returned by any read action.
 *   → { ok:false, error:{ code, message, fields? } }
 *       UNAUTHORIZED      missing, malformed, expired or logged-out approver token (nothing is read or written)
 *       BAD_REQUEST       the suggestion ID or the decision is not valid
 *       NOT_FOUND         no such suggestion
 *       ALREADY_DECIDED   the suggestion is not PENDING (fields.status says APPROVED or REJECTED); nothing is written
 *       BUSY              could not get the script lock in time; nothing was written, safe to try again
 *       DATABASE_UNAVAILABLE / SERVER_ERROR
 *
 * STAGE 5C:
 *   APPROVE  approves AND applies in this one locked request (applyWrite_ in Apply.gs). The reply has recordsChanged:true plus type,
 *            appliedAt, previousVersion, version and changed. It writes the official record, the suggestion's "Decided At" and "Status",
 *            and two ActivityLog rows (SUGGESTION_APPROVED, SUGGESTION_APPLIED). If it cannot be applied (STALE_VERSION, STALE_MEMBER,
 *            MEMBER_NOT_FOUND, GROUP_NOT_FOUND, BAD_DATA, DUPLICATE_REG_NO, LEADER_REMOVAL, ALREADY_REMOVED, ALREADY_APPLIED,
 *            UNSUPPORTED_TYPE) or any write fails, nothing is kept and the suggestion stays PENDING.
 *   REJECT   unchanged: only the one Suggestions row and one SUGGESTION_REJECTED log row.
 *   Neither ever writes Config (so never marks a group Ready) or Form Responses 1.
 *
 * SECURITY AND SAFETY RULES (do not weaken)
 *   1. approverRequireToken_(body.token) is the FIRST statement, before any sheet is opened. It is checked again once the script lock
 *      is held (the wait for the lock can be long), so a session that ended in the meantime cannot decide.
 *   2. POST only. "decide" does not exist in doGet.
 *   3. The script lock is held from the re-read of the row until the write is done. The suggestion is re-read INSIDE the lock and only
 *      a row whose Status is PENDING is accepted. Two decisions made at the same moment: the second one finds the row already decided
 *      and is refused (ALREADY_DECIDED). A decision can never be changed or repeated through this action.
 *   4. The suggestion ID and the decision are taken exactly as sent (no trimming, no case change: "S-00001 " and "approve" are refused).
 *      The decision comes from this request only (APPROVE or REJECT, exactly). The browser cannot send a status, a date, a group or a
 *      member; those are read from the sheet or set here.
 *   5. (Rejection) "Status" is written LAST: it is the commit point. If anything fails before it, the row is still PENDING (a partly written
 *      "Decided At" is cleared again).
 *   6. A suggestion ID that appears twice, or whose Status is not PENDING / APPROVED / REJECTED, is refused rather than guessed at.
 *   7. (Rejection only; an approval is undone if its log rows fail) The activity log failing does not undo a decision that is already saved (same rule as Suggest.gs); it is written to the script log.
 */

const DECIDE_DECISIONS = { APPROVE: "APPROVED", REJECT: "REJECTED" };
const DECIDE_NOTE_MAX = 300;
const DECIDE_LOG_ACTIONS = { APPROVED: "SUGGESTION_APPROVED", REJECTED: "SUGGESTION_REJECTED" };

function approverDecide_(body) {
  approverRequireToken_(body && body.token);                          // 1. FIRST, before anything is read or written

  const id = body && typeof body.suggestionId === "string" ? body.suggestionId : "";      // exactly as sent: a write action does not tidy its input
  if (!SUGGESTION_ID_PATTERN.test(id)) throw new ApiError("BAD_REQUEST", "That is not a valid suggestion ID.");
  const decision = body && typeof body.decision === "string" && DECIDE_DECISIONS.hasOwnProperty(body.decision) ? body.decision : "";
  if (!decision) throw new ApiError("BAD_REQUEST", "The decision must be Approve or Reject.");
  const newStatus = DECIDE_DECISIONS[decision];
  const note = decideNote_(body, decision);                           // Step 8C: validated BEFORE any sheet is opened (the token is already proven)

  const lock = LockService.getScriptLock();
  try { lock.waitLock(CONFIG.LOCK_WAIT_MS); }
  catch (err) { throw new ApiError("BUSY", "The tracker is busy, so your decision was not saved. Please try again in a moment."); }

  try {
    approverRequireToken_(body.token);                                // 1. again, now that the lock is held

    const ss = getSpreadsheet_();
    const entry = schemaFor_(CONFIG.SUGGESTIONS_SHEET_NAME);
    const sheet = ss.getSheetByName(entry.name);
    if (!sheet || inspectHeaders_(sheet, headersOf_(entry)).state !== "match") {
      console.error("decide: tab '" + entry.name + "' is missing or has unexpected headers (run Set up / verify database).");
      throw new ApiError("DATABASE_UNAVAILABLE", "The decision cannot be saved right now. Please tell the tracker owner.");
    }
    const si = indexOfHeaders_(entry);
    const rows = readSuggestionRows_(sheet, entry);                   // 3. re-read inside the lock

    let at = -1, matches = 0;
    rows.forEach(function (r, i) { if (listText_(r[si["Suggestion ID"]]) === id) { matches++; if (at < 0) at = i; } });
    if (matches === 0) throw new ApiError("NOT_FOUND", "That suggestion could not be found.");
    if (matches > 1) {
      console.error("decide: the Suggestion ID " + id + " appears " + matches + " times. Run the integrity check.");
      throw new ApiError("DATABASE_UNAVAILABLE", "The decision cannot be saved right now. Please tell the tracker owner.");
    }

    const row = rows[at];
    const current = listText_(row[si["Status"]]).toUpperCase();
    if (SUGGESTION_STATUSES.indexOf(current) === -1) {
      console.error("decide: the suggestion " + id + " has an unknown Status. Run the integrity check.");
      throw new ApiError("DATABASE_UNAVAILABLE", "The decision cannot be saved right now. Please tell the tracker owner.");
    }
    if (current !== "PENDING") {                                      // 2/3. only PENDING; never decided twice
      throw new ApiError("ALREADY_DECIDED", "Suggestion " + id + " has already been " + current.toLowerCase() + ". Nothing was changed.", { status: current });
    }

    if (newStatus === "APPROVED") return decideApprove_(ss, id, row, si, sheet, at + 2);   // Stage 5C: approve AND apply, still inside this lock

    const groupId = listText_(row[si["Group ID"]]);
    const now = new Date();
    const sheetRow = at + 2;                                          // rows[] starts at sheet row 2
    const decidedCell = sheet.getRange(sheetRow, si["Decided At"] + 1, 1, 1);
    const statusCell = sheet.getRange(sheetRow, si["Status"] + 1, 1, 1);
    const noteCell = sheet.getRange(sheetRow, si["Decision Note"] + 1, 1, 1);
    decidedCell.setValues([[now]]);
    try {
      if (note) noteCell.setValues([[note]]);                         // Step 8C: the rejection note, before the commit point
      statusCell.setValues([[newStatus]]);                            // 5. the commit point, written last
    } catch (err) {
      try { decidedCell.setValues([[""]]); } catch (ignore) { /* the row is still PENDING */ }
      try { if (note) noteCell.setValues([[""]]); } catch (ignore) { /* the row is still PENDING */ }
      console.error("decide: could not write the Status of " + id + ": " + (err && err.message ? err.message : err));
      throw new ApiError("SERVER_ERROR", "The decision could not be saved. Nothing was changed. Please try again.");
    }

    try {                                                             // 7.
      const logEntry = schemaFor_(CONFIG.LOG_SHEET_NAME), logSheet = ss.getSheetByName(CONFIG.LOG_SHEET_NAME);
      if (logSheet && inspectHeaders_(logSheet, headersOf_(logEntry)).state === "match") {
        appendRows_(logSheet, logEntry, [[now, DECIDE_LOG_ACTIONS[newStatus], id, groupId, "PENDING", newStatus, "RECORDS_NOT_CHANGED"]]);
      }
    } catch (logErr) { console.error("decide: the decision on " + id + " was saved but the log row failed: " + logErr); }
    SpreadsheetApp.flush();
    clearListCache_();                                                // Stage 2: the public list shows pending counts

    return {
      ok: true, suggestionId: id, groupId: groupId, decision: decision, status: newStatus, decidedAt: isoUtc_(now), note: note, recordsChanged: false,
      message: "Suggestion " + id + " was rejected" + (note ? " with your note" : "") + ". The group's record was not changed."
    };
  } finally {
    lock.releaseLock();
  }
}

// Stage 5C: Approve = apply. The caller holds the script lock and has proven the row is PENDING. If the change cannot be applied,
// nothing is written and the suggestion STAYS PENDING, so there is never an "approved but not applied" suggestion.
function decideApprove_(ss, id, row, si, sheet, sheetRow) {
  const type = listText_(row[si["Type"]]);
  let applied;
  try {
    if (APPLY_TYPES.indexOf(type) === -1) throw new ApiError("UNSUPPORTED_TYPE", "This type of suggestion cannot be applied automatically, so it cannot be approved. Nothing was changed.", { type: type });
    applied = applyWrite_(ss, id, row, si, type, { sheet: sheet, sheetRow: sheetRow });
  } catch (err) {
    if (err instanceof ApiError && err.code !== "SERVER_ERROR") err.message += " The suggestion is still pending.";
    throw err;
  }
  return Object.assign(applied, {
    decision: "APPROVE", status: "APPROVED", decidedAt: applied.appliedAt, note: "",
    message: applied.message.replace(" was applied: ", " was approved and applied: ")
  });
}

// Step 8C: the optional rejection note. Returns the cleaned note ("" = none). Only REJECT may carry one; too long is refused, never cut.
function decideNote_(body, decision) {
  const raw = body ? body.note : undefined;
  if (raw === undefined || raw === null) return "";
  if (typeof raw !== "string") throw new ApiError("BAD_REQUEST", "The rejection note must be text.");
  const note = cleanSuggestionText_(raw);
  if (!note) return "";
  if (decision !== "REJECT") throw new ApiError("BAD_REQUEST", "A note can only be added when rejecting a suggestion.");
  if (note.length > DECIDE_NOTE_MAX) throw new ApiError("BAD_REQUEST", "The rejection note must be at most " + DECIDE_NOTE_MAX + " characters (it is " + note.length + ").");
  return note;
}
