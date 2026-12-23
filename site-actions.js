// Registers CareSlot Family's grounded operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// The same functions power the page's Interactive Demo Mode (demo.js), so both paths
// show the same minimum-disclosure consent cards and the same confirmation gate.

import { lookupCarePlan, requestPartner, confirmCareSchedule } from "./care-data.js";

const str = (description, maxLength = 120) => ({ type: "string", maxLength, description });

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "lookup_care_plan",
      description: "Read the caregiver's local care plan for Margaret Carter (Phoenix, AZ 85004): this week's needs (cardiology follow-up, refill due, ride), rx_code, mobility need, and which fields each partner may receive. Stays on this site. Call it first.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => lookupCarePlan(),
    });
    actions.register({
      name: "request_clinic_slot",
      description: "Ask the Desert Heart Cardiology scheduling desk (Phoenix, AZ) for a slot. Shares ONLY patient_first_name, preferred_window and visit_type, and only after the visitor approves the minimum-disclosure consent card. Returns a proposed slot; nothing is booked.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          patient_first_name: str("Patient's first name only, e.g. Margaret.", 40),
          preferred_window: str("Preferred days and times, e.g. next week, weekday mornings."),
          visit_type: str("Type of visit, e.g. Cardiology follow-up."),
        },
      },
      execute: (args) => requestPartner("clinic", args || {}, { source: "agent" }),
    });
    actions.register({
      name: "request_pharmacy_refill",
      description: "Ask the Sonoran Care Pharmacy desk (Phoenix, AZ) when a refill will be ready. Shares ONLY rx_code and pickup_window, and only after the visitor approves the consent card. Returns a pickup time; nothing is booked.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          rx_code: str("Prescription code from the care plan, e.g. RX-AZ-40912.", 40),
          pickup_window: str("When the caregiver can pick up, e.g. Monday afternoon."),
        },
      },
      execute: (args) => requestPartner("pharmacy", args || {}, { source: "agent" }),
    });
    actions.register({
      name: "request_medical_transport",
      description: "Ask the ValleyMed Ride dispatcher (Phoenix, AZ) for a ride. Shares ONLY pickup_zip, destination_clinic, appointment_time and mobility_need, and only after the visitor approves the consent card. Returns a pickup time; nothing is booked.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          pickup_zip: str("Pickup ZIP code only, e.g. 85004. Never the street address.", 10),
          destination_clinic: str("Destination clinic name, e.g. Desert Heart Cardiology."),
          appointment_time: str("Clinic appointment time, e.g. Tuesday 10:30 AM."),
          mobility_need: str("Mobility need, e.g. folding wheelchair."),
        },
      },
      execute: (args) => requestPartner("transport", args || {}, { source: "agent" }),
    });
    actions.register({
      name: "confirm_care_schedule",
      description: "Book the proposed clinic slot, refill pickup and ride. Irreversible: the page shows the visitor a confirmation gate first, and books only if they confirm. Returns the confirmation IDs.",
      effect: "irreversible",
      irreversible: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: { note: str("Optional note for the booking.", 200) },
      },
      execute: (args) => confirmCareSchedule(args || {}),
    });
  }
}

export const registerActions = SiteActions.registerActions;
