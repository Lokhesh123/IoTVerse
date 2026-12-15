import { chromium, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
  });
  page.on("dialog", (d) => d.accept());
  await page.goto(process.env.LAB_URL || "http://127.0.0.1:8088");
  await page.getByText("Blink an LED").first().click();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const model = page.getByLabel("Board model");
  await model.selectOption("board_esp32s31");
  await click("Open Blink lab");
  await expect(page.getByText("Canvas only", { exact: true })).toBeVisible();
  await model.selectOption("board_minima");
  await page.getByLabel("Open board lab").selectOption("CAN clock");
  await click("Run");
  await page
    .getByRole("button", { name: "Pause", exact: true })
    .waitFor({ timeout: 45000 });
  await click("Network");
  await click("Send CAN");
  await expect(page.locator('[data-kind="led"]')).toHaveAttribute(
    "data-brightness",
    "1",
  );
  await click("Pause");
  const ready = page.waitForEvent("download", { timeout: 270000 });
  await click("Firmware ZIP");
  const zip = await ready;
  expect(zip.suggestedFilename()).toBe("minima-firmware.zip");
  const bytes = await readFile(await zip.path());
  expect(bytes.readUInt32LE(0)).toBe(0x04034b50);
  expect(bytes.includes(Buffer.from("sketch.ino.bin"))).toBe(true);
  console.log("Canvas-only label, R4 CAN and native firmware download passed");
} finally {
  await browser.close();
}
