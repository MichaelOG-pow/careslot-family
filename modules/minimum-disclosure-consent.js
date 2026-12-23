/**
 * minimum-disclosure-consent.js — field-level consent diffs for Open Agentic Web sites.
 *
 * Drop-in, dependency-free ES module. Before your agent contacts a partner site or a
 * partner agent, call showConsentDiff() with the partner, the exact fields that would
 * leave, and the private fields that stay local. It renders an accessible modal card
 * and resolves to the visitor's explicit choice. This module never sends anything:
 * your code decides what to do with the answer.
 *
 *   import { showConsentDiff } from "./modules/minimum-disclosure-consent.js";
 *
 *   const answer = await showConsentDiff({
 *     partner: { name: "Desert Heart Cardiology", role: "Clinic scheduling desk", origin: "https://clinic.example" },
 *     purpose: "Ask for a cardiology follow-up slot",
 *     shared:  { patient_first_name: "Margaret", preferred_window: "Next week, mornings", visit_type: "Cardiology follow-up" },
 *     kept:    { ssn: "•••-••-4417", medical_history: "Full chart" },
 *     labels:  { patient_first_name: "Patient first name" },
 *   });
 *   if (answer.decision === "allow") { ...send only answer.shared... }
 *
 * License: Apache-2.0
 */

/** Decisions the card can return. Anything other than "allow" means: do not contact. */
export const CONSENT_DECISIONS = Object.freeze({ ALLOW: "allow", DECLINE: "decline" });

const STYLE_ID = "mdc-styles";
let queue = Promise.resolve();
let counter = 0;

/** "patient_first_name" -> "Patient first name". */
export function humanize(name) {
  const text = String(name).replace(/[_\-.]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Turn fields into rows of { field, label, value }.
 *
 * :param fields: Object mapping field names to values, or a list of names or {field, value, label}.
 * :param labels: Optional map of field name to human label.
 */
export function toFieldRows(fields, labels = {}) {
  const rows = [];
  if (!fields) return rows;
  if (Array.isArray(fields)) {
    for (const item of fields) {
      if (typeof item === "string") rows.push({ field: item, label: labels[item] || humanize(item), value: undefined });
      else if (item && typeof item === "object" && item.field) {
        rows.push({ field: item.field, label: item.label || labels[item.field] || humanize(item.field), value: item.value });
      }
    }
    return rows;
  }
  for (const [field, value] of Object.entries(fields)) {
    rows.push({ field, label: labels[field] || humanize(field), value });
  }
  return rows;
}

/**
 * Compute the disclosure diff between everything the site holds and what a partner gets.
 *
 * :return: { shared: rows, kept: rows }
 */
export function buildDisclosureDiff(held, shared, labels = {}) {
  const sharedKeys = new Set(Object.keys(shared || {}));
  const kept = {};
  for (const [k, v] of Object.entries(held || {})) if (!sharedKeys.has(k)) kept[k] = v;
  return { shared: toFieldRows(shared, labels), kept: toFieldRows(kept, labels) };
}

/**
 * Enforce minimum disclosure: keep only allowed fields from a proposed payload.
 *
 * :return: { payload, dropped }
 */
export function minimizePayload(payload, allowed) {
  const allow = new Set(allowed || []);
  const out = {};
  const dropped = [];
  for (const [k, v] of Object.entries(payload || {})) {
    if (allow.has(k)) out[k] = v;
    else dropped.push(k);
  }
  return { payload: out, dropped };
}

const CSS = [
  '.mdc-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;z-index:2147483000;backdrop-filter:blur(2px)}',
  '.mdc-card{--mdc-bg:#fffdf9;--mdc-fg:#1f2933;--mdc-muted:#5f6b76;--mdc-line:#e6e0d6;--mdc-share:#0f766e;--mdc-share-bg:#e6f4f1;--mdc-keep:#9a3412;--mdc-keep-bg:#fdf0e7;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--mdc-fg);background:var(--mdc-bg);border-radius:18px;box-shadow:0 24px 60px rgba(0,0,0,.28);width:min(640px,100%);max-height:calc(100vh - 32px);overflow:auto}',
  '@media (prefers-color-scheme:dark){.mdc-card[data-mdc-theme="auto"]{--mdc-bg:#17202a;--mdc-fg:#eef2f5;--mdc-muted:#a7b1bb;--mdc-line:#2b3845;--mdc-share:#5eead4;--mdc-share-bg:#11312e;--mdc-keep:#fdba74;--mdc-keep-bg:#3a2417}}',
  '.mdc-card[data-mdc-theme="dark"]{--mdc-bg:#17202a;--mdc-fg:#eef2f5;--mdc-muted:#a7b1bb;--mdc-line:#2b3845;--mdc-share:#5eead4;--mdc-share-bg:#11312e;--mdc-keep:#fdba74;--mdc-keep-bg:#3a2417}',
  '.mdc-head{padding:20px 22px 8px}',
  '.mdc-eyebrow{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mdc-muted);font-weight:700;margin:0 0 4px}',
  '.mdc-title{font-size:20px;margin:0 0 6px;line-height:1.3}',
  '.mdc-purpose{margin:0;color:var(--mdc-muted)}',
  '.mdc-cols{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px 22px}',
  '@media (max-width:560px){.mdc-cols{grid-template-columns:1fr}}',
  '.mdc-col{border:1px solid var(--mdc-line);border-radius:14px;padding:12px}',
  '.mdc-col h3{margin:0 0 8px;font-size:14px}',
  '.mdc-col[data-kind="shared"]{background:var(--mdc-share-bg)}',
  '.mdc-col[data-kind="shared"] h3{color:var(--mdc-share)}',
  '.mdc-col[data-kind="kept"]{background:var(--mdc-keep-bg)}',
  '.mdc-col[data-kind="kept"] h3{color:var(--mdc-keep)}',
  '.mdc-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}',
  '.mdc-list li{display:flex;flex-direction:column;font-size:14px}',
  '.mdc-list code{font:600 12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;opacity:.85}',
  '.mdc-list .mdc-val{word-break:break-word}',
  '.mdc-foot{padding:8px 22px 20px;display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;align-items:center}',
  '.mdc-note{flex:1 1 220px;margin:0;font-size:12.5px;color:var(--mdc-muted)}',
  '.mdc-btn{border-radius:10px;padding:10px 16px;font:600 14px system-ui,sans-serif;cursor:pointer;border:1px solid var(--mdc-line);background:transparent;color:var(--mdc-fg)}',
  '.mdc-btn:focus-visible{outline:3px solid #38bdf8;outline-offset:2px}',
  '.mdc-btn-allow{background:#0f766e;border-color:#0f766e;color:#fff}',
].join("\n");

function injectStyles(doc) {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

function el(doc, tag, attrs = {}, text) {
  const node = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    node.setAttribute(k, String(v));
  }
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function formatValue(value) {
  if (value === undefined) return "";
  if (value === null) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** Render the consent card element (not attached). Exposed for tests and custom hosts. */
export function renderConsentCard(options, doc = document) {
  const id = "mdc-" + (++counter);
  const partner = options.partner || {};
  const card = el(doc, "div", { class: "mdc-card", role: "dialog", "aria-modal": "true", "aria-labelledby": id + "-title", "aria-describedby": id + "-purpose", "data-mdc-theme": options.theme || "auto", "data-mdc-card": partner.id || partner.name || "" });
  const head = el(doc, "div", { class: "mdc-head" });
  head.appendChild(el(doc, "p", { class: "mdc-eyebrow" }, options.eyebrow || "Consent before contact"));
  head.appendChild(el(doc, "h2", { class: "mdc-title", id: id + "-title" }, options.title || ("Share the minimum with " + (partner.name || "this partner") + "?")));
  const dest = [partner.role, partner.origin].filter(Boolean).join(" · ");
  head.appendChild(el(doc, "p", { class: "mdc-purpose", id: id + "-purpose" }, (options.purpose || "Your agent wants to contact this partner.") + (dest ? " Destination: " + dest + "." : "")));
  card.appendChild(head);

  const cols = el(doc, "div", { class: "mdc-cols" });
  const sharedRows = toFieldRows(options.shared, options.labels);
  const keptRows = toFieldRows(options.kept, options.labels);
  const mkCol = (kind, title, rows, empty) => {
    const col = el(doc, "section", { class: "mdc-col", "data-kind": kind, "aria-label": title });
    col.appendChild(el(doc, "h3", {}, title));
    const list = el(doc, "ul", { class: "mdc-list", "data-mdc-list": kind });
    if (!rows.length) list.appendChild(el(doc, "li", {}, empty));
    for (const row of rows) {
      const li = el(doc, "li", { "data-mdc-field": row.field });
      li.appendChild(el(doc, "span", {}, row.label));
      li.appendChild(el(doc, "code", {}, row.field));
      const v = formatValue(row.value);
      if (v) li.appendChild(el(doc, "span", { class: "mdc-val" }, v));
      list.appendChild(li);
    }
    col.appendChild(list);
    return col;
  };
  cols.appendChild(mkCol("shared", "↗ Leaves this site (" + sharedRows.length + ")", sharedRows, "Nothing"));
  cols.appendChild(mkCol("kept", "🔒 Stays private on this site (" + keptRows.length + ")", keptRows, "Nothing else is held"));
  card.appendChild(cols);

  const foot = el(doc, "div", { class: "mdc-foot" });
  foot.appendChild(el(doc, "p", { class: "mdc-note" }, options.note || "Only the fields on the left are sent, and only if you allow it. You can decline; the rest of the plan still works."));
  const decline = el(doc, "button", { type: "button", class: "mdc-btn", "data-mdc-decision": "decline" }, options.declineLabel || "Don't share");
  const allow = el(doc, "button", { type: "button", class: "mdc-btn mdc-btn-allow", "data-mdc-decision": "allow" }, options.allowLabel || ("Share " + sharedRows.length + " field" + (sharedRows.length === 1 ? "" : "s")));
  foot.append(decline, allow);
  card.appendChild(foot);
  return { card, allow, decline, sharedRows, keptRows };
}

/**
 * Show the consent card and wait for the visitor's explicit answer.
 * Cards are queued so only one is open at a time. Escape declines. Focus starts on
 * "Don't share", so pressing Enter never shares by accident.
 *
 * :return: Promise of { decision: "allow"|"decline", shared: {...}, fields: [...] }
 */
export function showConsentDiff(options = {}, doc = typeof document !== "undefined" ? document : null) {
  const run = () => new Promise((resolve) => {
    if (!doc) return resolve({ decision: CONSENT_DECISIONS.DECLINE, reason: "no document" });
    injectStyles(doc);
    const previousFocus = doc.activeElement;
    const backdrop = el(doc, "div", { class: "mdc-backdrop", "data-mdc-backdrop": "" });
    const { card, allow, decline, sharedRows } = renderConsentCard(options, doc);
    backdrop.appendChild(card);
    doc.body.appendChild(backdrop);
    let done = false;
    const finish = (decision) => {
      if (done) return;
      done = true;
      doc.removeEventListener("keydown", onKey, true);
      backdrop.remove();
      try { if (previousFocus && previousFocus.focus) previousFocus.focus({ preventScroll: true }); } catch {}
      const shared = {};
      for (const row of sharedRows) shared[row.field] = row.value;
      resolve({ decision, shared, fields: sharedRows.map((r) => r.field) });
    };
    const onKey = (event) => {
      if (event.key === "Escape") { event.preventDefault(); finish(CONSENT_DECISIONS.DECLINE); }
      if (event.key === "Tab") {
        const focusables = [decline, allow];
        const i = focusables.indexOf(doc.activeElement);
        event.preventDefault();
        focusables[(i + (event.shiftKey ? -1 : 1) + focusables.length) % focusables.length].focus();
      }
    };
    allow.addEventListener("click", () => finish(CONSENT_DECISIONS.ALLOW));
    decline.addEventListener("click", () => finish(CONSENT_DECISIONS.DECLINE));
    doc.addEventListener("keydown", onKey, true);
    setTimeout(() => decline.focus(), 0);
  });
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}
