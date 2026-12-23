// CareSlot Family page controller: renders the care plan, partner status, combined
// timeline, receipts and the activity trace; wires Interactive Demo Mode; and mounts
// the Cognizant reference browser runtime for Bring-Your-Own-Key use.

import { CARE_PLAN, PARTNERS, state, subscribe, lookupCarePlan, confirmCareSchedule, resetPlan, logActivity, confirmDialog, markPreConfirmed } from "./care-data.js";
import { runDemo } from "./demo.js";
import { ChatFollow } from "./chat-follow.js";

const $ = (sel) => document.querySelector(sel);

// ---------- theme ----------
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem("careslot-theme", theme); } catch {}
}
try {
  const saved = localStorage.getItem("careslot-theme");
  if (saved) applyTheme(saved);
  else if (matchMedia("(prefers-color-scheme: dark)").matches) applyTheme("dark");
} catch {}
$("#theme-toggle").addEventListener("click", () => {
  applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
});

// ---------- care plan ----------
function renderNeeds() {
  const box = $("#needs");
  box.innerHTML = "";
  for (const need of CARE_PLAN.needs_this_week) {
    const div = document.createElement("div");
    div.className = "need";
    const k = document.createElement("div");
    k.className = "kind";
    k.textContent = need.kind + " · " + PARTNERS[need.partner].name;
    const p = document.createElement("p");
    p.textContent = need.what;
    const d = document.createElement("p");
    d.className = "small muted";
    d.textContent = need.due;
    div.append(k, p, d);
    box.appendChild(div);
  }
}
$("#read-plan").addEventListener("click", () => {
  lookupCarePlan();
  demoSay("bot", planSummary());
});

export function planSummary() {
  const lines = CARE_PLAN.needs_this_week.map((n) => "• " + n.what + " — " + n.due);
  return "Margaret Carter's care plan (kept on this site):\n" + lines.join("\n") + "\nPrivate fields such as her SSN, insurance ID, full history and street address stay here.";
}

// ---------- timeline, partners, receipt ----------
const ORDER = [
  ["transport", "Ride pickup"],
  ["clinic", "Cardiology appointment"],
  ["pharmacy", "Refill pickup"],
];

function lastConsent(partnerId) {
  for (let i = state.consents.length - 1; i >= 0; i--) if (state.consents[i].partner === partnerId) return state.consents[i];
  return null;
}

function renderTimeline() {
  const list = $("#timeline-list");
  list.innerHTML = "";
  let count = 0;
  const ordered = ORDER.filter(([key]) => state.proposals[key]).sort((a, b) => (state.proposals[a[0]].order || 0) - (state.proposals[b[0]].order || 0));
  for (const [key, label] of ordered) {
    const p = state.proposals[key];
    if (!p) continue;
    count++;
    const li = document.createElement("li");
    const when = document.createElement("div");
    when.className = "when";
    when.textContent = p.slot;
    const what = document.createElement("div");
    what.textContent = label + " · " + p.partner_name;
    li.append(when, what);
    const shared = document.createElement("div");
    shared.className = "who";
    shared.textContent = "Shared only: " + Object.keys(p.shared).join(", ");
    li.appendChild(shared);
    const conf = state.receipt && state.receipt.confirmations[key];
    if (conf) {
      const c = document.createElement("div");
      c.className = "conf";
      c.textContent = "✓ Confirmed · " + conf.confirmation_id;
      li.appendChild(c);
    }
    list.appendChild(li);
  }
  if (!count) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "No proposals yet. Run the guided demo or ask the assistant to plan the week.";
    list.appendChild(li);
  }

  const cards = $("#partner-cards");
  cards.innerHTML = "";
  for (const partner of Object.values(PARTNERS)) {
    const div = document.createElement("div");
    div.className = "partner";
    div.setAttribute("data-partner", partner.id);
    const left = document.createElement("div");
    const name = document.createElement("div");
    name.className = "name";
    name.textContent = partner.name;
    const fields = document.createElement("div");
    fields.className = "fields";
    fields.textContent = "May receive only: " + partner.allowed.join(", ");
    left.append(name, fields);
    const badge = document.createElement("span");
    badge.className = "badge";
    const consent = lastConsent(partner.id);
    if (state.receipt && state.receipt.confirmations[partner.id]) { badge.textContent = "Booked"; badge.classList.add("booked"); }
    else if (state.proposals[partner.id]) { badge.textContent = "Proposed"; badge.classList.add("proposed"); }
    else if (consent && consent.decision !== "allow") { badge.textContent = "Declined by you"; badge.classList.add("declined"); }
    else badge.textContent = "Not contacted";
    div.append(left, badge);
    cards.appendChild(div);
  }

  const any = Object.values(state.proposals).some(Boolean);
  const book = $("#book-plan");
  book.disabled = !any || !!state.receipt;
  $("#book-hint").textContent = state.receipt
    ? "Booked. Reset the plan to start again."
    : any ? "You'll be asked to confirm before anything is booked." : "Available once at least one partner has proposed a time.";

  const receipt = $("#receipt");
  receipt.innerHTML = "";
  if (state.receipt) {
    receipt.hidden = false;
    const h = document.createElement("h3");
    h.textContent = "Receipt · " + state.receipt.confirmation_id;
    const meta = document.createElement("p");
    meta.className = "small muted";
    meta.textContent = "Booked for " + state.receipt.patient + " on " + new Date(state.receipt.booked_at).toLocaleString("en-US") + " · simulated demo booking";
    const ul = document.createElement("ul");
    for (const c of Object.values(state.receipt.confirmations)) {
      const li = document.createElement("li");
      li.textContent = c.partner + ": " + c.confirmation_id + " — " + c.when;
      ul.appendChild(li);
    }
    const log = document.createElement("p");
    log.className = "small";
    log.textContent = "Consent log: " + state.receipt.consent_log.map((c) => c.partner + " → " + (c.decision === "allow" ? "shared " + c.fields_shared.join(", ") : "declined")).join(" · ");
    receipt.append(h, meta, ul, log);
  } else {
    receipt.hidden = true;
  }
}

$("#book-plan").addEventListener("click", async () => {
  const result = await confirmCareSchedule({}, undefined);
  if (result.ok && result.booked) demoSay("bot", receiptSummary(result));
  else if (result.cancelled) demoSay("sys", "Booking cancelled. Nothing was booked.");
});

export function receiptSummary(receipt) {
  const lines = Object.values(receipt.confirmations).map((c) => "• " + c.partner + ": " + c.confirmation_id + " — " + c.when);
  return "Booked. CareSlot confirmation " + receipt.confirmation_id + ":\n" + lines.join("\n");
}

$("#reset-plan").addEventListener("click", () => {
  resetPlan();
  $("#demo-chat").innerHTML = "";
  demoSay("bot", GREETING);
});

// ---------- activity trace ----------
const runtimeEvents = [];
function renderTrace() {
  const list = $("#trace-list");
  list.innerHTML = "";
  const rows = [
    ...state.activity.map((a) => ({ t: a.t, kind: a.kind, title: a.title, detail: a.detail })),
    ...runtimeEvents,
  ].sort((a, b) => a.t - b.t);
  if (!rows.length) {
    const li = document.createElement("li");
    li.innerHTML = '<span class="t"></span><span class="k">idle</span><span>Agent calls, consent decisions, partner replies and receipts appear here.</span>';
    list.appendChild(li);
    return;
  }
  for (const row of rows) {
    const li = document.createElement("li");
    li.setAttribute("data-kind", row.kind);
    const t = document.createElement("span");
    t.className = "t";
    t.textContent = row.t.toLocaleTimeString("en-US", { hour12: false });
    const k = document.createElement("span");
    k.className = "k";
    k.textContent = row.kind;
    const body = document.createElement("span");
    body.textContent = row.title;
    if (row.detail) {
      const d = document.createElement("span");
      d.className = "d";
      d.textContent = row.detail;
      body.appendChild(d);
    }
    li.append(t, k, body);
    list.appendChild(li);
  }
  list.scrollTop = list.scrollHeight;
}

$("#export-trace").addEventListener("click", () => {
  const data = { exported_at: new Date().toISOString(), activity: state.activity, consents: state.consents, receipt: state.receipt, runtime: window.__nsweb ? window.__nsweb.trace.export() : null };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "careslot-trace.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// ---------- demo chat ----------
const GREETING = "Hi Elena 👋 I'm the CareSlot Family coordinator. I can read Margaret's care plan and arrange her cardiology visit, her refill and a ride — sharing only the minimum with each partner, and only after you approve. Try “Plan Mom's cardiology visit, refill and ride”.";

export function demoSay(role, text) {
  const chat = $("#demo-chat");
  const div = document.createElement("div");
  div.className = "msg " + role;
  div.textContent = text;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

let demoBusy = false;
async function demo(intent, userText) {
  if (demoBusy) return;
  demoBusy = true;
  if (userText) demoSay("user", userText);
  try { await runDemo(intent, { say: demoSay }); }
  catch (error) { demoSay("sys", "The demo hit a problem: " + (error && error.message ? error.message : error)); }
  demoBusy = false;
}
$("#demo-run").addEventListener("click", () => {
  $("#assistant").scrollIntoView({ behavior: "smooth", block: "start" });
  demo("plan", "Plan Mom's cardiology visit, refill and ride");
});
for (const chip of document.querySelectorAll("#demo-chips .chip")) {
  chip.addEventListener("click", () => demo(chip.dataset.prompt, chip.textContent));
}

// ---------- render loop ----------
function renderAll() {
  renderTimeline();
  renderTrace();
}
subscribe(renderAll);
renderNeeds();
demoSay("bot", GREETING);
renderAll();

// ---------- BYOK runtime ----------
function setModePill(mode) {
  const pill = $("#mode-pill");
  pill.dataset.mode = mode;
  pill.textContent = mode === "byok" ? "Live agent · your AI key" : "Interactive Demo Mode";
}

async function mountRuntime() {
  const status = $("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const booted = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    const engine = booted.engine;
    // Mark the runtime's controls for automated checks and assistive tech.
    const marks = { "#ns-key": "key", "#ns-apply": "key-save", "#ns-input": "input", "#ns-send": "send" };
    for (const [sel, mark] of Object.entries(marks)) {
      const node = document.querySelector("#agent-app " + sel);
      if (node) node.setAttribute("data-agent-check", mark);
    }
    ChatFollow.start($("#agent-app"));
    // One confirmation gate: for our booking action, show the CareSlot dialog instead of
    // the runtime's generic review dialog, then let the action run without asking twice.
    const runtimeReview = engine.onActionConfirm;
    engine.onActionConfirm = async (items) => {
      const own = items.length === 1 && items[0].action === "confirm_care_schedule" && items[0].origin === location.origin;
      if (!own) return runtimeReview ? runtimeReview(items) : false;
      // Always ask, even when nothing is proposed yet, so the irreversible action never
      // returns a result before the visitor was asked.
      const yes = await confirmDialog(state.proposals);
      if (yes) markPreConfirmed();
      return yes;
    };
    const refresh = () => {
      const hasKey = !!engine.byokKey && engine.byokKey !== "demo";
      setModePill(hasKey ? "byok" : "demo");
      status.textContent = hasKey
        ? "Live agent network ready with your AI provider key."
        : "No key yet: use Interactive Demo Mode above, or add your AI provider key in AI model settings.";
    };
    refresh();
    const apply = document.querySelector("#agent-app #ns-apply");
    if (apply) apply.addEventListener("click", () => setTimeout(refresh, 300));

    // Mirror runtime trace events into the activity trace.
    booted.trace.addEventListener("event", (event) => {
      const ev = event.detail || {};
      if (ev.phase === "update") return;
      let row = null;
      if (ev.kind === "agent" && ev.phase === "start") row = { kind: "agent", title: "Agent " + (ev.agent || ev.name || "") + " started" };
      else if (ev.kind === "model_call" && ev.phase === "start") row = { kind: "model", title: "Model request" + (ev.agent ? " from " + ev.agent : "") };
      else if (ev.kind === "tool_call" && ev.phase === "start") row = { kind: "tool", title: "Tool call " + (ev.tool || ev.name || "") };
      else if (ev.kind === "consent") row = { kind: "consent", title: "Runtime consent: " + (ev.decision || "") + " " + (ev.peerOrigin || "") };
      else if (ev.kind === "network" && ev.phase === "start") row = { kind: "partner", title: "Partner network " + (ev.name || ev.url || "") };
      else if (ev.phase === "start" && ev.status === "error") row = { kind: "error", title: String(ev.error || "error") };
      if (!row) return;
      runtimeEvents.push({ t: new Date(), detail: "", ...row });
      if (runtimeEvents.length > 300) runtimeEvents.shift();
      renderTrace();
    });
  } catch (error) {
    status.textContent = "The agent runtime could not load. Interactive Demo Mode still works.";
    console.error("Runtime startup failed", error);
  }
}
mountRuntime();
