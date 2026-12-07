/**
 * Research Details Tracker — Step 6C: SUGGESTION TRACKING (public, read only: GET action "suggestions").
 * Add this file to the same Apps Script project as Code.gs, List.gs, Suggest.gs and Migration*.gs, replace Code.gs with the
 * Step 6C version, then redeploy the web app (Deploy → Manage deployments → Edit → New version).
 *
 *   GET <web-app-url>?action=suggestions
 *   → { ok:true, generatedAt, counts:{ total, pending, approved, rejected }, truncated,
 *       suggestions:[ { suggestionId, groupId, groupTopic, type, submittedAt, status } ] }      newest first
 *   → { ok:false, error:{ code:"DATABASE_UNAVAILABLE", message } }                                 never partial data
 *
 * READ ONLY. This code never writes to any sheet. It reads "Suggestions" (to list) and "ResearchGroups" (only to show the
 * group's topic, which the public dashboard already shows).
 *
 * Exactly six facts per suggestion leave the server: Suggestion ID, Group ID, the group's topic (display only), the Type,
 * the Submitted At time and the Status. It NEVER returns: Request ID, Target Member ID, Field, Old Value, New Value (the
 * proposed change and the explanation), Base Version, Decided At, Decision Note, ActivityLog, Config, Members or
 * "Form Responses 1". The form collects no identity, so there is no "my suggestions" filter: the list is public like the
 * dashboard, and for that reason it holds no suggestion text.
 *
 * Statuses are shown as stored (PENDING, APPROVED, REJECTED). Nothing in this file can set or change a status.
 * A row with a missing/invalid Suggestion ID or an unknown Status is left out (the integrity check reports it) and noted in the log.
 */

const TRACK_MAX_ROWS = 300;           // newest 300 are returned; counts always cover every valid row
const TRACK_TOPIC_MAX = 160;          // the topic is only a label; the dashboard has the full text

function listSuggestions_() {
  const ss = getSpreadsheet_();
  const sugEntry = schemaFor_(CONFIG.SUGGESTIONS_SHEET_NAME);
  const groupsEntry = schemaFor_(CONFIG.GROUPS_SHEET_NAME);
  let sugRows, groupRows;
  try {
    sugRows = readValidatedTab_(ss, sugEntry);
    groupRows = readValidatedTab_(ss, groupsEntry);
  } catch (err) {
    console.error("suggestions: " + (err && err.message ? err.message : err));
    throw new ApiError("DATABASE_UNAVAILABLE", "Suggestions cannot be shown right now. Please tell the tracker owner.");
  }
  const si = indexOfHeaders_(sugEntry), gi = indexOfHeaders_(groupsEntry);

  const topics = {};
  groupRows.forEach(function (r) { topics[listText_(r[gi["Group ID"]])] = trackTopic_(r[gi["Topic"]]); });

  const counts = { total: 0, pending: 0, approved: 0, rejected: 0 };
  const seen = {};
  const items = [];
  let skipped = 0;
  sugRows.forEach(function (r) {
    const id = listText_(r[si["Suggestion ID"]]);
    const status = listText_(r[si["Status"]]).toUpperCase();
    if (!SUGGESTION_ID_PATTERN.test(id) || seen[id] || SUGGESTION_STATUSES.indexOf(status) === -1) { if (id || status) skipped++; return; }
    seen[id] = true;
    const type = listText_(r[si["Type"]]);
    const when = new Date(r[si["Submitted At"]]);
    const groupId = listText_(r[si["Group ID"]]);
    counts.total++; counts[status.toLowerCase()]++;
    items.push({
      suggestionId: id, groupId: groupId, groupTopic: topics.hasOwnProperty(groupId) ? topics[groupId] : "",
      type: SUGGESTION_TYPES.indexOf(type) === -1 ? "OTHER" : type,
      submittedAt: isNaN(when.getTime()) ? "" : isoUtc_(when), status: status
    });
  });
  if (skipped) console.error("suggestions: " + skipped + " row(s) left out (bad Suggestion ID, duplicate ID or unknown Status). Run the integrity check.");

  items.sort(function (a, b) {                              // newest first; same time: higher number first; no date: last
    if (a.submittedAt !== b.submittedAt) return a.submittedAt === "" ? 1 : b.submittedAt === "" ? -1 : a.submittedAt < b.submittedAt ? 1 : -1;
    return Number(b.suggestionId.slice(2)) - Number(a.suggestionId.slice(2));
  });
  return {
    ok: true, generatedAt: isoUtc_(new Date()), counts: counts,
    truncated: items.length > TRACK_MAX_ROWS, suggestions: items.slice(0, TRACK_MAX_ROWS)
  };
}

function trackTopic_(v) {
  const t = String(v == null ? "" : v).replace(/[​-‏⁠-⁤﻿‪-‮­]/g, "").replace(/\s+/g, " ").trim();
  return t.length > TRACK_TOPIC_MAX ? t.slice(0, TRACK_TOPIC_MAX - 1).trim() + "…" : t;
}
