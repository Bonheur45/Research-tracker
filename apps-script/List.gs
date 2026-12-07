/**
 * Research Details Tracker — Step 5: PUBLIC READ of the approved research groups (action=list).
 * Add this file to the same Apps Script project as Code.gs (Migration.gs / MigrationData.gs stay as they are).
 *
 *   GET <web-app-url>?action=list
 *   → { ok:true, generatedAt, counts:{groups,members},
 *       groups:[{ groupId, leader{name,email,phone,regNo}, topic, supervisor{name,email,phone,status}, comments,
 *                 version, members:[{memberId,name,regNo,isLeader,position}] }] }
 *
 * READ ONLY. This code never writes to any sheet. It reads only "ResearchGroups", "Members", "Suggestions" (status counts) and "Config" (readiness rows).
 * It never returns: the Original … Text columns, Source Row, timestamps, Suggestions, ActivityLog or Config,
 * and never the contents of "Form Responses 1".
 *
 * Only members with Active = TRUE are returned, ordered by Position. Groups are ordered by Group ID.
 *
 * Stage 2 (additive: every field above is unchanged, so the existing page keeps working). Each group also carries
 *   label              "Group 3" (friendly name derived from the permanent Group ID; the ID is never changed)
 *   memberCount        number of ACTIVE members
 *   pendingSuggestions number of suggestions with Status PENDING for the group (a count only; no suggestion text, same
 *                      facts the public "suggestions" action already shows)
 *   readiness          { status: "READY" | "UNREADY" } set ONLY by the authorized approver (apps-script/Readiness.gs, POST action
 *                      "setReadiness"). It is NEVER worked out from the group's data: missing information, incomplete records or
 *                      duplicate registration numbers have no effect on it. A group is READY only if the Config tab holds the row
 *                      "readiness:<Group ID>" with the exact value READY; no row (the starting state of every group), any other value, or
 *                      a repeated row means UNREADY.
 * and the reply has a `summary` { pendingSuggestions, readiness: { READY, UNREADY } }. `counts` is unchanged.
 * The headers of every tab read (ResearchGroups, Members, Suggestions, Config) are checked first; if a header is wrong the reply is an error, never partial data.
 * The reply is cached for LIST_CACHE_SECONDS, so a change in the sheet can take up to that long to appear.
 */

const LIST_CACHE_SECONDS = 60;
const LIST_CACHE_KEY = "list_v2";
const LIST_CACHE_MAX_CHARS = 90000;       // CacheService limit is 100 KB per value; larger replies are simply not cached

// Readiness is a decision by the approver, stored as one Config row per group: Key "readiness:RG-0003", Value "READY" or "UNREADY".
const READINESS_KEY_PREFIX = "readiness:";
const READINESS_VALUES = ["READY", "UNREADY"];

function listGroups_() {
  const cached = readListCache_();
  if (cached) return cached;

  const ss = getSpreadsheet_();
  const groupsEntry = schemaFor_(CONFIG.GROUPS_SHEET_NAME);
  const membersEntry = schemaFor_(CONFIG.MEMBERS_SHEET_NAME);
  const groupRows = readValidatedTab_(ss, groupsEntry);
  const memberRows = readValidatedTab_(ss, membersEntry);
  const sugEntry = schemaFor_(CONFIG.SUGGESTIONS_SHEET_NAME);
  const sugRows = readValidatedTab_(ss, sugEntry);
  const cfgEntry = schemaFor_(CONFIG.CONFIG_SHEET_NAME);
  const readyIds = readyGroupIds_(readValidatedTab_(ss, cfgEntry));       // groups the approver has marked READY (everything else is UNREADY)

  const gi = indexOfHeaders_(groupsEntry);
  const mi = indexOfHeaders_(membersEntry);
  const byId = {};
  const groups = [];

  groupRows.forEach(function (r) {
    const id = listText_(r[gi["Group ID"]]);
    if (!id || byId[id]) return;                       // blank or duplicate ID: skip (the integrity check reports it)
    const g = {
      groupId: id,
      label: groupLabel_(id),
      groupLabel: groupLabel_(id),
      groupNumber: Number((/^RG-0*(\d+)$/.exec(id) || [])[1]) || null,
      memberCount: 0,
      pendingSuggestions: 0,
      readiness: { status: readyIds[id] ? "READY" : "UNREADY" },
      leader: {
        name: listText_(r[gi["Leader Name"]]), email: listText_(r[gi["Leader Email"]]),
        phone: listText_(r[gi["Leader Phone"]]), regNo: listText_(r[gi["Leader Reg No"]])
      },
      topic: listText_(r[gi["Topic"]]),
      supervisor: {
        name: listText_(r[gi["Supervisor Name"]]), email: listText_(r[gi["Supervisor Email"]]),
        phone: listText_(r[gi["Supervisor Phone"]]), status: listText_(r[gi["Supervisor Status"]])
      },
      comments: listText_(r[gi["Group Comments"]]),
      version: Number(r[gi["Version"]]) || 1,
      members: []
    };
    byId[id] = g;
    groups.push(g);
  });

  memberRows.forEach(function (r) {
    if (listText_(r[mi["Active"]]).toUpperCase() !== "TRUE") return;     // removed members stay in the sheet but are not shown
    const g = byId[listText_(r[mi["Group ID"]])];
    if (!g) return;                                                      // orphan member: never shown
    g.members.push({
      memberId: listText_(r[mi["Member ID"]]), name: listText_(r[mi["Name"]]), regNo: listText_(r[mi["Reg No"]]),
      isLeader: listText_(r[mi["Is Leader"]]).toUpperCase() === "TRUE",
      position: Number(r[mi["Position"]]) || 0
    });
  });

  const si = indexOfHeaders_(sugEntry);
  let pendingTotal = 0;
  sugRows.forEach(function (r) {
    if (listText_(r[si["Status"]]).toUpperCase() !== "PENDING") return;
    const g = byId[listText_(r[si["Group ID"]])];
    if (!g) return;                                                      // a suggestion for an unknown group is not counted
    g.pendingSuggestions++; pendingTotal++;
  });

  let memberCount = 0;
  const readinessTotals = { READY: 0, UNREADY: 0 };
  groups.forEach(function (g) {
    g.members.sort(function (a, b) { return a.position - b.position || (a.memberId < b.memberId ? -1 : 1); });
    memberCount += g.members.length;
    g.memberCount = g.members.length;
    g.ready = g.readiness.status === "READY";                            // same facts as readiness / pendingSuggestions
    g.pendingCount = g.pendingSuggestions;
    readinessTotals[g.readiness.status]++;                               // status was set from the approver's decision above, never from the data
  });
  groups.sort(function (a, b) { return a.groupId < b.groupId ? -1 : a.groupId > b.groupId ? 1 : 0; });

  const payload = {
    ok: true, generatedAt: isoUtc_(new Date()),
    counts: { groups: groups.length, members: memberCount },
    summary: { pendingSuggestions: pendingTotal, readiness: readinessTotals },
    groups: groups
  };
  writeListCache_(payload);
  return payload;
}

/* Friendly name from the permanent Group ID: RG-0003 -> "Group 3". Display only; never stored, the ID is unchanged. */
function groupLabel_(groupId) {
  const m = /^RG-0*(\d+)$/.exec(String(groupId));
  return m ? "Group " + m[1] : String(groupId);
}

/* The approver's readiness decisions, from the Config rows (`rows` = every data row of Config, [Key, Value]). Returns { "RG-0003": true, ... } for the
 * groups that are READY. Fail-safe: a group is READY only when it has exactly ONE "readiness:<Group ID>" row whose value is exactly READY. No row, any other
 * value (also "ready", "yes", blank) or a repeated row (even if both say READY) leaves the group UNREADY. Reads nothing else; nothing about the group's data
 * (topic, members, contacts, registration numbers) is looked at. */
function readyGroupIds_(rows) {
  const seen = {}, ready = {};
  rows.forEach(function (r) {
    const key = listText_(r[0]);
    if (key.indexOf(READINESS_KEY_PREFIX) !== 0) return;
    const id = key.slice(READINESS_KEY_PREFIX.length);
    seen[id] = (seen[id] || 0) + 1;
    if (listText_(r[1]) === "READY") ready[id] = true;
  });
  Object.keys(ready).forEach(function (id) { if (seen[id] !== 1) delete ready[id]; });
  return ready;
}

/* Removes the cached list so the next read shows a change at once (used after a write that changes what the list shows). Never throws. */
function clearListCache_() {
  try { if (typeof CacheService !== "undefined") CacheService.getScriptCache().remove(LIST_CACHE_KEY); }
  catch (ignore) { console.error("the list cache could not be cleared; it expires by itself within a minute."); }
}

/* Reads every data row of a tab after checking that row 1 is EXACTLY the expected headers. Never writes. */
function readValidatedTab_(ss, entry) {
  const sheet = ss.getSheetByName(entry.name);
  if (!sheet) throw listUnavailable_("Tab '" + entry.name + "' is missing.");
  const check = inspectHeaders_(sheet, headersOf_(entry));
  if (check.state !== "match") {                         // "mismatch", or "blank" = never set up (no header row)
    throw listUnavailable_("Tab '" + entry.name + "' " + (check.state === "blank" ? "has no header row (run Set up / verify database)." : "has unexpected headers: " + check.problems.join("; ")));
  }
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];                            // headers only: a valid, empty database
  return sheet.getRange(2, 1, lastRow - 1, entry.columns.length).getValues();
}

function listUnavailable_(detail) {
  console.error("list: " + detail);                    // the technical detail stays in the Apps Script log
  return new ApiError("DATABASE_UNAVAILABLE", "The research data cannot be read right now. Please tell the tracker owner.");
}

function indexOfHeaders_(entry) {
  const out = {};
  headersOf_(entry).forEach(function (h, i) { out[h] = i; });
  return out;
}

function listText_(v) { return String(v == null ? "" : v).trim(); }

/* ---- short cache (optional: skipped silently if CacheService is unavailable or fails) ---- */

function readListCache_() {
  try {
    if (typeof CacheService === "undefined") return null;
    const hit = CacheService.getScriptCache().get(LIST_CACHE_KEY);
    return hit ? JSON.parse(hit) : null;
  } catch (ignore) { return null; }
}

function writeListCache_(payload) {
  try {
    if (typeof CacheService === "undefined") return;
    const json = JSON.stringify(payload);
    if (json.length <= LIST_CACHE_MAX_CHARS) CacheService.getScriptCache().put(LIST_CACHE_KEY, json, LIST_CACHE_SECONDS);
  } catch (ignore) { /* a cache failure never breaks the list */ }
}
