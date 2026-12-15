import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const name = randomUUID();
console.log("Test user", name);
p.on("pageerror", (e) => console.log(e.message));
p.setDefaultTimeout(7000);
const button = (t) =>
  p.getByRole("button", { name: t, exact: true }).first().click();
try {
  await p.goto(process.env.LAB_URL || "http://127.0.0.1:8088");
  await button("Learn");
  await expect(p.getByText("From measurement to action")).toBeVisible();
  await p.getByLabel("Lesson language").selectOption("1");
  await expect(p.getByText(/வெப்பநிலை/)).toBeVisible();
  await button("Account");
  await button("Create account");
  await p.getByPlaceholder("Display name").fill("BrowserTest");
  await p.getByPlaceholder("Email address").fill(name + "@example.test");
  await p.getByPlaceholder("Password", { exact: false }).fill(randomUUID());
  await button("Register");
  await button("LM75");
  await expect(p.getByText(/Correct. Lesson/)).toBeVisible();
  await button("Progress");
  await expect(p.getByText("Print / Save PDF")).toBeVisible();
  await button("Projects");
  await button("Save private copy");
  await button("Browse revisions");
  await expect(p.getByText("Revisions", { exact: true })).toBeVisible();
  await button("Cloud");
  await p.getByPlaceholder("Device name").fill("bench");
  await button("Register device");
  await expect(p.getByRole("switch", { name: "Lamp" })).toBeVisible();
  await p.getByRole("switch", { name: "Lamp" }).click();
  await expect(p.getByRole("switch", { name: "Lamp" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await p.getByText("Hide key").click();
  await p.screenshot({ path: "test-results/school.png" });
  await button("Components");
  await p.getByLabel("Component", { exact: true }).selectOption("dht22");
  await button("Try in simulator");
  await button("Run");
  await expect(p.locator("pre")).toContainText("25.00 C", { timeout: 35000 });
  console.log("Classroom, cloud, sensor browser tests passed");
} finally {
  await b.close();
}
