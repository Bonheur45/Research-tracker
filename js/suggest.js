/*
 * suggest.js — the "Suggest a Change" form. Depends on dashboard.js (UI, Dashboard) and, from Step 6B, api.js.
 *
 * Step 6A: the form and its validation. The visitor picks a research group and a type of change, enters the proposed change
 *   and a short explanation. Everything is validated here for the visitor's convenience; the server validates again (Suggest.gs).
 * Step 6B: a valid form is sent with Api.submitSuggestion(payload) and saved on the server as a PENDING suggestion. The visitor sees
 *   "Suggestion submitted" with the Suggestion ID, or a clear error with their answers kept. The page never changes a group record.
 *
 * The payload (buildPayload) is what is posted:
 *   { type, groupId, baseVersion, targetMemberId, field, details, proposedChange, explanation, requestId }
 *   type  MEMBER_ADD | MEMBER_REMOVE | MEMBER_CORRECT | TOPIC | SUPERVISOR | COMMENT | LEADER_CONTACT
 *   details      Stage 4: one value per box ({topic} / {comment} / {name,email,phone} / {phone,email} / {name,regNo} / {}); blank boxes left out
 *   proposedChange  a readable summary of details; only a backend older than Stage 4 reads it
 *   baseVersion  the group's Version when the visitor chose the group (stale-suggestion check)
 *   requestId    one per form fill; reused when the outcome is unknown (network failure) so the server never saves it twice;
 *                new after a success, after the server refused the suggestion, and after the form is reset
 *
 * RULE: user-supplied and server-supplied text goes onto the page with textContent / createTextNode only, never innerHTML.
 */
(function () {
  "use strict";

  const LIMITS = { changeMin: 3, changeMax: 1000, reasonMin: 10, reasonMax: 500 };

  const byId = id => document.getElementById(id);

  /* What each type of change asks for. "boxes" are the detail inputs shown, in order, with their labels. */
  const TYPES = {
    LEADER_CONTACT: {
      label: "Update Team Leader contact", field: "leader", needsMember: false, showCurrent: "leader",
      boxes: { phone: "Team Leader’s phone number", email: "Team Leader’s email address" },
      hint: "Fill in the phone number, the email address, or both. A box left empty keeps what is recorded now."
    },
    MEMBER_ADD: {
      label: "Add a member", field: "member", needsMember: false, showCurrent: "members",
      boxes: { name: "New member’s full name", regNo: "New member’s registration number" },
      hint: "Both boxes are needed."
    },
    MEMBER_REMOVE: {
      label: "Remove a member", field: "member", needsMember: true, boxes: {},
      hint: "Choose the member above and explain why below."
    },
    MEMBER_CORRECT: {
      label: "Correct member details", field: "member", needsMember: true,
      boxes: { name: "Correct full name", regNo: "Correct registration number" },
      hint: "Choose the member above, then fill in only what is wrong. A box left empty keeps what is recorded now."
    },
    TOPIC: {
      label: "Update research topic", field: "topic", needsMember: false, showCurrent: "topic",
      boxes: { topic: "New research topic" }, hint: "Write the full topic as it should appear."
    },
    SUPERVISOR: {
      label: "Update supervisor details", field: "supervisor", needsMember: false, showCurrent: "supervisor",
      boxes: { name: "Supervisor’s name", phone: "Supervisor’s phone number", email: "Supervisor’s email address" },
      hint: "Fill in only what should change. A box left empty keeps what is recorded now."
    },
    COMMENT: {
      label: "Add or update group comments", field: "comments", needsMember: false, showCurrent: "comments",
      boxes: { comment: "Comment to add or the updated comment" }, hint: "Write the comment exactly as it should appear."
    }
  };
  const BOXES = ["topic", "comment", "name", "regNo", "phone", "email"];
  const SUMMARY_ORDER = { SUPERVISOR: ["name", "email", "phone"], LEADER_CONTACT: ["phone", "email"] };   // as suggestSummary_ in Suggest.gs
  const SUMMARY_LABELS = { name: "Name", email: "Email", phone: "Phone", regNo: "Reg. number" };

  /* ------------------------------ text helpers ------------------------------ */

  const INVISIBLE = /[​-‏⁠-⁤﻿‪-‮­]/g;
  const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
  // Visitor text: remove invisible/control characters, tidy spaces, keep line breaks.
  function normalise(v) {
    return String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(INVISIBLE, "").replace(CONTROL, "")
      .replace(/[   ]/g, " ").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function oneLine(v) { return normalise(v).replace(/\s+/g, " "); }
  function same(a, b) { return oneLine(a).toLowerCase() === oneLine(b).toLowerCase(); }
  function short(v, n) { const t = oneLine(v); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; }

  /* ------------------------------ state ------------------------------ */

  let snapshot = null;       // the chosen group as the visitor saw it: { groupId, version, topic, supervisor, comments, members }
  let requestId = null;
  let wired = false;
  let sending = false;       // true while a submission is in flight (blocks a second tap, Cancel and Escape)
  let lastGroupId = null;

  function groups() { return window.Dashboard && Dashboard.getGroups ? Dashboard.getGroups() : []; }
  function takeSnapshot(id) {
    const g = groups().filter(x => x.groupId === id)[0];
    if (!g) return null;
    return {
      groupId: g.groupId, version: g.version, topic: g.topic, comments: g.comments,
      leader: { name: g.leader.name, email: g.leader.email, phone: g.leader.phone },
      supervisor: { name: g.supervisor.name, email: g.supervisor.email, phone: g.supervisor.phone },
      members: g.members.map(m => ({ memberId: m.memberId, name: m.name, regNo: m.regNo, isLeader: !!m.isLeader }))
    };
  }

  /* ------------------------------ form pieces ------------------------------ */

  function option(value, text) { const o = document.createElement("option"); o.value = value; o.textContent = text; return o; }
  function resetSelect(select, placeholder) {
    while (select.firstChild) select.removeChild(select.firstChild);
    select.appendChild(option("", placeholder));
  }

  function fillGroups(selectedId) {
    const sel = byId("sg-group");
    resetSelect(sel, "Select your research group");
    groups().forEach(g => sel.appendChild(option(g.groupId, UI.groupLabel(g.groupId) + " · " + (short(g.topic, 70) || "Topic not provided"))));
    sel.value = selectedId || "";
  }

  function fillMembers() {
    const sel = byId("sg-member");
    resetSelect(sel, "Select a member");
    if (!snapshot) return;
    snapshot.members.forEach(m => {
      const name = oneLine(m.name) || "Name not provided";
      sel.appendChild(option(m.memberId, name + (oneLine(m.regNo) ? " (" + oneLine(m.regNo) + ")" : "") + (m.isLeader ? " – leader" : "")));
    });
  }

  function memberById(id) { return snapshot ? snapshot.members.filter(m => m.memberId === id)[0] || null : null; }

  function showError(key, message) {
    const p = byId("e-" + key), box = byId("f-" + key);
    const input = byId("sg-" + key);                            // "change" is the message about the boxes as a whole: no input of its own
    p.textContent = message || "";
    p.hidden = !message;
    box.classList.toggle("has-error", !!message);
    if (!input) return;
    if (message) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
  }

  function currentInfo() {                       // { label, text } or null — what is on record now, for the visitor's reference
    const typeKey = byId("sg-type").value, t = TYPES[typeKey];
    if (!snapshot || !t) return null;
    if (t.needsMember) {
      const m = memberById(byId("sg-member").value);
      return m ? { label: "Currently recorded", text: (oneLine(m.name) || "Name not provided") + " · " + (oneLine(m.regNo) || "no registration number") } : null;
    }
    if (t.showCurrent === "topic") return { label: "Current research topic", text: oneLine(snapshot.topic) || "No topic recorded." };
    if (t.showCurrent === "comments") return { label: "Current group comments", text: normalise(snapshot.comments) || "No comments yet." };
    if (t.showCurrent === "leader") {
      const l = snapshot.leader;
      return { label: "Current Team Leader contact", text: (oneLine(l.name) || "Leader not provided") +
        "\nPhone: " + (oneLine(l.phone) || "not provided") + "\nEmail: " + (oneLine(l.email) || "not provided") };
    }
    if (t.showCurrent === "supervisor") {
      const s = snapshot.supervisor, parts = [oneLine(s.name), oneLine(s.email), oneLine(s.phone)].filter(Boolean);
      return { label: "Current supervisor", text: parts.length ? parts.join(" · ") : "No supervisor proposed yet." };
    }
    if (t.showCurrent === "members") {
      return { label: "Current members (" + snapshot.members.length + ")", text: snapshot.members.map(m => oneLine(m.name)).filter(Boolean).join(", ") || "No members listed." };
    }
    return null;
  }

  function refreshLayout() {
    const t = TYPES[byId("sg-type").value];
    byId("f-member").hidden = !(t && t.needsMember && snapshot);
    const ready = !!(t && snapshot);
    byId("h-change").textContent = ready ? t.hint : "Choose a research group and a type of change first.";
    BOXES.forEach(k => {
      const shown = ready && Object.prototype.hasOwnProperty.call(t.boxes, k);
      byId("f-" + k).hidden = !shown;
      if (shown) byId("l-" + k).textContent = t.boxes[k];
    });
    const info = currentInfo();
    byId("sg-current").hidden = !info;
    if (info) { byId("sg-current-label").textContent = info.label; byId("sg-current-text").textContent = info.text; }
  }

  function updateCounters() {
    ["topic", "comment", "reason"].forEach(k => {
      byId("c-" + k).textContent = byId("sg-" + k).value.length + " / " + (k === "reason" ? LIMITS.reasonMax : LIMITS.changeMax);
    });
  }

  /* ------------------------------ validation ------------------------------ */

  function currentType() { return TYPES[byId("sg-type").value] || null; }
  // The value of one box as it will be sent. "" when the box is not part of the chosen type.
  function boxValue(k) {
    const t = currentType();
    if (!t || !Object.prototype.hasOwnProperty.call(t.boxes, k)) return "";
    return k === "topic" || k === "comment" ? normalise(byId("sg-" + k).value) : oneLine(byId("sg-" + k).value);
  }
  function details() {
    const out = {};
    BOXES.forEach(k => { const v = boxValue(k); if (v) out[k] = v; });
    return out;
  }
  function digitsOf(v) { return String(v == null ? "" : v).replace(/\D/g, ""); }

  // Box by box. The server checks the same again (suggestCheckDetails_ in Suggest.gs); only its check counts.
  function checkLong(k, empty) {
    const t = currentType();
    if (!t || !t.boxes[k]) return "";
    const v = boxValue(k);
    if (!v) return empty;
    if (v.length < LIMITS.changeMin) return "This is too short.";
    if (v.length > LIMITS.changeMax) return "This is too long (maximum " + LIMITS.changeMax + " characters).";
    if (!/[A-Za-zÀ-ɏ0-9]/.test(v)) return "Please use letters or numbers.";
    if (v.charAt(0) === "=") return "The text cannot start with the = sign.";
    return "";
  }

  // Each returns an error message, or "" when the field is fine.
  const CHECK = {
    group() {
      const id = byId("sg-group").value;
      if (!id) return "Select your research group.";
      return groups().some(g => g.groupId === id) && snapshot && snapshot.groupId === id ? "" : "That research group is not in the list. Please choose again.";
    },
    type() { return currentType() ? "" : "Select the type of change."; },
    member() {
      const t = currentType();
      if (!t || !t.needsMember) return "";
      const id = byId("sg-member").value;
      if (!id) return t === TYPES.MEMBER_REMOVE ? "Select the member to remove." : "Select the member whose details need correcting.";
      return memberById(id) ? "" : "That member is not in this group. Please choose again.";
    },
    topic() {
      return checkLong("topic", "Enter the new research topic.") ||
        (currentType() === TYPES.TOPIC && snapshot && same(boxValue("topic"), snapshot.topic) ? "This is the same as the current research topic." : "");
    },
    comment() {
      return checkLong("comment", "Enter the comment.") ||
        (currentType() === TYPES.COMMENT && snapshot && same(boxValue("comment"), snapshot.comments) ? "This is the same as the current group comments." : "");
    },
    name() {
      const v = boxValue("name");
      if (!v) return currentType() === TYPES.MEMBER_ADD ? "Enter the new member’s name." : "";
      return v.length < 2 || v.length > 200 || !/^[A-Za-zÀ-ɏ]/.test(v) || /[0-9@]/.test(v) ? "Enter a name that starts with a letter, without numbers or @." : "";
    },
    regNo() {
      const v = boxValue("regNo"), t = currentType();
      if (!v) return t === TYPES.MEMBER_ADD ? "Enter the new member’s registration number." : "";
      if (!/^[0-9][0-9 -]*$/.test(v) || !/^[0-9]{5,15}$/.test(digitsOf(v))) return "Enter the registration number (5 to 15 digits).";
      const selected = t && t.needsMember ? byId("sg-member").value : "";
      const dup = snapshot && snapshot.members.filter(m => m.memberId !== selected && digitsOf(m.regNo) === digitsOf(v))[0];
      return dup ? "That registration number is already in this group (" + (oneLine(dup.name) || "a member") + ")." : "";
    },
    phone() {
      const v = boxValue("phone");
      if (!v) return "";
      const n = digitsOf(v).length;
      return v.length > 30 || !/^\+?[0-9(][0-9 ().-]*$/.test(v) || n < 7 || n > 15 ? "Enter one phone number (7 to 15 digits)." : "";
    },
    email() {
      const v = boxValue("email");
      if (!v) return "";
      return v.length > 254 || !/^[A-Za-z0-9_][A-Za-z0-9._%+'-]*@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(v) ? "Enter one email address, for example name@example.com." : "";
    },
    change() {                                    // about the boxes together: at least one filled, and something actually different
      const t = currentType();
      if (!t || !snapshot) return "";
      const d = details(), keys = Object.keys(d);
      if (t === TYPES.LEADER_CONTACT) {
        if (!keys.length) return "Fill in the phone number, the email address, or both.";
        return keys.every(k => k === "phone" ? digitsOf(d[k]) === digitsOf(snapshot.leader[k]) : same(d[k], snapshot.leader[k])) ? "This is the same as the Team Leader’s current contact." : "";
      }
      if (t === TYPES.SUPERVISOR) {
        if (!keys.length) return "Fill in at least one of name, email or phone.";
        return keys.every(k => k === "phone" ? digitsOf(d[k]) === digitsOf(snapshot.supervisor[k]) : same(d[k], snapshot.supervisor[k])) ? "These are the same as the current supervisor details." : "";
      }
      if (t === TYPES.MEMBER_CORRECT) {
        const m = memberById(byId("sg-member").value);
        if (!keys.length) return "Fill in the correct name, registration number, or both.";
        return m && (!d.name || d.name === oneLine(m.name)) && (!d.regNo || digitsOf(d.regNo) === digitsOf(m.regNo)) ? "These are the same as the member’s current details." : "";
      }
      return "";
    },
    reason() {
      const v = normalise(byId("sg-reason").value);
      if (!v) return "Enter a short explanation.";
      if (v.length < LIMITS.reasonMin) return "Please explain a little more (at least " + LIMITS.reasonMin + " characters).";
      if (v.length > LIMITS.reasonMax) return "The explanation is too long (maximum " + LIMITS.reasonMax + " characters).";
      if (!/[A-Za-zÀ-ɏ]/.test(v)) return "Please explain in words.";
      return "";
    }
  };
  const ORDER = ["group", "type", "member", "topic", "comment", "name", "regNo", "phone", "email", "change", "reason"];

  function validateField(key) { const msg = CHECK[key](); showError(key, msg); return msg === ""; }

  function validateAll() {
    let first = null;
    ORDER.forEach(k => { if (!validateField(k) && !first) first = k; });
    return first;                                 // the first invalid field, or null
  }

  // Where to put the cursor for a field: "change" has no input, so the first box of the chosen type is used.
  function focusField(key) {
    const t = currentType();
    const id = key === "change" ? "sg-" + (BOXES.filter(k => t && t.boxes[k])[0] || "reason") : "sg-" + key;
    byId(id).focus();
  }

  function summary(typeKey, d) {
    if (typeKey === "TOPIC") return d.topic || "";
    if (typeKey === "COMMENT") return d.comment || "";
    return (SUMMARY_ORDER[typeKey] || ["name", "regNo"]).filter(k => d[k])
      .map(k => SUMMARY_LABELS[k] + ": " + (k === "regNo" ? digitsOf(d[k]) : d[k])).join("\n");
  }

  /* ------------------------------ payload ------------------------------ */

  function buildPayload() {
    const t = byId("sg-type").value, def = TYPES[t];
    if (!def || !snapshot) return null;
    if (!requestId) requestId = window.Api && Api.newRequestId ? Api.newRequestId() : null;
    return {
      type: t,
      groupId: snapshot.groupId,
      baseVersion: snapshot.version,
      targetMemberId: def.needsMember ? byId("sg-member").value : null,
      field: def.field,
      details: details(),
      proposedChange: summary(t, details()),
      explanation: normalise(byId("sg-reason").value),
      requestId: requestId
    };
  }

  /* ------------------------------ submit ------------------------------ */

  function showSaved(payload, result) {
    const dl = byId("sg-summary");
    while (dl.firstChild) dl.removeChild(dl.firstChild);
    const rows = [["Reference", result.suggestionId], ["Group", UI.groupLabel(payload.groupId)], ["Change", TYPES[payload.type].label]];
    if (payload.targetMemberId) {
      const m = memberById(payload.targetMemberId);
      rows.push(["Member", m ? (oneLine(m.name) || "Name not provided") + (oneLine(m.regNo) ? " (" + oneLine(m.regNo) + ")" : "") : payload.targetMemberId]);
    }
    if (payload.proposedChange) rows.push(["Proposed", payload.proposedChange]);
    rows.push(["Explanation", payload.explanation]);
    rows.forEach(r => {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = r[0]; dd.textContent = r[1];
      dl.appendChild(dt); dl.appendChild(dd);
    });
    const when = new Date(result.submittedAt);
    const date = isNaN(when.getTime()) ? "" : " on " + when.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    byId("sg-done-note").textContent = "Thank you. Your suggestion " + result.suggestionId + " was saved" + date +
      " and is waiting for review. The group’s official record has not been changed.";
    lastGroupId = payload.groupId;
    byId("suggest-form").hidden = true;
    byId("sg-done").hidden = false;
    byId("sg-done").closest(".modal").scrollTop = 0;
    byId("sg-done-title").focus();
  }

  function showAlert(message) {
    const box = byId("sg-alert");
    box.textContent = message;
    box.hidden = false;
    box.closest(".modal").scrollTop = 0;
  }

  function setBusy(on) {
    sending = on;
    const btn = byId("sg-submit");
    btn.disabled = on;
    btn.textContent = on ? "Sending…" : "Submit suggestion";
    byId("sg-cancel").disabled = on;
    byId("suggest-form").setAttribute("aria-busy", on ? "true" : "false");
  }

  // After the server says the group changed: reload the groups, keep what the visitor typed, and refresh what is shown above it.
  function resync() {
    const gid = snapshot ? snapshot.groupId : byId("sg-group").value, member = byId("sg-member").value;
    return (window.Dashboard ? Dashboard.load() : Promise.resolve()).then(() => {
      if (!isOpen()) return;
      fillGroups(gid);
      snapshot = takeSnapshot(gid);
      fillMembers();
      if (snapshot && memberById(member)) byId("sg-member").value = member;
      if (!snapshot) byId("sg-group").value = "";
      refreshLayout();
    });
  }

  function onFailed(err) {
    const code = err && err.code;
    if (code === "VALIDATION" && err.fields) {
      const keys = Object.keys(err.fields).filter(k => ORDER.indexOf(k) !== -1);
      keys.forEach(k => showError(k, String(err.fields[k])));
      requestId = null;
      showAlert(keys.length ? "Please fix the highlighted field" + (keys.length > 1 ? "s" : "") + " and try again." : (err.message || "Please check the form and try again."));
      const k = ORDER.filter(x => keys.indexOf(x) !== -1)[0];
      if (k) focusField(k);
      return;
    }
    if (code === "NETWORK" || code === "TIMEOUT") {                       // outcome unknown: keep requestId so a second tap cannot save twice
      showAlert((code === "TIMEOUT" ? "The server took too long to respond." : "Could not reach the server.") +
        " Your answers are still here. Your suggestion may not have been saved; press Submit again. It will not be saved twice.");
      return;
    }
    requestId = null;                                                      // the server answered: this attempt is over
    if (code === "STALE_VERSION" || code === "GROUP_NOT_FOUND" || code === "MEMBER_NOT_FOUND") {
      showAlert((err.message || "This group has changed.") + " The details above are being refreshed (this can take up to a minute to show the newest data). Your answers are kept.");
      resync();
      return;
    }
    if (code === "NOT_CONFIGURED") { showAlert("The tracker is not connected to its backend yet, so suggestions cannot be saved."); return; }
    showAlert(err && err.message ? err.message : "Something went wrong. Your answers are still here. Please try again.");
  }

  function onSubmit(event) {
    event.preventDefault();
    if (sending) return;
    const bad = validateAll();
    const alertBox = byId("sg-alert");
    if (bad) {
      alertBox.textContent = "Please fix the highlighted field" + (ORDER.filter(k => CHECK[k]() !== "").length > 1 ? "s" : "") + " and try again.";
      alertBox.hidden = false;
      focusField(bad);
      return;
    }
    alertBox.hidden = true;
    const payload = buildPayload();
    setBusy(true);
    Api.submitSuggestion(payload).then(result => {
      requestId = null;
      setBusy(false);
      showSaved(payload, result);
      UI.toast("Suggestion " + result.suggestionId + " submitted.");
    }).catch(err => {
      setBusy(false);
      onFailed(err);
    });
  }

  /* ------------------------------ open / close ------------------------------ */

  function isDirty() {
    return BOXES.concat("reason").some(k => byId("sg-" + k).value.trim() !== "");
  }

  function reset() {
    byId("suggest-form").reset();
    snapshot = null; requestId = null;
    setBusy(false);
    ORDER.forEach(k => showError(k, ""));
    byId("sg-alert").hidden = true;
    byId("suggest-form").hidden = false;
    byId("sg-done").hidden = true;
    resetSelect(byId("sg-member"), "Select a member");
    refreshLayout();
    updateCounters();
  }

  function isOpen() { return !byId("suggest-modal").hidden; }

  function close(force) {
    if (!isOpen()) return;
    if (sending) return;
    if (!force && !byId("suggest-form").hidden && isDirty() && !window.confirm("Discard this suggestion? Your answers will be lost.")) return;
    UI.closeModals();
    reset();
  }

  function open(groupId) {
    if (!groups().length) { UI.toast("The research groups are still loading. Please try again in a moment.", "error"); return; }
    reset();
    fillGroups(groupId);
    snapshot = groupId ? takeSnapshot(groupId) : null;
    fillMembers();
    refreshLayout();
    UI.openModal("suggest-modal");
    byId(groupId ? "sg-type" : "sg-group").focus();
  }

  function onGroupChange() {
    snapshot = takeSnapshot(byId("sg-group").value);
    fillMembers();
    refreshLayout();
    if (byId("e-group").hidden === false) validateField("group");
  }

  function onTypeChange() {
    byId("sg-member").value = "";
    BOXES.forEach(k => { byId("sg-" + k).value = ""; });        // what was typed for one type is never carried into another
    updateCounters();
    ORDER.slice(1).forEach(k => showError(k, ""));
    refreshLayout();
    if (!byId("e-type").hidden) validateField("type");
  }

  function wire() {
    if (wired) return;
    wired = true;
    byId("suggest-form").addEventListener("submit", onSubmit);
    byId("sg-group").addEventListener("change", onGroupChange);
    byId("sg-type").addEventListener("change", onTypeChange);
    byId("sg-member").addEventListener("change", () => { refreshLayout(); validateField("member"); });
    BOXES.concat("reason").forEach(k => {
      const input = byId("sg-" + k);
      input.addEventListener("input", () => { updateCounters(); if (!byId("e-" + k).hidden) validateField(k); if (!byId("e-change").hidden) validateField("change"); });
      input.addEventListener("blur", () => { if (input.value.trim() || !byId("e-" + k).hidden) validateField(k); });
    });
    ["group", "type"].forEach(k => byId("sg-" + k).addEventListener("blur", () => { if (!byId("e-" + k).hidden) validateField(k); }));
    byId("sg-cancel").addEventListener("click", () => close(false));
    byId("sg-close").addEventListener("click", () => close(true));
    byId("sg-edit").addEventListener("click", () => {          // "Suggest another change": a clean form for the same group
      const gid = lastGroupId;
      reset();
      fillGroups(gid);
      snapshot = takeSnapshot(gid);
      fillMembers();
      refreshLayout();
      byId("sg-type").focus();
    });
    byId("suggest-open").addEventListener("click", () => open(null));
    document.addEventListener("keydown", event => { if (event.key === "Escape" && isOpen()) close(false); });
  }

  document.addEventListener("DOMContentLoaded", wire);

  window.Suggest = Object.freeze({ open, close, isOpen, isDirty, buildPayload, validateAll, LIMITS });
})();
