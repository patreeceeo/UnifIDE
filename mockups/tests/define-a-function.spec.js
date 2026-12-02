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
  // Intermediates, calls, a string literal and a comment.
  await expect(example.locator('x-node[name="player"]')).toBeVisible();
  await expect(example.locator("x-function-call", { hasText: "latest from" })).toBeVisible();
  await expect(example.getByText("“Dead players cannot jump”")).toBeVisible();
  await expect(example.getByText("Aborts the reaction if the condition is false")).toBeVisible();
  await expect(example.locator("x-function-call", { hasText: "Increment Y Velocity" })).toBeVisible();
});

test("offers to add only what a scope doesn't have yet", async ({ page }) => {
  const topScope = page.locator("x-example > x-node");
  const actions = topScope.locator(":scope > x-context-menu > x-context-menu-action");
  // The top scope has imports, but no intermediates; calls and comments can always be added.
  await expect(actions).toHaveCount(4);
  await expect(actions.nth(0)).toHaveAttribute("disabled");
  await expect(actions.nth(1)).not.toHaveAttribute("disabled");
  await expect(actions.nth(2)).not.toHaveAttribute("disabled");
  await expect(actions.nth(3)).not.toHaveAttribute("disabled");
});

test("puts a function's calls directly in its node, with no node for its body", async ({ page }) => {
  const topScope = page.locator("x-example > x-node");
  // The top scope's children: its imports, then the call to define.
  const children = topScope.locator(":scope > x-node");
  await expect(children).toHaveCount(2);
  await expect(children.nth(0).locator(':scope > x-icon[slot="icon"]')).toHaveAttribute("type", "imports");
  await expect(children.nth(1).locator(':scope > x-icon[slot="icon"]')).toHaveAttribute("type", "functionCall");
  await expect(page.locator('x-icon[type="body"]')).toHaveCount(0);
});
