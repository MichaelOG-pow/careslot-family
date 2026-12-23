// Drives Interactive Demo Mode in headless Chrome and saves screenshots.
import { chromium } from "/var/tmp/sand-playwright-runtime/097e896913a4f90170ef6d4e5d9aa6cd/node_modules/playwright-core/index.mjs";

const base = process.argv[2] || "http://127.0.0.1:8090/";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
await page.goto(base, { waitUntil: "networkidle" });
await page.waitForSelector("#ns-input", { timeout: 20000 });
await page.screenshot({ path: "/workspace/careslot_home.png", fullPage: false });

await page.click("#demo-run");
await page.waitForSelector('[data-mdc-card="clinic"]', { timeout: 15000 });
await page.waitForTimeout(400);
await page.screenshot({ path: "/workspace/careslot_consent.png" });
const clinicShared = await page.$$eval('[data-mdc-list="shared"] [data-mdc-field]', (els) => els.map((e) => e.getAttribute("data-mdc-field")));
const clinicKept = await page.$$eval('[data-mdc-list="kept"] [data-mdc-field]', (els) => els.map((e) => e.getAttribute("data-mdc-field")));
await page.click('[data-mdc-decision="allow"]');

await page.waitForSelector('[data-mdc-card="pharmacy"]', { timeout: 15000 });
const pharmShared = await page.$$eval('[data-mdc-list="shared"] [data-mdc-field]', (els) => els.map((e) => e.getAttribute("data-mdc-field")));
await page.click('[data-mdc-decision="allow"]');

await page.waitForSelector('[data-mdc-card="transport"]', { timeout: 15000 });
const rideShared = await page.$$eval('[data-mdc-list="shared"] [data-mdc-field]', (els) => els.map((e) => e.getAttribute("data-mdc-field")));
await page.click('[data-mdc-decision="decline"]');

await page.waitForTimeout(1200);
await page.screenshot({ path: "/workspace/careslot-family/tests/after_proposals.png", fullPage: true });
await page.click("#book-plan");
await page.waitForSelector('[data-cs-dialog="confirm_care_schedule"]');
await page.screenshot({ path: "/workspace/careslot-family/tests/confirm_gate.png" });
await page.click(".cs-dialog .btn-primary");
await page.waitForSelector("#receipt:not([hidden])");
await page.locator("#timeline").screenshot({ path: "/workspace/careslot-family/tests/receipt.png" });
const receipt = await page.textContent("#receipt");
const trace = await page.$$eval("#trace-list li", (els) => els.map((e) => e.textContent.trim()));

// Mobile home
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
await mobile.goto(base, { waitUntil: "networkidle" });
await mobile.screenshot({ path: "/workspace/careslot-family/tests/mobile_home.png", fullPage: true });
const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

console.log(JSON.stringify({ clinicShared, clinicKept, pharmShared, rideShared, receipt: receipt.trim(), trace, errors, mobileOverflow: overflow }, null, 2));
await browser.close();
