/*
 * share.js — Cohort Stage 2B: the "Share Link" button. Depends on api.js, cohort.js and dashboard.js (UI.toast); loaded after register.js.
 *
 * What it shares: this page's TRACKER link, never anything else.
 *   no ?cohort=  → the plain site link          (…/)
 *   ?cohort=2028 → …/?cohort=2028
 * It never includes the registration parameter (`register=1`) or a `#RG-nnnn` group, so a link shared from a registration link or from an open group is still just the tracker.
 * (The registration link is `…/?cohort=2028&register=1`; copying it for a class is the Control Center's job, Stage 3C.)
 *
 * How: on a phone or tablet (touch as the main pointer AND the browser has the share menu) the share menu opens. Everywhere else the link is copied.
 *   - Closing the share menu without choosing anything is not an error: nothing else happens.
 *   - If the share menu fails for any other reason, the link is copied instead.
 *   - If copying is not allowed (no clipboard access), the link is shown in a small box to copy by hand (window.prompt).
 * Sends no request to the server and stores nothing. The button is enabled by dashboard.js together with Register a Group, and disabled for a wrong cohort link.
 */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  let busy = false;                                           // a share menu that is already open must not be opened again

  function trackerLink() {
    const base = window.location.protocol + "//" + window.location.host + window.location.pathname.replace(/index\.html$/, "");
    return Api.cohort.id === null ? base : base + "?cohort=" + Api.cohort.id;    // the ID is already checked: lowercase letters, digits, hyphens
  }

  function title() {
    const name = window.Cohort && Cohort.name();
    return (name ? name + " · " : "") + "Research Details Tracker";
  }

  // The share menu only where the main pointer is a finger. A laptop with a touch screen, or a desktop browser that has a share menu, still copies.
  function prefersShareMenu(url) {
    if (typeof navigator.share !== "function") return false;
    let coarse = false;
    try { coarse = window.matchMedia("(pointer: coarse)").matches; } catch (ignore) { coarse = false; }
    if (!coarse || !(navigator.maxTouchPoints > 0)) return false;
    try { return typeof navigator.canShare !== "function" || navigator.canShare({ title: title(), url: url }); } catch (ignore) { return false; }
  }

  function legacyCopy(text) {
    const before = document.activeElement;
    const scratch = document.createElement("textarea");
    scratch.className = "copy-scratch";
    scratch.value = text;
    scratch.setAttribute("readonly", "");
    scratch.setAttribute("aria-hidden", "true");
    scratch.tabIndex = -1;
    document.body.appendChild(scratch);
    let ok = false;
    try { scratch.select(); scratch.setSelectionRange(0, text.length); ok = document.execCommand("copy") === true; } catch (ignore) { ok = false; }
    scratch.remove();
    if (before && typeof before.focus === "function") before.focus();
    return ok;
  }

  // Resolves to true when the link is on the clipboard.
  function copy(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).then(() => true, () => legacyCopy(text));
    }
    return Promise.resolve(legacyCopy(text));
  }

  async function onShare() {
    if (busy || Api.cohort.invalid) return;
    busy = true;
    try {
      const url = trackerLink();
      if (prefersShareMenu(url)) {
        try { await navigator.share({ title: title(), url: url }); return; }
        catch (err) {
          if (err && err.name === "AbortError") return;       // the person closed the menu: leave it at that
          /* any other failure: copy it instead */
        }
      }
      if (await copy(url)) UI.toast("Link copied.");
      else window.prompt("Copy this link:", url);
    } finally { busy = false; }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const button = byId("share-open");
    if (button) button.addEventListener("click", onShare);
  });
})();
