# CareSlot Family

A caregiver hub for the **Cognizant Open Agentic Web Challenge**. A family caregiver asks
CareSlot Family to arrange an aging parent's week: a cardiology visit, a pharmacy refill and
a medical ride. CareSlot reads a care plan kept on the site, then asks three partner desks.
Before each partner is contacted, a **minimum-disclosure consent card** shows exactly which
fields would leave the site and which private fields stay local. Nothing is booked until the
caregiver confirms, and every booking ends with a receipt and confirmation IDs.

The agent networks run **in the visitor's browser in JavaScript**, using the Cognizant
reference browser runtime (nsDeploy, Apache-2.0) copied into `runtime/`, and follow the
Worldwide Agentic Web MVP spec, Profile 0.3.

All people, clinics, pharmacies and bookings are **fictional US sample data** (Margaret
Carter, cared for by her daughter Elena, Phoenix, AZ 85004). The partner desks are simulated
in the browser; no real clinic, pharmacy or transport service is contacted.

## Try it

```shell
node serve.mjs 8090          # serves this folder with Access-Control-Allow-Origin: *
# open http://127.0.0.1:8090/
```

- **Interactive Demo Mode (no key):** press **Run the guided demo** or a prompt chip. A
  scripted coordinator calls the same grounded actions as the agent network, so you see the
  same consent cards, timeline, confirmation gate and receipt without any API key.
- **Bring your own key:** in **AI model settings**, pick a provider (Otari, OpenAI,
  OpenRouter, …), paste your key and press **Save and start**. Then ask, for example,
  *"Plan my mom's cardiology follow-up, her refill and a ride for next week."* and later
  *"Book the proposed plan."* The key is stored only in this browser and is sent only to the
  provider you chose, directly from the browser.

## Published agent files

| File | What it is |
| --- | --- |
| `agent-manifest.json` | Manifest listing four networks, router metadata, peer policy and site actions |
| `careslot_family.network.json` | Main network: `care_coordinator` (front agent) with `care_plan_reader`, `clinic_liaison`, `pharmacy_liaison`, `transport_liaison` |
| `desert_heart_clinic.network.json` | Partner desk: Desert Heart Cardiology (`clinic_scheduler`) |
| `sonoran_care_pharmacy.network.json` | Partner desk: Sonoran Care Pharmacy (`pharmacy_desk`) |
| `valleymed_ride.network.json` | Partner desk: ValleyMed Ride (`transport_dispatcher`) |
| `links.json`, `agent-mcp.json`, `.well-known/` | Link map and optional discovery metadata |
| `site-actions.js` | The grounded site actions below |

Network URLs for callers: `<site>/careslot_family`, `<site>/desert_heart_clinic`,
`<site>/sonoran_care_pharmacy`, `<site>/valleymed_ride`.

### Grounded actions

| Action | Effect | What it does |
| --- | --- | --- |
| `lookup_care_plan` | read | Reads Margaret Carter's care plan locally. Nothing leaves the site. |
| `request_clinic_slot` | write, consent card | Asks Desert Heart Cardiology. Shares **only** `patient_first_name`, `preferred_window`, `visit_type`. |
| `request_pharmacy_refill` | write, consent card | Asks Sonoran Care Pharmacy. Shares **only** `rx_code`, `pickup_window`. |
| `request_medical_transport` | write, consent card | Asks ValleyMed Ride. Shares **only** `pickup_zip`, `destination_clinic`, `appointment_time`, `mobility_need`. |
| `confirm_care_schedule` | **irreversible**, confirmation gate | Books the approved proposals after explicit confirmation and returns confirmation IDs. |

Each partner action's input schema sets `additionalProperties: false`, and the handler drops
any field outside the partner's allow-list, so the SSN, insurance member ID, full medical
history, medication list, date of birth, phone number and home street address never go to a
partner. The private-context (`sly_data`) allow rules in the networks name only the same
minimum fields.

## Community module: `modules/minimum-disclosure-consent.js`

A dependency-free ES module that any Open Agentic Web site can drop in to show field-level
consent diffs before contacting a partner.

```js
import { showConsentDiff, buildDisclosureDiff, minimizePayload } from "./modules/minimum-disclosure-consent.js";

const answer = await showConsentDiff({
  partner: { name: "Desert Heart Cardiology", role: "Clinic scheduling desk", origin: "https://clinic.example/desert_heart_clinic" },
  purpose: "Ask for a cardiology follow-up slot.",
  shared: { patient_first_name: "Margaret", preferred_window: "Next week, mornings", visit_type: "Cardiology follow-up" },
  kept: { ssn: "***-**-4417", medical_history: "Full chart", home_street_address: "…" },
  labels: { patient_first_name: "Patient first name" },   // optional
  theme: "auto",                                          // "auto" | "light" | "dark"
});
if (answer.decision === "allow") {
  // send only answer.shared
}
```

- `showConsentDiff(options)` renders an accessible modal (`role="dialog"`, `aria-modal`,
  focus trapped, Escape declines, focus starts on **Don't share**) and resolves to
  `{ decision: "allow" | "decline", shared, fields }`. Cards queue so only one shows at a time.
- `buildDisclosureDiff(held, shared, labels)` splits everything the site holds into *shared*
  and *kept* rows.
- `minimizePayload(payload, allowed)` returns only the allowed fields plus the list of dropped ones.
- `shared` and `kept` accept an object, a list of field names, or a list of `{field, value, label}`.

## Deploy on Render (static)

`render.yaml` is a Render Blueprint for a static site. It sends
`Access-Control-Allow-Origin: *` on every file, so other agent sites can read the manifest,
network files and `links.json`, and the sandbox worker CSP. `_headers` does the same on
Netlify-style hosts. Render serves HTTPS by default.

## Conformance

From a clone of `cognizant-ai-labs/agentic-web`:

```shell
node conformance/check_site.mjs http://127.0.0.1:8090/ --local-site --scripted-only
node conformance/check_site.mjs https://<your-render-site>.onrender.com/
```

Local result on 23 Dec 2026: **PASS**. Every file, manifest, network and page check passed.
The only warning was the expected `S2 site.https` for http on a loopback host. The real model
request was skipped (`--scripted-only`). The full report is in `tests/conformance_report.txt`.

Browser tests (headless Chrome through Playwright):

```shell
node tests/screens.mjs      # demo mode: consent cards, decline path, booking, receipt, screenshots
node tests/byok_flow.mjs    # BYOK path with a scripted stand-in model provider
```

## Project layout

```
index.html, styles.css        Page and design (light/dark, responsive)
app.js                        Page controller, trace, receipts, runtime mount
demo.js                       Interactive Demo Mode (scripted, no key)
care-data.js                  Sample care plan, partner desks, consent + booking logic
site-actions.js               Grounded actions registered with the runtime
modules/minimum-disclosure-consent.js   Reusable consent-diff module
runtime/                      Cognizant reference browser runtime (unmodified copy)
render.yaml, _headers         Static hosting headers
serve.mjs                     Local server with the same headers
```

## License

Apache-2.0 (see `LICENSE`). The `runtime/` folder is the Cognizant reference browser runtime
from `cognizant-ai-labs/agentic-web`, also Apache-2.0 (`runtime/LICENSE.txt`).
