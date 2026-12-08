/*
 * register.js — "Register a Group". Public; the group is official as soon as the server saves it.
 * Depends on api.js and dashboard.js. The checks here only help the person typing: apps-script/Register.gs decides.
 * Values are only ever placed with value / textContent.
 *
 * Cohort Stage 2B: the registration link. `?register=1` (with or without `?cohort=`) opens this form by itself, ONCE, when the list has first loaded
 * successfully (the form needs the loaded groups to check registration numbers). It goes through the same "Register a Group" button, so a wrong
 * or malformed cohort link (button disabled) never opens it. Only the exact value `1`, given once, counts. `register=1` is dropped from the address
 * when the form is closed, so a reload or a copied address does not open it again. It wins over a `#RG-nnnn` group link in the same address (that part is dropped).
 */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const FIXED = ["topic", "leader.name", "leader.regNo", "leader.email", "leader.phone", "supervisor.name", "supervisor.email", "supervisor.phone"];
  const inputId = key => "rg-" + key.replace(".", "-");

  let rows = [];                 // one { box, name, regNo } per extra member
  let sent = null;               // { body, requestId } of an attempt whose outcome may be unknown
  let sending = false;
  let serial = 0;
  let newId = null;

  const value = input => input.value.replace(/\s+/g, " ").trim();
  const digits = v => String(v == null ? "" : v).replace(/\D/g, "");

  function setError(input, message) {
    const p = byId(input.id + "-error");
    p.textContent = message;
    p.hidden = !message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function field(labelText, numeric) {
    const id = "rg-m" + (++serial);
    const wrap = document.createElement("div"), label = document.createElement("label"), input = document.createElement("input"), error = document.createElement("p");
    wrap.className = "field";
    label.htmlFor = id; label.textContent = labelText;
    input.id = id; input.type = "text"; input.maxLength = numeric ? 30 : 200; input.autocomplete = "off"; input.spellcheck = false;
    if (numeric) input.inputMode = "numeric";
    error.className = "field-error"; error.id = id + "-error"; error.hidden = true;
    wrap.append(label, input, error);
    return { wrap: wrap, input: input };
  }

  function addMember() {
    const box = document.createElement("div"), name = field("Member full name", false), reg = field("Member registration number", true);
    const remove = document.createElement("button");
    box.className = "register-member";
    remove.type = "button"; remove.className = "link-btn"; remove.textContent = "Remove this member";
    const row = { box: box, name: name.input, regNo: reg.input };
    remove.addEventListener("click", () => { rows = rows.filter(r => r !== row); box.remove(); byId("rg-add").focus(); });
    box.append(name.wrap, reg.wrap, remove);
    byId("rg-members").appendChild(box);
    rows.push(row);
    return row;
  }

  // Rows left completely empty are not members.
  const filledRows = () => rows.filter(r => value(r.name) || value(r.regNo));

  function inputFor(key) {
    const m = /^members\.(\d+)\.(name|regNo)$/.exec(key);
    if (!m) return FIXED.indexOf(key) === -1 ? null : byId(inputId(key));
    const row = filledRows()[Number(m[1])];
    return row ? row[m[2]] : null;
  }

  function check() {
    const problems = [];
    const bad = (input, message) => { setError(input, message); problems.push(input); };
    const inputs = FIXED.map(k => byId(inputId(k)));
    filledRows().forEach(r => inputs.push(r.name, r.regNo));
    byId("register-form").querySelectorAll("input, textarea").forEach(i => setError(i, ""));
    inputs.forEach(i => { if (!value(i)) bad(i, "This is required."); });

    // registration numbers: shape, repeats in this form, and numbers already shown in the tracker
    const taken = {};
    Dashboard.getGroups().forEach(g => [g.leader.regNo].concat(g.members.map(m => m.regNo)).forEach(n => { if (digits(n)) taken[digits(n)] = taken[digits(n)] || UI.groupLabel(g.groupId); }));
    const seen = {};
    [byId("rg-leader-regNo")].concat(filledRows().map(r => r.regNo)).forEach(i => {
      const typed = value(i), n = digits(typed);
      if (!typed) return;
      if (!/^[0-9][0-9 -]*$/.test(typed) || n.length < 5 || n.length > 15) bad(i, "Enter the registration number (5 to 15 digits).");
      else if (taken[n]) bad(i, "Registration number " + n + " is already registered in " + taken[n] + ".");
      else if (seen[n]) bad(i, "Registration number " + n + " is entered more than once in this form.");
      seen[n] = true;
    });
    return problems;
  }

  function payload() {
    const v = k => byId(inputId(k)).value;
    return {
      topic: v("topic"),
      leader: { name: v("leader.name"), regNo: v("leader.regNo"), email: v("leader.email"), phone: v("leader.phone") },
      members: filledRows().map(r => ({ name: r.name.value, regNo: r.regNo.value })),
      supervisor: { name: v("supervisor.name"), email: v("supervisor.email"), phone: v("supervisor.phone") }
    };
  }

  function showAlert(message) {
    const box = byId("rg-alert");
    box.textContent = message;
    box.hidden = !message;
    if (message) box.closest(".modal").scrollTop = 0;
  }

  function setBusy(on) {
    sending = on;
    byId("rg-submit").disabled = on;
    byId("rg-submit").textContent = on ? "Registering…" : "Register group";
    byId("rg-cancel").disabled = on;
    byId("rg-add").disabled = on;
  }

  function onSubmit(event) {
    event.preventDefault();
    if (sending) return;
    const problems = check();
    if (problems.length) {
      const duplicates = problems.map(i => byId(i.id + "-error").textContent).filter(t => /^Registration number \d/.test(t));
      showAlert(duplicates.length ? duplicates.join(" ") : "Please check the highlighted fields.");
      problems[0].focus();
      return;
    }
    showAlert("");
    const data = payload(), body = JSON.stringify(data);
    if (!sent || sent.body !== body) sent = { body: body, requestId: Api.newRequestId() };
    setBusy(true);
    Api.registerGroup(Object.assign({ requestId: sent.requestId }, data)).then(result => {
      sent = null;
      setBusy(false);
      newId = result.groupId;
      byId("rg-done-note").textContent = "Your group is registered as " + UI.groupLabel(result.groupId) + ". It is now an official group; no approval is needed.";
      byId("register-form").hidden = true;
      byId("rg-done").hidden = false;
      byId("rg-done-title").focus();
      Dashboard.load(true);
    }).catch(err => {
      setBusy(false);
      const code = err && err.code;
      if (code === "NETWORK" || code === "TIMEOUT") {          // outcome unknown: keep the requestId
        showAlert("The server did not answer, so your group may or may not be registered. Press Register group again without changing anything; it will not be registered twice.");
        return;
      }
      let first = null;
      Object.keys((err && err.fields) || {}).forEach(k => {
        const input = inputFor(k);
        if (input) { setError(input, String(err.fields[k])); first = first || input; }
      });
      showAlert((err && err.message) || "Something went wrong. Your answers are still here.");
      if (first) first.focus();
      if (code === "DUPLICATE_REG_NO") Dashboard.load(true);
    });
  }

  function reset() {
    byId("register-form").reset();
    byId("register-form").querySelectorAll("input, textarea").forEach(i => setError(i, ""));
    byId("rg-members").textContent = "";
    rows = []; sent = null; newId = null;
    setBusy(false);
    showAlert("");
    byId("register-form").hidden = false;
    byId("rg-done").hidden = true;
  }

  function isDirty() { return Array.from(byId("register-form").querySelectorAll("input, textarea")).some(i => i.value.trim() !== ""); }

  // Stage 2B: is this page's address a registration link? Exactly one `register` parameter, exactly "1".
  function isRegistrationLink() {
    try { const v = new URLSearchParams(window.location.search).getAll("register"); return v.length === 1 && v[0] === "1"; } catch (ignore) { return false; }
  }
  // The address without `register`: `?cohort=` and the rest stay, the hash stays. Used so the form does not reopen on reload.
  function dropRegisterFromAddress() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (!params.has("register")) return;
      params.delete("register");
      const query = params.toString();
      history.replaceState(null, "", window.location.pathname + (query ? "?" + query : "") + window.location.hash);
    } catch (ignore) { /* the address stays as it is */ }
  }

  function close() {
    if (byId("register-modal").hidden || sending) return;
    if (!byId("register-form").hidden && isDirty() && !window.confirm("Discard this registration? Your answers will be lost.")) return;
    UI.closeModals();
    reset();
    dropRegisterFromAddress();
  }

  document.addEventListener("DOMContentLoaded", () => {
    byId("register-open").addEventListener("click", () => {
      reset();
      addMember();
      UI.openModal("register-modal");
      byId("register-modal").querySelector(".modal").scrollTop = 0;
      byId("rg-topic").focus();
    });
    if (isRegistrationLink()) {
      if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);   // registration wins over a group link: only one dialog opens
      document.addEventListener("tracker:first-load", () => {
        if (document.body.matches(".registration-closed, .cohort-closed")) dropRegisterFromAddress();                 // Stage 3D: closed, so no form
        else byId("register-open").click();                                                                          // a disabled button (wrong cohort link, no data) does nothing
      }, { once: true });
    }
    byId("rg-add").addEventListener("click", () => addMember().name.focus());
    byId("register-form").addEventListener("submit", onSubmit);
    byId("rg-cancel").addEventListener("click", close);
    byId("rg-close").addEventListener("click", close);
    byId("rg-view").addEventListener("click", () => {
      const id = newId;
      Dashboard.load().then(() => { close(); location.hash = id; });
    });
    document.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
  });
})();
