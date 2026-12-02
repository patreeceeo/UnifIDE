import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("./define-a-function/");
});

test("renders the example function's tree", async ({ page }) => {
  const example = page.locator("x-example");
  // Imports, with each module named.
  for (const moduleId of ["flow control", "streams", "error handling", "game engine", "input"]) {
    await expect(example.locator(`x-node[name="${moduleId}"]`)).toBeVisible();
  }
  // Intermediates, the body's calls, a string literal and a comment.
  await expect(example.locator('x-node[name="player"]')).toBeVisible();
  await expect(example.locator("x-function-call", { hasText: "latest from" })).toBeVisible();
  await expect(example.getByText("“Dead players cannot jump”")).toBeVisible();
  await expect(example.getByText("Aborts the reaction if the condition is false")).toBeVisible();
  await expect(example.locator("x-function-call", { hasText: "Increment Y Velocity" })).toBeVisible();
});

test("offers to add only what a scope doesn't have yet", async ({ page }) => {
  const topScope = page.locator("x-example > x-node");
  const actions = topScope.locator(":scope > x-context-menu > x-context-menu-action");
  // The top scope has imports and a body, but no intermediates.
  await expect(actions.nth(0)).toHaveAttribute("disabled");
  await expect(actions.nth(1)).not.toHaveAttribute("disabled");
  await expect(actions.nth(2)).toHaveAttribute("disabled");
});
