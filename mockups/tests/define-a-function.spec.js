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
  // Comments, only for a call selected.
  await expect(page.getByRole("button", { name: "Add comment" })).toHaveCount(0);
});

test("offers to add a comment, on its function, to one call selected that doesn't have one", async ({ page }) => {
  /** @param {string} text */
  const call = (text) => page.getByRole("treeitem", { name: new RegExp(`^function call: ${text}`) });
  /** @param {import("@playwright/test").Locator} node */
  const addComment = (node) => node.locator(":scope > x-context-menu").getByRole("button", { name: "Add comment" });
  const addComments = page.getByRole("button", { name: "Add comment" });
  // Calls have no Add comment buttons of their own.
  await expect(addComments).toHaveCount(0);
  // The function holding the call selected offers one, and no other node.
  const ifCall = call("if");
  await ifCall.locator(':scope > x-icon[slot="icon"]').click();
  const fn = page.locator("x-node", { has: page.locator(":scope > x-node", { has: page.locator(":scope > [slot=label]", { hasText: /^\s*if/ }) }) }).last();
  await expect(addComment(fn)).toHaveCount(1);
  await expect(addComments).toHaveCount(1);
  // Not for a call with a comment already: it has its own.
  await call("invariant:").locator(':scope > x-icon[slot="icon"]').click();
  await expect(addComments).toHaveCount(0);
  // Not for two calls.
  await call("define").locator(':scope > x-icon[slot="icon"]').click();
  await expect(addComment(page.getByRole("treeitem", { name: "Module", exact: true }))).toHaveCount(1);
  await call("yield").locator(':scope > x-icon[slot="icon"]').click({ modifiers: ["ControlOrMeta"] });
  await expect(addComments).toHaveCount(0);
  // Not for a node that isn't a call.
  await page.getByRole("treeitem", { name: "imports", exact: true }).locator(':scope > x-icon[slot="icon"]').click();
  await expect(addComments).toHaveCount(0);
});

test("a call's function's Add comment joins the tab order when it appears in the active item's row", async ({ page }) => {
  const module = page.getByRole("treeitem", { name: "Module", exact: true });
  await page.getByRole("treeitem", { name: /^function call: define/ }).locator(':scope > x-icon[slot="icon"]').click();
  // With the function, then without it: the button appears in the active item's row.
  await module.locator(':scope > x-icon[slot="icon"]').click({ modifiers: ["ControlOrMeta"] });
  await page.keyboard.press("Space");
  await expect(module).toBeFocused();
  // Add intermediates, Add function call, then Add comment: Add imports is disabled.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(module.locator(":scope > x-context-menu").getByRole("button", { name: "Add comment" })).toBeFocused();
});

test("offers to delete the nodes selected, on the module's node, wherever they are", async ({ page }) => {
  const module = page.getByRole("treeitem", { name: "Module", exact: true });
  const deletes = page.getByRole("button", { name: /^Delete/ });
  await expect(deletes).toHaveCount(0);
  // Deep in the tree: the button is on the module's node, red, and counts them.
  await page.getByRole("treeitem", { name: /^function call: yield/ }).locator(':scope > x-icon[slot="icon"]').click();
  const remove = module.locator(":scope > x-context-menu").getByRole("button", { name: "Delete 1 selected node", exact: true });
  await expect(remove).toBeVisible();
  await expect(module.locator(":scope > x-context-menu > x-context-menu-action[danger]")).toHaveText("Delete 1");
  const [red, green, blue] = (await remove.evaluate((button) => getComputedStyle(button).backgroundImage)).match(/\d+/g)?.map(Number) ?? [];
  expect(red).toBeGreaterThan(green + 100);
  expect(red).toBeGreaterThan(blue + 100);
  await page.getByRole("treeitem", { name: "imported value: Key", exact: true }).locator(':scope > x-icon[slot="icon"]').click({ modifiers: ["ControlOrMeta"] });
  await expect(module.getByRole("button", { name: "Delete 2 selected nodes" })).toBeVisible();
  await expect(deletes).toHaveCount(1);
  // Gone with the selection.
  await page.keyboard.press("Escape");
  await expect(deletes).toHaveCount(0);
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
    const box = /** @type {ShadowRoot} */ (node.shadowRoot).querySelector(".node, .leaf");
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

test("toggles a node with its clamshell only", async ({ page }) => {
  const imports = page.getByRole("treeitem", { name: "imports", exact: true });
  const flowControl = page.getByRole("treeitem", { name: "imported module: flow control" });
  const value = page.getByRole("treeitem", { name: "imported value: yield Any" });
  await expect(value).toBeVisible();

  // Clicking the row anywhere but the clamshell leaves the node expanded.
  await imports.locator(':scope > x-icon[slot="icon"]').click();
  await expect(value).toBeVisible();
  await expect(imports).toHaveAttribute("aria-expanded", "true");

  // The clamshell collapses it, and expands it again.
  const clamshell = flowControl.locator(".marker").first();
  await clamshell.click();
  await expect(value).toBeHidden();
  await expect(flowControl).toHaveAttribute("aria-expanded", "false");
  await clamshell.click();
  await expect(value).toBeVisible();
  await expect(flowControl).toHaveAttribute("aria-expanded", "true");
});

test.describe("parent nodes' rows stick to the top of the viewport", () => {
  test.use({ viewport: { width: 760, height: 400 } });

  /**
   * The rows on the viewport's top edge and below it, from the top: the labels of the nodes each
   * point down the middle of the tree lands in, one row after the other.
   * @param {import("@playwright/test").Page} page
   * @param {number} count
   */
  const rowsAtTop = (page, count) => page.evaluate((count) => {
    const x = /** @type {Element} */ (document.querySelector("x-example")).getBoundingClientRect().left + 300;
    const labels = [];
    let y = 1;
    while (labels.length < count) {
      const node = document.elementFromPoint(x, y)?.closest("x-node");
      if (!node) {
        break;
      }
      labels.push(node.getAttribute("aria-label"));
      y = /** @type {Element} */ (node.shadowRoot?.querySelector(".summary")).getBoundingClientRect().bottom + 1;
    }
    return labels;
  }, count);

  /**
   * Scrolls the page so the node's row is just below the rows stuck above it, as far as the
   * node's scroll margin.
   * @param {import("@playwright/test").Locator} node
   */
  const scrollToTop = (node) => node.evaluate((element) =>
    window.scrollBy(0, element.getBoundingClientRect().top - parseFloat(getComputedStyle(element).scrollMarginTop)));

  test("shows the nodes the rows at the top are in", async ({ page }) => {
    await scrollToTop(page.getByRole("treeitem", { name: "imported value: define Map as Function" }));
    expect(await rowsAtTop(page, 3)).toEqual(["Module", "imports", "imported module: flow control"]);
    // Further down, the next module's row takes the place of the last.
    await scrollToTop(page.getByRole("treeitem", { name: "imported value: for each Map react with Function" }));
    expect(await rowsAtTop(page, 3)).toEqual(["Module", "imports", "imported module: streams"]);
    // And deeper in the tree, more rows stick, given room below to scroll that far.
    await page.addStyleTag({ content: "body { padding-bottom: 100vh; }" });
    await scrollToTop(page.getByRole("treeitem", { name: /^function call: if/ }));
    expect(await rowsAtTop(page, 3)).toEqual(["Module", "Function", "Function"]);
  });

  test("a node focused from the keyboard scrolls into view below them", async ({ page }) => {
    const value = page.getByRole("treeitem", { name: "imported value: if Boolean then Function" });
    await page.getByRole("treeitem", { name: "imported value: define Map as Function" }).focus();
    // Hide the value behind the Imports row, stuck below the Module row: in the viewport, so the
    // browser would take it to be in view, but covered.
    const moduleRow = await page.getByRole("treeitem", { name: "Module", exact: true }).locator(".summary").first().evaluate((row) => row.getBoundingClientRect().height);
    await value.evaluate((element, top) => window.scrollBy(0, element.getBoundingClientRect().top - top), moduleRow);
    // Down focuses it, and scrolls it out from under the stuck rows.
    await page.keyboard.press("ArrowDown");
    await expect(value).toBeFocused();
    expect(await value.evaluate((element) => {
      const row = /** @type {Element} */ (element.shadowRoot?.querySelector(".summary")).getBoundingClientRect();
      return document.elementFromPoint(row.left + 200, row.top + row.height / 2)?.closest("x-node") === element;
    })).toBe(true);
  });
});

test.describe("the tree, for keyboard and assistive technology users", () => {
  test("is a tree of named, selectable items", async ({ page }) => {
    const tree = page.getByRole("tree");
    await expect(tree).toHaveAttribute("aria-multiselectable", "true");
    await expect(tree.getByRole("treeitem", { name: "Module", exact: true })).toHaveAttribute("aria-expanded", "true");
    const invariant = tree.getByRole("treeitem", { name: "function call: invariant: player is alive because “Dead players cannot jump”" });
    await expect(invariant).toHaveAttribute("aria-selected", "false");
    // A tree item's name is its own, not its children's too.
    await expect(tree.getByRole("treeitem", { name: "Function", exact: true })).toHaveCount(3);
    // Every item can be selected.
    await expect(tree.getByRole("treeitem", { name: "imports", exact: true })).toHaveAttribute("aria-selected", "false");
    await expect(tree.locator("[role=treeitem]:not([aria-selected])")).toHaveCount(0);
  });

  test("Tab reaches one tree item and its row's buttons, then leaves the tree", async ({ page }) => {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("treeitem", { name: "Module", exact: true })).toBeFocused();
    // The module's row: Add imports is disabled, then Add intermediates and Add call.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Add intermediates" }).first()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Add function call" }).first()).toBeFocused();
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.closest("x-example") ?? "outside")).toBe("outside");
  });

  test("arrow keys move between the items shown, expanding and collapsing them", async ({ page }) => {
    const item = (/** @type {string} */ name) => page.getByRole("treeitem", { name, exact: true });
    await item("Module").focus();
    await page.keyboard.press("ArrowDown");
    await expect(item("imports")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(item("imported module: flow control")).toBeFocused();
    // Left collapses an expanded item; Down then skips its children.
    await page.keyboard.press("ArrowLeft");
    await expect(item("imported module: flow control")).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("ArrowDown");
    await expect(item("imported module: streams")).toBeFocused();
    // Left on an item that can't collapse goes to its parent; Up goes back.
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowRight");
    await expect(item("imported module: flow control")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowRight");
    await expect(item("imported value: yield Any")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(item("imported module: flow control")).toBeFocused();
    // Home and End.
    await page.keyboard.press("End");
    await expect(page.getByRole("treeitem", { name: /^function call: yield/ })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(item("Module")).toBeFocused();
    // The focused item stays the one in the tab order.
    await expect(item("Module")).toHaveAttribute("tabindex", "0");
  });

  test("Space, Shift and Ctrl+A select items; Escape clears them", async ({ page }) => {
    const call = (/** @type {string} */ text) => page.getByRole("treeitem", { name: new RegExp(`^function call: ${text}`) });
    const selected = page.locator('[role=treeitem][aria-selected="true"]');
    await call("for each").focus();
    await page.keyboard.press("Space");
    await expect(call("for each")).toHaveAttribute("aria-selected", "true");
    // Shift+Down moves and extends the range: Function, then its intermediates and intermediate
    // name, then invariant.
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+ArrowDown");
    await expect(call("invariant:")).toBeFocused();
    await expect(selected).toHaveCount(5);
    await expect(page.getByRole("treeitem", { name: "intermediates", exact: true })).toHaveAttribute("aria-selected", "true");
    // Space removes the focused item.
    await page.keyboard.press("Space");
    await expect(selected).toHaveCount(4);
    // Ctrl+A selects every item, collapsed ones' too.
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ControlOrMeta+a");
    await expect(selected).toHaveCount(await page.locator("[role=treeitem]").count());
    await page.keyboard.press("Escape");
    await expect(selected).toHaveCount(0);
  });

  test("collapsing the item that holds the focused one moves focus to it", async ({ page }) => {
    const flowControl = page.getByRole("treeitem", { name: "imported module: flow control" });
    await page.getByRole("treeitem", { name: "imported value: yield Any" }).click();
    await flowControl.locator(".marker").first().click();
    await expect(flowControl).toBeFocused();
    await expect(flowControl).toHaveAttribute("tabindex", "0");
  });
});

test.describe("selecting nodes", () => {
  /**
   * The call node whose label starts with `text`.
   * @param {import("@playwright/test").Page} page
   * @param {string} text
   */
  const call = (page, text) => page.locator('x-node[aria-label^="function call"]', {
    has: page.locator(":scope > [slot=label]", { hasText: new RegExp(`^\\s*${text}`) }),
  });
  /** @param {import("@playwright/test").Page} page */
  const selected = (page) => page.locator("x-node[selected]");
  /**
   * Clicks a call's row, away from its buttons.
   * @param {import("@playwright/test").Page} page
   * @param {string} text
   * @param {("Shift" | "ControlOrMeta")[]} [modifiers]
   */
  const clickCall = (page, text, modifiers = []) =>
    call(page, text).locator(':scope > x-icon[slot="icon"]').click({ modifiers });

  test("a click selects one call, shading its row", async ({ page }) => {
    await expect(selected(page)).toHaveCount(0);
    const row = call(page, "yield").locator(".summary");
    const unselected = await row.evaluate((element) => getComputedStyle(element).backgroundColor);
    await clickCall(page, "yield");
    await expect(selected(page)).toHaveCount(1);
    await expect(call(page, "yield")).toHaveAttribute("selected");
    await page.mouse.move(0, 0);
    expect(await row.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(unselected);
    // Another click selects that call instead.
    await clickCall(page, "if");
    await expect(selected(page)).toHaveCount(1);
    await expect(call(page, "if")).toHaveAttribute("selected");
  });

  test("Ctrl- or Cmd-click adds and removes calls", async ({ page }) => {
    await clickCall(page, "define");
    await clickCall(page, "invariant:", ["ControlOrMeta"]);
    await clickCall(page, "yield", ["ControlOrMeta"]);
    await expect(selected(page)).toHaveCount(3);
    await clickCall(page, "invariant:", ["ControlOrMeta"]);
    await expect(selected(page)).toHaveCount(2);
    await expect(call(page, "invariant:")).not.toHaveAttribute("selected");
  });

  test("Shift-click selects every node from the last one clicked", async ({ page }) => {
    await clickCall(page, "for each");
    await clickCall(page, "if", ["Shift"]);
    // for each, Function, intermediates, player, invariant, if: in document order, across nested
    // functions.
    await expect(selected(page)).toHaveCount(6);
    await expect(call(page, "invariant:")).toHaveAttribute("selected");
    await expect(page.locator('x-node[name="player"]')).toHaveAttribute("selected");
    // Shift-clicking again ranges from the same node: define, the Function it takes, for each.
    await clickCall(page, "define", ["Shift"]);
    await expect(selected(page)).toHaveCount(3);
    await expect(call(page, "define")).toHaveAttribute("selected");
    await expect(call(page, "for each")).toHaveAttribute("selected");
  });

  test("any node can be selected, the clamshell aside", async ({ page }) => {
    const flowControl = page.locator('x-node[name="flow control"]');
    await clickCall(page, "define");
    await flowControl.locator(':scope > x-icon[slot="icon"]').click();
    await expect(selected(page)).toHaveCount(1);
    await expect(flowControl).toHaveAttribute("selected");
    await flowControl.locator(".marker").first().click();
    await expect(selected(page)).toHaveCount(1);
    await expect(flowControl).toHaveAttribute("selected");
    await page.getByRole("treeitem", { name: "Module", exact: true }).locator(':scope > x-icon[slot="icon"]').click({ modifiers: ["ControlOrMeta"] });
    await expect(selected(page)).toHaveCount(2);
  });

  test("Escape clears the selection", async ({ page }) => {
    await clickCall(page, "define");
    await clickCall(page, "yield", ["ControlOrMeta"]);
    await page.keyboard.press("Escape");
    await expect(selected(page)).toHaveCount(0);
  });

  test("buttons in a call's row don't change the selection", async ({ page }) => {
    await clickCall(page, "define");
    await call(page, "invariant:").getByRole("button", { name: "comment" }).click();
    await page.getByRole("button", { name: "Add comment" }).click();
    await expect(selected(page)).toHaveCount(1);
    await expect(call(page, "define")).toHaveAttribute("selected");
  });
});
