// Run after npm run build. Fixture responses keep real classroom records private.
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
import { readFile } from "node:fs/promises";

const server = await preview({ preview: { host: "127.0.0.1", port: 4177 } });
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  await p.addInitScript(() => {
    sessionStorage.setItem("iv.token", "fixture");
    sessionStorage.setItem("iv.admin.section", "Learner progress");
  });
  await p.route("**/api/school/**", (route) => {
    const url = new URL(route.request().url());
    const key = url.pathname.split("/").pop();
    const page = url.searchParams.get("page");
    const row = {
      id: 1,
      learner: "=Example",
      email: "test@example.org",
      course: "Basics",
      issued: "2026-02-10T12:00:00Z",
      pass_percent: 75,
      actor: "Admin",
      device: "Demo",
      completed: 2,
    };
    const json =
      key === "catalog"
        ? {
            courses: [],
            settings: { school_name: "IoTVerse classroom" },
            components: [],
            templates: [],
          }
        : key === "admin"
          ? {
              metrics: {},
              events: [],
              courses: [],
              templates: [],
              assignments: [],
            }
          : key === "me"
            ? { user: { authority: "ADMIN", display_name: "Admin" } }
            : {
                rows: url.searchParams.get("search") === "missing" ? [] : [row],
                more: page === "0",
              };
    return route.fulfill({ json });
  });
  await p.goto(server.resolvedUrls.local[0] + "admin");
  const button = (name) => p.getByRole("button", { name, exact: true });
  for (const name of [
    "Learner progress",
    "Quiz results",
    "Certificates",
    "Device inventory",
    "Audit log",
  ]) {
    await button(name).click();
    await expect(p.getByRole("table", { name })).toBeVisible();
    await expect(p.locator(".admReport")).toHaveCSS("display", "block");
  }
  await button("Learner progress").click();
  await button("Next").click();
  await expect(p.getByText("Page 2 · 1 records")).toBeVisible();
  await p.getByRole("searchbox").fill("missing");
  await expect(p.getByText("No matching records.")).toBeVisible();
  await p.getByRole("searchbox").fill("Example");
  await expect(p.getByText("Page 1 · 1 records")).toBeVisible();
  const file = p.waitForEvent("download");
  await button("Export page CSV").click();
  expect(await readFile(await (await file).path(), "utf8")).toContain(
    "'=Example",
  );

  await button("Certificates").click();
  await button("View certificate").click();
  const dialog = p.getByRole("dialog");
  await expect(dialog).toContainText("=Example");
  await expect(dialog).toContainText("Basics");
  await p.keyboard.press("Escape");
  await p.getByRole("searchbox").fill("missing");
  await expect(p.getByText("No matching records.")).toBeVisible();
  await button("Preview design").click();
  await expect(dialog).toContainText("Sample only");
  await dialog
    .locator(".certFrame")
    .screenshot({ path: "test-results/design.png" });
  const pdf = await p.pdf({
    preferCSSPageSize: true,
    path: "test-results/design.pdf",
  });
  expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBe(1);
  await button("Close preview").click();
  await button("Settings").click();
  await p.getByLabel("Classroom name").fill("Robotics Lab");
  await expect(p.locator(".certSample")).toContainText("Robotics Lab");
  await p
    .locator(".settingsPanel")
    .screenshot({ path: "test-results/settings.png" });
  console.log("Admin reports UI passed");
} finally {
  await browser?.close();
  await server.close();
}
