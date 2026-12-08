/*
 * control.js — Cohort Stage 3A: the Control Center (control.html). Loaded after config.js and api.js.
 *
 * What it does: shows an approver password screen, sends the password to the Apps Script backend (Api.approverUnlock), and, once the server has
 * accepted it, lists every cohort with its status and group count (Api.approverCohorts). Stage 3B adds the New cohort form (Api.approverCreateCohort). Stage 3C adds Open, Copy link and Rename. Stage 3D adds
 * close and reopen (registration or the whole cohort).
 *
 * SECURITY RULES (the same as js/approver.js; do not weaken):
 *   - The password is verified ONLY by the Apps Script backend. It is not written in any file of this frontend, is never stored
 *     (no localStorage, sessionStorage, cookie or URL), is cleared from the field as soon as it is sent, and the server never sends it back.
 *   - The token the server returns is kept in a JavaScript variable only. A page reload logs the approver out. That is intended.
 *     (This page and the tracker's Approver Login are separate pages, so each has its own login.)
 *   - Until the server accepts the password nothing about any cohort is requested or shown. Hiding or showing a section is not security:
 *     the server checks the token on every request, and when it answers UNAUTHORIZED this page wipes the list and shows the login again.
 *   - Server text goes on the page with textContent only (never innerHTML).
 */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);

  let token = null;                 // in memory only
  let sessionEndsAt = 0;            // ms since 1970
  let sessionTimer = null;
  let lockedUntil = 0;              // ms since 1970 (a mirror of the server's lock-out, for display)
  let countdownTimer = null;
  let busy = false;                 // a login request is in flight
  let loadSeq = 0;                  // only the newest list response may update the screen

  let creating = false;             // a New cohort request is in flight
  let checkinCohorts = [];
  let editingCheckinId = null;
  let checkinQuestionDraft = [];
  let resultsCheckinId = null;
  let resultsSeq = 0;

  const STATUS_LABELS = {
    REGISTRATION_OPEN: "Registration open",
    REGISTRATION_CLOSED: "Registration closed",
    COHORT_CLOSED: "Cohort closed"
  };

  /* ------------------------------- small helpers ------------------------------- */

  function loggedIn() { return token !== null && Date.now() < sessionEndsAt; }
  function isLocked() { return Date.now() < lockedUntil; }
  function two(n) { return n < 10 ? "0" + n : String(n); }

  function showAlert(text) {
    const box = byId("cc-alert");
    box.textContent = text || "";
    box.hidden = !text;
  }

  function fieldError(text) {
    const e = byId("e-cc-password");
    e.textContent = text || "";
    e.hidden = !text;
    byId("f-cc-password").classList.toggle("has-error", !!text);
    byId("cc-password").setAttribute("aria-invalid", text ? "true" : "false");
  }

  function updateControls() {
    const locked = isLocked();
    byId("cc-submit").disabled = busy || locked;
    byId("cc-password").disabled = busy || locked;
    byId("cc-toggle").disabled = busy || locked;
  }

  function setBusy(on) {
    busy = on;
    byId("cc-form").setAttribute("aria-busy", on ? "true" : "false");
    byId("cc-submit").textContent = on ? "Checking…" : "Log in";
    updateControls();
  }

  function errorText(err) {
    const code = err && err.code;
    if (code === "NOT_CONFIGURED") return "The tracker is not connected yet.";
    if (code === "TIMEOUT") return "The server took too long to respond. Please try again.";
    if (code === "NETWORK") return "Could not reach the server. Check your connection and try again.";
    return (err && err.message) || "Something went wrong. Please try again.";
  }

  function tickCountdown() {
    const left = lockedUntil - Date.now();
    const line = byId("cc-countdown");
    if (left <= 0) {
      clearInterval(countdownTimer); countdownTimer = null;
      lockedUntil = 0;
      line.hidden = true; line.textContent = "";
      showAlert("");
      updateControls();
      if (!loggedIn()) byId("cc-password").focus();
      return;
    }
    const s = Math.ceil(left / 1000);
    line.textContent = "You can try again in " + Math.floor(s / 60) + ":" + two(s % 60);
    line.hidden = false;
  }

  function startLock(seconds, message) {
    const secs = Number(seconds) > 0 ? Number(seconds) : 15 * 60;
    lockedUntil = Date.now() + secs * 1000;
    showAlert(message || "Too many incorrect attempts. Login is locked for a while.");
    fieldError("");
    updateControls();
    clearInterval(countdownTimer);
    tickCountdown();
    countdownTimer = setInterval(tickCountdown, 1000);
  }

  /* ------------------------------ which screen ------------------------------ */

  // Wipes everything the list put on the page. Called however a session ends, and before anything is shown to a person who is not logged in.
  function wipeList() {
    wipeNewForm();
    loadSeq++;                                                      // a reply still on its way is ignored
    byId("cc-list").textContent = "";
    clearStats();
    if (byId("cc-checkin-list")) byId("cc-checkin-list").textContent = "";
    if (byId("cc-checkin-status")) byId("cc-checkin-status").textContent = "";
    hideResults();
    if (byId("cc-checkin-cohort")) byId("cc-checkin-cohort").textContent = "";
    byId("cc-status").textContent = "";
    byId("cc-session-note").textContent = "";
    const empty = byId("cc-empty");
    empty.textContent = ""; empty.hidden = true; empty.classList.remove("error");
  }

  /* ------------------------------- new cohort ------------------------------- */

  // The ID the server will make from a name (Cohort.gs cohortNewName_). Shown only as a preview: the server decides.
  function idFor(name) {
    return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function cleanName() { return byId("cc-name").value.replace(/\s+/g, " ").trim(); }

  function showPreview() {
    const id = idFor(cleanName());
    byId("cc-id-preview").textContent = id ? "Link ID: " + id + " (cannot be changed later)" : "";
  }

  function nameError(text) {
    const e = byId("e-cc-name");
    e.textContent = text || "";
    e.hidden = !text;
    byId("f-cc-name").classList.toggle("has-error", !!text);
    byId("cc-name").setAttribute("aria-invalid", text ? "true" : "false");
  }

  function setCreating(on) {
    creating = on;
    byId("cc-new").setAttribute("aria-busy", on ? "true" : "false");
    byId("cc-name").disabled = on;
    byId("cc-create").disabled = on;
    byId("cc-create").textContent = on ? "Creating…" : "Create cohort";
  }

  function wipeNewForm() {
    setCreating(false);
    byId("cc-name").value = "";
    byId("cc-id-preview").textContent = "";
    byId("cc-new-status").textContent = "";
    nameError("");
  }

  function createCohort(event) {
    event.preventDefault();
    if (creating || !loggedIn()) return;
    const name = cleanName();
    byId("cc-new-status").textContent = "";
    if (!name) { nameError("Enter the cohort's name."); byId("cc-name").focus(); return; }
    nameError("");
    // A cohort cannot be deleted from here and its ID is permanent, so ask once.
    if (!window.confirm("Create the cohort \"" + name + "\"?\n\nLink ID: " + (idFor(name) || "(none)") + "\nThe ID cannot be changed, and a cohort cannot be deleted here.")) return;
    const mineToken = token;
    setCreating(true);
    Api.approverCreateCohort(mineToken, name).then(data => {
      if (token !== mineToken) return;                              // logged out meanwhile
      wipeNewForm();
      byId("cc-new-status").textContent = "Created " + data.cohort.name + " (ID " + data.cohort.id + ").";
      loadCohorts();
    }).catch(err => {
      if (token !== mineToken) return;
      setCreating(false);
      const code = err && err.code;
      if (code === "UNAUTHORIZED") { expire(err.message); return; }
      if (code === "VALIDATION" || code === "COHORT_EXISTS") { nameError(err.message); byId("cc-name").focus(); }
      else if (code === "NETWORK" || code === "TIMEOUT" || code === "BAD_RESPONSE") {
        byId("cc-new-status").textContent = "No clear answer from the server. Check the list above before trying again.";
      } else byId("cc-new-status").textContent = errorText(err);
      loadCohorts();
    });
  }

  function render() {
    const inside = loggedIn();
    byId("cc-login").hidden = inside;
    byId("cc-cohorts").hidden = !inside;
    byId("cc-logout").hidden = !inside;
    byId("cc-tagline").textContent = inside ? "Every research cohort, with its status and number of groups."
                                            : "Approvers only. Log in to see the research cohorts.";
    if (inside) {
      const mins = Math.max(1, Math.round((sessionEndsAt - Date.now()) / 60000));
      byId("cc-session-note").textContent = "Logged in as an approver. This session ends in about " + mins + (mins === 1 ? " minute" : " minutes") + ", or when you log out or reload the page.";
    }
  }

  function endSession(message) {                                    // the person logged out
    const old = token;
    token = null; sessionEndsAt = 0;
    clearTimeout(sessionTimer); sessionTimer = null;
    if (old) Api.approverLogout(old);                               // best effort: the page has already forgotten it
    wipeList();
    byId("cc-password").value = "";
    render();
    if (message) showAlert(message);
    byId("cc-login-title").focus();
  }

  // The session ended without the person asking (the timer ran out, or the server answered UNAUTHORIZED): forget everything, show the login.
  function expire(message) {
    token = null; sessionEndsAt = 0;
    clearTimeout(sessionTimer); sessionTimer = null;
    wipeList();
    byId("cc-password").value = "";
    render();
    showAlert(message || "Your approver session has ended. Please log in again.");
    updateControls();
    if (!isLocked()) byId("cc-password").focus();
  }

  function startSession(newToken, seconds) {
    token = newToken;
    sessionEndsAt = Date.now() + Number(seconds) * 1000;
    clearTimeout(sessionTimer);
    sessionTimer = setTimeout(() => { sessionTimer = null; expire(); }, Number(seconds) * 1000);
  }

  /* --------------------------------- cohorts --------------------------------- */

  function formatDate(value) {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(value || ""));
    return m ? m[1] : String(value || "");
  }

  function groupsText(count) {
    if (count === null || count === undefined) return "Tabs not ready";
    return count === 1 ? "1 group" : count + " groups";
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* ------------------------------ links and rename ------------------------------ */

  // Built from the ID only, so renaming never changes a link. The current cohort keeps the plain site link (as Share Link does).
  function cohortLink(c, register) {
    const url = new URL("./", window.location.href);
    if (!c.isCurrent) url.searchParams.set("cohort", c.id);
    if (register) url.searchParams.set("register", "1");
    return url.href;
  }

  function button(text, label, onClick) {
    const b = el("button", "btn btn-secondary", text);
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.addEventListener("click", onClick);
    return b;
  }

  function copyLink(link, note) {
    note.textContent = "";
    const byHand = () => {                                          // no clipboard: show the link, selected, to copy by hand
      note.textContent = "Copy this link:";
      const box = el("input", "cc-link");
      box.type = "text"; box.readOnly = true; box.value = link; box.setAttribute("aria-label", "Link");
      note.append(box);
      box.select();
    };
    if (!navigator.clipboard || !navigator.clipboard.writeText) { byHand(); return; }
    navigator.clipboard.writeText(link).then(() => { note.textContent = "Link copied: " + link; }, byHand);
  }

  function renameForm(c, li, opener) {
    if (li.querySelector("form")) return;
    const form = el("form", "cc-rename");
    const input = el("input");
    input.type = "text"; input.maxLength = 80; input.value = c.name; input.setAttribute("aria-label", "New name for " + c.name);
    const field = el("div", "field");
    const error = el("p", "field-error");
    error.setAttribute("role", "alert"); error.hidden = true;
    field.append(input, error);
    const save = el("button", "btn", "Save name");
    save.type = "submit";
    const cancel = button("Cancel", "Cancel renaming", () => { form.remove(); opener.focus(); });
    form.append(field, save, cancel);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (save.disabled || !loggedIn()) return;
      const mineToken = token;
      save.disabled = true; cancel.disabled = true; error.hidden = true;
      Api.approverRenameCohort(mineToken, c.id, input.value).then(data => {
        if (token !== mineToken) return;
        loadCohorts("Renamed to " + data.cohort.name + ". Its links have not changed.");
      }).catch(err => {
        if (token !== mineToken) return;
        const code = err && err.code;
        if (code === "UNAUTHORIZED") { expire(err.message); return; }
        if (code === "NETWORK" || code === "TIMEOUT" || code === "BAD_RESPONSE") { loadCohorts("No clear answer from the server. Check the name in the list before trying again."); return; }
        save.disabled = false; cancel.disabled = false;
        error.textContent = errorText(err); error.hidden = false;
        input.focus();
      });
    });
    li.append(form);
    input.focus();
  }

  function actions(c, li) {
    const bar = el("div", "cc-actions");
    const note = el("p", "cc-note");
    note.setAttribute("role", "status");
    const open = el("a", "btn btn-secondary", "Open");
    open.href = cohortLink(c); open.target = "_blank"; open.rel = "noopener";     // a new tab, so this page stays logged in
    open.setAttribute("aria-label", "Open " + c.name + " in a new tab");
    bar.append(open,
      button("Copy tracker link", "Copy tracker link for " + c.name, () => copyLink(cohortLink(c), note)),
      button("Copy registration link", "Copy registration link for " + c.name, () => copyLink(cohortLink(c, true), note)));
    if (!c.isCurrent) {
      const rename = button("Rename", "Rename " + c.name, () => renameForm(c, li, rename));
      bar.append(rename);
    }
    statusChoices(c.status).forEach(choice => bar.append(button(choice[0], choice[0] + " for " + c.name, () => setStatus(c, choice, bar, note))));
    li.append(bar, note);
  }

  // Stage 3D: the buttons that fit the current status. Reopening a closed cohort leaves registration closed, so it is never reopened by accident.
  function statusChoices(status) {
    const closeCohort = ["Close cohort", "COHORT_CLOSED", "Nobody can register, suggest, approve or reject until it is reopened. It can still be viewed."];
    if (status === "COHORT_CLOSED") return [["Reopen cohort", "REGISTRATION_CLOSED", "Suggestions and approvals work again. Registration stays closed until you reopen it."]];
    if (status === "REGISTRATION_CLOSED") return [["Reopen registration", "REGISTRATION_OPEN", "New groups can register again."], closeCohort];
    return [["Close registration", "REGISTRATION_CLOSED", "No new groups can register. Suggestions and approvals still work."], closeCohort];
  }

  function setStatus(c, choice, bar, note) {
    const [label, status, effect] = choice;
    if (!loggedIn() || !window.confirm(label + " for \"" + c.name + "\"?\n\n" + effect)) return;
    const mineToken = token;
    const buttons = bar.querySelectorAll("button");
    buttons.forEach(b => { b.disabled = true; });
    note.textContent = "Saving…";
    Api.approverSetCohortStatus(mineToken, c.id, status).then(() => {
      if (token !== mineToken) return;
      loadCohorts(c.name + ": " + STATUS_LABELS[status].toLowerCase() + ".");
    }).catch(err => {
      if (token !== mineToken) return;
      const code = err && err.code;
      if (code === "UNAUTHORIZED") { expire(err.message); return; }
      if (code === "NETWORK" || code === "TIMEOUT" || code === "BAD_RESPONSE") { loadCohorts("No clear answer from the server. Check the status in the list before trying again."); return; }
      buttons.forEach(b => { b.disabled = false; });
      note.textContent = errorText(err);
    });
  }

  function showEmpty(text, isError, withRetry) {
    const box = byId("cc-empty");
    box.textContent = text;
    box.classList.toggle("error", !!isError);
    if (withRetry) {
      const retry = el("button", "btn btn-secondary", "Try again");
      retry.type = "button";
      retry.addEventListener("click", loadCohorts);
      box.append(document.createElement("br"), retry);
    }
    box.hidden = false;
  }

  // The overview tiles at the top of the page. Numbers only, taken from the list the server just sent; they are text, never HTML.
  function showStats(cohorts) {
    const set = (id, value) => { const node = byId(id); if (node) node.textContent = value; };
    const known = cohorts.filter(c => c.groupCount !== null && c.groupCount !== undefined);
    set("cc-stat-total", String(cohorts.length));
    set("cc-stat-open", String(cohorts.filter(c => c.status === "REGISTRATION_OPEN").length));
    set("cc-stat-closed", String(cohorts.filter(c => c.status === "COHORT_CLOSED" || c.status === "REGISTRATION_CLOSED").length));
    set("cc-stat-groups", known.length ? String(known.reduce((sum, c) => sum + Number(c.groupCount), 0)) : "–");
  }
  function clearStats() { ["cc-stat-total", "cc-stat-open", "cc-stat-closed", "cc-stat-groups"].forEach(id => { const n = byId(id); if (n) n.textContent = "–"; }); }

  function renderCohorts(data) {
    const list = byId("cc-list");
    list.textContent = "";
    data.cohorts.forEach(c => {
      const li = el("li", "cc-row");
      const info = el("div", "cc-info");
      const title = el("span", "cc-name", String(c.name || c.id));
      info.append(title);
      if (c.isCurrent) info.append(el("span", "cc-current", "Current"));
      const meta = el("span", "cc-meta");
      meta.append(el("span", "cc-id", "ID " + String(c.id)));
      if (c.createdAt) meta.append(el("span", "cc-created", "Created " + formatDate(c.createdAt)));
      info.append(meta);
      const side = el("div", "cc-side");
      const status = String(c.status || "");
      side.append(el("span", "badge " + (status === "REGISTRATION_OPEN" ? "badge-ready" : status ? "badge-unready" : "badge-unknown") + (status ? " st-" + status : ""),
        STATUS_LABELS[status] || "Status not recorded"));
      side.append(el("span", "cc-count" + (c.groupCount === null || c.groupCount === undefined ? " unset" : ""), groupsText(c.groupCount)));
      li.append(info, side);
      actions(c, li);
      list.append(li);
    });
    showStats(data.cohorts);
    setupCheckinUI(data.cohorts);
    const notes = [];
    if (data.truncated) notes.push("Only the first " + data.cohorts.length + " cohorts are shown.");
    if (Number(data.skippedRows) > 0) notes.push(data.skippedRows + (data.skippedRows === 1 ? " row" : " rows") + " in the Cohorts tab could not be used and " + (data.skippedRows === 1 ? "is" : "are") + " not listed. Ask the tracker owner to check it.");
    byId("cc-status").textContent = notes.join(" ");
  }


  function selectedCheckinCohort() { return byId("cc-checkin-cohort").value; }
  function renderQuestionBuilder() {
    const host=byId("cc-checkin-questions"); host.textContent="";
    checkinQuestionDraft.forEach((q,index)=>{
      const wrap=el("div","cc-checkin-question"), top=el("div","cc-head"), label=el("strong","","Question "+(index+1));
      const type=document.createElement("select"); type.setAttribute("aria-label","Question "+(index+1)+" type");
      [["yesno","Yes / No"],["multiple","Multiple choice"],["text","Written answer"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;type.append(o);}); type.value=q.type;
      type.addEventListener("change",()=>{q.type=type.value;if(q.type==="multiple"&&!Array.isArray(q.options))q.options=["Option 1","Option 2"];renderQuestionBuilder();});
      const remove=el("button","btn btn-secondary","Remove"); remove.type="button"; remove.addEventListener("click",()=>{checkinQuestionDraft.splice(index,1);renderQuestionBuilder();});
      top.append(label,type,remove); wrap.append(top);
      const prompt=document.createElement("input"); prompt.type="text"; prompt.maxLength=300; prompt.placeholder="Enter the question"; prompt.value=q.prompt||""; prompt.setAttribute("aria-label","Question "+(index+1)+" wording"); prompt.addEventListener("input",()=>q.prompt=prompt.value); wrap.append(prompt);
      if(q.type==="multiple"){const opts=document.createElement("textarea");opts.rows=3;opts.placeholder="One answer option per line";opts.value=(q.options||[]).join("\n");opts.setAttribute("aria-label","Question "+(index+1)+" answer options");opts.addEventListener("input",()=>q.options=opts.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean));wrap.append(opts);}
      host.append(wrap);
    });
  }
  function resetCheckinForm() { editingCheckinId=null; byId("cc-checkin-title").value=""; checkinQuestionDraft=[{type:"yesno",prompt:""}]; renderQuestionBuilder(); byId("cc-checkin-save").textContent="Post Check-In"; byId("cc-checkin-cancel").hidden=true; }
  function loadCheckIns() {
    if (!loggedIn() || !selectedCheckinCohort()) return;
    const cid=selectedCheckinCohort(), mineToken=token;
    byId("cc-checkin-status").textContent="Loading Check-Ins…"; byId("cc-checkin-list").textContent="";
    Api.approverCheckIns(mineToken,cid).then(data=>{ if(token!==mineToken || cid!==selectedCheckinCohort()) return;
      byId("cc-checkin-status").textContent=data.checkins.length ? "" : "No Check-Ins have been posted for this cohort.";
      data.checkins.forEach(c=>{ const li=el("li","cc-row"), info=el("div","cc-info"), side=el("div","cc-side");
        info.append(el("strong","cc-name",c.title),el("span","cc-meta",c.questions.length+" questions · "+c.status));
        c.questions.forEach((q,i)=>info.append(el("span","cc-meta",(i+1)+". ["+q.type+"] "+q.prompt)));
        side.append(el("span","badge "+(c.status==="OPEN"?"badge-ready":"badge-unready"),c.status)); const res=el("button","btn btn-secondary","Results"); res.type="button"; res.addEventListener("click",()=>showResults(c.id,c.title)); side.append(res);
        if(c.status==="OPEN"){ const edit=el("button","btn btn-secondary","Edit wording"); edit.type="button"; edit.addEventListener("click",()=>{editingCheckinId=c.id;byId("cc-checkin-title").value=c.title;checkinQuestionDraft=c.questions.map(q=>JSON.parse(JSON.stringify(q)));renderQuestionBuilder();byId("cc-checkin-save").textContent="Save changes";byId("cc-checkin-cancel").hidden=false;byId("cc-checkin-title").focus();}); side.append(edit); const close=el("button","btn btn-secondary","Close"); close.type="button"; close.addEventListener("click",()=>closeCheckIn(c.id)); side.append(close); }
        li.append(info,side); byId("cc-checkin-list").append(li); });
    }).catch(err=>{if(token!==mineToken)return;if(err&&err.code==="UNAUTHORIZED"){expire(err.message);return;}byId("cc-checkin-status").textContent=errorText(err);});
  }
  /* ---- Step 3: results and clearing one group's response (approver only; everything comes from the server) ---- */
  const groupName = g => g.leaderName ? g.label + " (" + g.leaderName + ")" : g.label;
  function resultsError(err) { if (err && err.code === "UNAUTHORIZED") { expire(err.message); return; } byId("cc-results-status").textContent = errorText(err); }
  function hideResults() { resultsCheckinId = null; resultsSeq++; const box = byId("cc-checkin-results"); if (box) box.hidden = true; if (byId("cc-results-body")) byId("cc-results-body").textContent = ""; if (byId("cc-results-status")) byId("cc-results-status").textContent = ""; }
  function showResults(id, title) { resultsCheckinId = id; byId("cc-results-title").textContent = "Results: " + title; byId("cc-checkin-results").hidden = false; loadResults(true); }
  function loadResults(focus, note) {                              // note: a message to keep on screen once the fresh results are in (e.g. what was just cleared)
    if (!loggedIn() || !resultsCheckinId) return;
    const id = resultsCheckinId, cid = selectedCheckinCohort(), mineToken = token, seq = ++resultsSeq;
    byId("cc-results-status").textContent = "Loading results…"; byId("cc-results-body").textContent = "";
    Api.approverCheckInResults(mineToken, cid, id).then(data => {
      if (seq !== resultsSeq || token !== mineToken || id !== resultsCheckinId || cid !== selectedCheckinCohort()) return;   // a newer click, another cohort or a logout: ignore this reply
      byId("cc-results-status").textContent = note || ""; renderResults(data.results);
      if (focus) byId("cc-results-title").focus();
    }).catch(err => { if (seq !== resultsSeq || token !== mineToken) return; resultsError(err); });
  }
  function groupList(groups) {
    const ul = el("ul", "cc-results-groups");
    groups.forEach(g => ul.append(el("li", "", groupName(g))));
    if (!groups.length) ul.append(el("li", "cc-meta", "No groups."));
    return ul;
  }
  function renderResults(r) {
    const body = byId("cc-results-body"); body.textContent = "";
    const t = r.totals, open = r.checkin.status === "OPEN";
    body.append(el("p", "cc-results-summary", t.submitted + " of " + t.registered + (t.registered === 1 ? " group has" : " groups have") + " submitted · " + t.pending + " pending · " + r.checkin.status));
    const pend = el("div", "cc-results-block"); pend.append(el("h4", "", "Pending (" + r.pending.length + ")"));
    pend.append(r.pending.length ? groupList(r.pending) : el("p", "cc-meta", "Every registered group has submitted.")); body.append(pend);
    r.questions.forEach((q, i) => {
      const block = el("div", "cc-results-block"); block.append(el("h4", "", (i + 1) + ". " + q.prompt));
      block.append(el("p", "cc-meta", q.answered + (q.answered === 1 ? " answer" : " answers")));
      if (q.type === "text") {
        const ul = el("ul", "cc-results-text");
        q.answers.forEach(a => { const li = el("li"); li.append(el("strong", "", groupName(a)), el("span", "cc-results-answer", a.value)); ul.append(li); });
        if (!q.answers.length) ul.append(el("li", "cc-meta", "No written answers yet."));
        block.append(ul);
      } else {
        const bar = el("div", "cc-results-choices"), panel = el("div", "cc-results-panel"); let shown = null;
        q.choices.forEach(c => {
          const b = el("button", "btn btn-secondary", c.value + " · " + c.count); b.type = "button"; b.setAttribute("aria-expanded", "false");
          b.addEventListener("click", () => {
            const same = shown === b; bar.querySelectorAll("button").forEach(x => x.setAttribute("aria-expanded", "false")); panel.textContent = ""; shown = null;
            if (same) return;
            shown = b; b.setAttribute("aria-expanded", "true"); panel.append(el("p", "cc-meta", "Groups that answered “" + c.value + "”:"), groupList(c.groups));
          });
          bar.append(b);
        });
        block.append(bar, panel);
      }
      body.append(block);
    });
    const subs = el("div", "cc-results-block"); subs.append(el("h4", "", "Submitted responses (" + r.submitted.length + ")"));
    if (open) subs.append(el("p", "cc-meta", "If the wrong person submitted for a group, clear that group’s response so the real leader can submit again."));
    else subs.append(el("p", "cc-meta", "This Check-In is closed, so responses can no longer be cleared."));
    const ul = el("ul", "cc-results-groups");
    r.submitted.forEach(g => {
      const li = el("li", "cc-results-sub");
      li.append(el("span", "", groupName(g) + (g.registered ? "" : " — no longer registered") + " · " + (g.submittedAt ? new Date(g.submittedAt).toLocaleString() : "")));
      if (open) { const clear = el("button", "btn btn-secondary", "Clear response"); clear.type = "button"; clear.setAttribute("aria-label", "Clear response for " + groupName(g)); clear.addEventListener("click", () => clearResponse(g, clear)); li.append(clear); }
      ul.append(li);
    });
    if (!r.submitted.length) ul.append(el("li", "cc-meta", "No responses yet."));
    subs.append(ul); body.append(subs);
  }
  function clearResponse(g, button) {
    if (!window.confirm("Clear the response from " + groupName(g) + "? It will be deleted permanently and the group can submit again.")) return;
    const id = resultsCheckinId, cid = selectedCheckinCohort(), mineToken = token; button.disabled = true;
    Api.approverClearCheckInResponse(mineToken, cid, id, g.groupId).then(() => { if (token !== mineToken || id !== resultsCheckinId) return; loadResults(false, "Cleared the response from " + groupName(g) + ". The group can submit again."); })
      .catch(err => { button.disabled = false; if (token !== mineToken) return; resultsError(err); });
  }
  function closeCheckIn(id) { if(!window.confirm("Close this Check-In? It will no longer be editable and future responses will not be accepted."))return; const mine=token,cid=selectedCheckinCohort(); Api.approverCloseCheckIn(mine,cid,id).then(()=>loadCheckIns()).catch(err=>{if(err&&err.code==="UNAUTHORIZED")expire(err.message);else byId("cc-checkin-status").textContent=errorText(err);}); }
  function saveCheckIn(event) { event.preventDefault(); if(!loggedIn())return; const title=byId("cc-checkin-title").value.trim(); const questions=checkinQuestionDraft.map(q=>({type:q.type,prompt:String(q.prompt||"").trim(),...(q.type==="multiple"?{options:(q.options||[]).slice()}:{}),...(q.id?{id:q.id}:{})})); if(!title||!questions.length||questions.some(q=>!q.prompt)){byId("cc-checkin-status").textContent="Enter a title and complete every question.";return;} const mine=token,cid=selectedCheckinCohort(),id=editingCheckinId; byId("cc-checkin-save").disabled=true; const request=id?Api.approverUpdateCheckIn(mine,cid,id,title,questions):Api.approverCreateCheckIn(mine,cid,title,questions); request.then(()=>{resetCheckinForm();byId("cc-checkin-status").textContent=id?"Check-In updated.":"Check-In posted.";loadCheckIns();}).catch(err=>{if(err&&err.code==="UNAUTHORIZED")expire(err.message);else byId("cc-checkin-status").textContent=errorText(err);}).finally(()=>{byId("cc-checkin-save").disabled=false;}); }
  function setupCheckinUI(cohorts) { checkinCohorts=cohorts||[]; const select=byId("cc-checkin-cohort"), old=select.value; select.textContent=""; checkinCohorts.forEach(c=>{const o=document.createElement("option");o.value=c.id;o.textContent=c.name+" ("+c.id+")";select.append(o);}); if(checkinCohorts.some(c=>c.id===old))select.value=old; else if(checkinCohorts.length)select.value=checkinCohorts[0].id; loadCheckIns(); }

  function loadCohorts(message) {                                   // message: shown once the list is back (a click passes an event, ignored)
    if (!loggedIn()) return;
    const mine = ++loadSeq, mineToken = token;
    const refresh = byId("cc-refresh");
    refresh.disabled = true;
    const empty = byId("cc-empty");
    empty.textContent = ""; empty.hidden = true; empty.classList.remove("error");
    byId("cc-status").textContent = "Loading cohorts…";
    Api.approverCohorts(mineToken).then(data => {
      if (mine !== loadSeq || token !== mineToken) return;          // logged out, or a newer request is running
      refresh.disabled = false;
      renderCohorts(data);
      if (typeof message === "string") byId("cc-status").textContent = (message + " " + byId("cc-status").textContent).trim();
      if (!data.cohorts.length) { byId("cc-status").textContent = ""; showEmpty("No cohorts yet."); }
    }).catch(err => {
      if (mine !== loadSeq || token !== mineToken) return;
      refresh.disabled = false;
      if (err && err.code === "UNAUTHORIZED") { expire(err.message); return; }
      byId("cc-list").textContent = "";
    if (byId("cc-checkin-list")) byId("cc-checkin-list").textContent = "";
    if (byId("cc-checkin-status")) byId("cc-checkin-status").textContent = "";
    hideResults();
    if (byId("cc-checkin-cohort")) byId("cc-checkin-cohort").textContent = "";
      byId("cc-status").textContent = "";
      showEmpty(errorText(err), true, true);
    });
  }

  /* -------------------------------- login form -------------------------------- */

  function submit(event) {
    event.preventDefault();
    if (busy || isLocked()) return;
    const field = byId("cc-password");
    const password = field.value;
    showAlert("");
    if (password === "") { fieldError("Enter the password."); field.focus(); return; }
    fieldError("");
    field.value = "";                                               // the password does not stay on the page
    setBusy(true);
    Api.approverUnlock(password).then(data => {
      setBusy(false);
      startSession(data.token, data.expiresInSeconds);
      render();
      byId("cc-cohorts-title").focus();
      loadCohorts();
    }).catch(err => {
      setBusy(false);
      const code = err && err.code;
      if (code === "WRONG_PASSWORD") {
        const left = err.fields && Number(err.fields.attemptsLeft);
        fieldError("Incorrect password." + (left > 0 ? " " + left + (left === 1 ? " attempt" : " attempts") + " left before login is locked." : ""));
      } else if (code === "LOCKED") {
        startLock(err.fields && err.fields.retryAfterSeconds, err.message);
        return;
      } else {
        showAlert(errorText(err));
      }
      field.focus();
    });
  }

  function toggleShow() {
    const field = byId("cc-password");
    const show = field.type === "password";
    field.type = show ? "text" : "password";
    byId("cc-toggle").textContent = show ? "Hide" : "Show";
    byId("cc-toggle").setAttribute("aria-pressed", show ? "true" : "false");
    field.focus();
  }

  function init() {
    if (!byId("cc-form")) return;
    render();
    if (!Api.isConfigured()) {
      showAlert("The tracker is not connected yet.");
      byId("cc-submit").disabled = true; byId("cc-password").disabled = true; byId("cc-toggle").disabled = true;
      return;
    }
    byId("cc-form").addEventListener("submit", submit);
  byId("cc-checkin-form").addEventListener("submit", saveCheckIn);
  byId("cc-checkin-add-question").addEventListener("click", () => { checkinQuestionDraft.push({type:"text",prompt:""}); renderQuestionBuilder(); });
  byId("cc-checkin-cohort").addEventListener("change", () => { hideResults(); resetCheckinForm(); loadCheckIns(); });
  byId("cc-checkin-cancel").addEventListener("click", resetCheckinForm);
  byId("cc-results-refresh").addEventListener("click", () => loadResults(false));
  byId("cc-results-close").addEventListener("click", hideResults);
    byId("cc-toggle").addEventListener("click", toggleShow);
    byId("cc-logout").addEventListener("click", () => endSession("You are logged out."));
    byId("cc-refresh").addEventListener("click", loadCohorts);
    byId("cc-new").addEventListener("submit", createCohort);
    byId("cc-name").addEventListener("input", () => { nameError(""); byId("cc-new-status").textContent = ""; showPreview(); });
    resetCheckinForm();
    byId("cc-password").focus();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
