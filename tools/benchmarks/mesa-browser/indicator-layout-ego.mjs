const { strict: assert } = await import("node:assert");
const fs = await import("node:fs/promises");
// Run via Ego Browser against the opt-in local regression fixture. Caller
// supplies indicatorOptions before loading this module (see REGRESSIONS.md).
const {
  space,
  page = "p1",
  port = 19649,
  baselinePort,
  evidence: out,
} = indicatorOptions;
assert(Number.isInteger(space) && Number.isInteger(port));
assert(typeof out === "string" && out.startsWith("/"));
const t = await taskSpace(space),
  p = t.page(page);
const testTab = (await t.tabs()).find((tab) => tab.label === page);
assert.equal(
  testTab?.openedBy,
  "agent",
  "Use only an agent-owned tab in a disposable workspace",
);
await fs.mkdir(out, { recursive: true });
const ready = () =>
  p.waitForFunction(
    () =>
      window.mesaRegression?.paintedVersion > 0 &&
      document
        .querySelector('[data-encounter-participant-id="lead"]')
        ?.getBoundingClientRect().width > 0,
    undefined,
    { timeout: 20000 },
  );
const tokenData = () =>
  p.evaluate(() => {
    const map = (el) => {
      const r = el.getBoundingClientRect();
      const parent = el
        .closest(
          "[data-encounter-participant-id], [data-remote-vehicle-id], [data-scene-marker-id]",
        )
        ?.getBoundingClientRect();
      return {
        x: r.left - (parent?.left ?? 0),
        y: r.top - (parent?.top ?? 0),
        w: r.width,
        h: r.height,
        anchor: el.dataset.indicatorAnchor,
        form: el.dataset.indicatorForm,
      };
    };
    return {
      tokens: [
        ...document.querySelectorAll("[data-encounter-participant-id]"),
      ].map((el) => {
        const r = el.getBoundingClientRect();
        return {
          id: el.dataset.encounterParticipantId,
          width: r.width,
          label: el.getAttribute("aria-label"),
          selected: el.getAttribute("aria-pressed"),
          display: getComputedStyle(el).visibility,
          action: el.parentElement
            .querySelector('[data-canvas-menu-button="object"]')
            ?.getBoundingClientRect()
            .toJSON(),
          x: r.x,
          y: r.y,
          cues: Object.fromEntries(
            [
              ...el.querySelectorAll(
                '[data-token-ownership-cue], [data-token-perspective-cue], [data-canvas-indicator="positionLock"], [role="img"][aria-label="Posição travada"]',
              ),
            ].map((c) => [
              c.dataset.canvasIndicator ??
                (c.hasAttribute("data-token-ownership-cue")
                  ? "ownership"
                  : c.hasAttribute("data-token-perspective-cue")
                    ? "perspective"
                    : "positionLock"),
              map(c),
            ]),
          ),
        };
      }),
      markerClearance: ["note", "bike"].map((id) => {
        const marker = document.querySelector(`[data-scene-marker-id="${id}"]`);
        const surface = marker?.querySelector("[data-scene-marker-surface]");
        const label = surface?.querySelector("span");
        const lock = marker?.querySelector(
          '[data-canvas-indicator="positionLock"]',
        );
        if (!surface || !label || !lock) return null;
        const range = document.createRange();
        range.selectNodeContents(label);
        const cue = lock.getBoundingClientRect();
        return {
          id,
          label: surface.getAttribute("aria-label"),
          surface: surface.getBoundingClientRect().toJSON(),
          lock: cue.toJSON(),
          fullText: Array.from(range.getClientRects(), (r) => r.toJSON()),
          textBox: label.getBoundingClientRect().toJSON(),
          clippedHorizontally: label.scrollWidth > label.clientWidth,
          hitThrough:
            document
              .elementFromPoint(
                cue.left + cue.width / 2,
                cue.top + cue.height / 2,
              )
              ?.closest("[data-scene-marker-surface]") === surface,
        };
      }),
      attachedCues: [
        ...document.querySelectorAll("[data-canvas-indicators]"),
      ].map((el) => ({
        owner: el
          .closest("[data-remote-vehicle-id],[data-scene-marker-id]")
          ?.getAttribute("data-scene-marker-id"),
        label: el.getAttribute("aria-label"),
        rects: [...el.querySelectorAll("[data-canvas-indicator]")].map((c) => ({
          id: c.dataset.canvasIndicator,
          anchor: c.dataset.indicatorAnchor,
          w: c.getBoundingClientRect().width,
        })),
      })),
      errors: window.mesaRegressionErrors,
    };
  });
const sample = [];
const near = (a, b, tolerance = 0.6) => Math.abs(a - b) < tolerance;
const snap = async (phase, w, zoom) => {
  const data = await tokenData();
  assert.deepEqual(data.errors, []);
  const lead = data.tokens.find((t) => t.id === "lead"),
    tiny = data.tokens.find((t) => t.id === "group-a"),
    foreign = data.tokens.find((t) => t.id === "group-b");
  assert.match(lead.label, /seu personagem, ficha em uso, posição travada/);
  assert.match(tiny.label, /seu personagem/);
  assert.ok(!foreign.cues.ownership && !foreign.cues.perspective);
  const own = lead.cues.ownership,
    active = lead.cues.perspective;
  assert.ok(own && active);
  if (phase === "after") {
    assert.ok(
      near(own.w, active.w) && near(own.y, active.y),
      JSON.stringify({ lead, own, active }),
    );
    const action = lead.action;
    const wouldOverlap =
      action &&
      lead.y + own.y < action.bottom &&
      lead.y + own.y + own.h > action.top;
    if (wouldOverlap) {
      assert.ok(near(active.x + active.w, lead.width));
      assert.ok(lead.x + active.x + active.w <= action.left + 0.6);
    } else {
      assert.ok(
        near(own.x, lead.width - (active.x + active.w)),
        JSON.stringify({ lead, own, active }),
      );
    }
    assert.equal(own.anchor, "bottom-left");
    assert.equal(active.anchor, "bottom-right");
    assert.equal(lead.cues.positionLock.anchor, "top-right");
    assert.ok(near(own.w, Math.min(20, lead.width * 0.42)));
    assert.ok(near(tiny.cues.ownership.w, Math.min(20, tiny.width * 0.42)));
    assert.ok(zoom !== "min" || tiny.cues.ownership.form === "compact");
  }
  if (phase === "after" && w === 390 && zoom === "min") {
    const [note, mount] = data.markerClearance;
    const overlaps = (a, b) =>
      a.left < b.right &&
      b.left < a.right &&
      a.top < b.bottom &&
      b.top < a.bottom;
    assert.match(note.label, /^Anotação: Synthetic note, posição travada$/);
    assert.ok(
      lead.action,
      "Keep the adjoining selected token control in the fixture",
    );
    assert.ok(
      note.surface.top < lead.action.bottom,
      "Reproduce the overlapping original top edge",
    );
    assert.ok(
      note.lock.top >= lead.action.bottom,
      "Lock should slide down its own right edge",
    );
    assert.ok(
      note.lock.right <= note.surface.right + 0.1 &&
        note.lock.bottom <= note.surface.bottom,
    );
    assert.ok(
      note.hitThrough && mount.hitThrough,
      "Badge centers remain part of the marker hit surface",
    );
    assert.ok(!note.clippedHorizontally && note.fullText.length >= 2);
    assert.ok(
      note.fullText.every(
        (rect) =>
          !overlaps(rect, note.lock) &&
          !overlaps(rect, lead.action) &&
          rect.right <= note.surface.right &&
          rect.bottom <= note.surface.bottom,
      ),
    );
    assert.ok(
      mount.textBox.right <= mount.lock.left,
      "Reserve room even for ellipsized mount labels",
    );
    assert.match(mount.label, /posição travada$/);
  }
  const row = { phase, width: w, zoom, ...data };
  sample.push(row);
  console.log(JSON.stringify(row));
  if (zoom !== "max")
    await p.screenshot({ path: `${out}/${phase}-${w}-${zoom}.png` });
};
const phases = baselinePort
  ? [
      ["before", baselinePort],
      ["after", port],
    ]
  : [["after", port]];
for (const [phase, port] of phases) {
  for (const [width, height, touch] of [
    [1440, 900, false],
    [390, 844, true],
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
      `http://127.0.0.1:${port}/tools/benchmarks/mesa-browser/regression.html?indicators=1&room=${crypto.randomUUID()}`,
      { timeout: 45000 },
    );
    await ready();
    await snap(phase, width, "normal");
    for (let i = 0; i < 8; i++)
      await p.click('loc=role:button[name="Reduzir zoom"]', {
        label: "Zoom out to the minimum",
      });
    await p.waitForFunction(
      () =>
        Math.abs(
          document
            .querySelector('[data-encounter-participant-id="lead"]')
            .getBoundingClientRect().width - 32,
        ) < 0.5,
    );
    await snap(phase, width, "min");
    for (let i = 0; i < 18; i++)
      await p.click('loc=role:button[name="Aumentar zoom"]', {
        label: "Zoom in to the maximum",
      });
    await p.waitForFunction(
      () =>
        Math.abs(
          document
            .querySelector('[data-encounter-participant-id="lead"]')
            .getBoundingClientRect().width - 160,
        ) < 0.5,
    );
    await snap(phase, width, "max");
  }
}
await fs.writeFile(
  out + "/geometry.jsonl",
  sample.map((r) => JSON.stringify(r)).join("\n") + "\n",
);
