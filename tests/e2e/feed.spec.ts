import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (["error", "warning"].includes(msg.type())) errors.push(msg.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  page.on("requestfailed", (r) => {
    if (!r.failure()?.errorText.includes("ABORTED")) errors.push(r.url());
  });
  await page.goto("/");
  await expect(page.getByRole("article").first()).toBeVisible();
  test.info().annotations.push({
    type: "runtime",
    description: "Console and network monitored",
  });

  Object.assign(test.info(), { runtimeErrors: errors });
});
test.afterEach(() => {
  expect(Reflect.get(test.info(), "runtimeErrors")).toEqual([]);
});
for (const width of [1440, 390]) {
  test(
    "keyboard, actions and layout at " + width,
    async ({ page, context }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (process.env.CAPTURE)
        await page.screenshot({ path: "docs/evidence/feed-" + width + ".png" });
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      ).toEqual([]);
      await page.keyboard.press("Tab");
      await expect(page.getByText("Skip to posts")).toBeFocused();
      const story = page.getByRole("button", { name: /Player POV/ });
      await story.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(story).toBeFocused();
      const card = page.getByRole("article").first();
      for (const name of [/Like/, /Verify/, /Save post/]) {
        const button = card.getByRole("button", { name });
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed", "true");
      }
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await card.getByText("Share").click();
      await expect(card.getByRole("status")).toHaveText("Link copied");
      await page.getByRole("button", { name: "Saved", exact: true }).click();
      await expect(page.getByRole("article")).toHaveCount(1);
      await page.getByRole("searchbox").fill("no-such-caption");
      await expect(page.getByRole("status")).toContainText("No posts");
    },
  );
}
test("register, sign out, sign in, direct PUT and remote delta without refetch", async ({
  page,
  context,
}) => {
  const email = "review" + randomUUID().slice(0, 4) + "@example.org";
  const pw = randomUUID();
  const other = await context.newPage();
  let reads = 0;
  other.on("request", (req) => {
    if (req.url().endsWith("/api/v2/posts")) reads++;
  });
  await other.goto("/");
  await expect(other.getByRole("article").first()).toBeVisible();
  const baseline = reads;
  const dialog = page.getByRole("dialog");
  for (const register of [true, false]) {
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    if (register) await dialog.getByText("Create account").click();
    else if (await dialog.getByText("Already registered? Sign in").isVisible())
      await dialog.getByText("Already registered? Sign in").click();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(pw);
    await page.getByLabel("Password").press("Enter");
    await expect(dialog).toBeHidden();
    if (register) {
      await page.getByRole("button", { name: email.split("@")[0] }).click();
      await page.getByText("Sign out").click();
    }
  }
  await page.getByText("Add evidence", { exact: true }).first().click();
  const caption =
    "Player view at 04:15 · Practice frame " + randomUUID().slice(0, 4);
  await page.getByLabel("Caption").fill(caption);
  const input = page.locator("input[type=file]");
  await input.setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("bad"),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  await input.setInputFiles({
    name: "fake.png",
    mimeType: "image/png",
    buffer: Buffer.from("this is not a PNG"),
  });
  await expect(page.getByRole("alert")).toContainText("contents do not match");
  await expect(dialog.getByRole("img")).toHaveCount(0);
  await input.setInputFiles("apps/web/public/player.jpg");
  await expect(dialog.getByRole("img")).toBeVisible();
  if (process.env.CAPTURE)
    await page.screenshot({ path: "docs/evidence/upload.png" });
  const put = page.waitForResponse(
    (r) =>
      r.request().method() === "PUT" &&
      r.url().startsWith("http://127.0.0.1:4200/"),
  );
  await page.getByText("Publish evidence").click();
  expect((await put).ok()).toBeTruthy();
  await expect(dialog).toContainText("Evidence published");
  await expect(other.getByText(caption)).toHaveCount(1);
  await expect(page.getByText(caption)).toHaveCount(1);
  expect(reads).toBe(baseline);
});
