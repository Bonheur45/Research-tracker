/*
 * dashboard.js — shared UI helpers (window.UI) and the public dashboard (window.Dashboard).
 * Depends on config.js and api.js. suggest.js and approver.js (UI shells from Step 1, not loaded by index.html until Steps 7-8) use UI.
 *
 * Step 5: the read-only dashboard. It loads the approved groups through Api.listGroups() (nothing is stored in the
 * frontend), shows totals, searches client-side, and opens one group's full details in a dialog (#RG-nnnn, the Group ID, in the
 * address opens it directly). Contacts are shown as plain links (mailto: / tel:); nothing can be edited here.
 *
 * Step 6A: the toolbar button "Suggest a Change" and a link at the bottom of the group details open the form in
 * js/suggest.js (Suggest.open). The dashboard only hands over the loaded groups (Dashboard.getGroups) and stays read-only.
 *
 * RULE: every value that came from a user is put on the page with textContent (via el() below), never with
 * innerHTML. UI.escapeHTML stays for any later code that must build markup.
 */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);

  /* ------------------------------- shared helpers ------------------------------- */

  function escapeHTML(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function toast(message, type) {
    const el = byId("toast");
    el.textContent = message;
    el.classList.toggle("error", type === "error");
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), type === "error" ? 6000 : 3500);
  }

  let lastFocus = null;
  function openModal(id) {
    const modal = byId(id);
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    const first = modal.querySelector("input, select, textarea, button");
    if (first) first.focus();
  }
  function closeModals() {
    document.querySelectorAll(".modal-backdrop").forEach(m => { m.hidden = true; });
    document.body.classList.remove("modal-open");
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
    lastFocus = null;
  }

  // "RG-0003" -> "Group 3". Display only: the permanent ID is what is stored and sent.
  function groupNumber(id) { const m = /^RG-0*(\d+)$/.exec(String(id)); return m ? Number(m[1]) : null; }
  function groupLabel(id) { const n = groupNumber(id); return n === null ? String(id) : "Group " + n; }
  // "3" or "group 3" means exactly that group (not 13 or 30); null for any other search.
  function groupQuery(q) { const m = /^\s*(?:group\s*)?(\d{1,2})\s*$/i.exec(q); return m ? Number(m[1]) : null; }

  window.UI = Object.freeze({ byId, escapeHTML, toast, openModal, closeModals, groupNumber, groupLabel, groupQuery });

  /* -------------------------------- dashboard -------------------------------- */

  const SEARCH_MIN_DELAY_MS = 120;
  let groups = [];                 // from the server only
  let loaded = false;
  let loading = false;
  let query = "";
  let filter = "all";
  let openId = null;
  let refreshTimer = null;
  let searchTimer = null;

  /* ---- small DOM helper: el("div", {class:"x"}, "text" | node | [..]) ---- */
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(k => { if (attrs[k] != null && attrs[k] !== false) node.setAttribute(k, attrs[k]); });
    [].concat(children == null ? [] : children).forEach(c => {
      if (c == null || c === false) return;
      node.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
    });
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  /* ---- display cleaning: invisible characters and odd spaces from pasted form answers ---- */
  const INVISIBLE = /[​-‏⁠-⁤﻿‪-‮­]/g;
  function clean(v) { return String(v == null ? "" : v).replace(INVISIBLE, "").replace(/[   ]/g, " ").replace(/[ \t]+/g, " ").trim(); }
  // Topics: a single line break inside a sentence is a copy-paste artefact -> space; a blank line stays a paragraph break.
  function tidyText(v) { return clean(String(v == null ? "" : v).replace(/\r/g, "").replace(/[ \t]*\n[ \t]*/g, "\n")).replace(/([^\n])\n(?!\n)/g, "$1 "); }
  function oneLine(v) { return tidyText(v).replace(/\s+/g, " "); }

  /* ---- search ---- */
  function norm(v) {
    return clean(v).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ");
  }
  function prepare(group) {
    const members = group.members.map(m => ({ m: m, text: norm(m.name + " " + m.regNo), regDigits: m.regNo.replace(/\D/g, "") }));
    const fields = [group.groupId, groupLabel(group.groupId), group.leader.name, group.leader.regNo, group.topic, group.supervisor.name].map(norm);
    group._search = {
      members: members,
      text: fields.concat(members.map(x => x.text)).join(" | "),
      digits: [group.leader.regNo].concat(group.members.map(m => m.regNo)).map(v => v.replace(/\D/g, "")).join(" ")
    };
  }
  function tokensOf(q) { return norm(q).split(" ").filter(Boolean); }
  function matches(group, tokens) {
    return tokens.every(t => group._search.text.indexOf(t) !== -1 || (/^\d{3,}$/.test(t) && group._search.digits.indexOf(t) !== -1));
  }
  // Names of members that matched, shown only when the match is not visible in the row itself (leader / topic).
  function memberHint(group, tokens) {
    if (!tokens.length) return "";
    const visible = norm(group.leader.name + " " + group.topic + " " + group.groupId + " " + group.supervisor.name);
    const hits = group._search.members.filter(x => tokens.some(t => x.text.indexOf(t) !== -1 || (/^\d{3,}$/.test(t) && x.regDigits.indexOf(t) !== -1)));
    if (!hits.length || tokens.every(t => visible.indexOf(t) !== -1)) return "";
    const names = hits.slice(0, 2).map(x => clean(x.m.name) + (x.m.regNo ? " (" + clean(x.m.regNo) + ")" : ""));
    return "Member: " + names.join(", ") + (hits.length > 2 ? " and " + (hits.length - 2) + " more" : "");
  }

  /* ---- status + messages ---- */
  function setStatus(kind, label) {                      // kind: "" | "live" | "error"
    const live = document.querySelector(".live");
    live.classList.toggle("is-live", kind === "live");
    live.classList.toggle("is-error", kind === "error");
    byId("live-label").textContent = label;
  }

  function showMessage(text, isError, retry) {
    const box = el("div", { "class": "empty" + (isError ? " error" : "") }, [text]);
    if (retry) {
      const b = el("button", { type: "button", "class": "btn" }, "Try again");
      b.addEventListener("click", () => load());
      box.appendChild(el("div", null, b));
    }
    const list = byId("group-list");
    clear(list);
    list.appendChild(box);
  }

  function errorText(err) {
    const code = err && err.code;
    if (code === "NOT_CONFIGURED") return "The tracker is not connected yet. After deployment, set API_URL in js/config.js.";
    if (code === "TIMEOUT") return "The server took too long to respond. Please try again.";
    if (code === "NETWORK") return "Could not reach the server. Check your connection and try again.";
    return (err && err.message) || "Something went wrong. Please try again.";
  }

  /* ---- list ---- */
  function renderTotals() {
    byId("total-groups").textContent = loaded ? String(groups.length) : "–";
    byId("total-members").textContent = loaded ? String(groups.reduce((n, g) => n + g.members.length, 0)) : "–";
  }

  const isReady = g => !!g.readiness && g.readiness.status === "READY";     // anything else is Unready
  const pendingOf = g => typeof g.pendingSuggestions === "number" ? g.pendingSuggestions : null;   // null: older backend
  const FILTERS = { all: () => true, ready: isReady, unready: g => !isReady(g), pending: g => pendingOf(g) > 0 };
  const badge = g => el("span", { "class": "badge " + (isReady(g) ? "badge-ready" : "badge-unready") }, isReady(g) ? "Ready" : "Unready");
  function pendingText(g) {
    const n = pendingOf(g);
    return n === null ? "Pending count unavailable" : n + (n === 1 ? " pending suggestion" : " pending suggestions");
  }

  function render() {
    const list = byId("group-list");
    clear(list);
    const tokens = tokensOf(query), exact = groupQuery(query);
    const shown = groups.filter(g => FILTERS[filter](g) && (exact !== null ? groupNumber(g.groupId) === exact : matches(g, tokens)));
    const summary = byId("summary");

    if (!groups.length) {
      summary.textContent = "";
      showMessage("No research groups have been added yet.");
      return;
    }
    summary.textContent = "Showing " + shown.length + " of " + groups.length + " groups";

    if (!shown.length) {
      const box = el("div", { "class": "empty" }, ["No group matches this search and filter."]);
      const b = el("button", { type: "button", "class": "btn" }, "Show all groups");
      b.addEventListener("click", () => { byId("search").value = ""; query = ""; setFilter("all"); byId("search").focus(); });
      box.appendChild(el("div", null, b));
      list.appendChild(box);
      return;
    }

    shown.forEach(g => {
      const phone = String(g.leader.phone || "");                 // shown exactly as stored
      const hint = exact === null ? memberHint(g, tokens) : "";
      list.appendChild(el("button", { type: "button", "class": "group-row group-card", "data-group": g.groupId }, [
        el("span", { "class": "card-top" }, [el("span", { "class": "card-group" }, groupLabel(g.groupId)), badge(g)]),
        el("span", { "class": "card-leader" }, clean(g.leader.name) || "Leader not provided"),
        el("span", { "class": "card-phone" }, "(" + (phone || "Contact not provided") + ")"),
        el("span", { "class": "card-topic" }, oneLine(g.topic) || "Topic not provided"),
        hint ? el("span", { "class": "row-match" }, hint) : null,
        el("span", { "class": "card-facts" }, [
          el("span", null, g.members.length + (g.members.length === 1 ? " member" : " members")),
          el("span", { "class": pendingOf(g) > 0 ? "has-pending" : null }, pendingText(g))
        ]),
        el("span", { "class": "card-view" }, "View details")
      ]));
    });
  }

  function setFilter(name) {
    filter = name;
    document.querySelectorAll("[data-filter]").forEach(b => b.setAttribute("aria-pressed", String(b.getAttribute("data-filter") === name)));
    render();
  }

  /* ---- details ---- */
  function emailLink(v) {
    const t = clean(v).replace(/\s+/g, "");
    if (!t) return el("span", { "class": "muted" }, "Not provided");
    return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(t) ? el("a", { href: "mailto:" + t }, t) : document.createTextNode(clean(v));
  }
  function phoneLink(v) {
    const t = clean(v);
    if (!t) return el("span", { "class": "muted" }, "Not provided");
    const digits = t.replace(/[^\d+]/g, "");
    return digits.replace(/\D/g, "").length >= 7 && /^\+?\d+$/.test(digits) ? el("a", { href: "tel:" + digits }, t) : document.createTextNode(t);
  }
  function plain(v) { const t = clean(v); return t ? document.createTextNode(t) : el("span", { "class": "muted" }, "Not provided"); }
  function fields(rows) {
    const dl = el("dl", { "class": "fields" });
    rows.forEach(r => { dl.appendChild(el("dt", null, r[0])); dl.appendChild(el("dd", null, r[1])); });
    return dl;
  }
  function section(title, content) { return el("section", { "class": "detail-section" }, [el("h3", null, title)].concat(content)); }

  function renderDetail(g) {
    const box = byId("group-detail");
    clear(box);
    const leaderName = clean(g.leader.name);
    const supName = clean(g.supervisor.name);
    const topic = tidyText(g.topic);

    box.appendChild(el("div", { "class": "detail-head" }, [el("h2", { id: "group-title" }, groupLabel(g.groupId)), badge(g)]));
    box.appendChild(el("p", { "class": "detail-id" }, pendingText(g)));
    if (approverIn()) box.appendChild(readinessPanel(g));          // Stage 5A: only while an approver is logged in (the server re-checks the token on every change)
    (topic || "Topic not provided").split("\n\n").forEach(p => box.appendChild(el("p", { "class": "detail-topic" }, p)));

    box.appendChild(section("Team leader", [
      el("p", { "class": "detail-text detail-name" }, leaderName || "Not provided"),
      fields([["Reg. no.", plain(g.leader.regNo)], ["Email", emailLink(g.leader.email)], ["Phone", phoneLink(g.leader.phone)]])
    ]));

    const items = g.members.map(m => el("li", null, [
      el("span", { "class": "member-name" }, [clean(m.name) || "Name not provided", m.isLeader ? el("span", { "class": "tag" }, "Leader") : null]),
      el("span", { "class": "member-reg" }, clean(m.regNo) || "No reg. no.")
    ]));
    box.appendChild(section("Members (" + g.members.length + ")",
      [items.length ? el("ol", { "class": "member-list" }, items) : el("p", { "class": "detail-text muted" }, "No members listed.")]));

    box.appendChild(section("Proposed supervisor", supName || clean(g.supervisor.email) || clean(g.supervisor.phone)
      ? [el("p", { "class": "detail-text detail-name" }, supName || "Name not provided"),
         fields([["Email", emailLink(g.supervisor.email)], ["Phone", phoneLink(g.supervisor.phone)]])]
      : [el("p", { "class": "detail-text muted" }, "No supervisor proposed yet.")]));

    const comments = String(g.comments || "").replace(/\r/g, "").replace(INVISIBLE, "").trim();
    box.appendChild(section("Group comments",
      [comments ? el("p", { "class": "detail-text comment-text" }, comments) : el("p", { "class": "detail-text muted" }, "No comments.")]));

    box.appendChild(el("p", { "class": "detail-suggest" },
      el("button", { type: "button", "class": "link-btn", "data-suggest-group": g.groupId }, "Suggest a change to this group")));
  }

  /* ---- Stage 5A: approver-only Ready / Unready control (shown in the group details) ----
   * Hiding this control is NOT the security: the server checks the approver token on every "setReadiness" call and refuses without it.
   * Readiness is a person's decision; nothing here reads or changes any other data of the group. Every change asks for one confirmation. */
  const approverIn = () => !!(window.Approver && window.Approver.isLoggedIn());
  const READY_IDLE = { id: null, value: null, saving: false, msg: "", err: false };
  let rdy = Object.assign({}, READY_IDLE);        // { id, value } = the change being confirmed or saved; msg/err = the last result shown in the panel
  let wasApprover = false;
  let reloadAfter = false;

  function readyWord(v) { return v === "READY" ? "Ready" : "Unready"; }

  function readinessPanel(g) {
    const now = isReady(g) ? "READY" : "UNREADY", target = now === "READY" ? "UNREADY" : "READY", label = groupLabel(g.groupId);
    const mine = rdy.id === g.groupId;
    const panel = el("section", { "class": "ready-panel", "aria-label": "Readiness (approver only)" });
    panel.appendChild(el("h3", null, "Readiness (approver only)"));
    panel.appendChild(el("p", { "class": "ready-note" }, "This group is " + readyWord(now) + ". Readiness is your decision; it is never worked out from the group's information."));
    const actions = el("div", { "class": "ready-actions" });
    if (rdy.saving && mine) {
      actions.appendChild(el("button", { type: "button", "class": "btn", disabled: "disabled", "aria-busy": "true" }, "Saving…"));
    } else if (rdy.saving) {
      actions.appendChild(el("button", { type: "button", "class": "btn btn-secondary", disabled: "disabled" }, "Saving another group…"));
    } else if (mine && rdy.value === target) {
      actions.appendChild(el("span", { "class": "ready-ask", id: "ready-ask" }, "Mark " + label + " as " + readyWord(target) + "?"));
      actions.appendChild(el("button", { type: "button", "class": "btn", "data-ready-confirm": target }, "Yes, mark " + readyWord(target)));
      actions.appendChild(el("button", { type: "button", "class": "btn btn-secondary", "data-ready-cancel": "1" }, "Cancel"));
    } else {
      actions.appendChild(el("button", { type: "button", "class": "btn btn-secondary", "data-ready-ask": target }, "Mark as " + readyWord(target)));
    }
    panel.appendChild(actions);
    panel.appendChild(el("p", { "class": "ready-result" + (rdy.err ? " is-error" : ""), role: rdy.err ? "alert" : "status", id: "ready-result" }, mine ? rdy.msg : ""));
    return panel;
  }

  // Re-draws the open group's details (keeps the scroll position) and puts the keyboard focus back on a control of the panel.
  function refreshDetail(focusSelector) {
    if (openId === null) return;
    const g = findGroup(openId);
    if (!g) return;
    const modal = byId("group-modal"), top = modal.querySelector(".modal").scrollTop;
    renderDetail(g);
    modal.querySelector(".modal").scrollTop = top;
    if (focusSelector) { const n = byId("group-detail").querySelector(focusSelector); if (n) n.focus(); }
  }

  function readyIdle() {
    if (rdy.saving) return;                                        // a change in flight keeps its state until the server answers
    rdy = Object.assign({}, READY_IDLE);
  }

  function readyAsk(id, value) {
    if (!approverIn() || rdy.saving) return;
    rdy = { id: id, value: value, saving: false, msg: "", err: false };
    refreshDetail("[data-ready-confirm]");
  }

  function readyCancel() {
    readyIdle();
    refreshDetail("[data-ready-ask]");
  }

  function readySave(id, value) {
    if (rdy.saving) return;                                        // never two changes at once (a double click cannot send twice)
    const token = window.Approver && window.Approver.getToken();
    if (!token) { readyIdle(); if (window.Approver) window.Approver.expire(); return; }
    const label = groupLabel(id);
    rdy = { id: id, value: value, saving: true, msg: "", err: false };
    refreshDetail();
    Api.approverSetReadiness(token, id, value).then(res => {
      const g = findGroup(id);
      if (g) { g.readiness = { status: res.readiness }; g.ready = res.readiness === "READY"; }   // the server confirmed it: show it at once
      const text = res.changed ? label + " is now " + readyWord(res.readiness) + "." : label + " was already " + readyWord(res.readiness) + ". Nothing was changed.";
      rdy = { id: id, value: null, saving: false, msg: text, err: false };
      UI.toast(text);
      renderTotals(); render();
      refreshDetail("[data-ready-ask]");
      load(true);                                                  // read the real state back from the server
    }).catch(err => {
      const code = err && err.code;
      if (code === "UNAUTHORIZED") {                               // the session ended: back to the login, nothing was changed
        rdy = Object.assign({}, READY_IDLE);
        if (window.Approver) window.Approver.expire(err.message);
        refreshDetail();
        return;
      }
      let text = (err && err.message) || "Something went wrong. Please try again.";
      if (code === "NETWORK" || code === "TIMEOUT" || code === "BAD_RESPONSE") {
        text = "Could not confirm whether " + label + " was changed. Checking its current status…";
        load(true);
      } else if (code === "NOT_FOUND") {
        load(true);
      } else if (code === "UNKNOWN_ACTION") {                       // a backend from before Stage 2 has no readiness action: nothing was changed
        text = "The tracker's server has not been updated for Ready / Unready yet, so nothing was changed. Please tell the tracker owner.";
      }
      rdy = { id: id, value: null, saving: false, msg: text, err: true };
      UI.toast(text, "error");
      refreshDetail("[data-ready-ask]");
    });
  }

  function onApproverChange() {
    const now = approverIn();
    if (now === wasApprover) return;                               // only a real login / logout / expiry matters here
    wasApprover = now;
    if (!now) rdy = rdy.saving ? rdy : Object.assign({}, READY_IDLE);
    refreshDetail();
  }

  function findGroup(id) { return groups.filter(g => g.groupId === id)[0] || null; }

  function showGroup(id, keepScroll) {
    const g = findGroup(id);
    if (!g) return false;
    if (rdy.id !== id) readyIdle();                               // Stage 5A: an unconfirmed choice never carries over to another group
    openId = id;
    renderDetail(g);
    const modal = byId("group-modal");
    if (modal.hidden) UI.openModal("group-modal");
    if (!keepScroll) modal.querySelector(".modal").scrollTop = 0;
    return true;
  }

  function closeAll() {
    const wasOpen = openId !== null;
    openId = null;
    readyIdle();                                                   // Stage 5A: closing the details cancels an unconfirmed Ready / Unready choice
    UI.closeModals();
    if (wasOpen && location.hash) history.replaceState(null, "", location.pathname + location.search);
  }

  function syncFromHash() {
    const id = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    if (/^RG-\d{4,}$/.test(id) && loaded) {
      if (!showGroup(id)) { UI.toast("That research group is not in the list.", "error"); closeAll(); }
    } else if (openId !== null) {
      openId = null; UI.closeModals();
    }
  }

  /* ---- loading ---- */
  function load(force) {
    if (loading) { if (force === true) reloadAfter = true; return Promise.resolve(); }   // Stage 5A: a reload asked for after a change runs once the current one ends
    if (!Api.isConfigured()) {
      setStatus("", "NOT CONNECTED");
      showMessage(errorText({ code: "NOT_CONFIGURED" }));
      return Promise.resolve();
    }
    loading = true;
    if (!loaded) { setStatus("", "LOADING"); showMessage("Loading research groups…"); }
    return Api.listGroups().then(data => {
      groups = data.groups.slice().sort((a, b) => (groupNumber(a.groupId) || 0) - (groupNumber(b.groupId) || 0));
      groups.forEach(prepare);
      const first = !loaded;
      loaded = true;
      setStatus("live", "LIVE");
      byId("search").disabled = false;
      document.querySelectorAll("[data-filter]").forEach(b => { b.disabled = false; });
      byId("suggest-open").disabled = !groups.length;
      renderTotals();
      render();
      const t = new Date();
      byId("updated").textContent = "Read-only view. Updated " + String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0") + ".";
      if (openId !== null) {                                        // keep an open group in step with the new data
        if (!showGroup(openId, true)) { closeAll(); UI.toast("That research group is no longer listed."); }
      } else if (first) syncFromHash();
    }).catch(err => {
      if (loaded) { setStatus("error", "UPDATE FAILED – SHOWING LAST DATA"); return; }   // keep what is on screen
      setStatus("error", "OFFLINE");
      showMessage(errorText(err), true, true);
    }).then(() => { loading = false; if (reloadAfter) { reloadAfter = false; load(); } });
  }

  function scheduleRefresh() {
    clearInterval(refreshTimer);
    const every = window.APP_CONFIG.REFRESH_INTERVAL_MS;
    if (every > 0) refreshTimer = setInterval(() => { if (loaded && !document.hidden) load(); }, every);
  }

  function init() {
    const search = byId("search");
    search.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { query = search.value; render(); }, SEARCH_MIN_DELAY_MS);
    });
    document.querySelectorAll("[data-filter]").forEach(b => b.addEventListener("click", () => setFilter(b.getAttribute("data-filter"))));
    byId("group-list").addEventListener("click", event => {
      const row = event.target.closest(".group-row");
      if (!row) return;
      const id = row.getAttribute("data-group");
      location.hash = id;                                         // adds a history entry: the Back button closes the details
      if (openId !== id) showGroup(id);                           // (also covers a browser that does not fire hashchange)
    });
    window.addEventListener("hashchange", syncFromHash);
    document.addEventListener("approver:change", onApproverChange);    // Stage 5A: show / hide the approver-only readiness control
    document.addEventListener("click", event => {
      const ask = event.target.closest("[data-ready-ask]"), confirm = event.target.closest("[data-ready-confirm]"), cancel = event.target.closest("[data-ready-cancel]");
      if (ask || confirm || cancel) {                             // Stage 5A: Ready / Unready (ask -> confirm -> save)
        if (openId === null) return;
        if (ask) readyAsk(openId, ask.getAttribute("data-ready-ask"));
        else if (confirm) readySave(openId, confirm.getAttribute("data-ready-confirm"));
        else readyCancel();
        return;
      }
      const suggest = event.target.closest("[data-suggest-group]");
      if (suggest) {                                              // from the group details: close them, then open the form for that group
        const id = suggest.getAttribute("data-suggest-group");
        closeAll();
        if (window.Suggest) Suggest.open(id);
        return;
      }
      if (event.target.id === "suggest-modal") return;            // a tap outside the form never throws a half-written suggestion away
      if (event.target.closest("[data-close-modal]") || event.target.classList.contains("modal-backdrop")) closeAll();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !byId("suggest-modal").hidden) return;   // the form handles its own Escape (asks before discarding)
      if (event.key === "Escape") closeAll();
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && loaded) load(); });
    load();
    scheduleRefresh();
  }

  window.Dashboard = Object.freeze({ init, load, getGroups: () => groups });

  document.addEventListener("DOMContentLoaded", init);
})();
