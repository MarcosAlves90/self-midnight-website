// Follow-up to the direct note runner: drag release fence and constrained chrome.
const { strict: assert } = await import("node:assert");
const fs = await import("node:fs/promises");
const {
  space,
  page: label,
  port = 19649,
  evidence,
  skipDrag = false,
} = directNoteSafetyOptions;
const t = await taskSpace(space),
  p = t.page(label);
assert.equal(
  (await t.tabs()).find((tab) => tab.label === label)?.openedBy,
  "agent",
);
if (evidence) await fs.mkdir(evidence, { recursive: true });
const url = () =>
  `http://127.0.0.1:${port}/tools/benchmarks/mesa-browser/regression.html?stickyNotes=1&layerList=1&artReload=1&room=${crypto.randomUUID()}`;
const caption = '[data-map-text-label="caption"]';
const note = '[data-sticky-note="note"]';
const form = "[data-map-text-editor]";
const toolbar = "[data-map-text-toolbar]";
const wait = (fn, arg) => p.waitForFunction(fn, arg, { timeout: 16000 });
const metrics = async (width, height, mobile) => {
  await p.cdp("Page.bringToFront", {});
  await p.cdp("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    mobile,
    deviceScaleFactor: 1,
  });
  await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
  await p.goto(url(), { timeout: 45000 });
  await wait(() => window.mesaRegression?.paintedVersion > 0);
  await p.waitForSelector(caption);
};
const rect = (s) =>
  p.evaluate(
    (s) => document.querySelector(s).getBoundingClientRect().toJSON(),
    s,
  );
const shot = (name) =>
  evidence && p.screenshot({ path: `${evidence}/${name}.png` });

if (!skipDrag) {
  await metrics(1440, 900, false);
  const original = await rect(caption);
  const start = {
    x: original.x + original.width * 0.35,
    y: original.y + original.height * 0.5,
  };
  await p.evaluate(() => window.mesaRegression.hold("write"));
  await p.mouse.move(start.x, start.y, { label: "Pick up the map label" });
  await p.mouse.down();
  await p.mouse.move(start.x + 20, start.y + 10, {
    label: "Move the map label slightly",
  });
  await p.mouse.up();
  await wait(() => window.mesaRegression.pending("write") === 1);
  // Also exercise the activation handler without relying on native release
  // synthesis to produce a dblclick during the exact pending window.
  await p.evaluate(
    (s) =>
      document.querySelector(s).dispatchEvent(
        new MouseEvent("dblclick", {
          bubbles: true,
          cancelable: true,
          button: 0,
          detail: 2,
        }),
      ),
    caption,
  );
  assert.equal(
    await p.evaluate((s) => !!document.querySelector(s), form),
    false,
  );
  await p.dblclick(caption, { label: "Try editing during the drop" });
  assert.equal(
    await p.evaluate((s) => !!document.querySelector(s), form),
    false,
  );
  assert.equal(
    await p.evaluate(() => window.mesaRegression.pending("write")),
    1,
  );
  await p.evaluate(() => window.mesaRegression.release("write"));
  await wait(
    () => window.mesaRegression.artAnchor("text", "caption")?.revision === 1,
  );
  await wait(
    ({ s, x }) =>
      Math.abs(document.querySelector(s).getBoundingClientRect().x - x) > 10,
    { s: caption, x: original.x },
  );
  const moved = await rect(caption);
  const now = await p.evaluate(() => performance.now());
  await wait((stamp) => performance.now() - stamp >= 550, now);
  await p.dblclick(caption, { label: "Edit after placement settles" });
  await wait((s) => document.activeElement?.matches(s + " textarea"), form);
  const edited = await rect(form + " textarea");
  assert.ok(
    Math.abs(edited.x - moved.x) < 0.6 && Math.abs(edited.y - moved.y) < 0.6,
  );
  await p.keyboard.press("Escape");
  await wait((s) => !document.querySelector(s), form);
  console.log(
    JSON.stringify({
      scenario: "released drag fence",
      original,
      moved,
      edited,
      oneCommit: true,
      openedWhilePending: false,
    }),
  );
}

for (const scene of [
  { width: 844, height: 390, mobile: true, limit: null },
  { width: 390, height: 844, mobile: true, limit: 470 },
]) {
  await metrics(scene.width, scene.height, scene.mobile);
  await p.waitForSelector(note);
  await p.focus(note);
  await p.keyboard.press("F2");
  await wait((s) => document.activeElement?.matches(s + " textarea"), form);
  await p.click('[aria-label="Opções: Cor do texto"]', {
    label: "Open the text color options",
  });
  if (scene.limit) {
    // Overlay-style mobile keyboard: preserve layout viewport, shrink only
    // the visual viewport and dispatch the same resize event the editor listens to.
    await p.evaluate((limit) => {
      const visual = window.visualViewport;
      if (!visual) throw Error("Visual viewport not supported");
      Object.defineProperty(visual, "height", {
        configurable: true,
        get: () => limit,
      });
      visual.dispatchEvent(new Event("resize"));
    }, scene.limit);
  }
  const usable = () =>
    p.evaluate(
      ({ toolbar, limit }) => {
        const bar = document.querySelector(toolbar),
          r = bar.getBoundingClientRect();
        const zones = [
          ...document.querySelectorAll(
            '[data-tabletop-zone="play"],[data-tabletop-zone="tools"],[data-tabletop-zone="camera"],[data-tabletop-zone="pieces"],[data-tabletop-zone="selection"],[data-tabletop-zone="navigation"]',
          ),
        ];
        const covers = zones
          .filter((el) => {
            const d = el.getBoundingClientRect();
            return (
              d.width &&
              d.height &&
              getComputedStyle(el).visibility !== "hidden" &&
              r.left < d.right &&
              r.right > d.left &&
              r.top < d.bottom &&
              r.bottom > d.top
            );
          })
          .map((el) => el.dataset.tabletopZone);
        const hits = [
          ...bar.querySelectorAll(
            'button[aria-label="Salvar anotação"],button[aria-label="Cancelar"]',
          ),
        ].map((b) => {
          const x = b.getBoundingClientRect();
          return (
            b ===
            document
              .elementFromPoint((x.left + x.right) / 2, (x.top + x.bottom) / 2)
              ?.closest("button")
          );
        });
        return {
          rect: r.toJSON(),
          covers,
          hits,
          body: bar.scrollHeight,
          clientHeight: bar.clientHeight,
          fits:
            r.width > 0 &&
            r.left >= 0 &&
            r.right <= innerWidth + 1 &&
            r.top >= 0 &&
            r.bottom <= (limit ?? innerHeight) + 1,
        };
      },
      { toolbar, limit: scene.limit },
    );
  let result;
  for (let i = 0; i < 20; i++) {
    result = await usable();
    if (
      result.fits &&
      !result.covers.length &&
      result.hits.length === 2 &&
      result.hits.every(Boolean)
    )
      break;
    await p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve())),
    );
  }
  assert.ok(
    result.fits &&
      !result.covers.length &&
      result.hits.length === 2 &&
      result.hits.every(Boolean),
    JSON.stringify(result),
  );
  await shot(scene.limit ? "390-keyboard-reduced" : "844-expanded-landscape");
  if (scene.limit)
    await p.evaluate(() => {
      delete window.visualViewport.height;
      window.visualViewport.dispatchEvent(new Event("resize"));
    });
  console.log(
    JSON.stringify({
      scenario: scene.limit ? "keyboard reduced overlay" : "short landscape",
      ...scene,
      ...result,
    }),
  );
}
