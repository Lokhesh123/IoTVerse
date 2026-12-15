import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
  });
  page.on("dialog", (d) => d.accept());
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(process.env.LAB_URL || "http://127.0.0.1:8088");
  await page.getByText("Blink an LED").first().click();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const lamp = page.locator('[data-kind="led"]');
  for (const [board, lab] of [
    ["esp32", "WiFi MQTT"],
    ["unor4wifi", "BLE lamp"],
    ["esp32", "Bluetooth Serial"],
  ]) {
    await page.getByLabel("Board model").selectOption("board_" + board);
    await page.getByLabel("Open board lab").selectOption(lab);
    await click("Run");
    await page
      .getByRole("button", { name: "Pause", exact: true })
      .waitFor({ timeout: 45000 });
    await click("Network");
    if (lab === "WiFi MQTT") {
      await expect(page.locator("pre")).toContainText("Linked as demo-lamp", {
        timeout: 8000,
      });
      await click("Send");
    } else {
      await click("Connect peer");
      await click(lab === "BLE lamp" ? "Write byte" : "Send line");
    }
    await expect(lamp).toHaveAttribute("data-brightness", "1");
    console.log(lab, "passed");
  }
} finally {
  await browser.close();
}
