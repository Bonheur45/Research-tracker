/**
 * Research Details Tracker — Step 6B: SAVE A SUGGESTION (POST action "suggest").
 * Add this file to the same Apps Script project as Code.gs, List.gs and Migration*.gs, then redeploy the web app
 * (Deploy → Manage deployments → Edit → New version).
 *
 *   POST <web-app-url>   body (JSON, Content-Type text/plain):
 *     { action:"suggest", requestId, type, groupId, baseVersion, targetMemberId, field, proposedChange, explanation }
 *   → { ok:true, suggestionId, status:"PENDING", submittedAt, groupId, replayed }
 *   → { ok:false, error:{ code, message, fields? } }
 *
 * WHAT IT WRITES: one new row in "Suggestions" (Status PENDING, Submitted At = now) and one row in "ActivityLog".
 * WHAT IT NEVER WRITES: "ResearchGroups", "Members", "Config", "Form Responses 1". Those tabs are only READ here
 * (to check the group, its version and the member). A suggestion changes no official record; only an approved
 * suggestion will, in a later step (Step 9).
 *
 * Columns used (no change to the database structure):
 *   Suggestion ID   S-00001, S-00002 … (next number under the lock)
 *   Request ID      the browser's key; unique; a retry with the same key returns the original result and adds no row
 *   Type            MEMBER_ADD | MEMBER_REMOVE | MEMBER_CORRECT | TOPIC | SUPERVISOR | COMMENT
 *   Field           member | topic | supervisor | comments
 *   Old Value       JSON of what the sheet holds now (read by the server, never taken from the browser)
 *   New Value       JSON {"proposedChange": "...", "explanation": "..."}   (the schema has no Explanation column)
 *   Base Version    the group's Version the visitor saw; must equal the current Version
 */

const SUGGEST_TYPES = {
  MEMBER_ADD:     { field: "member",     needsMember: false, changeRequired: true },
  MEMBER_REMOVE:  { field: "member",     needsMember: true,  changeRequired: false },
  MEMBER_CORRECT: { field: "member",     needsMember: true,  changeRequired: true },
  TOPIC:          { field: "topic",      needsMember: false, changeRequired: true },
  SUPERVISOR:     { field: "supervisor", needsMember: false, changeRequired: true },
  COMMENT:        { field: "comments",   needsMember: false, changeRequired: true }
};
const SUGGEST_LIMITS = {
  CHANGE_MIN: 3, CHANGE_MAX: 1000, REASON_MIN: 10, REASON_MAX: 500,
  RATE_WINDOW_MS: 10 * 60 * 1000, RATE_MAX_PER_WINDOW: 20,   // at most 20 suggestions from everyone together per 10 minutes
  MAX_PENDING_PER_GROUP: 25                                   // a group with 25 suggestions waiting accepts no more until some are decided
};
const SUGGESTION_ID_PATTERN = /^S-\d{5,}$/;
const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const SUGGEST_LOG_ACTION = "SUGGESTION_SUBMITTED";

/* ---------------------------------- entry point ---------------------------------- */

function submitSuggestion_(body) {
  const input = validateSuggestionInput_(body);          // no sheet is touched until the input is valid

  const lock = LockService.getScriptLock();
  try { lock.waitLock(CONFIG.LOCK_WAIT_MS); }
  catch (err) { throw new ApiError("BUSY", "The tracker is busy. Please try again in a moment."); }

  try {
    const ss = getSpreadsheet_();
    const sugEntry = schemaFor_(CONFIG.SUGGESTIONS_SHEET_NAME);
    const sugSheet = suggestSheet_(ss, sugEntry);
    const sugRows = sugEntry ? readSuggestionRows_(sugSheet, sugEntry) : [];
    const si = indexOfHeaders_(sugEntry);

    // 1. Same requestId: replay the original result, never a second row.
    const prior = sugRows.filter(function (r) { return listText_(r[si["Request ID"]]) === input.requestId; })[0];
    if (prior) {
      if (listText_(prior[si["Group ID"]]) !== input.groupId || listText_(prior[si["Type"]]) !== input.type) {
        throw new ApiError("REQUEST_ID_REUSED", "This request ID was already used for a different suggestion. Please reload the page and try again.");
      }
      return suggestionResult_(prior, si, true);
    }

    // 2. The group, its version and the member (read only).
    const group = findGroupForSuggestion_(ss, input.groupId);
    if (!group) throw new ApiError("GROUP_NOT_FOUND", "That research group was not found. Please reload the page and choose again.", { group: "That research group was not found." });
    if (group.version !== input.baseVersion) {
      throw new ApiError("STALE_VERSION", "This group was updated after you opened the form. Please check its current details and submit again.");
    }
    let member = null;
    if (SUGGEST_TYPES[input.type].needsMember) {
      member = group.members.filter(function (m) { return m.memberId === input.targetMemberId; })[0];
      if (!member) throw new ApiError("MEMBER_NOT_FOUND", "That member is not in this group any more. Please reload the page and choose again.", { member: "That member is not in this group." });
    }

    // 3. Rules that depend on the current record.
    checkAgainstRecord_(input, group, member);

    // 4. Duplicates and limits.
    const newValueJson = JSON.stringify({ proposedChange: input.proposedChange, explanation: input.explanation });
    const now = new Date();
    let pendingInGroup = 0, recent = 0, maxNumber = 0;
    sugRows.forEach(function (r) {
      const id = listText_(r[si["Suggestion ID"]]);
      if (SUGGESTION_ID_PATTERN.test(id)) maxNumber = Math.max(maxNumber, Number(id.slice(2)));
      const when = new Date(r[si["Submitted At"]]);
      if (!isNaN(when.getTime()) && now.getTime() - when.getTime() < SUGGEST_LIMITS.RATE_WINDOW_MS) recent++;
      if (listText_(r[si["Group ID"]]) === input.groupId && listText_(r[si["Status"]]) === "PENDING") {
        pendingInGroup++;
        if (listText_(r[si["Type"]]) === input.type && listText_(r[si["Target Member ID"]]) === (input.targetMemberId || "") &&
            sameProposal_(listText_(r[si["New Value"]]), input.proposedChange)) {
          throw new ApiError("DUPLICATE", "This suggestion has already been made and is waiting for review.");
        }
      }
    });
    if (recent >= SUGGEST_LIMITS.RATE_MAX_PER_WINDOW) throw new ApiError("RATE_LIMITED", "Too many suggestions have been sent in the last few minutes. Please try again later.");
    if (pendingInGroup >= SUGGEST_LIMITS.MAX_PENDING_PER_GROUP) throw new ApiError("TOO_MANY_PENDING", "This group already has many suggestions waiting for review. Please try again after they have been reviewed.");

    // 5. Write: one Suggestions row (PENDING) and one ActivityLog row. Nothing else.
    const id = "S-" + String(maxNumber + 1).padStart(5, "0");
    const values = {
      "Suggestion ID": id, "Request ID": input.requestId, "Group ID": input.groupId, "Type": input.type,
      "Target Member ID": input.targetMemberId || "", "Field": SUGGEST_TYPES[input.type].field,
      "Old Value": oldValueJson_(input, group, member), "New Value": newValueJson,
      "Base Version": input.baseVersion, "Status": "PENDING", "Submitted At": now, "Decided At": "", "Decision Note": ""
    };
    const row = headersOf_(sugEntry).map(function (h) { return values[h]; });
    appendRows_(sugSheet, sugEntry, [row]);
    try {
      const logEntry = schemaFor_(CONFIG.LOG_SHEET_NAME), logSheet = ss.getSheetByName(CONFIG.LOG_SHEET_NAME);
      if (logSheet && inspectHeaders_(logSheet, headersOf_(logEntry)).state === "match") {
        appendRows_(logSheet, logEntry, [[now, SUGGEST_LOG_ACTION, id, input.groupId, "", input.type + (input.targetMemberId ? " " + input.targetMemberId : ""), "PENDING"]]);
      }
    } catch (logErr) { console.error("suggest: the suggestion " + id + " was saved but the log row failed: " + logErr); }   // the suggestion itself is saved
    SpreadsheetApp.flush();
    return suggestionResult_(row, indexOfHeaders_(sugEntry), false);
  } finally {
    lock.releaseLock();
  }
}

/* ---------------------------------- validation ---------------------------------- */

const SUGGEST_INVISIBLE = /[​-‏⁠-⁤﻿‪-‮­]/g;
const SUGGEST_CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const SUGGEST_LETTER = /[A-Za-zÀ-ɏ]/;
const SUGGEST_ALNUM = /[A-Za-zÀ-ɏ0-9]/;

function cleanSuggestionText_(v) {
  return String(v).replace(/\r\n?/g, "\n").replace(SUGGEST_INVISIBLE, "").replace(SUGGEST_CONTROL, "")
    .replace(/[   ]/g, " ").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
function oneLineSuggestion_(v) { return cleanSuggestionText_(v).replace(/\s+/g, " "); }

// Returns a clean copy of the input or throws VALIDATION with one message per bad field.
function validateSuggestionInput_(body) {
  const problems = {};
  const bad = function (field, msg) { if (!problems[field]) problems[field] = msg; };
  const str = function (v) { return typeof v === "string" ? v : (v == null ? "" : null); };   // numbers/objects/arrays are not accepted as text
  const plain = function (v) { return typeof v === "string" ? v.trim() : ""; };

  const requestId = str(body.requestId);
  if (requestId === null || !REQUEST_ID_PATTERN.test(requestId)) throw new ApiError("BAD_REQUEST", "The request is not valid. Please reload the page and try again.");

  const type = plain(body.type);
  if (!SUGGEST_TYPES.hasOwnProperty(type)) bad("type", "Select the type of change.");
  const def = SUGGEST_TYPES.hasOwnProperty(type) ? SUGGEST_TYPES[type] : null;

  const groupId = plain(body.groupId);
  if (!GROUP_ID_PATTERN.test(groupId)) bad("group", "Select your research group.");

  const baseVersion = body.baseVersion;
  if (typeof baseVersion !== "number" || !isFinite(baseVersion) || Math.floor(baseVersion) !== baseVersion || baseVersion < 1) {
    throw new ApiError("BAD_REQUEST", "The request is not valid. Please reload the page and try again.");
  }

  const targetMemberId = plain(body.targetMemberId);
  if (def) {
    if (def.needsMember) {
      if (!targetMemberId) bad("member", type === "MEMBER_REMOVE" ? "Select the member to remove." : "Select the member whose details need correcting.");
      else if (!MEMBER_ID_PATTERN.test(targetMemberId)) bad("member", "Select a member from the list.");
    } else if (targetMemberId) {
      bad("member", "This type of change does not name a member.");
    }
    const field = plain(body.field);
    if (field && field !== def.field) bad("type", "The type of change and the field do not match.");
  }

  const rawChange = str(body.proposedChange), rawReason = str(body.explanation);
  const proposedChange = rawChange === null ? "" : cleanSuggestionText_(rawChange);
  const explanation = rawReason === null ? "" : cleanSuggestionText_(rawReason);
  if (rawChange === null) bad("change", "Enter the proposed change.");
  else if (!proposedChange) { if (!def || def.changeRequired) bad("change", "Enter the proposed change."); }
  else if (proposedChange.length < SUGGEST_LIMITS.CHANGE_MIN) bad("change", "The proposed change is too short.");
  else if (proposedChange.length > SUGGEST_LIMITS.CHANGE_MAX) bad("change", "The proposed change is too long (maximum " + SUGGEST_LIMITS.CHANGE_MAX + " characters).");
  else if (!SUGGEST_ALNUM.test(proposedChange)) bad("change", "Please use letters or numbers in the proposed change.");
  else if (type === "MEMBER_ADD" && !SUGGEST_LETTER.test(proposedChange)) bad("change", "Include the new member’s name.");

  if (rawReason === null || !explanation) bad("reason", "Enter a short explanation.");
  else if (explanation.length < SUGGEST_LIMITS.REASON_MIN) bad("reason", "Please explain a little more (at least " + SUGGEST_LIMITS.REASON_MIN + " characters).");
  else if (explanation.length > SUGGEST_LIMITS.REASON_MAX) bad("reason", "The explanation is too long (maximum " + SUGGEST_LIMITS.REASON_MAX + " characters).");
  else if (!SUGGEST_LETTER.test(explanation)) bad("reason", "Please explain in words.");

  if (Object.keys(problems).length) throw new ApiError("VALIDATION", "Please check the form and try again.", problems);
  return { requestId: requestId, type: type, groupId: groupId, baseVersion: baseVersion, targetMemberId: targetMemberId, proposedChange: proposedChange, explanation: explanation };
}

// Rules that need the current record (the browser checks the same, but only the server's check counts).
function checkAgainstRecord_(input, group, member) {
  const fail = function (field, msg) { throw new ApiError("VALIDATION", "Please check the form and try again.", (function () { const o = {}; o[field] = msg; return o; })()); };
  const same = function (a, b) { return oneLineSuggestion_(a).toLowerCase() === oneLineSuggestion_(b).toLowerCase(); };
  if (input.type === "TOPIC" && same(input.proposedChange, group.topic)) fail("change", "This is the same as the current research topic.");
  if (input.type === "COMMENT" && same(input.proposedChange, group.comments)) fail("change", "This is the same as the current group comments.");
  if (input.type === "MEMBER_ADD") {
    const squashed = input.proposedChange.replace(/\s+/g, "").toLowerCase();
    const dup = group.members.filter(function (m) { const r = oneLineSuggestion_(m.regNo).replace(/\s+/g, "").toLowerCase(); return r && squashed.indexOf(r) !== -1; })[0];
    if (dup) fail("change", "That registration number is already in this group (" + (oneLineSuggestion_(dup.name) || "a member") + ").");
  }
}

function sameProposal_(storedNewValueJson, proposedChange) {
  try { return oneLineSuggestion_(JSON.parse(storedNewValueJson).proposedChange || "").toLowerCase() === oneLineSuggestion_(proposedChange).toLowerCase(); }
  catch (ignore) { return false; }
}

/* ---------------------------------- reading (never writing) ---------------------------------- */

function suggestSheet_(ss, entry) {
  const sheet = ss.getSheetByName(entry.name);
  const state = sheet ? inspectHeaders_(sheet, headersOf_(entry)).state : "missing";
  if (state !== "match") {
    console.error("suggest: tab '" + entry.name + "' is " + state + " (run Set up / verify database).");
    throw new ApiError("DATABASE_UNAVAILABLE", "Suggestions cannot be saved right now. Please tell the tracker owner.");
  }
  return sheet;
}

function readSuggestionRows_(sheet, entry) {
  const last = sheet.getLastRow();
  return last < 2 ? [] : sheet.getRange(2, 1, last - 1, entry.columns.length).getValues();
}

// The current group (with its ACTIVE members) from ResearchGroups and Members. Reads only.
function findGroupForSuggestion_(ss, groupId) {
  const gEntry = schemaFor_(CONFIG.GROUPS_SHEET_NAME), mEntry = schemaFor_(CONFIG.MEMBERS_SHEET_NAME);
  let gRows, mRows;
  try { gRows = readValidatedTab_(ss, gEntry); mRows = readValidatedTab_(ss, mEntry); }
  catch (err) { throw new ApiError("DATABASE_UNAVAILABLE", "Suggestions cannot be saved right now. Please tell the tracker owner."); }
  const gi = indexOfHeaders_(gEntry), mi = indexOfHeaders_(mEntry);
  const row = gRows.filter(function (r) { return listText_(r[gi["Group ID"]]) === groupId; })[0];
  if (!row) return null;
  const members = mRows.filter(function (r) { return listText_(r[mi["Group ID"]]) === groupId && listText_(r[mi["Active"]]).toUpperCase() === "TRUE"; })
    .map(function (r) { return { memberId: listText_(r[mi["Member ID"]]), name: listText_(r[mi["Name"]]), regNo: listText_(r[mi["Reg No"]]) }; });
  return {
    groupId: groupId, version: Number(row[gi["Version"]]) || 1, topic: listText_(row[gi["Topic"]]), comments: listText_(row[gi["Group Comments"]]),
    supervisor: { name: listText_(row[gi["Supervisor Name"]]), email: listText_(row[gi["Supervisor Email"]]), phone: listText_(row[gi["Supervisor Phone"]]) },
    members: members
  };
}

function oldValueJson_(input, group, member) {
  switch (input.type) {
    case "TOPIC": return JSON.stringify({ topic: group.topic });
    case "COMMENT": return JSON.stringify({ comments: group.comments });
    case "SUPERVISOR": return JSON.stringify(group.supervisor);
    case "MEMBER_REMOVE": case "MEMBER_CORRECT": return JSON.stringify({ memberId: member.memberId, name: member.name, regNo: member.regNo });
    default: return "";                                   // MEMBER_ADD: there is nothing to replace
  }
}

function suggestionResult_(row, idx, replayed) {
  const when = new Date(row[idx["Submitted At"]]);
  return {
    ok: true, suggestionId: listText_(row[idx["Suggestion ID"]]), status: listText_(row[idx["Status"]]) || "PENDING",
    submittedAt: isNaN(when.getTime()) ? "" : isoUtc_(when), groupId: listText_(row[idx["Group ID"]]), replayed: !!replayed
  };
}
