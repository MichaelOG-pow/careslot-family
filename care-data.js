// CareSlot Family — sample data and the simulated partner desks.
// Everything here is fictional US sample data and stays in the visitor's browser.
// The page's own buttons and the agents' website_* tools share this one store.

import { showConsentDiff, minimizePayload } from "./modules/minimum-disclosure-consent.js";

/** The private care plan. Only lookup_care_plan reads it, and it never leaves this site. */
export const CARE_PLAN = Object.freeze({
  caregiver: { name: "Elena Carter", relationship: "Daughter and primary caregiver", city: "Phoenix", state: "AZ" },
  patient: {
    full_name: "Margaret Carter",
    first_name: "Margaret",
    age: 78,
    date_of_birth: "1948-06-14",
    home_street_address: "812 W Roosevelt St, Apt 4B, Phoenix, AZ 85004",
    pickup_zip: "85004",
    phone: "(602) 555-0148",
    ssn: "***-**-4417",
    insurance_member_id: "AZM-8830-2215",
    medical_history: "Hypertension (2011), coronary stent (2019), type 2 diabetes (2016), mild osteoarthritis",
    mobility_need: "Folding wheelchair; needs driver assistance from door to car",
  },
  needs_this_week: [
    { kind: "clinic", what: "Cardiology follow-up with Dr. Alvarez", due: "Within the next 7 days", partner: "clinic" },
    { kind: "pharmacy", what: "Refill: atorvastatin 20 mg (rx_code RX-AZ-40912)", due: "Runs out in 4 days", partner: "pharmacy" },
    { kind: "transport", what: "Ride to the cardiology visit (folding wheelchair)", due: "Same day as the visit", partner: "transport" },
  ],
  rx_code: "RX-AZ-40912",
});

/** Private fields, shown masked on consent cards under "Stays private". */
export const PRIVATE_FIELDS = Object.freeze({
  patient_full_name_and_dob: "Margaret Carter · born 1948-06-14",
  ssn: "***-**-4417",
  insurance_member_id: "AZM-8830-2215",
  medical_history: "Hypertension, coronary stent, type 2 diabetes, osteoarthritis",
  home_street_address: "812 W Roosevelt St, Apt 4B, Phoenix, AZ",
  phone: "(602) 555-0148",
  medication_list: "Atorvastatin, lisinopril, metformin",
});

export const LABELS = Object.freeze({
  patient_first_name: "Patient first name",
  preferred_window: "Preferred window",
  visit_type: "Visit type",
  rx_code: "Prescription code",
  pickup_window: "Pickup window",
  pickup_zip: "Pickup ZIP code",
  destination_clinic: "Destination clinic",
  appointment_time: "Appointment time",
  mobility_need: "Mobility need",
  patient_full_name_and_dob: "Full name and date of birth",
  ssn: "Social Security number",
  insurance_member_id: "Insurance member ID",
  medical_history: "Full medical history",
  home_street_address: "Home street address",
  phone: "Phone number",
  medication_list: "Medication list",
});

/** The three partner desks and exactly which fields each may receive. */
export const PARTNERS = Object.freeze({
  clinic: {
    id: "clinic",
    name: "Desert Heart Cardiology",
    role: "Clinic scheduling desk",
    network: "desert_heart_clinic",
    address: "455 N 3rd St, Phoenix, AZ 85004",
    allowed: ["patient_first_name", "preferred_window", "visit_type"],
    purpose: "Ask for a cardiology follow-up slot",
  },
  pharmacy: {
    id: "pharmacy",
    name: "Sonoran Care Pharmacy",
    role: "Pharmacy refill desk",
    network: "sonoran_care_pharmacy",
    address: "710 E Van Buren St, Phoenix, AZ 85006",
    allowed: ["rx_code", "pickup_window"],
    purpose: "Ask when a refill will be ready for pickup",
  },
  transport: {
    id: "transport",
    name: "ValleyMed Ride",
    role: "Medical transport dispatcher",
    network: "valleymed_ride",
    address: "Phoenix metro area, AZ",
    allowed: ["pickup_zip", "destination_clinic", "appointment_time", "mobility_need"],
    purpose: "Ask for a ride to the clinic appointment",
  },
});

const listeners = new Set();

/** Session state shared by the page and the agents. */
export const state = {
  carePlanRead: false,
  proposals: { clinic: null, pharmacy: null, transport: null },
  consents: [],
  receipt: null,
  activity: [],
};

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function changed() {
  for (const fn of listeners) {
    try { fn(state); } catch (error) { console.error(error); }
  }
}

export function logActivity(kind, title, detail = "", extra = {}) {
  const entry = { t: new Date(), kind, title, detail, ...extra };
  state.activity.push(entry);
  if (state.activity.length > 300) state.activity.shift();
  changed();
  return entry;
}

export function resetPlan() {
  state.carePlanRead = false;
  state.proposals = { clinic: null, pharmacy: null, transport: null };
  state.consents = [];
  state.receipt = null;
  state.activity = [];
  logActivity("system", "Plan reset", "All proposals, consent decisions and receipts were cleared.");
}

function originLabel() {
  return typeof location !== "undefined" ? location.origin : "this site";
}

/** Grounded read: returns the local care plan. */
export function lookupCarePlan() {
  state.carePlanRead = true;
  logActivity("read", "lookup_care_plan", "Read Margaret Carter's care plan from this site. Nothing left the browser.");
  const p = CARE_PLAN.patient;
  return {
    ok: true,
    stays_local: true,
    caregiver: CARE_PLAN.caregiver,
    patient: { first_name: p.first_name, full_name: p.full_name, age: p.age, pickup_zip: p.pickup_zip, mobility_need: p.mobility_need },
    private_fields_held_locally: Object.keys(PRIVATE_FIELDS),
    needs_this_week: CARE_PLAN.needs_this_week,
    rx_code: CARE_PLAN.rx_code,
    partners: Object.values(PARTNERS).map((x) => ({ id: x.id, name: x.name, network: x.network, may_receive_only: x.allowed })),
  };
}

function clean(value, fallback) {
  const text = typeof value === "string" ? value.trim() : "";
  return text || fallback;
}

/** Defaults so a partner request always has the minimum fields, even from a terse model. */
export function withDefaults(partnerId, args = {}) {
  const p = CARE_PLAN.patient;
  if (partnerId === "clinic") {
    return {
      patient_first_name: clean(args.patient_first_name, p.first_name),
      preferred_window: clean(args.preferred_window, "Next week, weekday mornings"),
      visit_type: clean(args.visit_type, "Cardiology follow-up"),
    };
  }
  if (partnerId === "pharmacy") {
    return {
      rx_code: clean(args.rx_code, CARE_PLAN.rx_code),
      pickup_window: clean(args.pickup_window, "Day before the clinic visit, afternoon"),
    };
  }
  const slot = state.proposals.clinic;
  return {
    pickup_zip: clean(args.pickup_zip, p.pickup_zip),
    destination_clinic: clean(args.destination_clinic, PARTNERS.clinic.name),
    appointment_time: clean(args.appointment_time, slot ? slot.slot : "Tuesday 10:30 AM"),
    mobility_need: clean(args.mobility_need, "Folding wheelchair"),
  };
}

/** The simulated partner desk's answer. */
function partnerAnswer(partnerId, shared) {
  if (partnerId === "clinic") {
    return {
      slot: "Tuesday, Jan 5 · 10:30 AM", order: 2,
      clinician: "Dr. Alvarez, Cardiology",
      location: PARTNERS.clinic.address,
      hold_reference: "DHC-HOLD-5521",
      note: "Slot held for 30 minutes for " + shared.patient_first_name + " (" + shared.visit_type + ").",
    };
  }
  if (partnerId === "pharmacy") {
    return {
      slot: "Monday, Jan 4 · after 2:00 PM", order: 1,
      location: PARTNERS.pharmacy.address,
      hold_reference: "SCP-REFILL-7740",
      note: "Refill " + shared.rx_code + " will be ready for pickup.",
    };
  }
  return {
    slot: "Tuesday, Jan 5 · 9:55 AM pickup", order: 2,
    vehicle: "Wheelchair-accessible van",
    hold_reference: "VMR-RIDE-3186",
    note: "Pickup in ZIP " + shared.pickup_zip + " to arrive 20 minutes before " + shared.appointment_time + ".",
  };
}

/**
 * Ask a partner desk, after the visitor approves a minimum-disclosure consent card.
 * Only the partner's allowed fields are ever passed on; anything else is dropped.
 */
export async function requestPartner(partnerId, args = {}, context = {}) {
  const partner = PARTNERS[partnerId];
  if (!partner) return { ok: false, reason: "Unknown partner." };
  if (state.receipt) {
    return { ok: false, reason: "This plan is already booked (" + state.receipt.confirmation_id + "). Reset the plan to start again." };
  }
  const proposed = withDefaults(partnerId, args);
  const { payload: shared } = minimizePayload(proposed, partner.allowed);
  const extra = Object.keys(args).filter((k) => !partner.allowed.includes(k));
  if (extra.length) {
    logActivity("privacy", "Minimum disclosure enforced", "Dropped fields the " + partner.name + " desk may not receive: " + extra.join(", ") + ".");
  }
  const kept = { ...PRIVATE_FIELDS };
  logActivity("consent", "Consent card shown: " + partner.name, "Asks to share only " + partner.allowed.join(", ") + ".");
  const theme = document.documentElement.getAttribute("data-theme") || "auto";
  const answer = await showConsentDiff({
    partner: { id: partner.id, name: partner.name, role: partner.role, origin: originLabel() + "/" + partner.network },
    purpose: partner.purpose + ".",
    shared,
    kept,
    labels: LABELS,
    theme,
  });
  const record = { partner: partner.id, partner_name: partner.name, decision: answer.decision, fields: answer.decision === "allow" ? { ...shared } : {}, at: new Date().toISOString(), source: context.source || "agent" };
  state.consents.push(record);
  if (answer.decision !== "allow") {
    state.proposals[partnerId] = null;
    logActivity("declined", "Visitor declined: " + partner.name, "Nothing was shared with this partner.");
    return { ok: false, declined: true, status: "declined_by_visitor", partner: partner.name, reason: "The visitor chose not to share these fields with " + partner.name + ". Nothing was sent. Do not retry; continue with the other partners." };
  }
  const reply = partnerAnswer(partnerId, shared);
  state.proposals[partnerId] = { partner: partner.id, partner_name: partner.name, ...reply, shared: { ...shared } };
  logActivity("partner", partner.name + " replied", reply.note + " Shared: " + JSON.stringify(shared));
  return {
    ok: true,
    status: "proposed",
    partner: partner.name,
    partner_network: partner.network,
    shared_fields: { ...shared },
    fields_kept_private: Object.keys(PRIVATE_FIELDS),
    proposal: reply,
    booked: false,
    next_step: "Nothing is booked yet. When the visitor asks to book, call website_confirm_care_schedule.",
  };
}

function newId(prefix) {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  return prefix + "-" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** The confirmation gate dialog for the irreversible booking. */
export function confirmDialog(proposals) {
  return new Promise((resolve) => {
    const previous = document.activeElement;
    const backdrop = document.createElement("div");
    backdrop.className = "cs-backdrop";
    const dialog = document.createElement("div");
    dialog.className = "cs-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "cs-confirm-title");
    dialog.setAttribute("data-cs-dialog", "confirm_care_schedule");
    const h = document.createElement("h2");
    h.id = "cs-confirm-title";
    h.textContent = "Book this care plan?";
    const p = document.createElement("p");
    p.textContent = "These demo bookings will be confirmed for Margaret Carter. Nothing is charged. Each partner receives only the fields you already approved.";
    const list = document.createElement("ul");
    list.className = "cs-dialog-list";
    for (const key of ["transport", "clinic", "pharmacy"]) {
      const item = proposals[key];
      if (!item) continue;
      const li = document.createElement("li");
      li.textContent = item.partner_name + " — " + item.slot;
      list.appendChild(li);
    }
    const row = document.createElement("div");
    row.className = "cs-dialog-actions";
    const no = document.createElement("button");
    no.type = "button";
    no.className = "btn btn-ghost";
    no.textContent = "Don't book";
    const yes = document.createElement("button");
    yes.type = "button";
    yes.className = "btn btn-primary";
    yes.textContent = "Book the care plan";
    row.append(no, yes);
    dialog.append(h, p, list, row);
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);
    logActivity("confirm", "Confirmation gate shown", "Booking waits for the visitor's explicit confirmation.");
    const finish = (value) => {
      document.removeEventListener("keydown", onKey, true);
      backdrop.remove();
      try { previous && previous.focus && previous.focus({ preventScroll: true }); } catch {}
      resolve(value);
    };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); finish(false); } };
    no.addEventListener("click", () => finish(false));
    yes.addEventListener("click", () => finish(true));
    document.addEventListener("keydown", onKey, true);
    setTimeout(() => no.focus(), 0);
  });
}

/**
 * Irreversible: book every approved proposal after explicit confirmation.
 *
 * :param ask: Confirmation function; defaults to the page's own dialog.
 */
// Set by the page when the runtime's confirmation hook already asked the visitor.
let preConfirmed = false;
export function markPreConfirmed() { preConfirmed = true; }

export async function confirmCareSchedule(args = {}, ask = confirmDialog) {
  const skipAsk = preConfirmed;
  preConfirmed = false;
  if (state.receipt) {
    return { ok: true, already_booked: true, ...state.receipt };
  }
  const proposals = state.proposals;
  const any = Object.values(proposals).filter(Boolean);
  if (!any.length) {
    return { ok: false, reason: "Nothing to book yet. Ask the partner desks for a clinic slot, a refill and a ride first." };
  }
  const yes = skipAsk ? true : await ask(proposals, args);
  if (!yes) {
    logActivity("declined", "Visitor did not confirm booking", "Nothing was booked.");
    return { ok: false, cancelled: true, reason: "The visitor chose not to book. Nothing was booked." };
  }
  const confirmations = {};
  if (proposals.clinic) confirmations.clinic = { partner: proposals.clinic.partner_name, confirmation_id: newId("DHC"), when: proposals.clinic.slot };
  if (proposals.pharmacy) confirmations.pharmacy = { partner: proposals.pharmacy.partner_name, confirmation_id: newId("SCP"), when: proposals.pharmacy.slot };
  if (proposals.transport) confirmations.transport = { partner: proposals.transport.partner_name, confirmation_id: newId("VMR"), when: proposals.transport.slot };
  state.receipt = {
    confirmation_id: newId("CSF"),
    booked_at: new Date().toISOString(),
    patient: "Margaret Carter",
    confirmations,
    consent_log: state.consents.map((c) => ({ partner: c.partner_name, decision: c.decision, fields_shared: Object.keys(c.fields) })),
    simulated: true,
  };
  logActivity("booked", "Care plan booked", "Confirmation " + state.receipt.confirmation_id);
  return { ok: true, booked: true, ...state.receipt };
}
