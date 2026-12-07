/**
 * Research Details Tracker — Step 8E1: APPLY AN APPROVED RESEARCH TOPIC CHANGE (POST action "apply"). Step 8E2 adds SUPERVISOR and COMMENT changes (see below).
 * Add this file to the same Apps Script project as Code.gs, Decide.gs, Approver.gs, Review.gs, List.gs, Suggest.gs, Track.gs and Migration*.gs,
 * replace Code.gs with the Step 8E1 version, then redeploy the web app (Deploy → Manage deployments → Edit → New version).
 *
 *   POST { action:"apply", token, suggestionId }
 *   → { ok:true, suggestionId, groupId, type:"TOPIC"|"SUPERVISOR"|"COMMENT", appliedAt, previousVersion, version, recordsChanged:true, changed:[column names], message }
 *   → { ok:false, error:{ code, message, fields? } }
 *       UNAUTHORIZED       missing, malformed, expired or logged-out approver token (nothing is read or written)
 *       BAD_REQUEST        the suggestion ID is not valid
 *       NOT_FOUND          no such suggestion
 *       NOT_APPROVED       the suggestion is not APPROVED (fields.status says PENDING or REJECTED); nothing is written
 *       UNSUPPORTED_TYPE   only TOPIC, SUPERVISOR, COMMENT, MEMBER_CORRECT, MEMBER_ADD and MEMBER_REMOVE suggestions can be applied (fields.type); nothing is written
 *       ALREADY_REMOVED    (member removal) the member is already inactive (Active is not TRUE), so removing again is refused; nothing is written
 *       LEADER_REMOVAL     (member removal) the member is the group's leader (Is Leader TRUE, or the Leader Reg No of the group); a group must keep a leader, so nothing is written
 *       DUPLICATE_REG_NO   (member add) the registration number is already in Members or is a group's Leader Reg No (fields.groupId, fields.memberId when it is a member row); nothing is written
 *       ALREADY_APPLIED    a SUGGESTION_APPLIED row for this ID already exists in ActivityLog; nothing is written
 *       MEMBER_NOT_FOUND   (member correction) the Member ID is not valid, not in Members, in another group, or the member was removed; nothing is written
 *       STALE_MEMBER       (member correction) the member's name / registration number is no longer what it was when the suggestion was made; nothing is written
 *       STALE_VERSION      the group's Version is no longer the suggestion's Base Version (fields.baseVersion, fields.currentVersion); nothing is written
 *       GROUP_NOT_FOUND    the group is not in ResearchGroups; nothing is written
 *       BAD_DATA           the stored proposal cannot be read, is empty / too long, changes nothing, or (supervisor) is ambiguous; nothing is written
 *       BUSY               could not get the script lock in time; nothing was written, safe to try again
 *       DATABASE_UNAVAILABLE / SERVER_ERROR
 *
 * STAGE 5C: Approve (action "decide", Decide.gs) now applies the change itself through applyWrite_ below, in the same locked request.
 * Action "apply" remains ONLY to finish suggestions that were approved by the earlier two-step version and never applied.
 *
 * WHAT IT DOES (only for a suggestion of Type TOPIC, SUPERVISOR or COMMENT whose Status is APPROVED and that has not been applied yet):
 *   1. ResearchGroups   the ONE row of the suggestion's Group ID, then "Updated At" = now, then "Version" + 1 (last):
 *        TOPIC       "Topic" = the proposed topic.
 *        COMMENT     "Group Comments" = the proposed text (adds a first comment or replaces the existing one; line breaks kept, 1-1000 characters).
 *        SUPERVISOR  the proposed text is free text, so it is read for ONE email address, ONE phone number and a name (the text left over once emails,
 *                    phone numbers and labels such as "Email:" / "Tel" are taken out). Only the parts FOUND are written ("Supervisor Email", "Supervisor Phone",
 *                    "Supervisor Name"); a part not found stays as it is. More than one different email or phone number, or nothing recognisable, is refused
 *                    (BAD_DATA), never guessed. If a new name is written while "Supervisor Status" is NOT_YET, the status becomes ASSIGNED.
 *                    "Original Supervisor Text" is never changed.
 *        MEMBER_CORRECT (Step 8E3)  the existing member named by the suggestion's Target Member ID (Members tab; same group; still active). The proposed text is
 *                    free text, read for ONE registration number (digits, 5-15) and a name (the text left over once the number and labels / filler words are
 *                    removed, no digits). Only the parts found are written, to "Name" and "Reg No" of that ONE Members row: Member ID, Group ID, Is Leader,
 *                    Position and Active are never written. A name that differs only in capital letters counts as a correction. A registration number that another
 *                    active member of the group already has is refused. If the member is the group's leader and the group row's "Leader Name" / "Leader Reg No" held
 *                    the same value as the member row did, they are corrected too; a different value there is left alone. The suggestion is refused when its stored
 *                    Old Value no longer matches the member row (STALE_MEMBER: someone changed the member since). The GROUP still gets "Updated At" and Version + 1
 *                    (so older suggestions for the group go stale and the list refreshes), as for every type.
 *        MEMBER_ADD (Step 8E4)  adds ONE new row to "Members" for the suggestion's Group ID (the group must exist; its Group ID is copied unchanged). The proposed
 *                    text is free text ("Jane DOE, 222009999"), read like a member correction, but a name AND one registration number (digits, 5-15, stored as
 *                    digits only) are both required. Member ID = "M-" + (highest number in Members, active or removed, + 1), at least 5 digits, the format of every
 *                    existing ID. Position = the group's highest Position + 1 (1 for an empty group); Is Leader FALSE; Active TRUE. A registration number that ANY row
 *                    of Members (any group, active or removed) or ANY group's "Leader Reg No" already holds is refused (DUPLICATE_REG_NO). The group row only gets
 *                    "Updated At" and Version + 1; the leader, topic, supervisor and every other column stay as they were. If the update or the marker fails, the new
 *                    row is blanked again (so it can be applied later) and the group cells are put back.
 *        MEMBER_REMOVE (Step 8E5)  the existing member named by the suggestion's Target Member ID (Members tab, same group, found by Member ID only) is taken out of the
 *                    active membership by setting \"Active\" of that ONE Members row from TRUE to FALSE. The row is NOT deleted: Member ID, Group ID, Name, Reg No,
 *                    Is Leader and Position stay as they are (history is kept). Refused: a member who is already inactive (ALREADY_REMOVED, so a member cannot be
 *                    removed twice), a leader (LEADER_REMOVAL), a member who is not in this group (MEMBER_NOT_FOUND), a member whose name / registration number is no
 *                    longer what it was when the suggestion was made (STALE_MEMBER). The proposed text of a removal is not used. The GROUP only gets \"Updated At\" and
 *                    Version + 1. The suggestion is marked applied (the ActivityLog marker row) only after the Members row was updated; if the marker cannot be written,
 *                    Active is put back to TRUE and the group cells are restored, so the same suggestion can be applied later.
 *        Group ID and every other column of every row are left exactly as they were.
 *   2. ActivityLog     one row appended: SUGGESTION_APPLIED, the Suggestion ID, the Group ID, Before / After (JSON with the changed values and Version),
 *                       Result APPLIED. THIS ROW IS THE "APPLIED" MARKER, and it is written only AFTER the group row was updated.
 *   3. The public list cache (LIST_CACHE_KEY) is removed so the dashboard shows the new topic at once.
 * If the marker row cannot be written, the group row is put back exactly as it was (every cell it wrote) and the request fails
 * (SERVER_ERROR), so "topic changed but not marked applied" cannot be left behind by a failure the script can see.
 *
 * STAGE 4: a suggestion whose New Value has "details" (structured form) is applied from those values, checked again with the same rules as when it
 * was saved; nothing is read out of free text. Details that fail the check are refused (BAD_DATA), never guessed from the summary. Suggestions
 * without "details" (made before Stage 4) are read as described above. New type LEADER_CONTACT writes "Leader Phone" and/or "Leader Email" only
 * (a blank box keeps the recorded value); "Original Leader Text" and every other column stay as they were.
 *
 * WHAT IT NEVER WRITES: the Suggestions tab (Status, Decided At and Decision Note of every suggestion stay as they are), Members (except "Name" / "Reg No" of the one
 * member of an approved MEMBER_CORRECT suggestion, \"Active\" of the one member of an approved MEMBER_REMOVE suggestion, and the ONE new row of an approved MEMBER_ADD suggestion), Config,
 * Form Responses 1, any other group, any other column of the group. It never changes a Group ID.
 *
 * SECURITY AND SAFETY RULES (do not weaken)
 *   1. approverRequireToken_(body.token) is the FIRST statement, before any sheet is opened. It is checked again once the script lock is held.
 *   2. POST only. "apply" does not exist in doGet.
 *   3. Everything is decided INSIDE the script lock from a fresh read: Status is APPROVED, Type is TOPIC, SUPERVISOR or COMMENT, no SUGGESTION_APPLIED row exists
 *      for the ID, and Base Version equals the group's current Version. Two apply requests at the same moment: the second finds the marker.
 *      If ActivityLog cannot be read (missing tab or changed headers) nothing is applied, because "not applied yet" could not be proven.
 *   4. The suggestion ID is taken exactly as sent (no trimming). The browser cannot send a topic, group, version or date: the new topic is
 *      read from the suggestion row (New Value → proposedChange) and the group from its Group ID.
 *   5. A stale approval is REFUSED (STALE_VERSION), never applied over a newer record. After one change is applied the group's Version moves, so
 *      every other suggestion for that group written against the old Version is stale by design.
 *   6. A suggestion ID that appears twice is refused rather than guessed at.
 */

const APPLY_LOG_ACTION = "SUGGESTION_APPLIED";
const APPLY_TOPIC_MAX = 1000;            // same limit as the suggestion form / Suggest.gs (topic, comment and supervisor text)
const APPLY_TYPES = ["TOPIC", "SUPERVISOR", "COMMENT", "MEMBER_CORRECT", "MEMBER_ADD", "MEMBER_REMOVE", "LEADER_CONTACT"];
const APPLY_NAME_MAX = 200;

function approverApply_(body) {
  approverRequireToken_(body && body.token);                            // 1. FIRST, before anything is read or written

  const id = body && typeof body.suggestionId === "string" ? body.suggestionId : "";      // exactly as sent
  if (!SUGGESTION_ID_PATTERN.test(id)) throw new ApiError("BAD_REQUEST", "That is not a valid suggestion ID.");

  const lock = LockService.getScriptLock();
  try { lock.waitLock(CONFIG.LOCK_WAIT_MS); }
  catch (err) { throw new ApiError("BUSY", "The tracker is busy, so nothing was changed. Please try again in a moment."); }

  try {
    approverRequireToken_(body.token);                                  // 1. again, now that the lock is held

    const ss = getSpreadsheet_();
    const sEntry = schemaFor_(CONFIG.SUGGESTIONS_SHEET_NAME), sSheet = ss.getSheetByName(sEntry.name);
    applyRequireTab_(sSheet, sEntry);
    const si = indexOfHeaders_(sEntry);

    // the suggestion (fresh read, inside the lock)
    const sRows = readSuggestionRows_(sSheet, sEntry);
    const found = [];
    sRows.forEach(function (r) { if (listText_(r[si["Suggestion ID"]]) === id) found.push(r); });
    if (found.length === 0) throw new ApiError("NOT_FOUND", "That suggestion could not be found.");
    if (found.length > 1) {
      console.error("apply: the Suggestion ID " + id + " appears " + found.length + " times. Run the integrity check.");
      throw new ApiError("DATABASE_UNAVAILABLE", "The change cannot be applied right now. Please tell the tracker owner.");
    }
    const sug = found[0];
    const status = listText_(sug[si["Status"]]).toUpperCase();
    if (SUGGESTION_STATUSES.indexOf(status) === -1) {
      console.error("apply: the suggestion " + id + " has an unknown Status. Run the integrity check.");
      throw new ApiError("DATABASE_UNAVAILABLE", "The change cannot be applied right now. Please tell the tracker owner.");
    }
    if (status !== "APPROVED") {
      throw new ApiError("NOT_APPROVED", "Suggestion " + id + " is " + status.toLowerCase() + ", not approved, so nothing was changed.", { status: status });
    }
    const type = listText_(sug[si["Type"]]);
    if (APPLY_TYPES.indexOf(type) === -1) {
      throw new ApiError("UNSUPPORTED_TYPE", "Only research topic, supervisor, group comment, member detail corrections, new members and member removals can be applied at the moment. Nothing was changed.", { type: type });
    }

    return applyWrite_(ss, id, sug, si, type, null);
  } finally {
    lock.releaseLock();
  }
}

/*
 * Stage 5C: the ONE place that changes the official records. The CALLER MUST HOLD THE SCRIPT LOCK and must have checked the token,
 * the suggestion (found once, in a fresh read) and its type. Everything is checked before the first write.
 *   approval = null                      finishes a suggestion that is already APPROVED (action "apply").
 *   approval = { sheet, sheetRow }       Approve (action "decide"): the same write also marks that Suggestions row APPROVED.
 * Records, decision and ActivityLog rows succeed together; if any write fails, everything written here is put back.
 */
function applyWrite_(ss, id, sug, si, type, approval) {
    const gEntry = schemaFor_(CONFIG.GROUPS_SHEET_NAME), lEntry = schemaFor_(CONFIG.LOG_SHEET_NAME);
    const gSheet = ss.getSheetByName(gEntry.name), lSheet = ss.getSheetByName(lEntry.name);
    [[gSheet, gEntry], [lSheet, lEntry]].forEach(function (p) { applyRequireTab_(p[0], p[1]); });
    const gi = indexOfHeaders_(gEntry), li = indexOfHeaders_(lEntry);

    // never applied twice: the marker row in ActivityLog
    const lLast = lSheet.getLastRow();
    const logRows = lLast < 2 ? [] : lSheet.getRange(2, 1, lLast - 1, lEntry.columns.length).getValues();
    const already = logRows.some(function (r) { return listText_(r[li["Action"]]) === APPLY_LOG_ACTION && listText_(r[li["Suggestion ID"]]) === id; });
    if (already) throw new ApiError("ALREADY_APPLIED", "Suggestion " + id + " has already been applied. Nothing was changed.");

    // the group
    const groupId = listText_(sug[si["Group ID"]]);
    const gLast = gSheet.getLastRow();
    const gRows = gLast < 2 ? [] : gSheet.getRange(2, 1, gLast - 1, gEntry.columns.length).getValues();
    let at = -1, matches = 0;
    gRows.forEach(function (r, i) { if (listText_(r[gi["Group ID"]]) === groupId) { matches++; if (at < 0) at = i; } });
    if (matches === 0) throw new ApiError("GROUP_NOT_FOUND", "The research group of this suggestion is no longer in the record. Nothing was changed.");
    if (matches > 1) {
      console.error("apply: the Group ID " + groupId + " appears " + matches + " times. Run the integrity check.");
      throw new ApiError("DATABASE_UNAVAILABLE", "The change cannot be applied right now. Please tell the tracker owner.");
    }
    const groupRow = gRows[at];
    const currentVersion = Number(groupRow[gi["Version"]]);
    const baseVersion = Number(sug[si["Base Version"]]);
    if (!isFinite(currentVersion) || currentVersion < 1 || Math.floor(currentVersion) !== currentVersion) {
      console.error("apply: the group " + groupId + " has an invalid Version. Run the integrity check.");
      throw new ApiError("DATABASE_UNAVAILABLE", "The change cannot be applied right now. Please tell the tracker owner.");
    }
    if (baseVersion !== currentVersion) {                               // 5. never over a newer record
      throw new ApiError("STALE_VERSION", "The record of group " + groupId + " has changed since this suggestion was made (version " + baseVersion + " then, version " + currentVersion + " now), so it was not applied. Nothing was changed.",
        { baseVersion: baseVersion, currentVersion: currentVersion });
    }

    // a member correction: the member is found by the Member ID stored with the suggestion (Members tab, same group, still active)
    const member = (type === "MEMBER_CORRECT" || type === "MEMBER_REMOVE") ? applyLoadMember_(ss, sug, si, groupId, type === "MEMBER_REMOVE") : null;

    // a new member: the new Members row is worked out now (ID, position, duplicate check), from a fresh read of Members and ResearchGroups; nothing is written yet
    const added = type === "MEMBER_ADD" ? applyLoadAdd_(ss, sug, si, groupId, gRows, gi) : null;

    // what to write: only from the stored suggestion and the current rows
    const plan = added ? added.plan : applyPlan_(type, sug[si["New Value"]], groupRow, gi, member);   // { cells:[{header, value, sheet?, label?}], before:{}, after:{}, message }
    const sheetRow = at + 2;                                            // gRows[] starts at sheet row 2
    const cellOf = function (c) {
      return c.sheet === "member" ? member.sheet.getRange(member.sheetRow, member.mi[c.header] + 1, 1, 1) : gSheet.getRange(sheetRow, gi[c.header] + 1, 1, 1);
    };
    const oldRaw = [];
    plan.cells.concat([{ header: "Updated At" }, { header: "Version" }]).forEach(function (c) {
      oldRaw.push({ c: c, raw: c.sheet === "member" ? member.row[member.mi[c.header]] : groupRow[gi[c.header]] });
    });
    const now = new Date();
    const newVersion = currentVersion + 1;
    let addedRow = 0;                                                   // sheet row of the new Members row, once its write has begun
    let logRow = 0, logCount = 0;                                       // the audit rows, once appended
    const decisionCell = function (h) { return approval.sheet.getRange(approval.sheetRow, si[h] + 1, 1, 1); };
    const putBack = function () {                                       // returns true only if everything was restored
      let clean = true;
      const attempt = function (what, fn) { try { fn(); } catch (ignore) { clean = false; console.error("apply: could not restore " + what + " for " + id); } };
      if (approval) {
        attempt("Status", function () { decisionCell("Status").setValues([[sug[si["Status"]]]]); });
        attempt("Decided At", function () { decisionCell("Decided At").setValues([[sug[si["Decided At"]]]]); });
      }
      oldRaw.forEach(function (o) { attempt(o.c.header + " of " + groupId, function () { cellOf(o.c).setValues([[o.raw]]); }); });
      if (addedRow) {                                                   // the new member row is blanked again (the next append reuses it)
        attempt("the new Members row " + addedRow, function () { added.sheet.getRange(addedRow, 1, 1, added.entry.columns.length).setValues([added.entry.columns.map(function () { return ""; })]); });
      }
      if (logRow) {                                                     // audit rows of a change that is being undone
        attempt("the ActivityLog rows", function () { lSheet.getRange(logRow, 1, logCount, lEntry.columns.length).setValues(new Array(logCount).fill(lEntry.columns.map(function () { return ""; }))); });
      }
      return clean;
    };
    try {
      if (added) { addedRow = added.sheet.getLastRow() + 1; appendRows_(added.sheet, added.entry, [added.row]); }   // the member is inserted first
      plan.cells.forEach(function (c) { cellOf(c).setValues([[c.value]]); });
      cellOf({ header: "Updated At" }).setValues([[now]]);
      cellOf({ header: "Version" }).setValues([[newVersion]]);
      if (approval) {
        decisionCell("Decided At").setValues([[now]]);
        decisionCell("Status").setValues([["APPROVED"]]);
      }
      SpreadsheetApp.flush();                                           // a delayed write error surfaces here, while it can still be undone
      const rows = [];                                                  // one append, so the audit rows are written together or not at all
      if (approval) rows.push([now, DECIDE_LOG_ACTIONS.APPROVED, id, groupId, "PENDING", "APPROVED", "RECORDS_CHANGED"]);
      rows.push([now, APPLY_LOG_ACTION, id, groupId,
        JSON.stringify(Object.assign({}, plan.before, { version: currentVersion })), JSON.stringify(Object.assign({}, plan.after, { version: newVersion })), "APPLIED"]);
      const start = lSheet.getLastRow() + 1;
      appendRows_(lSheet, lEntry, rows);                                // the "applied" marker: last
      logRow = start; logCount = rows.length;
      SpreadsheetApp.flush();
    } catch (err) {
      const clean = putBack();
      console.error("apply: " + id + " failed for group " + groupId + ": " + (err && err.message ? err.message : err));
      throw new ApiError("SERVER_ERROR", clean ? "The change could not be applied. Nothing was changed. Please try again."
        : "The change failed and could not be fully undone. Do not try again; please tell the tracker owner.");
    }
    clearListCache_();

    return Object.assign({
      ok: true, suggestionId: id, groupId: groupId, type: type, appliedAt: isoUtc_(now), previousVersion: currentVersion, version: newVersion, recordsChanged: true,
      changed: added ? ["New Member"] : plan.cells.map(function (c) { return c.label || c.header; }),
      message: "Suggestion " + id + " was applied: " + plan.message.replace("{group}", groupId)
    }, member ? { memberId: member.memberId } : (added ? { memberId: added.memberId } : {}));
}

function applyRequireTab_(sheet, entry) {
  if (!sheet || inspectHeaders_(sheet, headersOf_(entry)).state !== "match") {
    console.error("apply: tab '" + entry.name + "' is missing or has unexpected headers (run Set up / verify database).");
    throw new ApiError("DATABASE_UNAVAILABLE", "The change cannot be applied right now. Please tell the tracker owner.");
  }
}

// The proposed text from the suggestion's "New Value" (JSON written by Suggest.gs), cleaned. Unreadable, empty or too long is refused, never guessed.
function applyProposedText_(raw, what) {
  let o = null;
  try { o = JSON.parse(String(raw == null ? "" : raw)); } catch (ignore) { o = null; }
  if (!o || typeof o !== "object" || Array.isArray(o) || typeof o.proposedChange !== "string") {
    throw new ApiError("BAD_DATA", "The proposed " + what + " stored with this suggestion cannot be read. Nothing was changed.");
  }
  const text = cleanSuggestionText_(o.proposedChange);
  if (!text) throw new ApiError("BAD_DATA", "The proposed " + what + " stored with this suggestion is empty. Nothing was changed.");
  if (text.length > APPLY_TOPIC_MAX) throw new ApiError("BAD_DATA", "The proposed " + what + " stored with this suggestion is too long. Nothing was changed.");
  return text;
}

// Stage 4: the structured details stored with a suggestion, checked again. null = made before Stage 4 (free text).
// Details that are present but not valid are refused: the free-text summary is never used in their place.
function applyDetails_(type, raw) {
  let o = null;
  try { o = JSON.parse(String(raw == null ? "" : raw)); } catch (ignore) { return null; }
  if (!o || typeof o !== "object" || Array.isArray(o) || !o.hasOwnProperty("details")) return null;
  const checked = suggestCheckDetails_(type, o.details);
  if (Object.keys(checked.problems).length) throw new ApiError("BAD_DATA", "The details stored with this suggestion are not valid. Nothing was changed.");
  return checked.details;
}

// What to write for one suggestion: { cells:[{header, value}], before:{...}, after:{...}, message }. Nothing is written here.
function applyPlan_(type, newValueRaw, groupRow, gi, member) {
  const cur = function (h) { return listText_(groupRow[gi[h]]); };
  const details = applyDetails_(type, newValueRaw);
  if (type === "TOPIC") {
    const topic = details ? details.topic : applyProposedText_(newValueRaw, "topic");
    if (topic === cur("Topic")) throw new ApiError("BAD_DATA", "The proposed topic is the same as the current topic, so there is nothing to apply. Nothing was changed.");
    return { cells: [{ header: "Topic", value: topic }], before: { topic: cur("Topic") }, after: { topic: topic }, message: "the research topic of group {group} was updated." };
  }
  if (type === "COMMENT") {
    const comment = details ? details.comment : applyProposedText_(newValueRaw, "comment");
    if (comment === cur("Group Comments")) throw new ApiError("BAD_DATA", "The proposed comment is the same as the current group comments, so there is nothing to apply. Nothing was changed.");
    return { cells: [{ header: "Group Comments", value: comment }], before: { comments: cur("Group Comments") }, after: { comments: comment },
             message: (cur("Group Comments") ? "the group comments of group {group} were updated." : "a group comment was added to group {group}.") };
  }
  if (type === "MEMBER_CORRECT") return applyPlanMember_(newValueRaw, groupRow, gi, member);
  if (type === "MEMBER_REMOVE") return applyPlanRemoval_(groupRow, gi, member);
  if (type === "LEADER_CONTACT") return applyPlanLeaderContact_(details, groupRow, gi);
  // SUPERVISOR
  const found = details ? { name: details.name || null, email: details.email || null, phone: details.phone || null }
    : applyParseSupervisor_(applyProposedText_(newValueRaw, "supervisor details"));
  const cells = [], before = {}, after = {};
  const take = function (key, header, value, same) {
    if (value === null || same) return;
    cells.push({ header: header, value: value }); before[key] = cur(header); after[key] = value;
  };
  take("name", "Supervisor Name", found.name, found.name !== null && found.name.toLowerCase() === cur("Supervisor Name").toLowerCase());
  take("email", "Supervisor Email", found.email, found.email !== null && found.email.toLowerCase() === cur("Supervisor Email").toLowerCase());
  take("phone", "Supervisor Phone", found.phone, found.phone !== null && found.phone.replace(/\D/g, "") === cur("Supervisor Phone").replace(/\D/g, ""));
  if (!cells.length) throw new ApiError("BAD_DATA", "The proposed supervisor details are the same as the current ones, so there is nothing to apply. Nothing was changed.");
  if (after.hasOwnProperty("name") && cur("Supervisor Status").toUpperCase() === "NOT_YET") {     // a supervisor now exists
    cells.push({ header: "Supervisor Status", value: "ASSIGNED" }); before.status = cur("Supervisor Status"); after.status = "ASSIGNED";
  }
  return { cells: cells, before: before, after: after, message: "the supervisor details of group {group} were updated." };
}

// Stage 4: Team Leader contact. Only the boxes that were filled and differ are written; the other value stays as it is.
function applyPlanLeaderContact_(details, groupRow, gi) {
  if (!details) throw new ApiError("BAD_DATA", "The Team Leader contact stored with this suggestion cannot be read. Nothing was changed.");
  const cur = function (h) { return listText_(groupRow[gi[h]]); };
  const cells = [], before = {}, after = {};
  if (details.phone && details.phone.replace(/\D/g, "") !== cur("Leader Phone").replace(/\D/g, "")) {
    cells.push({ header: "Leader Phone", value: details.phone }); before.leaderPhone = cur("Leader Phone"); after.leaderPhone = details.phone;
  }
  if (details.email && details.email.toLowerCase() !== cur("Leader Email").toLowerCase()) {
    cells.push({ header: "Leader Email", value: details.email }); before.leaderEmail = cur("Leader Email"); after.leaderEmail = details.email;
  }
  if (!cells.length) throw new ApiError("BAD_DATA", "The proposed Team Leader contact is the same as the current one, so there is nothing to apply. Nothing was changed.");
  return { cells: cells, before: before, after: after, message: "the Team Leader contact of group {group} was updated." };
}

// Free text → { name, email, phone }, each a string or null (not found). One email and one phone number at most: two different ones are refused.
function applyParseSupervisor_(text) {
  const bad = function (msg) { return new ApiError("BAD_DATA", msg + " Nothing was changed."); };
  const uniq = function (list, key) { const seen = {}, out = []; list.forEach(function (x) { const k = key(x); if (!seen[k]) { seen[k] = true; out.push(x); } }); return out; };
  let rest = text;
  const emails = uniq(rest.match(/[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g) || [], function (x) { return x.toLowerCase(); });
  if (emails.length > 1) throw bad("The proposed supervisor details contain more than one email address, so they cannot be applied automatically.");
  emails.forEach(function (e) { rest = rest.split(e).join(" "); });

  const phones = [];
  (rest.match(/\+?\(?\d[\d\s().\-]{5,}\d/g) || []).forEach(function (m) {
    const digits = m.replace(/\D/g, "").length;
    if (digits > 15) throw bad("The proposed supervisor details contain a number that is too long to be a phone number.");
    if (digits >= 7) phones.push(m.replace(/\s+/g, " ").trim());
  });
  const phoneList = uniq(phones, function (x) { return x.replace(/\D/g, ""); });
  if (phoneList.length > 1) throw bad("The proposed supervisor details contain more than one phone number, so they cannot be applied automatically.");
  phones.forEach(function (ph) { rest = rest.split(ph).join(" "); });

  rest = rest.replace(/\b(?:proposed supervisor|supervisor|names?|e-?mail|mail|phone number|phone|telephone|tel|mobile|cell|contacts?|number)\s*[:=]/gi, " ")
             .replace(/\b(?:e-?mail|phone|telephone|tel|mobile|cell)\b/gi, " ");
  let name = rest.replace(/\s+/g, " ").replace(/^[\s,;:|()\-–]+|[\s,;:|()\-–]+$/g, "").replace(/\s*[,;|]\s*(?:[,;|]\s*)*/g, ", ").replace(/^,\s*|,\s*$/g, "").trim();
  const noise = /^(?:(?:the|an?|new|updated?|changed?|correct(?:ed)?|please|supervisor|is|are|to|now|should|be|and|or|my|our|his|her|their)\b[\s,;:|()\-–]*)+|(?:[\s,;:|()\-–]*\b(?:the|an?|new|updated?|changed?|correct(?:ed)?|please|supervisor|is|are|to|now|should|be|and|or|my|our|his|her|their))+$/gi;
  name = name.replace(noise, "").replace(/^[\s,;:|()\-–]+|[\s,;:|()\-–]+$/g, "").trim();   // filler words around the details ("New email: ...", "change phone to ...") are not a name
  if (name && !SUGGEST_LETTER.test(name)) name = "";
  if (name.length > APPLY_NAME_MAX) throw bad("The name in the proposed supervisor details is too long.");
  if (!name && !emails.length && !phoneList.length) throw bad("No supervisor name, email address or phone number could be found in the proposed supervisor details.");
  return { name: name || null, email: emails.length ? emails[0] : null, phone: phoneList.length ? phoneList[0] : null };
}

/* ---------------------------------- Step 8E3: member detail corrections ---------------------------------- */

// The Members row named by the suggestion's Target Member ID. Refused (nothing written) when the ID is not valid, not in Members, listed twice, belongs to
// another group, is no longer active, or no longer holds what it held when the suggestion was made (the stored Old Value).
function applyLoadMember_(ss, sug, si, groupId, forRemoval) {
  const mEntry = schemaFor_(CONFIG.MEMBERS_SHEET_NAME), mSheet = ss.getSheetByName(mEntry.name);
  if (!mSheet || inspectHeaders_(mSheet, headersOf_(mEntry)).state !== "match") {
    console.error("apply: tab '" + mEntry.name + "' is missing or has unexpected headers (run Set up / verify database).");
    throw new ApiError("DATABASE_UNAVAILABLE", "The change cannot be applied right now. Please tell the tracker owner.");
  }
  const mi = indexOfHeaders_(mEntry);
  const memberId = listText_(sug[si["Target Member ID"]]);
  if (!MEMBER_ID_PATTERN.test(memberId)) throw new ApiError("MEMBER_NOT_FOUND", "The member of this suggestion could not be found. Nothing was changed.");
  const last = mSheet.getLastRow();
  const rows = last < 2 ? [] : mSheet.getRange(2, 1, last - 1, mEntry.columns.length).getValues();
  let at = -1, matches = 0;
  rows.forEach(function (r, i) { if (listText_(r[mi["Member ID"]]) === memberId) { matches++; if (at < 0) at = i; } });
  if (matches > 1) {
    console.error("apply: the Member ID " + memberId + " appears " + matches + " times. Run the integrity check.");
    throw new ApiError("DATABASE_UNAVAILABLE", "The change cannot be applied right now. Please tell the tracker owner.");
  }
  if (matches === 0 || listText_(rows[at][mi["Group ID"]]) !== groupId) {
    throw new ApiError("MEMBER_NOT_FOUND", "The member of this suggestion is not in this research group's record. Nothing was changed.");
  }
  const row = rows[at];
  if (listText_(row[mi["Active"]]).toUpperCase() !== "TRUE") {
    if (forRemoval) throw new ApiError("ALREADY_REMOVED", "This member has already been removed from the group, so nothing was changed.", { memberId: memberId, groupId: groupId });
    throw new ApiError("MEMBER_NOT_FOUND", "The member of this suggestion has been removed from the group, so nothing was changed.");
  }
  // what the member held when the suggestion was made (written by the server then): it must still be what the member holds now
  let old = null;
  try { old = JSON.parse(listText_(sug[si["Old Value"]])); } catch (ignore) { old = null; }
  if (!old || typeof old !== "object" || Array.isArray(old) || old.memberId !== memberId || typeof old.name !== "string" || typeof old.regNo !== "string") {
    throw new ApiError("BAD_DATA", "The details stored with this suggestion cannot be read. Nothing was changed.");
  }
  const one = function (v) { return listText_(v).replace(/\s+/g, " "); };
  if (one(old.name) !== one(row[mi["Name"]]) || one(old.regNo) !== one(row[mi["Reg No"]])) {
    throw new ApiError("STALE_MEMBER", "This member's details have changed since the suggestion was made, so it was not applied. Nothing was changed.");
  }
  const others = [];
  rows.forEach(function (r, i) {
    if (i !== at && listText_(r[mi["Group ID"]]) === groupId && listText_(r[mi["Active"]]).toUpperCase() === "TRUE") others.push(listText_(r[mi["Reg No"]]).replace(/\D/g, ""));
  });
  return { sheet: mSheet, mi: mi, row: row, sheetRow: at + 2, memberId: memberId, otherRegs: others,
           name: listText_(row[mi["Name"]]), regNo: listText_(row[mi["Reg No"]]), isLeader: listText_(row[mi["Is Leader"]]).toUpperCase() === "TRUE" };
}

// Free text → { name, regNo }, each a string or null (not found). regNo is returned as digits only (the form of every registration number in the record).
function applyParseMemberCorrection_(text) {
  const bad = function (msg) { return new ApiError("BAD_DATA", msg + " Nothing was changed."); };
  if (text.indexOf("@") !== -1) throw bad("The proposed correction contains an email address, which is not a member detail.");
  let rest = text;
  const regs = [];
  (rest.match(/\d(?:[ \-]?\d){4,}/g) || []).forEach(function (m) {
    const digits = m.replace(/\D/g, "");
    if (digits.length > 15) throw bad("The proposed correction contains a number that is too long to be a registration number.");
    if (regs.indexOf(digits) === -1) regs.push(digits);
  });
  if (regs.length > 1) throw bad("The proposed correction contains more than one registration number, so it cannot be applied automatically.");
  (rest.match(/\d(?:[ \-]?\d){4,}/g) || []).forEach(function (m) { rest = rest.split(m).join(" "); });
  if (/\d/.test(rest)) throw bad("The proposed correction contains digits that cannot be read as a registration number.");

  const edge = "[\\s,;:|()\\-–\"'“”‘’]";
  rest = rest.replace(/\b(?:reg(?:istration)?\.?\s*(?:no\.?|number|num\.?)?|regno|student\s*(?:id|number|no\.?)|names?)\s*[:=]/gi, " ")
             .replace(/\b(?:regno|reg(?:istration)?\b\.?(?:\s*(?:no\b\.?|number\b|num\b\.?))?)/gi, " ");
  const noiseWords = "the|an?|new|chang(?:e|ed)|updat(?:e|ed)|correct(?:ed|ion)?|spel(?:ling|t)|misspelt|wrong|should|be|is|are|to|now|please|his|her|their|names?|numbers?|member|student|and|or";
  const noise = new RegExp("^(?:(?:" + noiseWords + ")\\b" + edge + "*)+|(?:" + edge + "*\\b(?:" + noiseWords + "))+$", "gi");
  const trim = new RegExp("^" + edge + "+|" + edge + "+$", "g");
  let name = rest.replace(/\s+/g, " ").replace(trim, "").replace(noise, "").replace(trim, "").trim();
  if (name && !SUGGEST_LETTER.test(name)) name = "";
  if (name.length > APPLY_NAME_MAX) throw bad("The name in the proposed correction is too long.");
  if (name && name.length < 2) throw bad("The name in the proposed correction is too short.");
  if (!name && !regs.length) throw bad("No name or registration number could be found in the proposed correction.");
  if (regs.length && !/^\d{5,15}$/.test(regs[0])) throw bad("The registration number in the proposed correction is too short.");
  return { name: name || null, regNo: regs.length ? regs[0] : null };
}

function applyPlanMember_(newValueRaw, groupRow, gi, member) {
  const details = applyDetails_("MEMBER_CORRECT", newValueRaw);
  const found = details ? { name: details.name || null, regNo: details.regNo || null }
    : applyParseMemberCorrection_(applyProposedText_(newValueRaw, "member correction"));
  const one = function (v) { return listText_(v).replace(/\s+/g, " "); };
  const lower = function (v) { return cleanSuggestionText_(listText_(v)).replace(/\s+/g, " ").toLowerCase(); };      // invisible characters and spacing do not make two names different
  const cells = [], before = { memberId: member.memberId }, after = { memberId: member.memberId };
  const nameChanges = found.name !== null && found.name !== one(member.name);            // exact: a correction of capital letters is a correction
  const regChanges = found.regNo !== null && found.regNo !== member.regNo.replace(/\s+/g, "");
  if (nameChanges) { cells.push({ sheet: "member", header: "Name", value: found.name, label: "Member Name" }); before.name = member.name; after.name = found.name; }
  if (regChanges) {
    if (member.otherRegs.indexOf(found.regNo) !== -1) throw new ApiError("BAD_DATA", "Another member of this group already has the registration number in the proposed correction. Nothing was changed.");
    cells.push({ sheet: "member", header: "Reg No", value: found.regNo, label: "Member Reg No" }); before.regNo = member.regNo; after.regNo = found.regNo;
  }
  if (!cells.length) throw new ApiError("BAD_DATA", "The proposed correction is the same as the member's current details, so there is nothing to apply. Nothing was changed.");
  // The group row repeats the leader's name and registration number ("Leader Name", "Leader Reg No"). They are kept in step only when they were in step
  // (same value as the member row before this correction); a different value there is somebody's separate record and is left alone.
  if (member.isLeader) {
    const gl = function (h) { return listText_(groupRow[gi[h]]); };
    if (nameChanges && lower(gl("Leader Name")) === lower(member.name)) { cells.push({ header: "Leader Name", value: found.name }); before.leaderName = gl("Leader Name"); after.leaderName = found.name; }
    if (regChanges && gl("Leader Reg No").replace(/\D/g, "") === member.regNo.replace(/\D/g, "")) { cells.push({ header: "Leader Reg No", value: found.regNo }); before.leaderRegNo = gl("Leader Reg No"); after.leaderRegNo = found.regNo; }
  }
  return { cells: cells, before: before, after: after, message: "the details of member " + member.memberId + " in group {group} were corrected." };
}

/* ---------------------------------- Step 8E4: adding a new member ---------------------------------- */

// Free text → { name, regNo } for a NEW member: both are required (a registration number is what makes a duplicate detectable). Same reading rules as a member
// correction; a leading "add" / "adding" / "register" (as in "Add Jane DOE 222009999") is not part of the name. Nothing is guessed: anything else is refused.
function applyParseMemberAddition_(text) {
  const found = applyParseMemberCorrection_(text.replace(/^\s*(?:please\s+)?(?:add(?:ing)?|register|include)\b[\s:,\-–]*/i, " "));
  if (found.name === null) throw new ApiError("BAD_DATA", "The proposed new member has no name that can be read. Nothing was changed.");
  if (found.regNo === null) throw new ApiError("BAD_DATA", "The proposed new member has no registration number, so it cannot be checked against the record. Nothing was changed.");
  return found;
}

// The new Members row for an approved MEMBER_ADD suggestion, worked out from a fresh read of Members and ResearchGroups. Writes NOTHING.
// Refused (nothing written): a Target Member ID stored with the suggestion, unreadable / incomplete proposal, a registration number already in the database.
function applyLoadAdd_(ss, sug, si, groupId, gRows, gi) {
  const mEntry = schemaFor_(CONFIG.MEMBERS_SHEET_NAME), mSheet = ss.getSheetByName(mEntry.name);
  if (!mSheet || inspectHeaders_(mSheet, headersOf_(mEntry)).state !== "match") {
    console.error("apply: tab '" + mEntry.name + "' is missing or has unexpected headers (run Set up / verify database).");
    throw new ApiError("DATABASE_UNAVAILABLE", "The change cannot be applied right now. Please tell the tracker owner.");
  }
  const mi = indexOfHeaders_(mEntry);
  if (listText_(sug[si["Target Member ID"]])) throw new ApiError("BAD_DATA", "The suggestion to add a member names an existing member, so it cannot be applied. Nothing was changed.");
  const details = applyDetails_("MEMBER_ADD", sug[si["New Value"]]);
  const found = details || applyParseMemberAddition_(applyProposedText_(sug[si["New Value"]], "new member"));

  const last = mSheet.getLastRow();
  const rows = last < 2 ? [] : mSheet.getRange(2, 1, last - 1, mEntry.columns.length).getValues();
  let maxNumber = 0, maxPosition = 0, dup = null;
  rows.forEach(function (r) {
    const mid = listText_(r[mi["Member ID"]]);
    if (MEMBER_ID_PATTERN.test(mid)) maxNumber = Math.max(maxNumber, Number(mid.slice(2)));
    if (listText_(r[mi["Group ID"]]) === groupId) { const p = Number(r[mi["Position"]]); if (isFinite(p)) maxPosition = Math.max(maxPosition, p); }
    if (!dup && listText_(r[mi["Reg No"]]).replace(/\D/g, "") === found.regNo) {
      dup = { memberId: mid, groupId: listText_(r[mi["Group ID"]]), removed: listText_(r[mi["Active"]]).toUpperCase() !== "TRUE" };
    }
  });
  if (!dup) gRows.forEach(function (r) {                                // a group row may repeat a leader's number
    if (!dup && listText_(r[gi["Leader Reg No"]]).replace(/\D/g, "") === found.regNo) dup = { groupId: listText_(r[gi["Group ID"]]), removed: false };
  });
  if (dup) {
    const fields = { groupId: dup.groupId }; if (dup.memberId) fields.memberId = dup.memberId;
    throw new ApiError("DUPLICATE_REG_NO", "That registration number is already in the record (" + (dup.memberId ? "member " + dup.memberId + ", " : "") + "group " + dup.groupId + (dup.removed ? ", removed member" : "") + "), so the new member was not added. Nothing was changed.", fields);
  }
  const memberId = "M-" + String(maxNumber + 1).padStart(5, "0");
  if (!MEMBER_ID_PATTERN.test(memberId) || rows.some(function (r) { return listText_(r[mi["Member ID"]]) === memberId; })) {
    console.error("apply: could not make a unique Member ID (" + memberId + "). Run the integrity check.");
    throw new ApiError("DATABASE_UNAVAILABLE", "The change cannot be applied right now. Please tell the tracker owner.");
  }
  const position = maxPosition + 1;
  const values = { "Member ID": memberId, "Group ID": groupId, "Name": found.name, "Reg No": found.regNo, "Is Leader": "FALSE", "Position": position, "Active": "TRUE" };
  const after = { memberId: memberId, name: found.name, regNo: found.regNo, position: position };
  return {
    sheet: mSheet, entry: mEntry, memberId: memberId, row: headersOf_(mEntry).map(function (h) { return values[h]; }),
    plan: { cells: [], before: {}, after: after, message: "member " + memberId + " (" + found.name + ") was added to group {group}." }
  };
}

/* ---------------------------------- Step 8E5: removing a member ---------------------------------- */

// A removal changes ONE cell: "Active" of the member's row goes from TRUE to FALSE. Nothing is deleted; Member ID, Group ID, Name, Reg No, Is Leader and Position stay.
// The leader is never removed (a group must keep a leader): refused when Is Leader is TRUE, or when the member's registration number is the group's Leader Reg No.
function applyPlanRemoval_(groupRow, gi, member) {
  const digits = function (v) { return listText_(v).replace(/\D/g, ""); };
  if (member.isLeader || (digits(member.regNo) !== "" && digits(member.regNo) === digits(groupRow[gi["Leader Reg No"]]))) {
    throw new ApiError("LEADER_REMOVAL", "This member is the leader of the group, so the removal was not applied. Nothing was changed.", { memberId: member.memberId, groupId: listText_(groupRow[gi["Group ID"]]) });
  }
  return {
    cells: [{ sheet: "member", header: "Active", value: "FALSE", label: "Member Active" }],
    before: { memberId: member.memberId, name: member.name, regNo: member.regNo, active: "TRUE" },
    after: { memberId: member.memberId, name: member.name, regNo: member.regNo, active: "FALSE" },
    message: "member " + member.memberId + " (" + member.name + ") was removed from group {group}."
  };
}
