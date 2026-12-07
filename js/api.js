/*
 * api.js — the ONLY module that talks to the Google Apps Script backend. Depends on config.js.
 *
 * Conventions (same as the Presentation Tracker):
 *   - Plain fetch to the /exec URL; redirects are followed.
 *   - POST uses Content-Type text/plain so the browser sends no CORS preflight.
 *   - Apps Script always answers HTTP 200, so every reply is checked for { ok: true } in the JSON body.
 *   - Every write carries a requestId; a retry of the same write reuses it, so the server can replay the
 *     original result instead of creating a second record.
 *
 * Step 5: Api.listGroups() (public, read-only). Step 6B: Api.submitSuggestion() is the only write the page makes.
 * Step 6C: Api.listSuggestions() (public, read-only) for the Track Suggestions dialog.
 *
 * Wrappers:
 *   Api.listGroups()                        Step 5   GET  ?action=list            approved groups + active members (done)
 *   Api.submitSuggestion(payload)           Step 6B  POST action "suggest"        saves one PENDING suggestion (done)
 *   Api.listSuggestions()                   Step 6C  GET  ?action=suggestions     suggestion ID, group, type, date, status (done, read only)
 *   Api.approverUnlock(password)            Step 7A  POST action "unlock"         password check on the server; returns a short-lived token (never retried)
 *   Api.approverLogout(token)               Step 7A  POST action "approverLogout" makes the server forget the token
 *   Api.approverList(token)                 Step 7B  POST action "approverList"   pending suggestions + pending total (token checked by the server)
 *   Api.approverDetail(token, id)           Step 7B  POST action "approverDetail" one suggestion's details (token checked by the server)
 *   Api.approverDecide(token, id, decision) Step 8B  POST action "decide"         records APPROVE / REJECT of a PENDING suggestion (token checked by the server; never retried)
 *   Api.approverApply(token, id)            Step 12B2 POST action "apply"        applies an APPROVED suggestion to ResearchGroups / Members (token checked by the server; never retried)
 *   Api.approverSetReadiness(token, groupId, "READY"|"UNREADY")  Stage 5A POST action "setReadiness"  marks a group Ready / Unready (token checked by the server; never retried)
 */
(function () {
  "use strict";

  class ApiClientError extends Error {
    constructor(code, message, fields) {
      super(message);
      this.name = "ApiClientError";
      this.code = code;
      this.fields = fields || null;
    }
  }

  function isConfigured() {
    return typeof window.APP_CONFIG.API_URL === "string" && /^https:\/\/script\.google\.com\/.+\/exec$/.test(window.APP_CONFIG.API_URL);
  }

  function newRequestId() {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");   // 24 hex chars, matches the server's 8–64 [A-Za-z0-9_-] rule
  }

  async function request(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(url, Object.assign({}, options, { redirect: "follow", signal: controller.signal }));
    } catch (err) {
      throw new ApiClientError(err && err.name === "AbortError" ? "TIMEOUT" : "NETWORK",
        err && err.name === "AbortError" ? "The server took too long to respond." : "Could not reach the server.");
    } finally {
      clearTimeout(timer);
    }
    let data;
    try { data = await response.json(); }
    catch (ignore) { throw new ApiClientError("BAD_RESPONSE", "The server sent an unreadable reply."); }
    if (!data || data.ok !== true) {
      const e = (data && data.error) || {};
      throw new ApiClientError(e.code || "SERVER_ERROR", e.message || "Something went wrong.", e.fields);
    }
    return data;
  }

  function get(action, params) {
    if (!isConfigured()) throw new ApiClientError("NOT_CONFIGURED", "The tracker is not connected to its backend yet.");
    const query = new URLSearchParams(Object.assign({ action: action }, params || {}));
    return request(window.APP_CONFIG.API_URL + "?" + query.toString(), { method: "GET" }, window.APP_CONFIG.READ_TIMEOUT_MS);
  }

  function post(action, payload, requestId) {
    if (!isConfigured()) throw new ApiClientError("NOT_CONFIGURED", "The tracker is not connected to its backend yet.");
    const body = JSON.stringify(Object.assign({ action: action, requestId: requestId || newRequestId() }, payload || {}));
    return request(window.APP_CONFIG.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },   // simple request: no preflight
      body: body
    }, window.APP_CONFIG.SUBMIT_TIMEOUT_MS);
  }

  // Step 5: the approved research groups. Resolves to { ok, generatedAt, counts, groups[] } (see apps-script/List.gs).
  function listGroups() {
    try {
      return get("list").then(data => {
        if (!Array.isArray(data.groups)) throw new ApiClientError("BAD_RESPONSE", "The server sent an unreadable reply.");
        return data;
      });
    } catch (err) { return Promise.reject(err); }       // get() throws at once when API_URL is not set
  }

  // Step 6C: the submitted suggestions, newest first. Resolves to { ok, generatedAt, counts, truncated, suggestions[] } (see apps-script/Track.gs).
  function listSuggestions() {
    try {
      return get("suggestions").then(data => {
        if (!Array.isArray(data.suggestions) || !data.counts) throw new ApiClientError("BAD_RESPONSE", "The server sent an unreadable reply.");
        return data;
      });
    } catch (err) { return Promise.reject(err); }
  }

  // Step 6B: save one suggestion as PENDING. Resolves to { ok, suggestionId, status, submittedAt, groupId, replayed }.
  // If the network fails or times out the outcome is unknown, so the SAME requestId is sent once more after a short pause:
  // the server replays the original result instead of saving a second suggestion. Errors the server answers with are never retried.
  function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
  async function submitSuggestion(payload) {
    const requestId = (payload && payload.requestId) || newRequestId();
    const body = Object.assign({}, payload, { requestId: requestId });
    const send = () => post("suggest", body, requestId);
    let data;
    try {
      data = await send();
    } catch (err) {
      if (!(err instanceof ApiClientError) || (err.code !== "NETWORK" && err.code !== "TIMEOUT")) throw err;
      await sleep(window.APP_CONFIG.SUBMIT_RETRY_DELAY_MS);
      data = await send();
    }
    if (typeof data.suggestionId !== "string" || !/^S-\d{5,}$/.test(data.suggestionId)) throw new ApiClientError("BAD_RESPONSE", "The server sent an unreadable reply.");
    return data;
  }

  // Step 7A: approver login. The password goes only in the POST body (never a URL) and only to the backend, which is the only place
  // that checks it. NEVER retried: a repeated wrong password would count twice. Resolves to { ok, token, expiresInSeconds }.
  // Rejects with ApiClientError code WRONG_PASSWORD (fields.attemptsLeft), LOCKED (fields.retryAfterSeconds), APPROVER_NOT_CONFIGURED, ...
  function approverUnlock(password) {
    try {
      return post("unlock", { password: String(password) }).then(data => {
        if (typeof data.token !== "string" || !/^[0-9a-f]{64}$/.test(data.token) || !(Number(data.expiresInSeconds) > 0)) throw new ApiClientError("BAD_RESPONSE", "The server sent an unreadable reply.");
        return data;
      });
    } catch (err) { return Promise.reject(err); }
  }

  // Step 7A: tell the server to forget the token. Best effort: the caller has already discarded it.
  function approverLogout(token) {
    try { return post("approverLogout", { token: String(token) }).catch(() => ({ ok: false })); }
    catch (err) { return Promise.resolve({ ok: false }); }
  }

  // Step 7B: the approver dashboard. POST only (the token is never in a URL) and read only. The server checks the token on EVERY call and
  // answers UNAUTHORIZED when it is missing, wrong, expired or logged out; the caller then returns the person to the login screen.
  // Resolves to { ok, generatedAt, pendingTotal, truncated, suggestions[] }.
  function approverList(token) {
    try {
      return post("approverList", { token: String(token) }).then(data => {
        if (!Array.isArray(data.suggestions) || !(Number(data.pendingTotal) >= 0)) throw new ApiClientError("BAD_RESPONSE", "The server sent an unreadable reply.");
        return data;
      });
    } catch (err) { return Promise.reject(err); }
  }

  // Step 7B: one suggestion in full. Resolves to { ok, generatedAt, suggestion:{ ... } } (see apps-script/Review.gs).
  function approverDetail(token, suggestionId) {
    try {
      return post("approverDetail", { token: String(token), suggestionId: String(suggestionId) }).then(data => {
        if (!data.suggestion || typeof data.suggestion.suggestionId !== "string" || !Array.isArray(data.suggestion.current)) throw new ApiClientError("BAD_RESPONSE", "The server sent an unreadable reply.");
        return data;
      });
    } catch (err) { return Promise.reject(err); }
  }

  // Step 8B: record one decision. decision is "APPROVE" or "REJECT". Step 8C: note = optional rejection note (max 300 characters, REJECT only). POST only; NEVER retried automatically (the caller checks the suggestion's
  // status again after a network failure, because the outcome is then unknown). The server refuses anything that is not PENDING.
  // Resolves to { ok, suggestionId, groupId, decision, status, decidedAt, recordsChanged, message }.
  // Rejects with ApiClientError: UNAUTHORIZED, ALREADY_DECIDED (fields.status), NOT_FOUND, BAD_REQUEST, BUSY, NETWORK, TIMEOUT, ...
  function approverDecide(token, suggestionId, decision, note) {
    try {
      const payload = { token: String(token), suggestionId: String(suggestionId), decision: String(decision) };
      if (note) payload.note = String(note);                       // Step 8C: optional rejection note (REJECT only; the server enforces this)
      return post("decide", payload).then(data => {
        if (typeof data.suggestionId !== "string" || data.suggestionId !== String(suggestionId) || (data.status !== "APPROVED" && data.status !== "REJECTED") || typeof data.message !== "string") {
          throw new ApiClientError("BAD_RESPONSE", "The server sent an unreadable reply. Check the suggestion's status before trying again.");
        }
        return data;
      });
    } catch (err) { return Promise.reject(err); }
  }

  // Step 12B2: apply one APPROVED suggestion to the official record (ResearchGroups / Members). POST only; NEVER retried automatically
  // (the outcome of a failed request is unknown, and the server refuses a second apply with ALREADY_APPLIED).
  // Resolves to { ok, suggestionId, groupId, type, appliedAt, previousVersion, version, recordsChanged, changed, message } (see apps-script/Apply.gs).
  // Rejects with ApiClientError: UNAUTHORIZED, NOT_APPROVED, ALREADY_APPLIED, STALE_VERSION, STALE_MEMBER, BAD_DATA, DUPLICATE_REG_NO, BUSY, NETWORK, TIMEOUT, ...
  function approverApply(token, suggestionId) {
    try {
      return post("apply", { token: String(token), suggestionId: String(suggestionId) }).then(data => {
        if (typeof data.suggestionId !== "string" || data.suggestionId !== String(suggestionId) || data.recordsChanged !== true || typeof data.message !== "string") {
          throw new ApiClientError("BAD_RESPONSE", "The server sent an unreadable reply. Check whether the record was updated before trying again.");
        }
        return data;
      });
    } catch (err) { return Promise.reject(err); }
  }

  // Stage 5A: mark one group Ready or Unready (existing backend action "setReadiness", apps-script/Readiness.gs). readiness is "READY" or "UNREADY".
  // POST only; the token is checked by the server first. NEVER retried automatically: the outcome of a failed request is unknown, so the caller
  // reloads the list to see the real state. Setting the value a group already has is harmless (changed:false, nothing written).
  // Resolves to { ok, groupId, readiness, previous, changed, message }.
  // Rejects with ApiClientError: UNAUTHORIZED, BAD_REQUEST, NOT_FOUND, BUSY, DATABASE_UNAVAILABLE, NETWORK, TIMEOUT, ...
  function approverSetReadiness(token, groupId, readiness) {
    try {
      return post("setReadiness", { token: String(token), groupId: String(groupId), readiness: String(readiness) }).then(data => {
        if (data.groupId !== String(groupId) || data.readiness !== String(readiness) || typeof data.changed !== "boolean" || (data.previous !== "READY" && data.previous !== "UNREADY")) {
          throw new ApiClientError("BAD_RESPONSE", "The server sent an unreadable reply. Reload the page to see the group's real status.");
        }
        return data;
      });
    } catch (err) { return Promise.reject(err); }
  }

  window.Api = Object.freeze({ ApiClientError, isConfigured, newRequestId, get, post, listGroups, listSuggestions, submitSuggestion, approverUnlock, approverLogout, approverList, approverDetail, approverDecide, approverApply, approverSetReadiness });
})();
