import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { assertWorkflowHandoff } from "../scripts/assert-workflow-handoff.mjs";

const playwrightRoot = process.env.DWA_PLAYWRIGHT_ROOT;
const chromePath = process.env.CHROME_PATH;
assert.ok(playwrightRoot && existsSync(join(playwrightRoot, "index.mjs")), "missing Playwright transport");
assert.ok(chromePath && existsSync(chromePath), "missing Chrome");
const { chromium } = await import(pathToFileURL(join(playwrightRoot, "index.mjs")).href);
const fixture = new URL("./fixtures/workflow-handoff.html", import.meta.url);

const before = (social) => ({
  task: "Review draft mail",
  pending: ["Chat signal", "Mail follow-up"],
  counts: { mail: 1, chat: 1, social },
  coverage: social === null ? "partial" : "complete",
});
const after = (social) => ({
  ...before(social),
  pending: ["Mail follow-up"],
  counts: { mail: 1, chat: 0, social },
});

test("Chrome replays the handoff and rejects misleading evidence", async (t) => {
  const browser = await chromium.launch({
    executablePath: chromePath, headless: true,
    args: ["--no-sandbox", "--disable-background-networking"],
  });
  t.after(() => browser.close());

  async function run(mode, failure) {
    const view = await browser.newContext();
    try {
      await view.route("**/*", (request) => request.request().url().startsWith("file:")
        ? request.continue() : request.abort());
      const page = await view.newPage();
      page.setDefaultTimeout(4000);
      await page.goto(`${fixture.href}#${mode}`);
      const social = mode === "known" ? 0 : null;
      const check = () => assertWorkflowHandoff({
        before: before(social), after: after(social),
        readProduct: () => page.evaluate(() => window.readFixtureState()),
        readView: async () => {
          assert.ok(await page.getByRole("heading", { name: "Overview" }).isVisible(), "overview not visible");
          const visibleText = async (locator, field) => {
            assert.ok(await locator.isVisible(), `visible state: ${field} is hidden`);
            return locator.innerText();
          };
          const value = async (id) => {
            const text = await visibleText(page.locator(`#${id}`), id);
            if (text === "Unknown") return null;
            assert.match(text, /^\d+$/);
            return Number(text);
          };
          const coverage = await visibleText(page.locator("#coverage"), "coverage");
          assert.ok(["Some services not checked", "All services checked"].includes(coverage));
          assert.ok(await page.locator("#queue").isVisible(), "visible state: queue is hidden");
          const pending = [];
          for (const row of await page.locator("#queue li").all()) pending.push(await visibleText(row, "pending item"));
          return {
            task: await visibleText(page.locator("#task"), "open task"),
            pending,
            counts: { mail: await value("mail"), chat: await value("chat"), social: await value("social") },
            coverage: coverage === "Some services not checked" ? "partial" : "complete",
          };
        },
        performAction: async () => {
          await page.getByRole("button", { name: "Review chat signal" }).click();
          await page.getByRole("button", { name: "Mark signal handled" }).click();
          assert.equal(await page.getByRole("status").innerText(), "Chat signal handled");
        },
        returnToWork: () => page.getByRole("button", { name: "Return to work" }).click(),
      });
      if (failure) await assert.rejects(check, failure);
      else await check();
    } finally {
      await view.close();
    }
  }

  await t.test("unknown stays unknown while only the acted-on signal clears", () => run("unknown"));
  await t.test("observed zero stays distinct from unknown", () => run("known"));
  await t.test("false zero cannot pass", () => run("false-zero", /after return: visible state differs/));
  await t.test("a correct-looking toast cannot hide the wrong item", () => run("wrong-item", /after return: product state differs/));
  await t.test("a toast without a mutation cannot pass", () => run("toast-only", /after return: product state differs/));
  await t.test("hidden values are not visible evidence", () => run("hidden-counts", /visible state: mail is hidden/));
});
