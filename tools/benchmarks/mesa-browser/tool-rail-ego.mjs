const { strict: assert } = await import("node:assert");
const fs = await import("node:fs/promises");
const { space, page = "p1", port = 19649, output, phase } = toolRailOptions;
assert(Number.isInteger(space) && Number.isInteger(port));
assert(output.startsWith("/") && ["before", "after"].includes(phase));
const t = await taskSpace(space),
  p = t.page(page);
assert.equal(
  (await t.tabs()).find((tab) => tab.label === page)?.openedBy,
  "agent",
);
await fs.mkdir(output, { recursive: true });
const rail = '[data-tabletop-zone="tools"]';
const geometric = () =>
  p.evaluate((rail) => {
    const root = document.querySelector(rail);
    const surface = root.querySelector(":scope > div");
    const rect = (el) => el?.getBoundingClientRect().toJSON();
    const profile = surface.firstElementChild;
    const camera = document.querySelector('[data-tabletop-zone="camera"]');
    const tray = document.querySelector('[data-tabletop-zone="pieces"]');
    const toolInfo = (b) => {
      const icon = b.firstElementChild;
      const glyph = icon.firstElementChild;
      const text = b.lastElementChild;
      const style = getComputedStyle(b);
      const r = rect(b);
      return {
        tool: b.dataset.artTool,
        label: text.textContent,
        name: b.getAttribute("aria-label"),
        pressed: b.getAttribute("aria-pressed"),
        expanded: b.getAttribute("aria-expanded"),
        disabled: b.disabled,
        focus: b.matches(":focus-visible"),
        outline: style.outlineStyle,
        rect: r,
        text: rect(text),
        icon: rect(icon),
        glyph: rect(glyph),
        border: getComputedStyle(icon).borderTopWidth,
        accent: style.getPropertyValue("--tool-accent").trim(),
        borderColor: getComputedStyle(icon).borderTopColor,
        background: style.backgroundColor,
        target:
          document
            .elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)
            ?.closest("button") === b,
      };
    };
    const profileBounds = rect(profile);
    const whitespace = document.elementFromPoint(
      profileBounds.right - 1,
      profileBounds.top + 2,
    );
    return {
      rail: rect(root),
      surface: rect(surface),
      profile: profileBounds,
      camera: rect(camera),
      tray: rect(tray),
      scene: rect(root.closest("[data-encounter-workspace]")),
      passThrough: !root.contains(whitespace),
      inert: root.inert,
      direction: getComputedStyle(surface).flexDirection,
      buttons: [...root.querySelectorAll("button[data-art-tool]")].map(
        toolInfo,
      ),
      errors: window.mesaRegressionErrors,
    };
  }, rail);
const all = [];
const whollyInside = (rect, dimension) =>
  rect.left >= -0.5 &&
  rect.top >= -0.5 &&
  rect.right <= dimension.width + 0.5 &&
  rect.bottom <= dimension.height + 0.5;
const overlaps = (a, b) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const button = (tool) => `${rail} button[data-art-tool="${tool}"]`;
const tap = async (selector, touch) => {
  if (!touch) return p.click(selector);
  const point = await p.evaluate((selector) => {
    const r = document.querySelector(selector)?.getBoundingClientRect();
    if (!r || !r.width || !r.height)
      throw Error("Target not visible: " + selector);
    return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
  }, selector);
  await p.cdp("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point],
  });
  await p.cdp("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
};
const waitState = (tool, attr, value) =>
  p.waitForFunction(
    ({ selector, attr, value }) =>
      document.querySelector(selector)?.getAttribute(attr) === value,
    { selector: button(tool), attr, value },
  );
for (const [width, height, touch] of [
  [1440, 900, false],
  [768, 1024, true],
  [390, 844, true],
  [320, 740, true],
  [500, 400, true],
  [844, 390, true],
]) {
  await p.cdp("Page.bringToFront", {});
  await p.cdp("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    mobile: touch,
    deviceScaleFactor: 1,
  });
  await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: touch });
  await p.goto(
    `http://127.0.0.1:${port}/tools/benchmarks/mesa-browser/regression.html?layerList=1&room=${crypto.randomUUID()}`,
    { timeout: 45000 },
  );
  await p.waitForFunction(
    (s) =>
      window.mesaRegression?.paintedVersion > 0 &&
      document
        .querySelector(s + " button[data-art-tool]")
        ?.getBoundingClientRect().width > 0,
    rail,
    { timeout: 30000 },
  );
  const row = await geometric();
  const selected = row.buttons.filter((b) => b.pressed === "true");
  assert.deepEqual(
    selected.map((b) => b.tool),
    ["cursor"],
  );
  assert.deepEqual(row.errors, []);
  await p.screenshot({ path: `${output}/${phase}-${width}x${height}.png` });
  const result = { phase, width, height, ...row };
  if (phase === "after") {
    assert.equal(
      row.direction,
      width > height && height <= 544 ? "row" : "column",
    );
    assert.ok(row.passThrough && !row.inert);
    assert.ok(Math.abs(row.rail.right - row.scene.right) < 0.6);
    assert.ok(
      row.buttons.every(
        (b) =>
          b.rect.width >= 44 &&
          b.rect.height >= 44 &&
          b.border === "1px" &&
          b.target &&
          whollyInside(b.rect, { width, height }),
      ),
    );
    assert.ok(
      row.buttons.every(
        (b) =>
          b.text.width <= b.rect.width &&
          b.text.left >= b.rect.left &&
          b.text.right <= b.rect.right,
      ),
    );
    assert.ok(
      row.buttons.every(
        (b, i) =>
          !row.buttons
            .slice(i + 1)
            .some((other) => overlaps(b.rect, other.rect)),
      ),
    );
    assert.ok(
      row.buttons
        .filter((b) => b.tool === "image")
        .every((b) => b.pressed === null && b.expanded === "false"),
    );
    if (row.direction === "column") {
      const centers = row.buttons.map((b) => (b.icon.left + b.icon.right) / 2);
      assert.ok(Math.max(...centers) - Math.min(...centers) < 1);
    }
  }
  if (phase === "after") {
    if (!touch) {
      await p.focus(button("cursor"));
      await p.keyboard.press("Tab");
      const pointer = (await geometric()).buttons.find(
        (b) => b.tool === "pointer",
      );
      assert.ok(pointer.focus && pointer.outline === "solid");
      await p.keyboard.press("Enter");
    } else {
      await tap(button("pointer"), touch);
    }
    await waitState("pointer", "aria-pressed", "true");
    await tap(button("draw"), touch);
    await waitState("draw", "aria-pressed", "true");
    const brush = await p.evaluate(() => {
      const panel = document.querySelector("[data-tabletop-tool-panel]");
      return {
        bounds: panel.getBoundingClientRect().toJSON(),
        colors: panel.querySelectorAll("input[type=radio]").length,
        thickness: panel.querySelector("select").value,
      };
    });
    assert.equal(brush.colors, 7);
    assert.equal(brush.thickness, "4");
    assert.ok(
      !overlaps(brush.bounds, row.camera),
      "Brush settings must not cover zoom",
    );
    assert.ok(row.buttons.every((b) => !overlaps(brush.bounds, b.rect)));
    assert.ok(whollyInside(brush.bounds, { width, height }));
    await p.screenshot({
      path: `${output}/after-${width}x${height}-brush.png`,
    });
    await tap(button("text"), touch);
    await waitState("text", "aria-pressed", "true");
    await tap(button("cursor"), touch);
    await waitState("cursor", "aria-pressed", "true");
    await tap(button("image"), touch);
    await waitState("image", "aria-expanded", "true");
    await p.waitForSelector(
      'loc=role:menuitem[name="Adicionar imagem ao mapa"]',
    );
    await p.keyboard.press("Escape");
    await waitState("image", "aria-expanded", "false");
    await waitState("cursor", "aria-pressed", "true");
    await tap(button("layers"), touch);
    await waitState("layers", "aria-expanded", "true");
    await p.waitForSelector("[data-tabletop-layers-panel] ol li button");
    await p.keyboard.press("Escape");
    await waitState("layers", "aria-expanded", "false");
    const tray = '[data-tabletop-zone="pieces"]';
    const trayTakesPriority = await p.evaluate(
      () =>
        getComputedStyle(document.querySelector("[data-encounter-canvas]"))
          .getPropertyValue("--tabletop-tray-priority")
          .trim() === "1",
    );
    await tap(`${tray} button[aria-label="Expandir bandeja"]`, touch);
    await p.waitForFunction(
      (sel) => document.querySelector(sel)?.dataset.trayMode === "expanded",
      tray,
    );
    await p.waitForFunction(
      ({ rail, trayTakesPriority }) =>
        document.querySelector(rail)?.inert === trayTakesPriority,
      { rail, trayTakesPriority },
    );
    const expanded = await geometric();
    if (!expanded.inert)
      assert.ok(
        expanded.buttons.every((b) => !overlaps(b.rect, expanded.tray)),
      );
    await tap(`${tray} button[aria-label="Recolher bandeja"]`, touch);
    await p.waitForFunction(
      (sel) => document.querySelector(sel)?.dataset.trayMode === "compact",
      tray,
    );
    await p.waitForFunction(
      (sel) => document.querySelector(sel)?.inert === false,
      rail,
    );
    result.interaction = {
      brush,
      expandedTrayPriority: expanded.inert,
      errors: (await geometric()).errors,
    };
    assert.deepEqual(result.interaction.errors, []);
  }
  all.push(result);
  console.log(JSON.stringify(result));
}
await fs.writeFile(
  `${output}/${phase}.jsonl`,
  all.map((row) => JSON.stringify(row)).join("\n") + "\n",
);
