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
  // Intermediates, calls and a string literal.
  await expect(example.locator('x-node[name="player"]')).toBeVisible();
  await expect(example.locator("x-function-call", { hasText: "latest from" })).toBeVisible();
  await expect(example.getByText("“Dead players cannot jump”")).toBeVisible();
  await expect(example.locator("x-function-call", { hasText: "Increment Y Velocity" })).toBeVisible();
});

test("offers to add only what a scope doesn't have yet", async ({ page }) => {
  const topScope = page.locator("x-example > x-node");
  const actions = topScope.locator(":scope > x-context-menu > x-context-menu-action");
  // The top scope has imports, but no intermediates; calls can always be added.
  await expect(actions).toHaveCount(3);
  await expect(actions.nth(0)).toHaveAttribute("disabled");
  await expect(actions.nth(1)).not.toHaveAttribute("disabled");
  await expect(actions.nth(2)).not.toHaveAttribute("disabled");
  // Comments are added to calls, not to functions.
  await expect(page.locator('x-node[parent] > x-context-menu x-icon[type="comment"]')).toHaveCount(0);
});

test("offers to add a comment to every call that doesn't have one", async ({ page }) => {
  const calls = page.locator('x-node:has(> x-icon[slot="icon"][type="functionCall"])');
  // define, for each, invariant, if and yield.
  await expect(calls).toHaveCount(5);
  for (const call of await calls.all()) {
    const addComment = call.getByRole("button", { name: "Add comment" });
    const hasComment = await call.locator(":scope > x-comment").count() > 0;
    // Either the call's comment, or a button to add one: never both.
    await expect(addComment).toHaveCount(hasComment ? 0 : 1);
  }
  const invariant = calls.filter({ has: page.locator(":scope > [slot=label]", { hasText: "invariant:" }) });
  await expect(invariant.locator(":scope > x-comment")).toHaveCount(1);
});

test("puts a function's calls directly in its node, with no node for its body", async ({ page }) => {
  const topScope = page.locator("x-example > x-node");
  // The top scope's children: its imports, then the call to define.
  const children = topScope.locator(":scope > x-node");
  await expect(children).toHaveCount(3);
  await expect(children.nth(0).locator(':scope > x-icon[slot="icon"]')).toHaveAttribute("type", "imports");
  await expect(children.nth(1).locator(':scope > x-icon[slot="icon"]')).toHaveAttribute("type", "functionCall");
  await expect(page.locator('x-icon[type="body"]')).toHaveCount(0);
});

test("follows a call with the functions it takes, rather than nesting them in it", async ({ page }) => {
  const topScope = page.locator("x-example > x-node");
  const children = topScope.locator(":scope > x-node");
  // The call to define is a leaf, with no clamshell; the function it defines follows it.
  await expect(children.nth(1)).not.toHaveAttribute("parent");
  await expect(children.nth(2)).toHaveAttribute("parent");
  await expect(children.nth(2).locator(':scope > x-icon[slot="icon"]')).toHaveAttribute("type", "functionLiteral");
  await expect(page.locator('x-node[parent] > x-icon[slot="icon"][type="functionCall"]')).toHaveCount(0);
  // The call shows an island where it takes the function.
  await expect(children.nth(1).locator('[slot="label"] x-icon[type="functionLiteral"]')).toHaveCount(1);
});

test("draws a continuous line down the left of a node's children, leaves included", async ({ page }) => {
  // The function given to "for each" holds intermediates, two calls, and the function given to if.
  const island = page.locator('x-node:has(> x-node > x-icon[slot="icon"][type="intermediates"])');
  const children = island.locator(":scope > x-node");
  await expect(children).toHaveCount(4);
  const boxes = await children.evaluateAll((nodes) => nodes.map((node) => {
    const box = /** @type {ShadowRoot} */ (node.shadowRoot).querySelector("details, .leaf");
    const {left, top, bottom} = /** @type {Element} */ (box).getBoundingClientRect();
    return {left, top, bottom, border: getComputedStyle(/** @type {Element} */ (box)).borderLeftWidth};
  }));
  for (const [i, box] of boxes.entries()) {
    expect(box.border).toBe("1px");
    expect(box.left).toBe(boxes[0].left);
    if (i > 0) expect(box.top).toBeCloseTo(boxes[i - 1].bottom, 1);
  }
});

test("shows a call's comment in a speech bubble until a click elsewhere", async ({ page }) => {
  const call = page.locator("x-node", { has: page.locator(":scope > [slot=label]", { hasText: "invariant:" }) });
  const button = call.getByRole("button", { name: "comment" });
  // The comment goes in a bubble, behind the call's button, rather than a row of its own.
  await expect(call.locator("x-comment")).toHaveText("Aborts the reaction if the condition is false");
  const comment = call.locator("x-comment [popover]");
  await expect(comment).toBeHidden();
  await expect(page.locator('x-node > x-icon[slot="icon"][type="comment"]')).toHaveCount(0);
  await expect(button).toHaveAttribute("aria-expanded", "false");

  await button.click();
  await expect(comment).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  // The bubble is below the button, its tail pointing up at it.
  const buttonBox = await button.boundingBox();
  const bubbleBox = await comment.boundingBox();
  expect(bubbleBox?.y).toBeGreaterThan((buttonBox?.y ?? 0) + (buttonBox?.height ?? 0));

  await page.mouse.click(5, 5);
  await expect(comment).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");

  // The button also closes the bubble it opened.
  await button.click();
  await expect(comment).toBeVisible();
  await button.click();
  await expect(comment).toBeHidden();
});
