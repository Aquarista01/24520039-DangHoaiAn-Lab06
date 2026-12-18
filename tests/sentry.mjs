// Exercise the installed browser SDK without sending telemetry to an external service.
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { once } from "node:events";
import { build, preview } from "vite";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { createApi, localServices } from "../apps/api/app.ts";
import { localBucket } from "../apps/api/bucket.ts";

const events = [];
const receiver = createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "http://127.0.0.1:5173");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type,sentry-trace,baggage",
  );
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const lines = Buffer.concat(chunks).toString().split("\n");
  for (const line of lines) {
    try {
      const data = JSON.parse(line);
      if (data.event_id && (data.message || data.exception)) events.push(data);
    } catch {
      continue;
    }
  }
  res.end("{}");
});
receiver.listen(0, "127.0.0.1");
await once(receiver, "listening");
const api = createApi(
  localServices(
    localBucket("http://127.0.0.1:4200", "http://127.0.0.1:5173").storage,
  ),
).listen(4100, "127.0.0.1");
let browser, web;
try {
  process.env.VITE_MODE = "local";
  process.env.VITE_SENTRY_DSN =
    "http://" +
    randomUUID().replaceAll("-", "") +
    "@127.0.0.1:" +
    receiver.address().port +
    "/1";
  const options = {
    root: "apps/web",
    build: { outDir: resolve(".local/sentry-preview"), emptyOutDir: false },
  };
  await build(options);
  web = await preview({
    ...options,
    preview: { host: "127.0.0.1", port: 5173, strictPort: true },
  });
  browser = await chromium.launch({
    channel: process.platform === "win32" ? "chrome" : undefined,
  });
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:5173/");
  await page
    .locator("article img")
    .first()
    .evaluate((el) => el.decode());
  await page.evaluate(() => {
    setTimeout(() => {
      throw Error("Replay telemetry probe");
    }, 0);
  });
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Like", exact: true }).first().click();
  await page.waitForTimeout(1000);
  await page.goto("about:blank");
  await page.waitForTimeout(1200);
  const failure = events.find((e) =>
    e.exception?.values.some((v) =>
      v.value?.includes("Replay telemetry probe"),
    ),
  );
  const metrics = new Set(events.map((e) => e.message).filter(Boolean));
  console.log(
    "Error received:",
    Boolean(failure),
    "Vital events:",
    [...metrics].filter((s) => s.startsWith("Web vital ")),
  );
  assert(failure && !failure.request && !failure.user && !failure.breadcrumbs);
  for (const name of ["LCP", "INP", "CLS"])
    assert(metrics.has("Web vital " + name), "Missing " + name);
} finally {
  await browser?.close();
  await web?.close();
  receiver.close();
  api.close();
}
