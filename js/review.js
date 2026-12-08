/*
 * review.js — Step 7B: the protected Approver Dashboard (inside the Approver dialog). Step 8B: the Approve and Reject buttons record a decision on the server.
 * Depends on config.js, api.js, dashboard.js (UI) and approver.js (the session). Loaded after approver.js.
 *
 * What it shows, only while an approver is logged in: the number of pending suggestions, the pending suggestions in a list (oldest
 * first), and one suggestion's details (what the record holds now, the proposed change, the reason, and whether the group's record has
 * changed since it was suggested). Step 8A added Approve and Reject buttons to PENDING suggestions, each behind a confirmation. Step 8B
 * connects them: submitDecision() sends the decision to the server's "decide" action (Api.approverDecide). The SERVER decides whether
 * it is accepted (valid session, suggestion still PENDING, not decided before); this page only shows what the server answered. A decision
 * records APPROVED / REJECTED. Stage 5C: Approve also updates the official record in that same request; Reject never does.
 * Stage 5C: "Approved, not yet applied" now appears only for leftovers of the earlier two-step approval.
 * Step 12B5: each row of "Approved, not yet applied" has an Apply button that calls the existing "apply" action (Api.approverApply), shows the
 * server's success or failure message, and re-reads the list. One apply at a time; a second click is ignored; the server still refuses ALREADY_APPLIED.
 *
 * Step 2B: when the server sends "review" with a pending suggestion, the details show the official record and the proposed change side by side (changed
 * rows marked), a registration number check that names the holder of a duplicated number, and Approve is disabled for a duplicate. Any other predicted
 * refusal is only an advisory line. That is advice only: the server checks again when Approve is pressed, and its answer is what is shown. Reject is never disabled.
 *
 * Step 2C (automatic readiness): the details of a pending suggestion also show the group's Ready / Unready status NOW and what it will be AFTER approving, with the
 * exact items still missing (server field review.readiness, worked out by the same calculation as the public cards). After a successful Approve the server's recalculated
 * status (field readiness) is shown under the confirmation, and the public cards are reloaded so they show the new status at once. Nothing here sets or stores readiness:
 * there is no Ready / Unready button and Reject changes nothing. Server text is shown with textContent only.
 *
 * Stage 5B: every message the server sends that is shown here goes through friendly(), which shows a permanent Group ID such as RG-0003 as
 * "Group 3" (display only; nothing stored or sent changes). Suggestion references (S-00001) are left as they are. No other behaviour changed.
 *
 * SECURITY RULES (do not weaken)
 *   - This page holds no suggestion data of its own. Everything comes from POST actions "approverList" / "approverDetail", and the
 *     Apps Script backend checks the session token on EVERY one of those calls. Hiding this screen is not what protects the data.
 *   - The token comes from Approver.getToken() on each call (null unless logged in). It is never stored here, never put in a URL.
 *   - If the server answers UNAUTHORIZED (token expired, dropped or logged out) the person is sent back to the login screen
 *     (Approver.expire) and everything loaded is wiped from memory and from the page.
 *   - reset() runs whenever the session ends (Log out, expiry, UNAUTHORIZED): the list, the details and every suggestion text on the
 *     page are removed, and any reply still on its way is ignored.
 *   - Nothing is kept in localStorage, sessionStorage, cookies or the address bar. Server text goes on the page with textContent only.
 */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const TYPE_LABELS = {
    MEMBER_ADD: "Add a member", MEMBER_REMOVE: "Remove a member", MEMBER_CORRECT: "Correct member details",
    MEMBER_NAME: "Correct member details", MEMBER_REG: "Correct member details",
    TOPIC: "Update research topic", SUPERVISOR: "Update supervisor details", COMMENT: "Add or update group comments", LEADER_CONTACT: "Update Team Leader contact", OTHER: "Other change"
  };
  const NOTE_MAX = 300;               // keep equal to DECIDE_NOTE_MAX in apps-script/Decide.gs
  const STATUS_WORDS = { PENDING: "pending", APPROVED: "approved", REJECTED: "rejected" };

  let items = [], pendingTotal = null, truncated = false;
  let waiting = null, waitingTotal = null;   // Step 12B4: approved but not applied (null = the server could not check)
  let applyingId = null;           // Step 12B5: the suggestion whose Apply request is on its way (only one at a time)
  const applyUnsure = new Set();   // Step 12B5: Apply requests whose outcome is unknown; no Apply button until a fresh list has been read
  let loaded = false, failed = "";
  let session = 0;                  // changes every time the session is wiped; a reply from an older session is ignored
  let listSeq = 0, detailSeq = 0;   // the newest request wins
  let openedId = null;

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
  function clean(v) { return String(v == null ? "" : v).replace(/[​-‏⁠-⁤﻿‪-‮­]/g, "").replace(/\s+/g, " ").trim(); }
  // Stage 5B: server wording may contain a permanent Group ID (for example in an apply failure). Show the friendly name, keep everything else as sent.
  function friendly(text) { return String(text == null ? "" : text).replace(/\b(?:group\s+)?(RG-\d+)\b/gi, (all, id) => UI.groupLabel(id.toUpperCase())); }

  function formatDate(iso) {
    const d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return "Date not recorded";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + ", " +
      d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  function errorText(err) {
    const code = err && err.code;
    if (code === "NOT_CONFIGURED") return "The tracker is not connected yet.";
    if (code === "TIMEOUT") return "The server took too long to respond. Please try again.";
    if (code === "NETWORK") return "Could not reach the server. Check your connection and try again.";
    return friendly((err && err.message) || "Something went wrong. Please try again.");
  }

  // The session ended on the server's say-so: go to the login screen. Returns true if it was that kind of error.
  function sessionEnded(err) {
    if (err && err.code === "UNAUTHORIZED") { window.Approver.expire(err.message); return true; }
    return false;
  }

  /* ------------------------------ views ------------------------------ */

  function showView(which) {
    byId("ap-list-view").hidden = which !== "list";
    byId("ap-detail-view").hidden = which !== "detail";
  }

  function note(box, text, isError, retry) {
    clear(box);
    const n = el("div", { "class": "empty" + (isError ? " error" : "") }, [text]);
    if (retry) {
      const b = el("button", { type: "button", "class": "btn" }, "Try again");
      b.addEventListener("click", retry);
      n.appendChild(el("div", null, b));
    }
    box.appendChild(n);
  }

  /* ------------------------------ the list ------------------------------ */

  function renderCount() {
    byId("ap-pending-count").textContent = pendingTotal === null ? "–" : String(pendingTotal);
    byId("ap-pending-label").textContent = pendingTotal === 1 ? "Pending suggestion" : "Pending suggestions";
  }

  function rowList(list, withApply) {
    const ul = el("ul", { "class": "track-items" });
    list.forEach(s => {
      const topic = clean(s.groupTopic);
      const row = el("button", { type: "button", "class": "group-row review-row", "data-suggestion": s.suggestionId }, [
        el("span", { "class": "track-top" }, [
          el("span", { "class": "track-id" }, s.suggestionId),
          el("span", { "class": "status status-" + (STATUS_WORDS[s.status] || "pending") }, s.status)
        ]),
        el("span", { "class": "track-type row-meta-block" }, TYPE_LABELS[s.type] || TYPE_LABELS.OTHER),
        el("span", { "class": "track-group row-meta-block" }, [el("strong", null, UI.groupLabel(s.groupId)), topic ? " · " + topic : ""]),
        el("span", { "class": "track-date row-meta-block" }, "Submitted " + formatDate(s.submittedAt))
      ]);
      row.addEventListener("click", () => openDetail(s.suggestionId));
      const parts = [row];
      if (withApply) {                                          // Step 12B5: Apply button, beside the row (a button cannot sit inside a button)
        const busy = applyingId === s.suggestionId;
        const btn = el("button", { type: "button", "class": "btn btn-apply", "data-apply": s.suggestionId,
          "aria-label": "Apply suggestion " + s.suggestionId + " to the official record" }, busy ? "Applying…" : "Apply");
        if (applyingId !== null || applyUnsure.has(s.suggestionId)) btn.disabled = true;   // one Apply at a time; never twice for the same suggestion
        btn.addEventListener("click", () => applySuggestion(s));
        parts.push(el("div", { "class": "apply-actions" }, btn));
      }
      ul.appendChild(el("li", { "class": "review-item" + (withApply ? " review-item-apply" : "") }, parts));
    });
    return ul;
  }

  // Step 12B5: one message area above the waiting section (it stays after the row has gone). Server text via textContent only.
  function showApplyResult(text, isError) {
    const n = byId("ap-apply-result");
    if (!text) { n.hidden = true; n.textContent = ""; return; }
    n.className = isError ? "notice" : "notice notice-ok";
    n.setAttribute("role", isError ? "alert" : "status");
    n.textContent = friendly(text); n.hidden = false;
    n.focus();
  }

  // Step 12B5: the Apply button of a row in "Approved, not yet applied". Calls the existing apply action (Api.approverApply). Never retried
  // automatically. A second click is ignored while the request is on its way; the server also refuses a second apply (ALREADY_APPLIED).
  function applySuggestion(s) {
    if (applyingId !== null || applyUnsure.has(s.suggestionId)) return;
    const token = window.Approver.getToken();
    if (!token) { window.Approver.expire(); return; }
    const mine = session, id = s.suggestionId;
    applyingId = id;
    showApplyResult("Applying suggestion " + id + "…", false);
    renderWaiting();                                            // buttons disabled right now, before the reply
    Api.approverApply(token, id).then(applied => {
      if (mine !== session) return;
      applyingId = null;
      showApplyResult(applied.message, false);
      return loadList();                                        // refresh: the row leaves the section, the queue and counts are re-read
    }).catch(err => {
      if (mine !== session) return;
      if (sessionEnded(err)) return;
      applyingId = null;
      const unknown = err && (err.code === "NETWORK" || err.code === "TIMEOUT" || err.code === "BAD_RESPONSE");
      if (unknown) applyUnsure.add(id);
      showApplyResult("Suggestion " + id + " was " + (unknown ? "possibly " : "NOT ") + "applied. " + errorText(err) +
        (unknown ? " The list is being re-read to check." : ""), true);
      return loadList();                                        // shows the true state (for example ALREADY_APPLIED: the row is gone)
    });
  }

  // Step 12B4: the approved suggestions whose change has not been applied to the official record.
  function renderWaiting() {
    const wrap = byId("ap-waiting"), box = byId("ap-waiting-list"), noteEl = byId("ap-waiting-note");
    clear(box); noteEl.textContent = "";
    if (!loaded) { wrap.hidden = true; return; }
    if (waiting === null) {
      wrap.hidden = false;
      byId("ap-waiting-title").textContent = "Approved, not yet applied";
      noteEl.textContent = "Could not check which approved suggestions are still waiting to be applied.";
      return;
    }
    if (!waiting.length) { wrap.hidden = true; return; }
    wrap.hidden = false;
    byId("ap-waiting-title").textContent = "Approved, not yet applied (" + waitingTotal + ")";
    noteEl.textContent = "These were approved by the earlier two-step process, but the group's official record has not been updated.";
    box.appendChild(rowList(waiting, true));
    if (waitingTotal > waiting.length) box.appendChild(el("p", { "class": "track-more" }, "Showing the oldest " + waiting.length + " of " + waitingTotal + "."));
  }

  function renderList() {
    const box = byId("ap-list"), summary = byId("ap-list-summary");
    renderCount();
    renderWaiting();
    if (!loaded) {
      summary.textContent = "";
      if (failed) note(box, failed, true, loadList); else note(box, "Loading pending suggestions…");
      return;
    }
    summary.textContent = (pendingTotal === 0 ? "Nothing is waiting for review." : "Oldest first. Select one to see its details.") + (failed ? " (Could not refresh: showing the last list.)" : "");
    if (!items.length) { note(box, "There are no pending suggestions."); return; }

    clear(box);
    box.appendChild(rowList(items));
    if (truncated) box.appendChild(el("p", { "class": "track-more" }, "Showing the oldest " + items.length + " of " + pendingTotal + " pending suggestions."));
  }

  function loadList() {
    const token = window.Approver.getToken();
    if (!token) { window.Approver.expire(); return Promise.resolve(); }
    const mine = session, seq = ++listSeq;
    failed = "";
    if (!loaded) renderList();
    byId("ap-refresh").disabled = true;
    return Api.approverList(token).then(data => {
      if (mine !== session || seq !== listSeq) return;
      items = data.suggestions; pendingTotal = Number(data.pendingTotal); truncated = !!data.truncated;
      waiting = Array.isArray(data.approvedUnapplied) ? data.approvedUnapplied : null;
      waitingTotal = waiting ? Number(data.approvedUnappliedTotal) : null;
      loaded = true; failed = "";
      applyUnsure.clear();                                       // the list was read again, so an unknown Apply outcome is now known
    }).catch(err => {
      if (mine !== session || seq !== listSeq) return;
      if (sessionEnded(err)) return;
      failed = errorText(err);
    }).then(() => {
      if (mine !== session || seq !== listSeq) return;
      byId("ap-refresh").disabled = false;
      renderList();
    });
  }

  /* ----------------------------- the details ----------------------------- */

  function fieldList(lines) {
    const dl = el("dl", { "class": "fields review-fields" });
    lines.forEach(l => {
      const v = String(l.value == null ? "" : l.value);
      dl.appendChild(el("dt", null, l.label));
      dl.appendChild(el("dd", v ? { "class": "comment-text" } : { "class": "muted" }, v || "Not recorded"));
    });
    return dl;
  }

  function section(title, body) {
    return el("section", { "class": "detail-section" }, [el("h3", null, title), body]);
  }

  // Step 2B: official record and proposed change side by side. A changed row says "Changed" in words (not by colour alone).
  function compareTable(changes) {
    const body = el("tbody");
    changes.forEach(c => {
      const cur = String(c.current == null ? "" : c.current), prop = String(c.proposed == null ? "" : c.proposed);
      body.appendChild(el("tr", { "class": c.changed ? "compare-changed" : "compare-same" }, [
        el("th", { scope: "row" }, c.label),
        el("td", cur ? { "class": "comment-text" } : { "class": "muted" }, cur || "Not recorded"),
        el("td", prop ? { "class": "comment-text" } : { "class": "muted" }, [
          prop || "Not recorded",
          c.changed ? el("span", { "class": "compare-tag" }, "Changed") : el("span", { "class": "compare-tag compare-tag-same" }, "No change")
        ])
      ]));
    });
    return el("div", { "class": "compare-wrap" }, el("table", { "class": "compare", id: "ap-compare" }, [
      el("thead", null, el("tr", null, [el("th", { scope: "col" }, "Item"), el("th", { scope: "col" }, "Original"), el("th", { scope: "col" }, "Proposed")])),
      body
    ]));
  }

  // Step 2B: the registration number check. Only a duplicate is an alert; everything else is plain information.
  function regCheckBox(rc) {
    const text = friendly(rc.message);
    if (rc.state === "DUPLICATE") return el("p", { "class": "notice", role: "alert", id: "ap-regcheck" }, "Duplicate. " + text);
    if (rc.state === "UNIQUE") return el("p", { "class": "reg-check reg-check-ok", role: "status", id: "ap-regcheck" }, "Unique. " + text);
    return el("p", { "class": "detail-text muted", id: "ap-regcheck" }, text);
  }

  // Step 2C: readiness text. r = { status, missing[] } from the server. Words, not colour alone.
  function readinessValid(r) { return !!(r && typeof r === "object" && (r.status === "READY" || r.status === "UNREADY") && Array.isArray(r.missing)); }
  function readinessNode(r) {
    const ready = r.status === "READY" && !r.missing.length;
    if (ready) return el("span", null, [el("strong", null, "Ready"), " — all required information is present."]);
    return el("span", null, [el("strong", null, "Unready"), " — missing information:", el("ul", { "class": "missing-list" }, r.missing.map(m => el("li", null, String(m))))]);
  }

  // Step 2C: the group's status now and after approving (advice from the server's read-only preview; the server recalculates when Approve is pressed).
  function readinessPreviewSection(rv) {
    const rd = rv && rv.readiness && typeof rv.readiness === "object" ? rv.readiness : null;
    if (!rd || !readinessValid(rd.before)) return null;
    const dl = el("dl", { "class": "fields review-fields", id: "ap-readiness" });
    dl.appendChild(el("dt", null, "Status now"));
    dl.appendChild(el("dd", { id: "ap-readiness-now" }, readinessNode(rd.before)));
    dl.appendChild(el("dt", null, "After approving"));
    if (readinessValid(rd.after)) {
      dl.appendChild(el("dd", { id: "ap-readiness-after" }, [
        readinessNode(rd.after),
        el("span", { "class": "compare-tag" + (rd.changed ? "" : " compare-tag-same") }, rd.changed ? (rd.after.status === "READY" ? "Becomes Ready" : "Becomes Unready") : "Status stays " + (rd.after.status === "READY" ? "Ready" : "Unready"))
      ]));
    } else {
      dl.appendChild(el("dd", { "class": "muted", id: "ap-readiness-after" }, "Not available: this suggestion cannot be approved at the moment."));
    }
    return section("Readiness (automatic)", el("div", null, [dl,
      el("p", { "class": "detail-text muted" }, "Readiness is worked out automatically from the group's record. Nobody sets it and no approver action is needed. Comments and pending suggestions do not affect it.")]));
  }

  // Step 2C: what the server worked out right after an approval was applied.
  function readinessResultNode(s, rd) {
    if (!rd || !readinessValid(rd.after)) return null;
    const who = UI.groupLabel(s.groupId), ready = rd.after.status === "READY" && !rd.after.missing.length;
    const head = rd.changed && rd.before
      ? who + " changed from " + (rd.before.status === "READY" ? "Ready to Unready" : "Unready to Ready") + "."
      : who + " is " + (ready ? "Ready" : "Unready") + (rd.before ? " (status unchanged)." : ".");
    const box = el("div", { "class": "readiness-result", id: "ap-readiness-result", role: "status" }, [el("p", { "class": "detail-text" }, head)]);
    if (ready) box.appendChild(el("p", { "class": "detail-text" }, "All required information is present."));
    else { box.appendChild(el("p", { "class": "detail-text" }, "Still missing:")); box.appendChild(el("ul", { "class": "missing-list" }, rd.after.missing.map(m => el("li", null, String(m))))); }
    return box;
  }

  function renderDetail(s) {
    const box = byId("ap-detail");
    clear(box);
    const topic = clean(s.groupTopic);
    box.appendChild(el("p", { "class": "detail-id" }, "Suggestion"));
    box.appendChild(el("h2", { "class": "detail-topic", id: "ap-detail-title", tabindex: "-1" }, [
      s.suggestionId, " ", el("span", { "class": "status status-" + (STATUS_WORDS[s.status] || "pending") }, s.status)
    ]));

    if (s.groupMissing) {
      box.appendChild(el("p", { "class": "notice", role: "alert" }, "This research group is no longer in the record. Check with the tracker owner before relying on this suggestion."));
    } else if (s.needsFreshReview) {
      box.appendChild(el("p", { "class": "notice", role: "alert" },
        "This group's record has changed since this was suggested (suggested against version " + s.baseVersion + ", now version " + s.currentVersion + "). Check the current record below before deciding."));
    }

    box.appendChild(fieldList([
      { label: "Type", value: TYPE_LABELS[s.type] || TYPE_LABELS.OTHER },
      { label: "Group", value: UI.groupLabel(s.groupId) + (topic ? " · " + topic : "") },
      { label: "Submitted", value: formatDate(s.submittedAt) },
      { label: "Group version", value: s.currentVersion == null ? "" : String(s.currentVersion) }
    ]));

    box.appendChild(section("What the record says now", s.current.length ? fieldList(s.current) : el("p", { "class": "detail-text muted" }, "Nothing to compare: this suggestion adds something new.")));
    const rv = s.review && typeof s.review === "object" ? s.review : null;           // Step 2B (absent in older replies: the sections above and below are all there is)
    const changes = rv && Array.isArray(rv.changes) ? rv.changes : [];
    if (changes.length) box.appendChild(section("Original and proposed", compareTable(changes)));
    if (rv && rv.regCheck && rv.regCheck.message) box.appendChild(section("Registration number check", regCheckBox(rv.regCheck)));
    const readinessBox = readinessPreviewSection(rv); if (readinessBox) box.appendChild(readinessBox);
    box.appendChild(section("Proposed change", s.proposedChange
      ? el("p", { "class": "detail-text comment-text" }, s.proposedChange)
      : el("p", { "class": "detail-text muted" }, s.type === "MEMBER_REMOVE" ? "Remove this member from the group." : "No text was given.")));
    box.appendChild(section("Reason given", s.explanation
      ? el("p", { "class": "detail-text comment-text" }, s.explanation)
      : el("p", { "class": "detail-text muted" }, "No reason was given.")));
    if (s.needsFreshReview && s.atSubmission && s.atSubmission.length) {
      box.appendChild(section("What the record said when it was suggested", fieldList(s.atSubmission)));
    }
    box.appendChild(decisionSection(s));
  }

  /* ----------------------------- the decision (Steps 8A and 8B) ----------------------------- */

  // Step 8B: sends the decision to the server. Never retried automatically. If the session token is gone the person is sent to the login.
  function submitDecision(decision, s, note) {
    const token = window.Approver.getToken();
    if (!token) { window.Approver.expire(); return Promise.resolve({ expired: true }); }
    return Api.approverDecide(token, s.suggestionId, decision, note);
  }

  function decisionSection(s) {
    if (s.status === "APPROVED" && s.applied !== true) {        // Step 12B4: approved, and not (or not known to be) applied
      return section("Decision", el("p", { "class": "notice", role: "status", id: "ap-unapplied" }, s.applied === false
        ? "This suggestion was approved, but it has NOT been applied to the group's official record yet."
        : "This suggestion was approved. Whether it has been applied to the group's official record could not be checked."));
    }
    if (s.status !== "PENDING") {
      return section("Decision", el("p", { "class": "detail-text muted" }, "This suggestion has already been " + (STATUS_WORDS[s.status] || "decided") + ". No further action is needed."));
    }
    const box = el("div", { "class": "decision", id: "ap-decision" });
    showChoice(box, s);
    return section("Decision", box);
  }

  function showChoice(box, s, message) {
    clear(box);
    if (message) box.appendChild(el("p", { "class": "notice notice-ok", role: "status", id: "ap-decision-result" }, friendly(message)));
    // Step 2B: the server's advance warning. A duplicate registration number can never be approved, so Approve is disabled for it (Reject stays).
    // Any other predicted refusal (for example the record changed since) is only advice: Approve stays available and the server's answer is shown, as before.
    const rv = s.review && typeof s.review === "object" ? s.review : null;
    const duplicate = !!(rv && rv.canApprove === false && rv.blockedCode === "DUPLICATE_REG_NO");
    if (duplicate) {
      box.appendChild(el("p", { "class": "notice", role: "alert", id: "ap-blocked" },
        "This cannot be approved: " + friendly(rv.blockedMessage || "the registration number is already used.") + " You can still reject it."));
    } else if (rv && rv.canApprove === false && rv.blockedCode && rv.blockedCode !== "STALE_VERSION" && rv.blockedMessage) {   // a changed record already has its own notice above
      box.appendChild(el("p", { "class": "detail-text confirm-warn", id: "ap-expect-refusal" }, "Approving this is expected to be refused: " + friendly(rv.blockedMessage)));
    }
    box.appendChild(el("p", { "class": "detail-text muted" }, "This suggestion stays PENDING until a decision is submitted."));
    const approve = el("button", { type: "button", "class": "btn", id: "ap-approve" }, "Approve");
    if (duplicate) { approve.disabled = true; approve.setAttribute("aria-disabled", "true"); }
    const reject = el("button", { type: "button", "class": "btn btn-reject", id: "ap-reject" }, "Reject");
    approve.addEventListener("click", () => showConfirm(box, s, "APPROVE"));
    reject.addEventListener("click", () => showConfirm(box, s, "REJECT"));
    box.appendChild(el("div", { "class": "decision-actions" }, [approve, reject]));
  }

  // The suggestion is no longer open for a decision: no buttons. The message is the server's own wording. Also brings the status tag in the
  // title in line with what the server says (status is one of APPROVED / REJECTED, otherwise the tag is left alone).
  function showClosed(box, message, isError, status, extra) {
    clear(box);
    const note = el("p", { "class": isError ? "notice" : "notice notice-ok", role: isError ? "alert" : "status", id: "ap-decision-result", tabindex: "-1" }, friendly(message));
    box.appendChild(note);
    if (extra) box.appendChild(extra);                                   // Step 2C: the group's recalculated status
    const title = byId("ap-detail-title");
    const tag = title && title.querySelector(".status");
    if (tag && (status === "APPROVED" || status === "REJECTED")) { tag.className = "status status-" + STATUS_WORDS[status]; tag.textContent = status; }
    note.focus();
  }

  // The request failed or was refused. What the person sees depends on whether the decision could have been saved.
  function showDecisionError(box, s, err) {
    const code = err && err.code;
    if (code === "ALREADY_DECIDED") return showClosed(box, errorText(err), true, err.fields && err.fields.status);
    if (code === "NOT_FOUND") return showClosed(box, errorText(err), true);
    if (code === "NETWORK" || code === "TIMEOUT" || code === "BAD_RESPONSE") {
      // Unknown outcome: the server may or may not have saved it. Do not offer the buttons again until the status has been checked.
      clear(box);
      const note = el("p", { "class": "notice", role: "alert", id: "ap-decision-result", tabindex: "-1" },
        "We could not confirm whether your decision was saved. Please check the suggestion's current status before deciding again.");
      const check = el("button", { type: "button", "class": "btn", id: "ap-check-status" }, "Check current status");
      check.addEventListener("click", () => { check.disabled = true; openDetail(s.suggestionId); });
      box.appendChild(note);
      box.appendChild(el("div", { "class": "decision-actions" }, check));
      note.focus();
      return;
    }
    showChoice(box, s);                                                  // nothing was saved: the buttons stay so the person can try again
    box.insertBefore(el("p", { "class": "notice", role: "alert", id: "ap-refused" }, errorText(err)), box.firstChild);
    if (code === "DUPLICATE_REG_NO") { const a = byId("ap-approve"); if (a) { a.disabled = true; a.setAttribute("aria-disabled", "true"); } }   // Step 2B: trying again cannot succeed; Reject stays
  }

  function showConfirm(box, s, decision) {
    const approving = decision === "APPROVE";
    clear(box);
    const verb = approving ? "approve" : "reject";
    const panel = el("div", { "class": "confirm" + (approving ? "" : " confirm-reject"), role: "group", "aria-labelledby": "ap-confirm-title" }, [
      el("p", { "class": "confirm-title", id: "ap-confirm-title" }, (approving ? "Approve" : "Reject") + " suggestion " + s.suggestionId + "?"),
      el("p", { "class": "detail-text" }, approving
        ? "You are about to approve this suggestion for " + UI.groupLabel(s.groupId) + ". Please confirm."
        : "You are about to reject this suggestion for " + UI.groupLabel(s.groupId) + ". Please confirm."),
      s.needsFreshReview || s.groupMissing
        ? el("p", { "class": "detail-text confirm-warn" }, "Reminder: the group's record has changed since this was suggested.") : null,
      el("p", { "class": "detail-text muted" }, approving
        ? "This approves the suggestion and updates the group's official record in one step. It cannot be changed afterwards. If it cannot be applied, nothing changes and it stays pending."
        : "This rejects the suggestion. The group's official record stays exactly as it is. The decision cannot be changed afterwards.")
    ]);
    let noteBox = null, noteCount = null;
    if (!approving) {                                          // Step 8C: optional short rejection note
      noteBox = el("textarea", { id: "ap-reject-note", rows: "3", maxlength: String(NOTE_MAX), "class": "reject-note", "aria-describedby": "ap-reject-note-count" });
      noteCount = el("span", { id: "ap-reject-note-count", "class": "muted reject-note-count" }, "0 / " + NOTE_MAX);
      noteBox.addEventListener("input", () => { noteCount.textContent = noteBox.value.length + " / " + NOTE_MAX; });
      panel.appendChild(el("div", { "class": "reject-note-field" }, [
        el("label", { "for": "ap-reject-note" }, "Rejection note (optional)"), noteBox, noteCount
      ]));
    }
    const yes = el("button", { type: "button", "class": approving ? "btn" : "btn btn-reject", id: "ap-confirm-yes" }, "Yes, " + verb);
    const no = el("button", { type: "button", "class": "btn btn-secondary", id: "ap-confirm-no" }, "Go back");
    const mine = session;
    no.addEventListener("click", () => { showChoice(box, s); byId(approving ? "ap-approve" : "ap-reject").focus(); });
    yes.addEventListener("click", () => {
      const noteText = noteBox ? noteBox.value.trim() : "";
      if (noteText.length > NOTE_MAX) { noteCount.textContent = "Too long: " + noteText.length + " / " + NOTE_MAX; noteBox.focus(); return; }
      yes.disabled = true; no.disabled = true;                 // one click, one submission
      if (noteBox) noteBox.disabled = true;
      submitDecision(decision, s, noteText).then(result => {
        if (mine !== session || (result && result.expired)) return;
        loadList();                                            // the queue and the count now come from the server again
        if (result && result.recordsChanged && window.Dashboard && typeof window.Dashboard.load === "function") window.Dashboard.load(true);   // Step 2C: the public cards show the recalculated status now
        if (!box.isConnected) return;                          // the person left the details meanwhile; the list refresh above is enough
        showClosed(box, result.message, false, result.status, result && result.recordsChanged ? readinessResultNode(s, result.readiness) : null);
      }).catch(err => {
        if (mine !== session) return;
        if (sessionEnded(err)) return;
        if (err && (err.code === "ALREADY_DECIDED" || err.code === "NOT_FOUND" || err.code === "NETWORK" || err.code === "TIMEOUT" || err.code === "BAD_RESPONSE")) loadList();
        if (!box.isConnected) return;
        showDecisionError(box, s, err);
      });
    });
    panel.appendChild(el("div", { "class": "decision-actions" }, [yes, no]));
    box.appendChild(panel);
    no.focus();
  }

  function openDetail(id) {
    const token = window.Approver.getToken();
    if (!token) { window.Approver.expire(); return Promise.resolve(); }
    const mine = session, seq = ++detailSeq;
    openedId = id;
    showView("detail");
    note(byId("ap-detail"), "Loading suggestion…");
    byId("ap-dialog").scrollTop = 0;
    return Api.approverDetail(token, id).then(data => {
      if (mine !== session || seq !== detailSeq) return;
      renderDetail(data.suggestion);
      byId("ap-detail-title").focus();
    }).catch(err => {
      if (mine !== session || seq !== detailSeq) return;
      if (sessionEnded(err)) return;
      note(byId("ap-detail"), errorText(err), true, () => openDetail(id));
    });
  }

  function back() {
    detailSeq++;                                    // a detail reply still on its way is ignored
    clear(byId("ap-detail"));                       // the details are not kept on the page once closed
    showView("list");
    const row = Array.prototype.filter.call(byId("ap-list-view").querySelectorAll("[data-suggestion]"), r => r.getAttribute("data-suggestion") === openedId)[0];
    if (row) row.focus(); else byId("ap-in-title").focus();
    openedId = null;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  // Called by approver.js whenever the dashboard is shown (after login, and when the dialog is reopened while logged in).
  function show() {
    showView("list");
    clear(byId("ap-detail"));
    openedId = null;
    detailSeq++;
    return loadList();
  }

  // Called by approver.js whenever the session ends. Removes every trace of suggestion data from memory and from the page.
  function reset() {
    session++; listSeq++; detailSeq++;
    items = []; pendingTotal = null; truncated = false; waiting = null; waitingTotal = null; loaded = false; failed = ""; openedId = null;
    applyingId = null; applyUnsure.clear(); showApplyResult("");
    clear(byId("ap-list")); clear(byId("ap-detail")); clear(byId("ap-waiting-list")); byId("ap-waiting").hidden = true;
    byId("ap-list-summary").textContent = "";
    byId("ap-refresh").disabled = false;
    renderCount();
    showView("list");
  }

  function init() {
    if (!byId("ap-list")) return;
    byId("ap-refresh").addEventListener("click", loadList);
    byId("ap-back").addEventListener("click", back);
  }

  document.addEventListener("DOMContentLoaded", init);
  window.ApproverReview = Object.freeze({ show, reset });
})();
