import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1500, height: 940 },
  });
  page.on("pageerror", (e) => console.error(e.message));
  page.setDefaultTimeout(20000);
  await page.goto(process.env.LAB_URL || "http://127.0.0.1:5011");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const part = (k) => page.locator('[data-kind="' + k + '"]');
  const level = (k) => part(k).getAttribute("data-brightness").then(Number);
  const open = async (lesson) => {
    await button("Dashboard").click();
    await page.getByText(lesson, { exact: true }).click();
    await button("Run").click();
    await button("Pause").waitFor({ timeout: 90000 });
  };

  await open("Temperature screen");
  // Read the panel the way a camera would: count the pixels it actually lit.
  const pixels = () =>
    part("oled")
      .locator("canvas")
      .evaluate((glass) => {
        const data = glass.getContext("2d").getImageData(0, 0, 128, 64).data;
        let lit = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i] > 128) lit++;
        return lit;
      });
  await expect
    .poll(pixels, { intervals: [200], timeout: 25000 })
    .toBeGreaterThan(150);
  // The sensor starts at room temperature, so moving it has to redraw.
  const room = await pixels();
  await page.getByLabel("Temperature").press("End");
  await expect
    .poll(pixels, { intervals: [200], timeout: 25000 })
    .not.toBe(room);
  console.log("OLED drew the reading and redrew it when the sensor moved");

  await open("Servo and buzzer");
  await page.getByRole("slider").press("End");
  await expect
    .poll(() => level("servo"), { timeout: 25000 })
    .toBeGreaterThan(0.95);
  await expect.poll(() => level("buzzer")).toBe(1);
  await expect(part("buzzer")).toContainText("Hz");
  await page.getByRole("slider").press("Home");
  await expect
    .poll(() => level("servo"), { timeout: 25000 })
    .toBeLessThan(0.05);
  await expect.poll(() => level("buzzer")).toBe(0);
  console.log("servo swung with the pulse width and the buzzer followed it");

  await open("LED matrix");
  const alight = () =>
    part("matrix").locator('circle[style*="drop-shadow"]').count();
  await expect.poll(alight, { intervals: [200], timeout: 25000 }).toBe(8);
  console.log("matrix lit one lamp per row over SPI");

  // Unwire the bus and Checks has to say so.
  await button("Dashboard").click();
  await page.getByText("Temperature screen", { exact: true }).click();
  await button("Checks 0").click();
  await button("Disconnect A4 from oled:SDA").click();
  await expect(page.locator("pre")).toContainText("SDA to A4");
  console.log("unwiring the bus is reported");
} finally {
  await browser.close();
}
