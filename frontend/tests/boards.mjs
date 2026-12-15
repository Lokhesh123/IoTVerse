import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.on("dialog", (d) => d.accept());
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(process.env.LAB_URL || "http://127.0.0.1:5011");
  await page.getByText("Blink an LED").first().click();
  const models = page.getByLabel("Board model");
  await expect(models.locator("option")).toHaveCount(439);
  const search = page.getByPlaceholder("Search parts or boards");
  await search.fill("ESP32-S3 Dev Module");
  await models.selectOption("board_esp32s3");
  await page.getByText("Replace board", { exact: true }).click();
  await expect(page.locator('[data-kind="board_esp32s3"]')).toHaveCount(1);
  await search.fill("");
  for (const [family, id, pin] of [
    ["ESP32-S3", "esp32s3", "D4"],
    ["Arduino R4", "unor4wifi", "D13"],
    ["Arduino R4", "nanor4", "D13"],
    ["Arduino R4", "minima", "D13"],
  ]) {
    await page.getByLabel("Board family").selectOption(family);
    await models.selectOption("board_" + id);
    await page.getByText("Open Blink lab", { exact: true }).click();
    const board = page.locator('[data-kind="board_' + id + '"]');
    await expect(
      board.locator('[data-handleid="' + pin + '"]'),
    ).toHaveAttribute("aria-label", new RegExp(pin));
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.locator("pre")).toContainText("OFF", { timeout: 15000 });
    await expect(page.locator('[data-kind="led"]')).toHaveAttribute(
      "data-brightness",
      "1",
    );
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    console.log(id, "passed");
  }
} finally {
  await browser.close();
}
