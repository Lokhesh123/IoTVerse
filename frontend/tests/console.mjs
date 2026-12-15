// Cloud console end to end: register a device from a template, drive a widget
// over the broker, write a reading with the device key and watch the
// automation fire, then add a widget in the dashboard editor and save it.
// Creates a persistent test user; use a disposable Compose project.
import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { connect } from "../src/net/mqtt.ts";

const base = process.env.LAB_URL || "http://127.0.0.1:8088";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(10000);
const button = (t) => p.getByRole("button", { name: t, exact: true }).first();
const device = "t" + randomUUID().slice(0, 8);
const seen = [];
const watch = connect(base.replace(/^http/, "ws") + "/mqtt", {
  onMessage: (m) => seen.push(m),
});
watch.subscribe("iotverse/" + device + "/#");
try {
  await p.goto(base);
  await button("Learn").click();
  await button("Account").click();
  await button("Create account").click();
  await p.getByPlaceholder("Display name").fill("ConsoleTest");
  await p.getByPlaceholder("Email address").fill(device + "@example.test");
  await p.getByPlaceholder("Password", { exact: false }).fill(randomUUID());
  await button("Register").click();
  await expect(p.getByText("Signed in.", { exact: false })).toBeVisible();
  await p
    .locator(".school aside")
    .getByRole("button", { name: "Cloud" })
    .click();

  await p.getByPlaceholder("Device name").fill(device);
  await p.getByRole("radio", { name: /Climate monitor/ }).click();
  await button("Register device").click();
  const key = (await p.locator(".keybox code").innerText()).trim();
  await expect(p.getByText("Broker live")).toBeVisible({ timeout: 15000 });
  console.log("device registered from template, broker live OK");

  // A switch publishes its on value to the board's topic.
  await p.getByRole("switch", { name: "Lamp" }).click();
  await expect
    .poll(() =>
      seen.some((m) => m.topic.endsWith("/lamp") && m.payload === "1"),
    )
    .toBe(true);
  console.log("switch widget publishes over MQTT OK");

  // A reading over HTTP with the device key crosses the threshold: the rule
  // sets fan and raises a notification, which the board would receive.
  const send = (value) =>
    fetch(base + "/api/school/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Device-Key": key },
      body: JSON.stringify({ pin: "temp", value }),
    }).then((r) => r.json());
  const cool = await send("30");
  if (cool.actions.some((a) => a.pin === "fan" && a.value === "1"))
    throw Error("fan must stay off at 30");
  const hot = await send("36.5");
  if (!hot.actions.some((a) => a.pin === "fan" && a.value === "1"))
    throw Error("rule did not set fan: " + JSON.stringify(hot));
  const again = await send("37");
  if (again.actions.length) throw Error("rule must fire on the edge only");
  await expect(p.getByLabel("Fan on")).toBeVisible({ timeout: 12000 });
  await expect(p.getByText("Online", { exact: true })).toBeVisible();
  await button("Events").click();
  await expect(p.getByText("Too hot: 36.5 °C")).toBeVisible();
  console.log("device key write, edge-triggered automation, events OK");

  // Editor: add a slider from the widget box, bind it, save.
  await p
    .locator(".cloud nav.tabs")
    .getByRole("button", { name: "Dashboard" })
    .click();
  await button("Edit dashboard").click();
  await p.locator(".box").getByRole("button", { name: "Slider" }).click();
  await expect(p.locator(".settings")).toBeVisible();
  await p.locator(".settings").getByLabel("Title").fill("Set point");
  await p.screenshot({ path: "test-results/console-edit.png" });
  await button("Done").click();
  await expect(p.getByText("Saved.", { exact: false })).toBeVisible();
  await p.reload();
  await p
    .locator(".school aside")
    .getByRole("button", { name: "Cloud" })
    .click();
  await expect(p.getByRole("slider", { name: "Set point" })).toBeVisible();
  await p.screenshot({ path: "test-results/console.png" });
  console.log("dashboard editor saves and reloads OK");

  for (const tab of ["Datastreams", "Automations", "Device info"]) {
    await button(tab).click();
    await p.screenshot({
      path:
        "test-results/console-" + tab.replace(" ", "-").toLowerCase() + ".png",
    });
  }
  await expect(p.locator("pre.code").first()).toContainText(
    'IoT.begin("' + device + '")',
  );
  if (errors.length) throw Error(errors.join("\n"));
  console.log("Cloud console browser tests passed");
} catch (e) {
  await p.screenshot({ path: "test-results/console-fail.png" });
  throw e;
} finally {
  watch.close();
  await b.close();
}
