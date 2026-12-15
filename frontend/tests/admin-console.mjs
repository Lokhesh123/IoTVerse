// Admin console end to end: separate sign-in at /admin, library install from
// the Arduino index and a compile that uses it, flashing policy, a published
// sketch, and the simulator's Upload dialog honouring that policy.
// Needs ADMIN_CODE: node --env-file=../.env tests/admin-console.mjs
// Creates persistent accounts; use a disposable Compose project.
import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

const base = process.env.LAB_URL || "http://127.0.0.1:5011";
if (!process.env.ADMIN_CODE) throw Error("Run with --env-file=../.env");
const call = async (route, body, token) => {
  const r = await fetch(base + "/api/school/" + route, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw Error(route + " " + r.status + " " + (await r.text()));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
};
const id = randomUUID().slice(0, 8);
const pass = randomUUID();
await call("register", { name: "Admin " + id, email: "admin-" + id + "@example.test", password: pass, adminCode: process.env.ADMIN_CODE });
await call("register", { name: "Student " + id, email: "student-" + id + "@example.test", password: pass });
const token = (await call("login", { email: "admin-" + id + "@example.test", password: pass })).token;
const original = (await call("catalog")).settings.flash;

const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(15000);
const button = (name, scope = p) => scope.getByRole("button", { name, exact: true }).first();
const side = (name) => p.locator(".admShell aside").getByRole("button", { name, exact: true });
const sign = async (who) => {
  await p.getByPlaceholder("Admin email").fill(who + "-" + id + "@example.test");
  await p.getByPlaceholder("Password").fill(pass);
  await button("Sign in").click();
};
try {
  await p.goto(base + "/admin");
  await sign("student");
  await expect(p.getByText("not an administrator")).toBeVisible();
  await sign("admin");
  await expect(side("Libraries")).toBeVisible();
  await expect(p.locator(".admStats")).toBeVisible();
  await p.screenshot({ path: "test-results/admin-overview.png" });
  console.log("separate admin sign-in, students refused OK");

  // Libraries: search the index, install with dependencies, compile against
  // it, remove. Leftovers from an interrupted run are removed first.
  const LIB = "DHT sensor library";
  for (const name of [LIB, "Adafruit Unified Sensor", "DS18B20"])
    await call("admin/libraries/remove", { name }, token).catch(() => {});
  await side("Libraries").click();
  await p.getByLabel("Search libraries").fill("DHT sensor library");
  await button("Search").click();
  const row = p.locator(".admLine").filter({ has: p.getByText(LIB, { exact: false }) }).filter({ hasText: "Adafruit" }).first();
  await row.getByRole("button", { name: "Install" }).click({ timeout: 90000 });
  await expect(p.getByText("Installed " + LIB, { exact: false }).first()).toBeVisible({ timeout: 120000 });
  await expect(p.locator(".admLine strong", { hasText: /^Adafruit Unified Sensor/ })).toBeVisible();
  await p.screenshot({ path: "test-results/admin-libraries.png" });
  const build = await fetch(base + "/api/compile?board=uno", {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: "#include <DHT.h>\nDHT dht(2, DHT22);\nvoid setup(){dht.begin();Serial.begin(9600);}\nvoid loop(){Serial.println(dht.readTemperature());delay(2000);}\n",
  }).then((r) => r.json());
  if (!build.hex) throw Error("Compile with installed library failed:\n" + build.diagnostics);
  console.log("library installed from the index and used by a compile OK");
  p.once("dialog", (d) => d.accept());
  await p.getByRole("button", { name: "Remove " + LIB }).click();
  await expect(p.getByText("Removed " + LIB + ".")).toBeVisible({ timeout: 60000 });
  await call("admin/libraries/remove", { name: "Adafruit Unified Sensor" }, token);

  // Flashing policy: switch off ESP32, open bootloader burning to everyone.
  await side("Boards & flashing").click();
  await p.getByLabel(/ESP32 family/).uncheck();
  await p.getByLabel("Who can burn bootloaders").selectOption("everyone");
  await button("Save flashing settings").click();
  await expect(p.getByText(/^Saved\. Students/)).toBeVisible();
  const flash = JSON.parse((await call("catalog")).settings.flash);
  if (flash.esp32 !== false || flash.burn !== "everyone") throw Error("policy not saved " + JSON.stringify(flash));
  console.log("flashing policy saved OK");

  // Sketches: write one, check its build, publish.
  await side("Sketches").click();
  await button("New sketch").click();
  await p.getByLabel("Sketch title").fill("Admin sketch " + id);
  await p.locator(".admEditor .view-lines").click();
  await p.keyboard.press("Control+A");
  await p.keyboard.type("void setup(){pinMode(13,OUTPUT);}\nvoid loop(){digitalWrite(13,!digitalRead(13));delay(300);}\n");
  await button("Check build").click();
  await expect(p.getByText("Build succeeded.")).toBeVisible({ timeout: 60000 });
  await button("Publish to users").click();
  await expect(p.getByText(/^Published\./)).toBeVisible();
  await p.screenshot({ path: "test-results/admin-sketch.png" });
  const published = (await call("catalog")).templates.find((t) => t.title === "Admin sketch " + id);
  if (!published) throw Error("published sketch missing from catalog");
  console.log("sketch written, built and published OK");

  // The lab: the Upload dialog builds firmware and shows the burn tool.
  await button("Open lab").click();
  await p.getByText("Blink an LED", { exact: true }).first().click();
  await button("Upload").click();
  const dialog = p.getByRole("dialog", { name: "Upload to board" });
  await button("Build firmware", dialog).click();
  await expect(dialog.getByText(/Built \d+ bytes/)).toBeVisible({ timeout: 60000 });
  await expect(button("Choose port and upload", dialog)).toBeEnabled();
  await expect(dialog.getByText("Burn bootloader with Arduino as ISP")).toBeVisible();
  await p.screenshot({ path: "test-results/upload-dialog.png" });
  await button("Close", dialog).click();
  console.log("upload dialog builds firmware and honours the policy OK");

  await call("admin/template/delete", { id: published.id }, token);
  if (errors.length) throw Error(errors.join("\n"));
  console.log("Admin console browser tests passed");
} catch (e) {
  await p.screenshot({ path: "test-results/admin-fail.png" });
  throw e;
} finally {
  // Put the flashing policy back as it was.
  const f = typeof original === "string" ? JSON.parse(original) : original;
  if (f) await call("admin/flash", f, token).catch(() => {});
  await b.close();
}
