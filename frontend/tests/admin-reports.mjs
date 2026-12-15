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
      pass_percent: 75,
      actor: "Admin",
      device: "Demo",
      completed: 2,
    };
    const json =
      key === "catalog"
        ? { settings: {}, components: [], templates: [] }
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
  console.log("Admin reports UI passed");
} finally {
  await browser?.close();
  await server.close();
}
