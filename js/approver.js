/*
 * approver.js — Step 7A: the Approver Login dialog and the session. Depends on dashboard.js (UI) and api.js.
 *
 * What it does: shows a password screen, sends the password to the Apps Script backend (Api.approverUnlock), and shows either a
 * clear error or the approver dashboard panel. The dashboard itself (pending list, details) is js/review.js (Step 7B); this file
 * only owns the password, the token, the session timer and Log out. There is NO approve / reject anywhere yet (Step 9).
 * When a protected call answers UNAUTHORIZED, review.js calls Approver.expire() and the person is back at this login screen.
 *
 * SECURITY RULES (do not weaken):
 *   - The password is verified ONLY by the Apps Script backend. It is not written in any file of this frontend, is never stored
 *     (no localStorage, sessionStorage, cookie or URL), is cleared from the field as soon as it is sent, and the server never sends it back.
 *   - The token the server returns is kept in a JavaScript variable only. A page reload logs the approver out. That is intended.
 *   - Hiding or showing this interface is not security. Every approver action added later is re-checked on the server with the token.
 *   - The 5-wrong-attempts lock-out is enforced by the server. The countdown here only mirrors it for the person looking at the page.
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
  let busy = false;

  /* ------------------------------- small helpers ------------------------------- */

  function loggedIn() { return token !== null && Date.now() < sessionEndsAt; }

  function showAlert(text) {
    const box = byId("ap-alert");
    box.textContent = text || "";
    box.hidden = !text;
  }

  function fieldError(text) {
    const e = byId("e-ap-password");
    e.textContent = text || "";
    e.hidden = !text;
    byId("f-ap-password").classList.toggle("has-error", !!text);
    byId("ap-password").setAttribute("aria-invalid", text ? "true" : "false");
  }

  function setBusy(on) {
    busy = on;
    byId("ap-form").setAttribute("aria-busy", on ? "true" : "false");
    byId("ap-submit").textContent = on ? "Checking…" : "Log in";
    updateControls();
  }

  function isLocked() { return Date.now() < lockedUntil; }

  function updateControls() {
    const locked = isLocked();
    byId("ap-submit").disabled = busy || locked;
    byId("ap-password").disabled = busy || locked;
    byId("ap-toggle").disabled = busy || locked;
  }

  function two(n) { return n < 10 ? "0" + n : String(n); }

  function tickCountdown() {
    const left = lockedUntil - Date.now();
    const line = byId("ap-countdown");
    if (left <= 0) {
      clearInterval(countdownTimer); countdownTimer = null;
      lockedUntil = 0;
      line.hidden = true; line.textContent = "";
      showAlert("");
      updateControls();
      if (!byId("approver-modal").hidden && !loggedIn()) byId("ap-password").focus();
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

  function errorText(err) {
    const code = err && err.code;
    if (code === "NOT_CONFIGURED") return "The tracker is not connected yet.";
    if (code === "TIMEOUT") return "The server took too long to respond. Please try again.";
    if (code === "NETWORK") return "Could not reach the server. Check your connection and try again.";
    return (err && err.message) || "Something went wrong. Please try again.";
  }

  /* ------------------------------ which screen ------------------------------ */

  function render() {
    const inside = loggedIn();
    byId("ap-form").hidden = inside;
    byId("ap-in").hidden = !inside;
    const open = byId("approver-open");
    if (open) open.textContent = inside ? "Approver (logged in)" : "Approver Login";
    const headerOut = byId("approver-header-logout");                // Stage 5A: Log out is also in the header while logged in
    if (headerOut) headerOut.hidden = !inside;
    // Stage 5A: tell the rest of the page (the group details) that the login state may have changed, so approver-only controls appear or vanish.
    // The event carries no token and no data; whether an action is allowed is always decided by the server.
    document.dispatchEvent(new CustomEvent("approver:change"));
    if (inside) {
      const mins = Math.max(1, Math.round((sessionEndsAt - Date.now()) / 60000));
      byId("ap-in-note").textContent = "Logged in as an approver. This session ends in about " + mins + (mins === 1 ? " minute" : " minutes") + ", or when you log out or reload the page.";
    }
    byId("ap-dialog").classList.toggle("modal-wide", inside);        // the dashboard needs more room than the password screen
  }

  // Everything the dashboard loaded is wiped from the page the moment the session ends, however it ends.
  function wipeDashboard() { if (window.ApproverReview) window.ApproverReview.reset(); }

  function endSession(message) {
    const old = token;
    token = null; sessionEndsAt = 0;
    clearTimeout(sessionTimer); sessionTimer = null;
    if (old) Api.approverLogout(old);                              // best effort: the page has already forgotten it
    wipeDashboard();
    byId("ap-password").value = "";
    render();
    if (message) UI.toast(message);
  }

  function startSession(newToken, seconds) {
    token = newToken;
    sessionEndsAt = Date.now() + Number(seconds) * 1000;
    clearTimeout(sessionTimer);
    sessionTimer = setTimeout(() => {
      token = null; sessionEndsAt = 0; sessionTimer = null;       // the server has already dropped it
      wipeDashboard();
      render();
      UI.toast("Your approver session has ended. Please log in again.");
    }, Number(seconds) * 1000);
  }

  // The server said UNAUTHORIZED (the token expired, was dropped, or never was valid): forget everything and show the login screen.
  function expire(message) {
    token = null; sessionEndsAt = 0;
    clearTimeout(sessionTimer); sessionTimer = null;
    wipeDashboard();
    byId("ap-password").value = "";
    render();
    if (!byId("approver-modal").hidden) {
      showAlert(message || "Your approver session has ended. Please log in again.");
      updateControls();
      if (!isLocked()) byId("ap-password").focus();
    } else {
      UI.toast(message || "Your approver session has ended. Please log in again.");
    }
  }

  /* -------------------------------- actions -------------------------------- */

  function open() {
    if (!Api.isConfigured()) { UI.toast("The tracker is not connected yet.", "error"); return; }
    if (token !== null && Date.now() >= sessionEndsAt) { token = null; sessionEndsAt = 0; }
    UI.openModal("approver-modal");
    render();
    if (loggedIn()) { byId("ap-in-title").focus(); if (window.ApproverReview) window.ApproverReview.show(); return; }
    byId("ap-password").type = "password"; byId("ap-toggle").textContent = "Show"; byId("ap-toggle").setAttribute("aria-pressed", "false");
    if (isLocked()) tickCountdown(); else { showAlert(""); fieldError(""); }
    updateControls();
    if (!isLocked()) byId("ap-password").focus();
    else { byId("ap-title").setAttribute("tabindex", "-1"); byId("ap-title").focus(); }
  }

  function submit(event) {
    event.preventDefault();
    if (busy || isLocked()) return;
    const field = byId("ap-password");
    const password = field.value;
    showAlert("");
    if (password === "") { fieldError("Enter the password."); field.focus(); return; }
    fieldError("");
    field.value = "";                                              // the password does not stay on the page
    setBusy(true);
    Api.approverUnlock(password).then(data => {
      setBusy(false);
      startSession(data.token, data.expiresInSeconds);
      render();
      byId("ap-in-title").focus();
      if (window.ApproverReview) window.ApproverReview.show();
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
    const field = byId("ap-password");
    const show = field.type === "password";
    field.type = show ? "text" : "password";
    byId("ap-toggle").textContent = show ? "Hide" : "Show";
    byId("ap-toggle").setAttribute("aria-pressed", show ? "true" : "false");
    field.focus();
  }

  function init() {
    const openBtn = byId("approver-open");
    if (!openBtn) return;
    openBtn.disabled = !Api.isConfigured() || Api.cohort.invalid;      // Cohort Stage 2A: a link that names no possible cohort offers nothing
    openBtn.addEventListener("click", open);
    byId("ap-form").addEventListener("submit", submit);
    byId("ap-toggle").addEventListener("click", toggleShow);
    byId("ap-cancel").addEventListener("click", () => { byId("ap-password").value = ""; UI.closeModals(); });
    byId("ap-close").addEventListener("click", () => UI.closeModals());
    byId("ap-logout").addEventListener("click", () => { endSession("You are logged out."); UI.closeModals(); });
    const headerOut = byId("approver-header-logout");               // Stage 5A: same logout, from the header (does not close other dialogs)
    if (headerOut) headerOut.addEventListener("click", () => { endSession("You are logged out."); if (!byId("approver-modal").hidden) UI.closeModals(); });
    // However the dialog is closed (Close, Cancel, Escape, a tap outside), whatever was typed is wiped from the field.
    new MutationObserver(() => {
      if (byId("approver-modal").hidden) { byId("ap-password").value = ""; byId("ap-password").type = "password"; byId("ap-toggle").textContent = "Show"; byId("ap-toggle").setAttribute("aria-pressed", "false"); }
    }).observe(byId("approver-modal"), { attributes: true, attributeFilter: ["hidden"] });
  }

  document.addEventListener("DOMContentLoaded", init);

  // getToken() is for the approver screens (js/review.js); it is null unless an approver is logged in right now.
  // expire(message) returns the person to the login screen after the server answered UNAUTHORIZED.
  window.Approver = Object.freeze({ open, isLoggedIn: loggedIn, getToken: () => (loggedIn() ? token : null), expire });
})();
