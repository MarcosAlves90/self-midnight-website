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
        labelBackground: getComputedStyle(text).backgroundColor,
        labelTarget: (() => {
          const r = rect(text);
          return (
            document
              .elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)
              ?.closest("button") === b
          );
        })(),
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
      play: rect(document.querySelector('[data-tabletop-zone="play"]')),
      tray: rect(tray),
      scene: rect(root.closest("[data-encounter-workspace]")),
      passThrough: !root.contains(whitespace),
      inert: root.inert,
      direction:
        getComputedStyle(surface).display === "grid"
          ? "grid"
          : getComputedStyle(surface).flexDirection,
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
const tools = ["cursor", "pointer", "draw", "text", "image", "layers"];
const labels = ["Cursor", "Ponteiro", "Lápis", "Texto", "Imagem", "Camadas"];
const stateTrace = async (state, baseline) => {
  const changed = await geometric();
  assert.deepEqual(
    changed.buttons.map((b) => b.tool),
    tools,
  );
  assert.deepEqual(
    changed.buttons.map((b) => b.label),
    labels,
  );
  const b = changed.buttons.find((b) => b.tool === state);
  const initial = baseline.buttons.find((b) => b.tool === state);
  const activeRing =
    b.borderColor !== initial.borderColor &&
    b.background !== initial.background;
  assert.ok(
    activeRing,
    "Full active border and selected background should differ from the initial inactive state",
  );
  if (state !== "layers" && state !== "image") {
    assert.ok(
      changed.buttons.every(
        (b) =>
          b.target &&
          b.labelTarget &&
          b.rect.width >= 44 &&
          b.rect.height >= 44 &&
          b.text.left >= b.rect.left &&
          b.text.right <= b.rect.right,
      ),
    );
    assert.equal(b.pressed, "true");
  } else {
    assert.equal(b.pressed, null);
    assert.equal(b.expanded, "true");
    assert.ok(b.text.left >= b.rect.left && b.text.right <= b.rect.right);
    // The Layers modal traps focus and may intentionally cover its trigger.
    if (state === "image") assert.ok(b.target && b.labelTarget);
    else assert.ok(initial.target && initial.labelTarget);
  }
  assert.ok(b.labelBackground !== "rgba(0, 0, 0, 0)");
  return b;
};
for (const [width, height, touch] of [
  [1440, 900, false],
  [768, 1024, true],
  [390, 844, true],
  [320, 740, true],
  [320, 240, true],
  [360, 280, true],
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
      width > height && height <= 544
        ? width <= 375
          ? "grid"
          : "row"
        : "column",
    );
    assert.deepEqual(
      row.buttons.map((b) => b.tool),
      tools,
    );
    assert.deepEqual(
      row.buttons.map((b) => b.label),
      labels,
    );
    assert.ok(
      row.buttons.every(
        (b) => b.labelTarget && b.labelBackground !== "rgba(0, 0, 0, 0)",
      ),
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
    if (row.direction === "grid") {
      assert.ok(
        row.buttons.every(
          (b) => !overlaps(b.rect, row.play) && !overlaps(b.rect, row.camera),
        ),
      );
      assert.equal(new Set(row.buttons.map((b) => b.rect.top)).size, 2);
    }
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
    const states = [await stateTrace("pointer", row)];
    await tap(button("draw"), touch);
    await waitState("draw", "aria-pressed", "true");
    states.push(await stateTrace("draw", row));
    const brush = await p.evaluate(() => {
      const panel = document.querySelector("[data-tabletop-tool-panel]");
      return {
        bounds: panel.getBoundingClientRect().toJSON(),
        colors: panel.querySelectorAll("input[type=radio]").length,
        thickness: panel.querySelector("select").value,
        thicknessHeadingVisible: (() => {
          const label = panel.querySelector("select").closest("label");
          const range = document.createRange();
          range.selectNode(label.firstChild);
          return [...range.getClientRects()].every((r) =>
            label.contains(
              document.elementFromPoint(
                (r.left + r.right) / 2,
                (r.top + r.bottom) / 2,
              ),
            ),
          );
        })(),
      };
    });
    assert.equal(brush.colors, 7);
    assert.equal(brush.thickness, "4");
    if (row.direction === "grid") {
      const reachable = await p.evaluate(() => {
        const panel = document.querySelector("[data-tabletop-tool-panel]");
        const select = panel.querySelector("select");
        const originalScroll = panel.scrollTop;
        panel.scrollTop = panel.scrollHeight;
        const r = select.getBoundingClientRect();
        const hit =
          document.elementFromPoint(
            (r.left + r.right) / 2,
            (r.top + r.bottom) / 2,
          ) === select;
        panel.scrollTop = originalScroll;
        return hit;
      });
      assert.ok(
        reachable,
        "Thickness select remains reachable inside the short scrollable panel",
      );
    }
    if (width === 500) assert.ok(brush.thicknessHeadingVisible);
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
    states.push(await stateTrace("text", row));
    await tap(button("cursor"), touch);
    await waitState("cursor", "aria-pressed", "true");
    await tap(button("image"), touch);
    await waitState("image", "aria-expanded", "true");
    states.push(await stateTrace("image", row));
    await p.waitForSelector(
      'loc=role:menuitem[name="Adicionar imagem ao mapa"]',
    );
    await p.keyboard.press("Escape");
    await waitState("image", "aria-expanded", "false");
    await p.waitForFunction(
      () =>
        ![...document.querySelectorAll('[role="menuitem"]')].some((item) =>
          item.textContent?.includes("Adicionar imagem ao mapa"),
        ),
    );
    await waitState("cursor", "aria-pressed", "true");
    await tap(button("layers"), touch);
    await waitState("layers", "aria-expanded", "true");
    states.push(await stateTrace("layers", row));
    await p.waitForSelector("[data-tabletop-layers-panel] ol li button");
    await p.keyboard.press("Escape");
    await waitState("layers", "aria-expanded", "false");
    await p.waitForFunction(
      () => !document.querySelector("[data-tabletop-layers-panel]"),
    );
    await p.waitForFunction(
      (sel) => document.activeElement?.matches(sel),
      button("layers"),
    );
    const tray = '[data-tabletop-zone="pieces"]';
    const trayTakesPriority = await p.evaluate(
      () =>
        getComputedStyle(document.querySelector("[data-encounter-canvas]"))
          .getPropertyValue("--tabletop-tray-priority")
          .trim() === "1",
    );
    let trayCategories;
    if (row.direction === "grid") {
      const categoryButtons = `${tray} [aria-label="Categorias de peças"] button`;
      trayCategories = await p.evaluate((selector) => {
        const elements = [...document.querySelectorAll(selector)];
        return elements.map((b) => {
          b.scrollIntoView({
            block: "nearest",
            inline: "nearest",
            behavior: "instant",
          });
          const r = b.getBoundingClientRect();
          const target = document.elementFromPoint(
            (r.left + r.right) / 2,
            (r.top + r.bottom) / 2,
          );
          return {
            label: b.title,
            hit: target?.closest("button") === b,
            target: target?.closest("button")?.title ?? target?.tagName,
            xy: [r.x, r.y],
            scroll: b.closest("[data-tabletop-zone=pieces]")?.scrollTop,
          };
        });
      }, categoryButtons);
      assert.equal(trayCategories.length, 4);
      assert.ok(
        trayCategories.every((b) => b.hit),
        JSON.stringify(trayCategories),
      );
      assert.ok(row.buttons.every((b) => !overlaps(b.rect, row.tray)));
      const objects = `${categoryButtons}[title="Objetos"]`;
      await p.evaluate(
        (s) =>
          document
            .querySelector(s)
            ?.scrollIntoView({ block: "nearest", behavior: "instant" }),
        objects,
      );
      await p.screenshot({
        path: `${output}/after-${width}x${height}-tray.png`,
      });
      await tap(objects, touch);
    } else {
      await tap(`${tray} button[data-piece-toggle]`, touch);
    }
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
    await tap(`${tray} button[data-piece-toggle]`, touch);
    await p.waitForFunction((sel) => document.querySelector(sel)?.dataset.trayMode === "closed", tray);
    await tap(`${tray} button[data-piece-toggle]`, touch);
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
      states,
      trayCategories,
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
