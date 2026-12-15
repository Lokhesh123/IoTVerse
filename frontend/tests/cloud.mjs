import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.on("pageerror", (e) => console.error(e.message));
  page.setDefaultTimeout(15000);
  await page.goto(process.env.LAB_URL || "http://127.0.0.1:8088");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const panel = page.locator("pre");
  const bright = (k) => page.locator('[data-kind="' + k + '"]');
  const lit = (k, v) =>
    expect
      .poll(() => bright(k).getAttribute("data-brightness"), {
        intervals: [60],
        timeout: 15000,
      })
      .toBe(String(v));

  await page.getByText("Cloud messaging", { exact: true }).click();
  await click("Run");
  await button("Pause").waitFor({ timeout: 60000 });
  await click("Network");
  await expect(panel).toContainText("Linked as bench", { timeout: 20000 });
  await lit("wifi", 1);
  await expect(panel).toContainText("iotverse/bench/temp");
  console.log("broker link and published readings OK");

  // An outside command travels through the real broker and back to the board.
  await page.getByLabel("Topic to send").fill("lamp");
  await page.getByLabel("Payload to send").fill("1");
  await click("Send");
  await lit("led", 1);
  await expect(panel).toContainText("in ←");
  await page.getByLabel("Payload to send").fill("0");
  await click("Send");
  await lit("led", 0);
  console.log("two-way messaging OK");

  // The sensor dial changes what the board reports.
  await page.getByLabel("Temperature").press("End");
  await expect(panel).toContainText("50.00");
  console.log(await panel.innerText());

  // Unwire the aerial and the board drops off the air.
  await click("Checks 0");
  await click("Disconnect D0 from wifi:TX");
  await click("Network");
  await lit("wifi", 0);
  await expect(panel).toContainText("ESP-01 WiFi module");
  console.log("unwiring the module drops the link OK");
} finally {
  await browser.close();
}
