/*
 * track.js — Step 6C: the "Track Suggestions" dialog. READ ONLY.
 * Depends on config.js, api.js and dashboard.js (UI). It loads the list through Api.listSuggestions() (GET ?action=suggestions)
 * and shows, for each suggestion: Suggestion ID, research group, type of change, submission date and status
 * (PENDING, APPROVED or REJECTED). It has no approve, reject or edit control, sends no POST, and the server never sends it the
 * proposed change or the explanation. Server text is put on the page with textContent only (never innerHTML).
 *
 * The list is fetched each time the dialog opens (and by "Try again"); the filter is applied in the browser.
 */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const TYPE_LABELS = {
    MEMBER_ADD: "Add a member", MEMBER_REMOVE: "Remove a member", MEMBER_CORRECT: "Correct member details",
    MEMBER_NAME: "Correct member details", MEMBER_REG: "Correct member details",
    TOPIC: "Update research topic", SUPERVISOR: "Update supervisor details", COMMENT: "Add or update group comments", LEADER_CONTACT: "Update Team Leader contact", OTHER: "Other change"
  };
  const STATUS_WORDS = { PENDING: "pending", APPROVED: "approved", REJECTED: "rejected" };

  let items = [], counts = null, truncated = false;
  let loaded = false, loading = false, failed = "";
  let loadToken = 0;
  let query = "", status = "";
  let searchTimer = null;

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
  function clean(v) { return String(v == null ? "" : v).replace(/[\u200b-\u200f\u2060-\u2064\ufeff\u202a-\u202e\u00ad]/g, "").replace(/\s+/g, " ").trim(); }
  function norm(v) { return clean(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }

  function formatDate(iso) {
    const d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return "Date not recorded";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function errorText(err) {
    const code = err && err.code;
    if (code === "NOT_CONFIGURED") return "The tracker is not connected yet.";
    if (code === "TIMEOUT") return "The server took too long to respond. Please try again.";
    if (code === "NETWORK") return "Could not reach the server. Check your connection and try again.";
    return (err && err.message) || "Something went wrong. Please try again.";
  }

  /* ------------------------------ rendering ------------------------------ */

  function visible() {
    const q = norm(query);
    return items.filter(s => {
      if (status && s.status !== status) return false;
      if (!q) return true;
      const text = norm([s.suggestionId, s.groupId, UI.groupLabel(s.groupId), s.groupTopic, TYPE_LABELS[s.type] || ""].join(" "));
      return q.split(" ").every(t => text.indexOf(t) !== -1);
    });
  }

  function summaryText(shown) {
    if (!loaded || !counts) return "";
    const base = counts.total + (counts.total === 1 ? " suggestion" : " suggestions") + " · " + counts.pending + " pending · " + counts.approved + " approved · " + counts.rejected + " rejected";
    return (query || status) ? shown + " of " + items.length + " shown. " + base : base;
  }

  function showNote(text, isError, retry) {
    const list = byId("track-list");
    clear(list);
    const box = el("div", { "class": "empty" + (isError ? " error" : "") }, [text]);
    if (retry) {
      const b = el("button", { type: "button", "class": "btn" }, "Try again");
      b.addEventListener("click", load);
      box.appendChild(el("div", null, b));
    }
    list.appendChild(box);
  }

  function render() {
    const list = byId("track-list");
    const summary = byId("track-summary");
    if (!loaded) {
      summary.textContent = "";
      if (failed) showNote(failed, true, true); else showNote("Loading suggestions…");
      return;
    }
    const shown = visible();
    summary.textContent = summaryText(shown.length) + (failed ? " (could not update: showing the last list)" : "");
    if (!items.length) { showNote("No suggestions have been submitted yet."); return; }
    if (!shown.length) { showNote("No suggestion matches your search."); return; }

    clear(list);
    const ul = el("ul", { "class": "track-items" });
    shown.forEach(s => {
      const topic = clean(s.groupTopic);
      ul.appendChild(el("li", { "class": "track-item", "data-suggestion": s.suggestionId }, [
        el("div", { "class": "track-top" }, [
          el("span", { "class": "track-id" }, s.suggestionId),
          el("span", { "class": "status status-" + (STATUS_WORDS[s.status] || "pending") }, s.status)
        ]),
        el("div", { "class": "track-type" }, TYPE_LABELS[s.type] || TYPE_LABELS.OTHER),
        el("div", { "class": "track-group" }, [el("strong", null, UI.groupLabel(s.groupId)), topic ? " · " + topic : ""]),
        el("div", { "class": "track-date" }, "Submitted " + formatDate(s.submittedAt))
      ]));
    });
    list.appendChild(ul);
    if (truncated) list.appendChild(el("p", { "class": "track-more" }, "Showing the newest " + items.length + " suggestions."));
  }

  /* ------------------------------- loading ------------------------------- */

  function load() {
    const token = ++loadToken;
    loading = true;
    failed = "";
    if (!loaded) render();
    return Api.listSuggestions().then(data => {
      if (token !== loadToken) return;
      items = data.suggestions; counts = data.counts; truncated = !!data.truncated;
      loaded = true; failed = "";
    }).catch(err => {
      if (token !== loadToken) return;
      failed = errorText(err);
    }).then(() => { if (token === loadToken) { loading = false; render(); } });
  }

  function open() {
    if (!Api.isConfigured()) { UI.toast("The tracker is not connected yet.", "error"); return; }
    UI.openModal("track-modal");
    byId("track-title").setAttribute("tabindex", "-1");
    byId("track-title").focus();                                  // not the search box: a phone keyboard should not pop up
    byId("track-modal").querySelector(".modal").scrollTop = 0;
    load();
  }

  function init() {
    const openBtn = byId("track-open");
    if (!openBtn) return;
    openBtn.disabled = !Api.isConfigured() || Api.cohort.invalid;      // Cohort Stage 2A: a link that names no possible cohort offers nothing
    openBtn.addEventListener("click", open);
    byId("track-search").addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { query = byId("track-search").value; render(); }, 120);
    });
    byId("track-status").addEventListener("change", () => { status = byId("track-status").value; render(); });
    const done = byId("sg-track");                                // on the "Suggestion submitted" screen
    if (done) done.addEventListener("click", () => { byId("sg-close").click(); open(); });
  }

  document.addEventListener("DOMContentLoaded", init);
  window.Track = Object.freeze({ open, load });
})();
