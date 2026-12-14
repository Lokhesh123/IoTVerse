import { chromium, expect } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  page.on("pageerror", (e) => console.error(e.message));
  page.setDefaultTimeout(12000);
  await page.goto(process.env.LAB_URL || "http://localhost:5173");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const part = (k) => page.locator("[data-kind=" + k + "]");
  const pin = (k, p) => part(k).locator('[data-handleid="' + p + '"]');
  const run = async () => {
    await click("Run");
    await button("Pause").waitFor({ timeout: 40000 });
  };
  const light = async (v) =>
    expect
      .poll(() => part("led").getAttribute("data-brightness"), {
        intervals: [50],
        timeout: 10000,
      })
      .toBe(String(v));
  const code = async (s) => {
    await page.locator(".monaco-editor .view-lines").first().click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText(s);
  };
  await page.getByText("Blink an LED").first().click();
  await run();
  await page.waitForTimeout(500);
  console.log(
    await page.locator(".status").innerText(),
    await page.locator("pre").innerText(),
  );
  await light(1);
  await light(0);
  await expect(page.locator("pre")).toContainText("OFF");
  await click("Pause");
  await button("Resume").waitFor();
  const time = await page.locator(".status").innerText();
  await page.waitForTimeout(200);
  await expect(page.locator(".status")).toHaveText(time);
  await click("Resume");
  await page.getByTitle("Reset", { exact: true }).click();
  await light(1);
  await page.getByTitle("Stop", { exact: true }).click();
  console.log("blink, UART, pause/resume/reset OK");
  await code("void setup(){ badtoken; } void loop(){}");
  await click("Run");
  await expect(page.locator("pre")).toContainText("error:", { timeout: 40000 });
  await page.locator(".squiggly-error").first().waitFor();
  await code("void setup(){} void loop(){while(true){}}");
  await run();
  await expect
    .poll(() => page.locator(".status").innerText())
    .not.toContain("0.00 s");
  await page.getByTitle("Stop", { exact: true }).click();
  console.log("compiler errors and infinite loop OK");
  await page.getByTitle("New project").click();
  const grid = page.locator(".gridbox");
  for (const [name, x, y] of [
    ["Arduino Uno R3", 100, 270],
    ["Red LED", 400, 80],
    ["220 Ω resistor", 150, 100],
  ]) {
    await button(name).dragTo(grid, { targetPosition: { x, y } });
  }
  for (const [a, x, b, y] of [
    ["uno", "D13", "res", "1"],
    ["res", "2", "led", "+"],
    ["led", "-", "uno", "GND"],
  ]) {
    await pin(a, x).dragTo(pin(b, y));
  }
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
  await code(
    "void setup(){ pinMode(13,OUTPUT); } void loop(){digitalWrite(13,HIGH);delay(200);digitalWrite(13,LOW);delay(200);}",
  );
  await run();
  await page.waitForTimeout(500);
  console.log(
    await page.locator(".status").innerText(),
    await page.locator("pre").innerText(),
  );
  await light(1);
  await light(0);
  await click("Save");
  await page.reload();
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
  await click("My projects");
  await page.getByText("Saved locally").click();
  await run();
  await light(1);
  console.log("drag, wire, edit, save, reload OK");
  await page.locator(".react-flow__edge").first().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".react-flow__edge.selected")).toHaveCount(1);
  await page.keyboard.press("Delete");
  await expect(page.locator(".react-flow__edge")).toHaveCount(2);
  await light(0);
  await page.waitForTimeout(500);
  await light(0);
  await click("Dashboard");
  await page.getByText("Button control", { exact: true }).click();
  await run();
  await button("Hold button").hover();
  await page.mouse.down();
  await light(1);
  await page.mouse.up();
  await light(0);
  await click("Dashboard");
  await page.getByText("PWM dimmer", { exact: true }).click();
  await run();
  const slider = page.getByRole("slider");
  await slider.press("End");
  await light(1);
  await expect(page.locator("pre")).toContainText("1023");
  await slider.press("Home");
  await light(0);
  const fixture = (name, body) => {
    const file = join(tmpdir(), name);
    writeFileSync(file, body);
    return file;
  };
  const circuit = fixture(
    "iotverse-import.json",
    JSON.stringify({
      name: "Imported blink",
      code: "void setup(){pinMode(13,OUTPUT);}void loop(){digitalWrite(13,HIGH);delay(200);digitalWrite(13,LOW);delay(200);}",
      nodes: [
        { id: "uno", data: { kind: "uno" }, position: { x: 60, y: 210 } },
        { id: "res", data: { kind: "res" }, position: { x: 110, y: 80 } },
        { id: "led", data: { kind: "led" }, position: { x: 300, y: 30 } },
      ],
      edges: [
        {
          source: "uno",
          sourceHandle: "D13",
          target: "res",
          targetHandle: "1",
        },
        { source: "res", sourceHandle: "2", target: "led", targetHandle: "+" },
        {
          source: "led",
          sourceHandle: "-",
          target: "uno",
          targetHandle: "GND",
        },
      ],
    }),
  );
  const name = page.getByLabel("Project name");
  const upload = page.getByLabel("Import project");
  await upload.setInputFiles(circuit);
  await expect(name).toHaveValue("Imported blink");
  await expect(page.locator(".react-flow__edge")).toHaveCount(3);
  await run();
  await light(1);
  await light(0);
  let alerted = "";
  page.on("dialog", (d) => {
    alerted = d.message();
    d.accept();
  });
  await upload.setInputFiles(fixture("iotverse-broken.json", '{"code":"x"}'));
  await expect.poll(() => alerted).toContain("Import failed");
  await expect(name).toHaveValue("Imported blink");
  console.log("disconnect, button, ADC and PWM OK");
  console.log("JSON import and rejection OK");
} finally {
  await browser.close();
}
