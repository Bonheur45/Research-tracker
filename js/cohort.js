/*
 * cohort.js — Cohort Stage 2A: shows which cohort this page is for. Depends on config.js and api.js; loaded before dashboard.js.
 *
 *   No ?cohort= (or ?cohort=2027)  → "Research Class of 2027", built in: no extra request, so the old link behaves exactly as before.
 *   ?cohort=2028                   → the name the server holds for 2028 (Api.cohortInfo). The name appears only once the server has confirmed the cohort.
 *   A cohort that is unknown or not well formed shows NO name. The list (js/dashboard.js) shows the message, and nothing from another cohort is ever shown.
 *
 * The name is page text only (textContent): a cohort name can never add markup. A failed name lookup never blocks the tracker: the heading just stays without a name.
 * Cohort.name() is what Print uses for its title (js/export.js); it is null until a name is known.
 */
(function () {
  "use strict";
  let known = null;                                           // the confirmed name, or null

  function show(name) {
    known = name;
    const line = document.getElementById("cohort-name");
    if (line) { line.textContent = name; line.hidden = false; }
    document.title = name + " · Research Details Tracker";
  }

  // Stage 3D: hide what is closed (css/style.css) and say why. Called with each list reply, so a reopened cohort comes back on refresh.
  // This is only tidiness: the server refuses closed actions itself.
  const NOTICES = {
    REGISTRATION_CLOSED: "Registration is closed for this cohort.",
    COHORT_CLOSED: "This cohort is closed. You can still view it."
  };
  function setStatus(status) {
    document.body.classList.toggle("registration-closed", status === "REGISTRATION_CLOSED");
    document.body.classList.toggle("cohort-closed", status === "COHORT_CLOSED");
    const line = document.getElementById("cohort-closed-note");
    if (line) { line.textContent = NOTICES[status] || ""; line.hidden = !NOTICES[status]; }
  }

  function init() {
    if (Api.cohort.invalid) return;                           // nothing to ask: the list reports the problem
    if (Api.cohort.isCurrent) { show(Api.cohort.defaultName); return; }
    if (!Api.isConfigured()) return;
    Api.cohortInfo().then(data => show(data.cohort.name)).catch(() => { /* the list shows the reason (unknown cohort, tabs not ready, offline) */ });
  }

  window.Cohort = Object.freeze({
    id: () => Api.cohort.id === null ? "2027" : Api.cohort.id,
    isCurrent: () => Api.cohort.isCurrent,
    name: () => known,
    setStatus: setStatus
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
