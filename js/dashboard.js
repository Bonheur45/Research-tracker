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

  window.UI = Object.freeze({ byId, escapeHTML, toast, openModal, closeModals });

  /* -------------------------------- dashboard -------------------------------- */

  const SEARCH_MIN_DELAY_MS = 120;
  let groups = [];                 // from the server only
  let loaded = false;
  let loading = false;
  let query = "";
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
    const fields = [group.groupId, group.leader.name, group.leader.regNo, group.topic, group.supervisor.name].map(norm);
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

  function render() {
    const list = byId("group-list");
    clear(list);
    const tokens = tokensOf(query);
    const shown = tokens.length ? groups.filter(g => matches(g, tokens)) : groups;
    const summary = byId("summary");

    if (!groups.length) {
      summary.textContent = "";
      showMessage("No research groups have been added yet.");
      return;
    }
    summary.textContent = tokens.length ? shown.length + " of " + groups.length + " groups match" : "Search by leader, member, registration number, topic or supervisor.";

    if (!shown.length) {
      const box = el("div", { "class": "empty" }, ["No group matches “" + clean(query) + "”."]);
      const b = el("button", { type: "button", "class": "btn" }, "Clear search");
      b.addEventListener("click", () => { byId("search").value = ""; query = ""; render(); byId("search").focus(); });
      box.appendChild(el("div", null, b));
      list.appendChild(box);
      return;
    }

    shown.forEach(g => {
      const topic = oneLine(g.topic);
      const sup = clean(g.supervisor.name);
      const meta = [el("strong", null, "Leader: "), clean(g.leader.name) || "not provided",
        " · " + g.members.length + (g.members.length === 1 ? " member" : " members"),
        " · Supervisor: ", sup ? sup : el("span", { "class": "muted" }, "not yet proposed")];
      const hint = memberHint(g, tokens);
      const row = el("button", { type: "button", "class": "group-row", "data-group": g.groupId }, [
        el("span", { "class": "row-top" }, [
          el("span", { "class": "row-topic" }, topic || "Topic not provided"),
          el("span", { "class": "row-id" }, g.groupId)
        ]),
        el("span", { "class": "row-meta" }, meta),
        hint ? el("span", { "class": "row-match" }, hint) : null
      ]);
      list.appendChild(row);
    });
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

    box.appendChild(el("p", { "class": "detail-id" }, g.groupId));
    box.appendChild(el("h2", { id: "group-title", "class": "detail-topic" }, topic ? topic.split("\n\n")[0] : "Topic not provided"));
    topic.split("\n\n").slice(1).forEach(p => box.appendChild(el("p", { "class": "detail-text" }, p)));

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

  function findGroup(id) { return groups.filter(g => g.groupId === id)[0] || null; }

  function showGroup(id, keepScroll) {
    const g = findGroup(id);
    if (!g) return false;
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
  function load() {
    if (loading) return Promise.resolve();
    if (!Api.isConfigured()) {
      setStatus("", "NOT CONNECTED");
      showMessage(errorText({ code: "NOT_CONFIGURED" }));
      return Promise.resolve();
    }
    loading = true;
    if (!loaded) { setStatus("", "LOADING"); showMessage("Loading research groups…"); }
    return Api.listGroups().then(data => {
      groups = data.groups;
      groups.forEach(prepare);
      const first = !loaded;
      loaded = true;
      setStatus("live", "LIVE");
      byId("search").disabled = false;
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
    }).then(() => { loading = false; });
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
    byId("group-list").addEventListener("click", event => {
      const row = event.target.closest(".group-row");
      if (!row) return;
      const id = row.getAttribute("data-group");
      location.hash = id;                                         // adds a history entry: the Back button closes the details
      if (openId !== id) showGroup(id);                           // (also covers a browser that does not fire hashchange)
    });
    window.addEventListener("hashchange", syncFromHash);
    document.addEventListener("click", event => {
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
