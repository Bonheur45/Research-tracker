/*
 * suggest.js — the "Suggest a Change" form. Depends on dashboard.js (UI, Dashboard) and, from Step 6B, api.js.
 *
 * Step 6A: the form and its validation. The visitor picks a research group and a type of change, enters the proposed change
 *   and a short explanation. Everything is validated here for the visitor's convenience; the server validates again (Suggest.gs).
 * Step 6B: a valid form is sent with Api.submitSuggestion(payload) and saved on the server as a PENDING suggestion. The visitor sees
 *   "Suggestion submitted" with the Suggestion ID, or a clear error with their answers kept. The page never changes a group record.
 *
 * The payload (buildPayload) is what is posted:
 *   { type, groupId, baseVersion, targetMemberId, field, proposedChange, explanation, requestId }
 *   type  MEMBER_ADD | MEMBER_REMOVE | MEMBER_CORRECT | TOPIC | SUPERVISOR | COMMENT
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

  /* What each type of change asks for. */
  const TYPES = {
    MEMBER_ADD: {
      label: "Add a member", field: "member", needsMember: false, changeRequired: true,
      changeLabel: "New member’s name and registration number",
      hint: "Write the full name, then the registration number. Example: Jane DOE, 222000123",
      showCurrent: "members"
    },
    MEMBER_REMOVE: {
      label: "Remove a member", field: "member", needsMember: true, changeRequired: false,
      changeLabel: "Proposed change (optional)",
      hint: "Choose the member above. You can add details here if needed."
    },
    MEMBER_CORRECT: {
      label: "Correct member details", field: "member", needsMember: true, changeRequired: true,
      changeLabel: "Corrected details",
      hint: "Choose the member above, then write the correct name and/or registration number."
    },
    TOPIC: {
      label: "Update research topic", field: "topic", needsMember: false, changeRequired: true,
      changeLabel: "New research topic", hint: "Write the full topic as it should appear.", showCurrent: "topic"
    },
    SUPERVISOR: {
      label: "Update supervisor details", field: "supervisor", needsMember: false, changeRequired: true,
      changeLabel: "New supervisor details",
      hint: "Write the supervisor’s name, and email or phone if you know them.", showCurrent: "supervisor"
    },
    COMMENT: {
      label: "Add or update group comments", field: "comments", needsMember: false, changeRequired: true,
      changeLabel: "Comment to add or the updated comment",
      hint: "Write the comment exactly as it should appear.", showCurrent: "comments"
    }
  };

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
    groups().forEach(g => sel.appendChild(option(g.groupId, g.groupId + " · " + (short(g.topic, 70) || "Topic not provided"))));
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
    const input = byId({ group: "sg-group", type: "sg-type", member: "sg-member", change: "sg-change", reason: "sg-reason" }[key]);
    p.textContent = message || "";
    p.hidden = !message;
    box.classList.toggle("has-error", !!message);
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
    byId("l-change").textContent = t ? t.changeLabel : "Proposed change";
    byId("h-change").textContent = ready ? t.hint : "Choose a research group and a type of change first.";
    byId("sg-change").setAttribute("aria-required", t && !t.changeRequired ? "false" : "true");
    const info = currentInfo();
    byId("sg-current").hidden = !info;
    if (info) { byId("sg-current-label").textContent = info.label; byId("sg-current-text").textContent = info.text; }
  }

  function updateCounters() {
    byId("c-change").textContent = byId("sg-change").value.length + " / " + LIMITS.changeMax;
    byId("c-reason").textContent = byId("sg-reason").value.length + " / " + LIMITS.reasonMax;
  }

  /* ------------------------------ validation ------------------------------ */

  // Each returns an error message, or "" when the field is fine.
  const CHECK = {
    group() {
      const id = byId("sg-group").value;
      if (!id) return "Select your research group.";
      return groups().some(g => g.groupId === id) && snapshot && snapshot.groupId === id ? "" : "That research group is not in the list. Please choose again.";
    },
    type() { return TYPES[byId("sg-type").value] ? "" : "Select the type of change."; },
    member() {
      const t = TYPES[byId("sg-type").value];
      if (!t || !t.needsMember) return "";
      const id = byId("sg-member").value;
      if (!id) return t === TYPES.MEMBER_REMOVE ? "Select the member to remove." : "Select the member whose details need correcting.";
      return memberById(id) ? "" : "That member is not in this group. Please choose again.";
    },
    change() {
      const t = TYPES[byId("sg-type").value];
      const v = normalise(byId("sg-change").value);
      if (!v) return t && !t.changeRequired ? "" : "Enter the proposed change.";
      if (v.length < LIMITS.changeMin) return "The proposed change is too short.";
      if (v.length > LIMITS.changeMax) return "The proposed change is too long (maximum " + LIMITS.changeMax + " characters).";
      if (!/[A-Za-zÀ-ɏ0-9]/.test(v)) return "Please use letters or numbers in the proposed change.";
      if (t && snapshot) {
        if (t === TYPES.TOPIC && same(v, snapshot.topic)) return "This is the same as the current research topic.";
        if (t === TYPES.COMMENT && same(v, snapshot.comments)) return "This is the same as the current group comments.";
        if (t === TYPES.MEMBER_ADD) {
          if (!/[A-Za-zÀ-ɏ]/.test(v)) return "Include the new member’s name.";
          const dup = snapshot.members.filter(m => oneLine(m.regNo) && v.replace(/\s+/g, "").toLowerCase().indexOf(oneLine(m.regNo).replace(/\s+/g, "").toLowerCase()) !== -1)[0];
          if (dup) return "That registration number is already in this group (" + (oneLine(dup.name) || "a member") + ").";
        }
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
  const ORDER = ["group", "type", "member", "change", "reason"];

  function validateField(key) { const msg = CHECK[key](); showError(key, msg); return msg === ""; }

  function validateAll() {
    let first = null;
    ORDER.forEach(k => { if (!validateField(k) && !first) first = k; });
    return first;                                 // the first invalid field, or null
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
      proposedChange: normalise(byId("sg-change").value),
      explanation: normalise(byId("sg-reason").value),
      requestId: requestId
    };
  }

  /* ------------------------------ submit ------------------------------ */

  function showSaved(payload, result) {
    const dl = byId("sg-summary");
    while (dl.firstChild) dl.removeChild(dl.firstChild);
    const rows = [["Reference", result.suggestionId], ["Group", payload.groupId], ["Change", TYPES[payload.type].label]];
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

  const FIELD_INPUT = { group: "sg-group", type: "sg-type", member: "sg-member", change: "sg-change", reason: "sg-reason" };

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
      const keys = Object.keys(err.fields).filter(k => FIELD_INPUT[k]);
      keys.forEach(k => showError(k, String(err.fields[k])));
      requestId = null;
      showAlert(keys.length ? "Please fix the highlighted field" + (keys.length > 1 ? "s" : "") + " and try again." : (err.message || "Please check the form and try again."));
      const k = ORDER.filter(x => keys.indexOf(x) !== -1)[0];
      if (k) byId(FIELD_INPUT[k]).focus();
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
      byId(FIELD_INPUT[bad]).focus();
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
    return !!(byId("sg-change").value.trim() || byId("sg-reason").value.trim());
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
    ["change", "reason"].forEach(k => {
      const input = byId("sg-" + k);
      input.addEventListener("input", () => { updateCounters(); if (!byId("e-" + k).hidden) validateField(k); });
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
