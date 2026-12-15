import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", console.error);
  p.setDefaultTimeout(7000);
  await p.goto(process.env.LAB_URL || "http://127.0.0.1:8088");
  const open = async (name) => {
    await p.getByText(name, { exact: true }).first().click();
  };
  const tool = (title) => p.getByTitle(title, { exact: true }).click();
  const part = (k) => p.locator("[data-kind=" + k + "]");
  await open("Temperature screen");
  for (const k of ["lm75", "oled"])
    await expect(part(k).locator(".pinLabel")).toHaveText([
      "VCC",
      "GND",
      "SDA",
      "SCL",
    ]);
  await p.locator(".gridbox").screenshot({ path: "test-results/labels.png" });
  await open("Dashboard");
  await open("Blink an LED");
  await part("res").click();
  await p.getByLabel("Resistance").selectOption("1000");
  await tool("Rotate 90 degrees");
  await expect(part("res")).toHaveCSS("transform", "matrix(0, 1, -1, 0, 0, 0)");
  await tool("Duplicate");
  await expect(part("res")).toHaveCount(2);
  await tool("Undo circuit change");
  await expect(part("res")).toHaveCount(1);
  await tool("Redo circuit change");
  await expect(part("res")).toHaveCount(2);
  await tool("Undo circuit change");
  await part("led").click();
  await p.getByLabel("LED color").selectOption("Green");
  await p.getByLabel("Simulation speed").selectOption("0.5");
  await open("Run");
  await p.getByText("Pause", { exact: true }).waitFor({ timeout: 40000 });
  await open("Plot");
  await expect(p.getByLabel("Signal trace")).toBeVisible();
  await expect(part("led")).toHaveAttribute("data-brightness", "0.22");
  await p.locator(".gridbox").screenshot({ path: "test-results/rotation.png" });
  await tool("Stop");
  await p.locator(".react-flow__edge").first().focus();
  await p.keyboard.press("Enter");
  await open("Add bend");
  await p.locator(".gridbox").click({ position: { x: 50, y: 160 } });
  await expect(p.locator(".react-flow__edge-path").first()).toHaveAttribute(
    "d",
    / L.* L/,
  );
  console.log(
    "Labels, controls, rotation, undo/redo, signal plot, LED gain, routing passed",
  );
} finally {
  await browser.close();
}
