// Interactive Demo Mode: a scripted, zero-key walkthrough of the 3-partner caregiver
// flow. It calls the very same grounded actions the agent network uses
// (lookup_care_plan, request_clinic_slot, request_pharmacy_refill,
// request_medical_transport, confirm_care_schedule), so the consent cards,
// confirmation gate and receipts are identical to the live BYOK path.

import { lookupCarePlan, requestPartner, confirmCareSchedule, state, logActivity } from "./care-data.js";
import { planSummary, receiptSummary } from "./app.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function classify(text) {
  const t = String(text || "").toLowerCase();
  if (/book|confirm|go ahead|finish/.test(t)) return "book";
  if (/care plan|what.s on|read/.test(t) && !/plan mom|arrange|coordinat/.test(t)) return "read";
  return "plan";
}

async function planFlow(say) {
  logActivity("demo", "Demo Mode: planning the care week", "Scripted coordinator, no model call.");
  say("bot", "Let me read Margaret's care plan first. This stays on this site.");
  await wait(500);
  lookupCarePlan();
  say("bot", planSummary());
  await wait(700);

  say("bot", "Next, the clinic. I'll show you exactly what Desert Heart Cardiology would receive before anything is shared.");
  await wait(500);
  const clinic = await requestPartner("clinic", { patient_first_name: "Margaret", preferred_window: "Next week, weekday mornings", visit_type: "Cardiology follow-up" }, { source: "demo" });
  say("bot", clinic.ok ? "Desert Heart Cardiology offered " + clinic.proposal.slot + " with " + clinic.proposal.clinician + ". Held, not booked." : "Clinic skipped: nothing was shared with Desert Heart Cardiology.");
  await wait(500);

  say("bot", "Now the pharmacy refill. Sonoran Care Pharmacy only needs the prescription code and a pickup window.");
  await wait(400);
  const pharmacy = await requestPartner("pharmacy", { rx_code: "RX-AZ-40912", pickup_window: "Monday afternoon" }, { source: "demo" });
  say("bot", pharmacy.ok ? "Sonoran Care Pharmacy: refill ready " + pharmacy.proposal.slot + "." : "Pharmacy skipped: nothing was shared with Sonoran Care Pharmacy.");
  await wait(500);

  say("bot", "Finally the ride. ValleyMed Ride gets the pickup ZIP, not the street address.");
  await wait(400);
  const ride = await requestPartner("transport", { pickup_zip: "85004", destination_clinic: "Desert Heart Cardiology", mobility_need: "Folding wheelchair" }, { source: "demo" });
  say("bot", ride.ok ? "ValleyMed Ride proposed " + ride.proposal.slot + " (" + ride.proposal.vehicle + ")." : "Ride skipped: nothing was shared with ValleyMed Ride.");
  await wait(400);

  const any = Object.values(state.proposals).some(Boolean);
  say("bot", any
    ? "Here's the combined schedule on the right. Nothing is booked yet — choose “Confirm & book this plan” or say “Book the proposed plan” when you're ready."
    : "No partner proposals were approved, so there is nothing to book.");
}

async function bookFlow(say) {
  if (!Object.values(state.proposals).some(Boolean) && !state.receipt) {
    say("bot", "There's nothing proposed yet. Let's plan the week first.");
    await planFlow(say);
    if (!Object.values(state.proposals).some(Boolean)) return;
  }
  const result = await confirmCareSchedule({});
  if (result.ok && (result.booked || result.already_booked)) say("bot", receiptSummary(result));
  else say("bot", result.reason || "Nothing was booked.");
}

export async function runDemo(intentOrText, { say }) {
  const intent = ["plan", "read", "book"].includes(intentOrText) ? intentOrText : classify(intentOrText);
  if (intent === "read") {
    lookupCarePlan();
    say("bot", planSummary());
    return;
  }
  if (intent === "book") return bookFlow(say);
  return planFlow(say);
}
