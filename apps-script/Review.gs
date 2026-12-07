/**
 * Research Details Tracker — Step 7B: PROTECTED APPROVER DASHBOARD DATA (POST actions "approverList" and "approverDetail").
 * Add this file to the same Apps Script project as Code.gs, Approver.gs, List.gs, Suggest.gs, Track.gs and Migration*.gs, replace
 * Code.gs with the Step 7B version, then redeploy the web app (Deploy → Manage deployments → Edit → New version).
 *
 *   POST { action:"approverList",   token }
 *   → { ok:true, generatedAt, pendingTotal, truncated,
 *       suggestions:[ { suggestionId, groupId, groupTopic, type, submittedAt, status:"PENDING" } ],      oldest first (review queue)
 *       approvedUnappliedTotal, approvedUnapplied:[ same six fields, status:"APPROVED" ] | null }          Step 12B4 (see below)
 *
 *   POST { action:"approverDetail", token, suggestionId }
 *   → { ok:true, generatedAt, suggestion:{ suggestionId, groupId, groupTopic, type, status, submittedAt, baseVersion, currentVersion,
 *         needsFreshReview, proposedChange, explanation, current:[{label,value}], atSubmission:[{label,value}] } }
 *
 *   Any other reply is an error: UNAUTHORIZED (missing, malformed, expired or logged-out token), BAD_REQUEST, NOT_FOUND,
 *   DATABASE_UNAVAILABLE.
 *
 * SECURITY RULES (do not weaken)
 *   1. approverRequireToken_(body.token) is the FIRST statement of every action in this file, before any sheet is opened. Without a
 *      valid token no sheet is read and no suggestion data of any kind is returned (not even a count).
 *   2. POST only. Neither action exists in doGet, so a token or suggestion data can never be in a URL, browser history or request log.
 *   3. Nothing is cached. The public list cache (List.gs) is not used or filled here, so approver data cannot be served to anyone else.
 *   3b. Step 12B4: "approved but not applied" = Status APPROVED, a type Apply.gs can apply, and NO SUGGESTION_APPLIED row in ActivityLog
 *      (the same marker Apply.gs uses). The log is only READ, to look for that marker; none of its text is returned. If the log cannot be
 *      read, approvedUnapplied is null (the page says it could not check) and the pending queue still works. Detail adds "applied" (true / false / null).
 *   4. READ ONLY. This file never writes to any sheet, takes no lock, and cannot change a Status, a group or a member. Approve / reject
 *      is Step 9 ("decide" still answers NOT_IMPLEMENTED).
 *   5. Every request must be checked again by the server. Hiding or showing the dashboard in the browser is not security.
 *
 * WHAT IS RETURNED THAT THE PUBLIC TRACKER (Track.gs) DELIBERATELY HIDES: the proposed change and the explanation (the Suggestions
 * "New Value"), what the group's record holds NOW (read from ResearchGroups / Members, not just the stored "Old Value"), what it held when
 * the suggestion was made, and whether the group's Version still equals the suggestion's Base Version ("needs fresh review").
 * Never returned: Request ID, Decision Note, Config, ActivityLog, Form Responses 1, or any member / group not named by the suggestion
 * (apart from the member names of the group, shown only for MEMBER_ADD so the approver can see who is already in the group).
 */

const REVIEW_LIST_MAX = 300;              // the oldest 300 pending are listed; pendingTotal always counts every valid pending row
const REVIEW_TOPIC_MAX = 160;             // the list shows only a label; the detail has the full text
const REVIEW_TEXT_MAX = 2000;
const REVIEW_INVISIBLE = /[​-‏⁠-⁤﻿‪-‮­]/g;

/* ------------------------------ approverList ------------------------------ */

function approverList_(body) {
  approverRequireToken_(body && body.token);                         // 1. FIRST, before anything is read

  const data = reviewLoad_();
  const applied = reviewAppliedIds_();                               // Step 12B4: null if the ActivityLog cannot be read
  const items = [], waiting = [];
  let pendingTotal = 0;
  const row = function (s) {
    return {
      suggestionId: s.id, groupId: s.groupId, groupTopic: data.groups.hasOwnProperty(s.groupId) ? reviewClean_(data.groups[s.groupId].topic, REVIEW_TOPIC_MAX, true) : "",
      type: s.type, submittedAt: s.submittedAt, status: s.status
    };
  };
  data.suggestions.forEach(function (s) {
    if (s.status === "PENDING") { pendingTotal++; items.push(row(s)); }
    else if (applied && s.status === "APPROVED" && APPLY_TYPES.indexOf(s.type) !== -1 && !applied.hasOwnProperty(s.id)) waiting.push(row(s));
  });
  const oldestFirst = function (a, b) {                              // oldest first; same time: lower number first; no date: last
    if (a.submittedAt !== b.submittedAt) return a.submittedAt === "" ? 1 : b.submittedAt === "" ? -1 : a.submittedAt < b.submittedAt ? -1 : 1;
    return Number(a.suggestionId.slice(2)) - Number(b.suggestionId.slice(2));
  };
  items.sort(oldestFirst);
  waiting.sort(oldestFirst);
  return {
    ok: true, generatedAt: isoUtc_(new Date()), pendingTotal: pendingTotal, truncated: items.length > REVIEW_LIST_MAX, suggestions: items.slice(0, REVIEW_LIST_MAX),
    approvedUnappliedTotal: applied ? waiting.length : null, approvedUnapplied: applied ? waiting.slice(0, REVIEW_LIST_MAX) : null
  };
}

/* ----------------------------- approverDetail ------------------------------ */

function approverDetail_(body) {
  approverRequireToken_(body && body.token);                         // 1. FIRST, before anything is read

  const id = body && typeof body.suggestionId === "string" ? body.suggestionId.trim() : "";
  if (!SUGGESTION_ID_PATTERN.test(id)) throw new ApiError("BAD_REQUEST", "That is not a valid suggestion ID.");

  const data = reviewLoad_();
  const s = data.suggestions.filter(function (x) { return x.id === id; })[0];
  if (!s) throw new ApiError("NOT_FOUND", "That suggestion could not be found.");

  const group = data.groups.hasOwnProperty(s.groupId) ? data.groups[s.groupId] : null;
  const member = s.targetMemberId && data.members.hasOwnProperty(s.targetMemberId) && data.members[s.targetMemberId].groupId === s.groupId ? data.members[s.targetMemberId] : null;
  const needsFreshReview = !group || group.version !== s.baseVersion;

  return {
    ok: true, generatedAt: isoUtc_(new Date()),
    suggestion: {
      suggestionId: s.id, groupId: s.groupId, groupTopic: group ? reviewClean_(group.topic, REVIEW_TOPIC_MAX, true) : "",
      type: s.type, status: s.status, submittedAt: s.submittedAt,
      baseVersion: s.baseVersion, currentVersion: group ? group.version : null, needsFreshReview: needsFreshReview,
      groupMissing: !group,
      applied: s.status === "APPROVED" ? reviewAppliedFlag_(s.id) : null,
      proposedChange: s.proposedChange, explanation: s.explanation,
      current: reviewCurrent_(s, group, member, data), atSubmission: reviewAtSubmission_(s)
    }
  };
}

/* ------------------------------- reading ---------------------------------- */

// Step 12B4: the Suggestion IDs that have a SUGGESTION_APPLIED row in ActivityLog (the marker Apply.gs writes). READ ONLY. Returns null if the log cannot be read.
function reviewAppliedIds_() {
  try {
    const entry = schemaFor_(CONFIG.LOG_SHEET_NAME);
    const rows = readValidatedTab_(getSpreadsheet_(), entry);
    const li = indexOfHeaders_(entry), out = {};
    rows.forEach(function (r) { if (listText_(r[li["Action"]]) === APPLY_LOG_ACTION) out[listText_(r[li["Suggestion ID"]])] = true; });
    return out;
  } catch (err) {
    console.error("approver review: ActivityLog could not be read for the applied check: " + (err && err.message ? err.message : err));
    return null;
  }
}
function reviewAppliedFlag_(id) { const a = reviewAppliedIds_(); return a ? a.hasOwnProperty(id) : null; }

// Reads Suggestions, ResearchGroups and Members (read only; headers checked). Called only AFTER the token has been accepted.
function reviewLoad_() {
  const ss = getSpreadsheet_();
  const sugEntry = schemaFor_(CONFIG.SUGGESTIONS_SHEET_NAME), groupsEntry = schemaFor_(CONFIG.GROUPS_SHEET_NAME), membersEntry = schemaFor_(CONFIG.MEMBERS_SHEET_NAME);
  let sugRows, groupRows, memberRows;
  try {
    sugRows = readValidatedTab_(ss, sugEntry);
    groupRows = readValidatedTab_(ss, groupsEntry);
    memberRows = readValidatedTab_(ss, membersEntry);
  } catch (err) {
    console.error("approver review: " + (err && err.message ? err.message : err));
    throw new ApiError("DATABASE_UNAVAILABLE", "Suggestions cannot be shown right now. Please tell the tracker owner.");
  }
  const si = indexOfHeaders_(sugEntry), gi = indexOfHeaders_(groupsEntry), mi = indexOfHeaders_(membersEntry);

  const groups = {};
  groupRows.forEach(function (r) {
    const id = listText_(r[gi["Group ID"]]);
    if (!id || groups.hasOwnProperty(id)) return;
    groups[id] = {
      topic: listText_(r[gi["Topic"]]), comments: listText_(r[gi["Group Comments"]]), version: Number(r[gi["Version"]]) || 1,
      leader: { name: listText_(r[gi["Leader Name"]]), email: listText_(r[gi["Leader Email"]]), phone: listText_(r[gi["Leader Phone"]]) },
      supervisor: { name: listText_(r[gi["Supervisor Name"]]), email: listText_(r[gi["Supervisor Email"]]), phone: listText_(r[gi["Supervisor Phone"]]), status: listText_(r[gi["Supervisor Status"]]) },
      members: []
    };
  });
  const members = {};
  memberRows.forEach(function (r) {
    const id = listText_(r[mi["Member ID"]]);
    if (!id || members.hasOwnProperty(id)) return;
    const m = { memberId: id, groupId: listText_(r[mi["Group ID"]]), name: listText_(r[mi["Name"]]), regNo: listText_(r[mi["Reg No"]]),
      active: listText_(r[mi["Active"]]).toUpperCase() === "TRUE", position: Number(r[mi["Position"]]) || 0 };
    members[id] = m;
    if (m.active && groups.hasOwnProperty(m.groupId)) groups[m.groupId].members.push(m);
  });
  Object.keys(groups).forEach(function (k) { groups[k].members.sort(function (a, b) { return a.position - b.position || (a.memberId < b.memberId ? -1 : 1); }); });

  const seen = {};
  const suggestions = [];
  let skipped = 0;
  sugRows.forEach(function (r) {
    const id = listText_(r[si["Suggestion ID"]]);
    const status = listText_(r[si["Status"]]).toUpperCase();
    if (!SUGGESTION_ID_PATTERN.test(id) || seen[id] || SUGGESTION_STATUSES.indexOf(status) === -1) { if (id || status) skipped++; return; }
    seen[id] = true;
    const type = listText_(r[si["Type"]]);
    const when = new Date(r[si["Submitted At"]]);
    const proposal = reviewParseProposal_(r[si["New Value"]], type);
    suggestions.push({
      id: id, groupId: listText_(r[si["Group ID"]]), type: SUGGESTION_TYPES.indexOf(type) === -1 ? "OTHER" : type, status: status,
      targetMemberId: listText_(r[si["Target Member ID"]]), field: listText_(r[si["Field"]]), oldValue: listText_(r[si["Old Value"]]),
      baseVersion: Number(r[si["Base Version"]]) || 0, submittedAt: isNaN(when.getTime()) ? "" : isoUtc_(when),
      proposedChange: proposal.proposedChange, explanation: proposal.explanation
    });
  });
  if (skipped) console.error("approver review: " + skipped + " row(s) left out (bad Suggestion ID, duplicate ID or unknown Status). Run the integrity check.");
  return { suggestions: suggestions, groups: groups, members: members };
}

/* ------------------------------- shaping ---------------------------------- */

// Stage 4: when "details" is stored, the text shown is rebuilt from it, so the approver sees exactly what Apply.gs would write.
// "New Value" is JSON {"proposedChange","explanation"} (Suggest.gs). A cell that is not that JSON is shown as the proposed change as it is.
function reviewParseProposal_(raw, type) {
  const text = String(raw == null ? "" : raw);
  try {
    const o = JSON.parse(text);
    if (o && typeof o === "object" && !Array.isArray(o)) {
      let proposed = o.proposedChange;
      if (o.hasOwnProperty("details")) {
        const checked = suggestCheckDetails_(type, o.details);
        proposed = Object.keys(checked.problems).length ? "The details stored with this suggestion cannot be read, so it cannot be applied." : suggestSummary_(type, checked.details);
      }
      return { proposedChange: reviewClean_(proposed, REVIEW_TEXT_MAX, false), explanation: reviewClean_(o.explanation, REVIEW_TEXT_MAX, false) };
    }
  } catch (ignore) { /* fall through */ }
  return { proposedChange: reviewClean_(text, REVIEW_TEXT_MAX, false), explanation: "" };
}

// What the record holds NOW, as label/value lines for display.
function reviewCurrent_(s, group, member, data) {
  if (!group) return [{ label: "Research group", value: "This research group is no longer in the record." }];
  switch (s.type) {
    case "TOPIC": return [{ label: "Topic", value: reviewClean_(group.topic, REVIEW_TEXT_MAX, true) }];
    case "COMMENT": return [{ label: "Group comments", value: reviewClean_(group.comments, REVIEW_TEXT_MAX, false) }];
    case "SUPERVISOR": return reviewSupervisorLines_(group.supervisor);
    case "LEADER_CONTACT": return [{ label: "Team Leader", value: reviewClean_(group.leader.name, 200, true) }].concat(reviewContactLines_(group.leader));
    case "MEMBER_REMOVE": case "MEMBER_CORRECT": case "MEMBER_NAME": case "MEMBER_REG":
      if (!member) return [{ label: "Member", value: "This member is not in the group's record." }];
      return [{ label: "Name", value: reviewClean_(member.name, 200, true) }, { label: "Reg. number", value: reviewClean_(member.regNo, 100, true) },
              { label: "Status", value: member.active ? "Active member" : "Already removed" }];
    case "MEMBER_ADD":
      return [{ label: "Current members", value: group.members.map(function (m, i) { return (i + 1) + ". " + reviewClean_(m.name, 200, true) + (m.regNo ? " (" + reviewClean_(m.regNo, 100, true) + ")" : ""); }).join("\n") }];
    default: return [];
  }
}

// What it held when the suggestion was made (the stored Old Value, which the server itself wrote at that time).
function reviewAtSubmission_(s) {
  if (!s.oldValue) return [];
  let o;
  try { o = JSON.parse(s.oldValue); } catch (ignore) { return []; }
  if (!o || typeof o !== "object" || Array.isArray(o)) return [];
  switch (s.type) {
    case "TOPIC": return [{ label: "Topic", value: reviewClean_(o.topic, REVIEW_TEXT_MAX, true) }];
    case "COMMENT": return [{ label: "Group comments", value: reviewClean_(o.comments, REVIEW_TEXT_MAX, false) }];
    case "SUPERVISOR": return reviewSupervisorLines_(o);
    case "LEADER_CONTACT": return reviewContactLines_(o);
    case "MEMBER_REMOVE": case "MEMBER_CORRECT": case "MEMBER_NAME": case "MEMBER_REG":
      return [{ label: "Name", value: reviewClean_(o.name, 200, true) }, { label: "Reg. number", value: reviewClean_(o.regNo, 100, true) }];
    default: return [];
  }
}

function reviewContactLines_(c) {
  c = c || {};
  return [{ label: "Phone", value: reviewClean_(c.phone, 100, true) }, { label: "Email", value: reviewClean_(c.email, 200, true) }];
}

function reviewSupervisorLines_(sup) {
  sup = sup || {};
  return [{ label: "Name", value: reviewClean_(sup.name, 200, true) }, { label: "Email", value: reviewClean_(sup.email, 200, true) },
          { label: "Phone", value: reviewClean_(sup.phone, 100, true) }, { label: "Status", value: reviewClean_(sup.status, 100, true) }];
}

// Text for display: invisible characters removed, line breaks kept (unless oneLine), cut at max.
function reviewClean_(v, max, oneLine) {
  let t = String(v == null ? "" : v).replace(REVIEW_INVISIBLE, "").replace(/\r\n?/g, "\n");
  t = oneLine ? t.replace(/\s+/g, " ") : t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n");
  t = t.trim();
  return t.length > max ? t.slice(0, max - 1).trim() + "…" : t;
}
