import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.goto(process.env.LAB_URL || "http://127.0.0.1:8088");
  await page.getByText("New simulation").click();
  const list = page.locator(".library button[draggable=true]");
  for (let i = 0; i < (await list.count()); i++) {
    await list.nth(i).click();
    const node = page.locator(".device").last();
    const kind = await node.getAttribute("data-kind");
    const count = await node.locator("[data-handleid]").count();
    await expect(node.locator("[data-handleid][aria-label]")).toHaveCount(
      count,
    );
    if (kind === "bread") await expect(node.locator(".axis")).toHaveCount(16);
    else if (kind === "uno" || kind === "nano") {
      const labels = await node.locator("svg text").allTextContents();
      for (const pin of await node
        .locator("[data-handleid]")
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.handleid)))
        expect(labels).toContain(pin);
    } else await expect(node.locator(".pinLabel")).toHaveCount(count);
    console.log(kind, count);
  }
  await page.getByLabel("Add installed library").selectOption("Wire.h");
  await expect(page.locator(".view-lines")).toContainText("Wire.h");
  await page.getByLabel("Upload Arduino file").setInputFiles({
    name: "extra.ino",
    mimeType: "text/plain",
    buffer: Buffer.from("void hello() {}"),
  });
  await expect(page.getByLabel("Sketch file")).toHaveValue("extra.ino");
  await expect(page.locator(".view-lines")).toContainText("hello");
  await page.getByLabel("Sketch file").selectOption("sketch.ino");
  await expect(page.locator(".view-lines")).toContainText("Wire.h");
  console.log("Tab upload and library passed");
} finally {
  await browser.close();
}
