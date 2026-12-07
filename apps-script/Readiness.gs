/**
 * Research Details Tracker — Stage 2 correction: APPROVER-CONTROLLED READINESS (POST action "setReadiness").
 * Add this file to the same Apps Script project as Code.gs, List.gs, Approver.gs, Decide.gs and the others, replace Code.gs and List.gs with the
 * Stage 2 versions, then redeploy (Deploy → Manage deployments → Edit → New version). Nothing is deployed or written by this package itself.
 *
 *   POST { action:"setReadiness", token, groupId, readiness:"READY" | "UNREADY" }
 *   → { ok:true, groupId, readiness, previous, changed, message }
 *   → { ok:false, error:{ code, message, fields? } }
 *       UNAUTHORIZED           missing, malformed, expired or logged-out approver token (nothing is read or written)
 *       BAD_REQUEST            the group ID is not valid, or readiness is not exactly READY or UNREADY
 *       NOT_FOUND              no such group
 *       BUSY                   could not get the script lock in time; nothing was written, safe to try again
 *       DATABASE_UNAVAILABLE   a tab is missing / has unexpected headers, or the group has more than one readiness row (run the integrity check); nothing written
 *       SERVER_ERROR
 *
 * THE RULE
 *   Readiness is a decision made by a person. It is NEVER calculated. Every group starts UNREADY (no row exists), and only an approver who is logged in
 *   (valid token) can mark a group READY or UNREADY. Missing information, incomplete records, duplicate registration numbers or any other property of the
 *   data play no part: this file does not read ResearchGroups data, Members or Suggestions beyond checking that the Group ID exists.
 *
 * WHERE IT IS KEPT (no change to the database structure, SCHEMA_VERSION stays 1)
 *   Config tab, one row per group that has ever been decided: Key "readiness:RG-0003", Value "READY" or "UNREADY". A group with no row is UNREADY.
 *   A row is added the first time and updated afterwards (never duplicated). The list (List.gs) shows READY only for exactly one row with exactly READY.
 *
 * WHAT IT WRITES (and nothing else)
 *   Config        the ONE row "readiness:<Group ID>" (added or its Value changed), only when the value actually changes
 *   ActivityLog   one row appended: GROUP_MARKED_READY / GROUP_MARKED_UNREADY, Group ID, Before and After (READY / UNREADY), Result OK
 *   The public list cache is cleared so the dashboard shows the change at once.
 * WHAT IT NEVER WRITES: ResearchGroups, Members, Suggestions, Form Responses 1, any other Config row, any group's Version.
 *
 * SECURITY AND SAFETY RULES (same pattern as Decide.gs; do not weaken)
 *   1. approverRequireToken_(body.token) is the FIRST statement, before any sheet is opened, and is checked again once the script lock is held.
 *   2. POST only. "setReadiness" does not exist in doGet.
 *   3. The group ID and the value are taken exactly as sent (no trimming, no case change). The browser cannot send a date, a user, a Config key or a row.
 *   4. The Config row is found and changed inside the script lock from a fresh read, so two requests at the same moment cannot add two rows.
 *   5. Setting a group to the value it already has changes nothing and writes nothing (changed:false).
 *   6. The activity log failing does not undo a decision that is already saved; it is written to the script log (same rule as Decide.gs).
 */

function approverSetReadiness_(body) {
  approverRequireToken_(body && body.token);                          // 1. FIRST, before anything is read or written

  const groupId = body && typeof body.groupId === "string" ? body.groupId : "";                     // 3. exactly as sent
  if (!GROUP_ID_PATTERN.test(groupId)) throw new ApiError("BAD_REQUEST", "That is not a valid group ID.");
  const value = body && typeof body.readiness === "string" && READINESS_VALUES.indexOf(body.readiness) !== -1 ? body.readiness : "";
  if (!value) throw new ApiError("BAD_REQUEST", "The readiness must be Ready or Unready.");

  const lock = LockService.getScriptLock();
  try { lock.waitLock(CONFIG.LOCK_WAIT_MS); }
  catch (err) { throw new ApiError("BUSY", "The tracker is busy, so nothing was changed. Please try again in a moment."); }

  try {
    approverRequireToken_(body.token);                                // 1. again, now that the lock is held

    const ss = getSpreadsheet_();
    const gEntry = schemaFor_(CONFIG.GROUPS_SHEET_NAME), cEntry = schemaFor_(CONFIG.CONFIG_SHEET_NAME);
    const gSheet = ss.getSheetByName(gEntry.name), cSheet = ss.getSheetByName(cEntry.name);
    [[gSheet, gEntry], [cSheet, cEntry]].forEach(function (p) {
      if (!p[0] || inspectHeaders_(p[0], headersOf_(p[1])).state !== "match") {
        console.error("setReadiness: tab '" + p[1].name + "' is missing or has unexpected headers (run Set up / verify database).");
        throw new ApiError("DATABASE_UNAVAILABLE", "The readiness cannot be saved right now. Please tell the tracker owner.");
      }
    });

    // the group must exist (only its Group ID column is looked at)
    const gLast = gSheet.getLastRow();
    const gIds = gLast < 2 ? [] : gSheet.getRange(2, 1, gLast - 1, 1).getValues();                  // "Group ID" is column 1 of ResearchGroups
    if (!gIds.some(function (r) { return listText_(r[0]) === groupId; })) throw new ApiError("NOT_FOUND", "That group could not be found.");

    // the group's current readiness row (fresh read, inside the lock)
    const key = READINESS_KEY_PREFIX + groupId;
    const cLast = cSheet.getLastRow();
    const cRows = cLast < 2 ? [] : cSheet.getRange(2, 1, cLast - 1, 2).getValues();
    const at = [];
    cRows.forEach(function (r, i) { if (listText_(r[0]) === key) at.push(i); });
    if (at.length > 1) {
      console.error("setReadiness: Config has " + at.length + " rows for '" + key + "'. Run the integrity check.");
      throw new ApiError("DATABASE_UNAVAILABLE", "The readiness cannot be saved right now. Please tell the tracker owner.");
    }
    const previous = at.length === 1 && listText_(cRows[at[0]][1]) === "READY" ? "READY" : "UNREADY";   // same fail-safe reading as the list

    if (previous === value) {                                         // 5. nothing to change (a group with no row is already UNREADY, so no row is added for it)
      return { ok: true, groupId: groupId, readiness: value, previous: previous, changed: false, message: "Group " + groupId + " was already " + value.toLowerCase() + ". Nothing was changed." };
    }

    const now = new Date();
    if (at.length === 1) cSheet.getRange(at[0] + 2, 2, 1, 1).setValues([[value]]);
    else appendRows_(cSheet, cEntry, [[key, value]]);

    try {                                                             // 6.
      const lEntry = schemaFor_(CONFIG.LOG_SHEET_NAME), lSheet = ss.getSheetByName(CONFIG.LOG_SHEET_NAME);
      if (lSheet && inspectHeaders_(lSheet, headersOf_(lEntry)).state === "match") {
        appendRows_(lSheet, lEntry, [[now, value === "READY" ? "GROUP_MARKED_READY" : "GROUP_MARKED_UNREADY", "", groupId, previous, value, "OK"]]);
      }
    } catch (logErr) { console.error("setReadiness: the change for " + groupId + " was saved but the log row failed: " + logErr); }
    SpreadsheetApp.flush();
    clearListCache_();                                                // the public list shows readiness

    return { ok: true, groupId: groupId, readiness: value, previous: previous, changed: true, message: "Group " + groupId + " is now marked " + value.toLowerCase() + "." };
  } finally {
    lock.releaseLock();
  }
}
