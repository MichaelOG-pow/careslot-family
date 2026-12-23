// Exercises the BYOK path with a scripted stand-in for the model provider (no real key).
import { chromium } from "/var/tmp/sand-playwright-runtime/097e896913a4f90170ef6d4e5d9aa6cd/node_modules/playwright-core/index.mjs";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
await page.goto(process.argv[2] || "http://127.0.0.1:8090/", { waitUntil: "networkidle" });
await page.waitForSelector("#ns-input");
await page.fill("#ns-key", "otk_fake_test_key_1234567890");
await page.click("#ns-apply");
await page.waitForLoadState("networkidle"); await page.waitForTimeout(2500);
console.log("status:", await page.$eval("#assistant-status", (e) => e.innerText));
await page.route(/api\.otari\.ai/, async (route) => {
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
  const body = JSON.parse(route.request().postData() || "{}");
  const msgs = body.messages || [];
  const toolResults = msgs.filter((m) => m.role === "tool").length;
  const lastUser = [...msgs].reverse().find((m) => m.role === "user");
  const call = (name, args) => ({ role: "assistant", content: null, tool_calls: [{ id: "c" + Math.random().toString(36).slice(2), type: "function", function: { name, arguments: JSON.stringify(args) } }] });
  let message;
  const sinceLastUser = msgs.slice(msgs.lastIndexOf(lastUser) + 1).filter((m) => m.role === "tool").length;
  if (lastUser && /book/i.test(lastUser.content || "")) message = sinceLastUser === 0 ? call("website_confirm_care_schedule", {}) : { role: "assistant", content: "Done. The receipts are on the page." };
  else if (toolResults === 0) message = call("website_lookup_care_plan", {});
  else if (toolResults === 1) message = call("website_request_clinic_slot", { patient_first_name: "Margaret", preferred_window: "Next week, mornings", visit_type: "Cardiology follow-up" });
  else if (toolResults === 2) message = call("website_request_pharmacy_refill", { rx_code: "RX-AZ-40912", pickup_window: "Monday afternoon" });
  else if (toolResults === 3) message = call("website_request_medical_transport", { pickup_zip: "85004", destination_clinic: "Desert Heart Cardiology", appointment_time: "Tuesday 10:30 AM", mobility_need: "Folding wheelchair" });
  else message = { role: "assistant", content: "Here is the proposed plan: clinic Tuesday 10:30 AM, refill Monday afternoon, ride pickup 9:55 AM. Nothing is booked until you confirm." };
  console.log("model request; tool results so far:", toolResults, "stream=", body.stream, "tools=", (body.tools||[]).length);
  const delta = message.tool_calls ? { tool_calls: message.tool_calls.map((t, i) => ({ index: i, ...t })) } : { role: "assistant", content: message.content };
  const sse = "data: " + JSON.stringify({ id: "x", object: "chat.completion.chunk", model: "test", choices: [{ index: 0, delta, finish_reason: null }] }) + "\n\n" + "data: " + JSON.stringify({ id: "x", object: "chat.completion.chunk", model: "test", choices: [{ index: 0, delta: {}, finish_reason: message.tool_calls ? "tool_calls" : "stop" }] }) + "\n\ndata: [DONE]\n\n";
  await route.fulfill({ status: 200, contentType: "text/event-stream", headers: { "Access-Control-Allow-Origin": "*" }, body: sse });
});
page.on("requestfailed", (r) => console.log("requestfailed", r.url(), r.failure() && r.failure().errorText));
await page.fill("#ns-input", "Plan my mom's cardiology follow-up, her refill and a ride for next week.");
await page.press("#ns-input", "Enter");
for (let i = 0; i < 3; i++) {
  try { await page.waitForSelector("[data-mdc-card]", { timeout: 20000 }); }
  catch { console.log("no card; chat:", (await page.$eval("#ns-msgs", (e) => e.innerText)).slice(-1200)); await page.screenshot({ path: "/workspace/careslot-family/tests/byok_dbg.png" }); break; }
  console.log("consent card:", await page.getAttribute("[data-mdc-card]", "data-mdc-card"));
  await page.click('[data-mdc-decision="allow"]');
}
await page.waitForTimeout(4000);
console.log("chat:", (await page.$eval("#ns-msgs", (e) => e.innerText)).slice(-700));
console.log("timeline:", await page.$eval("#timeline-list", (e) => e.innerText));
await page.fill("#ns-input", "Please book the proposed plan.");
await page.press("#ns-input", "Enter");
await page.waitForTimeout(3000);
console.log("dialogs:", await page.$$eval("[role=dialog]", (e) => e.map((x) => x.innerText.slice(0, 300))));
await page.screenshot({ path: "/workspace/careslot-family/tests/byok_confirm.png" });
const yes = await page.$(".cs-dialog .btn-primary");
if (yes) { await yes.click(); await page.waitForTimeout(3000); }
console.log("receipt:", await page.$eval("#receipt", (e) => e.innerText));
console.log("chat end:", (await page.$eval("#ns-msgs", (e) => e.innerText)).slice(-400));
console.log("trace:", await page.$$eval("#trace-list li", (e) => e.map((x) => x.innerText.replace(/\s+/g, " ").slice(0, 120))));
await page.locator("#activity").screenshot({ path: "/workspace/careslot-family/tests/activity.png" });
await browser.close();
console.log("errors", errs);
