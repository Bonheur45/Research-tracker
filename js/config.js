/*
 * config.js — the ONLY place to configure the frontend. Loaded first.
 *
 * API_URL: paste the Google Apps Script "Web app" URL here after deploying apps-script/Code.gs
 * (Deploy → New deployment → Web app). It must end in /exec. This URL is public by design (it is how
 * browsers reach the backend); it is NOT a credential.
 *
 * NEVER put the approver password, spreadsheet IDs or tokens in this folder. The password lives only
 * in the private Apps Script project (see HANDOVER.md).
 *
 * This is a NEW deployment with its own spreadsheet. Do not reuse the Presentation Tracker's URL.
 */
window.APP_CONFIG = Object.freeze({
  API_URL: "https://script.google.com/macros/s/AKfycbzrdQSGQYQ7nuAFbeL-gcPc00RLhhZyqR2q7NeE7lWWf-j5_ahl_IxgJb7VILSpF1YWrg/exec",                    // e.g. "https://script.google.com/macros/s/AKfycb.../exec"

  REFRESH_INTERVAL_MS: 60000,     // automatic refresh of the dashboard (used from Step 5)
  READ_TIMEOUT_MS: 30000,         // give up waiting for the list after 30 s
  SUBMIT_TIMEOUT_MS: 45000,       // give up waiting for a write after 45 s
  SUBMIT_RETRY_DELAY_MS: 1500     // pause before the one safe retry of a write
});
