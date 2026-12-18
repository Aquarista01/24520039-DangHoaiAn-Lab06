import { snapshot, generateReport } from "lighthouse";
import puppeteer from "puppeteer-core";
import { preview } from "vite";
import { mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const server = await preview({
  root: "apps/web",
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
try {
  const browser = await puppeteer.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    await page.goto("http://127.0.0.1:4173/", {
      waitUntil: "domcontentloaded",
    });
    await page.waitForSelector("article");
    await page.evaluate(() => document.fonts.ready);
    const { lhr } = await snapshot(page, {
      flags: { onlyCategories: ["accessibility"] },
    });
    const score = lhr.categories.accessibility.score;
    await mkdir(".local", { recursive: true });
    await writeFile(".local/accessibility.html", generateReport(lhr, "html"));
    console.log("Accessibility", score, "Warnings", lhr.runWarnings);
    if (process.env.CAPTURE) {
      await page.setViewport({ width: 1300, height: 850 });
      await page.goto(pathToFileURL(".local/accessibility.html").href);
      await page.waitForFunction(() =>
        document.body.innerText.includes("Accessibility"),
      );
      await page.screenshot({ path: "docs/evidence/lighthouse.png" });
    }
    if (score === null || score < 0.95) process.exitCode = 1;
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
