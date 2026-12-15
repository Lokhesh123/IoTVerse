import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.goto(process.env.LAB_URL || "http://127.0.0.1:5011");
  await page.getByText("Blink an LED").first().click();
  await page.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(
    "void setup(){pinMode(12, OUTPUT); Serial.begin(9600);}\n" +
      'void loop(){digitalWrite(12,HIGH);Serial.println("ON");delay(1000);digitalWrite(12,LOW);Serial.println("OFF");delay(1000);}',
  );
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Checks 0");
  await page.getByLabel("Pin for res:1").selectOption("D12");
  await click("Run");
  await page.getByRole("button", { name: "Pause" }).waitFor({ timeout: 40000 });
  const bulb = page.locator('[data-kind="led"]');
  const board = page.locator('[data-kind="uno"]');
  for (const value of ["1", "0", "1"]) {
    await expect(bulb).toHaveAttribute("data-brightness", value);
    await expect(board).toHaveAttribute("data-brightness", "0");
  }
  const pin = (p) => board.locator('[data-handleid="' + p + '"]');
  await pin("D13").dragTo(pin("D12"));
  await click("Checks 1");
  await expect(page.locator("pre")).toContainText("D13 and D12 share");
  await expect(board).toHaveAttribute("data-brightness", "1");
  await click("Disconnect D13 from uno:D12");
  await expect(bulb).toHaveAttribute("data-brightness", "1");
  await expect(board).toHaveAttribute("data-brightness", "0");
  console.log("D12 blinks independently. Bridged pins detected and corrected.");
} finally {
  await browser.close();
}
