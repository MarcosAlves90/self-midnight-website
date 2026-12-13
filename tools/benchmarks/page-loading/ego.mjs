// Direct routes in the real Next app running in local mode. No production data.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, port, id, evidence, baseline = false } = routeOptions;
const p = (await taskSpace(space)).page("p1");
const origin = "http://127.0.0.1:" + port;
const blocked = origin + "/_next/static/*.js*";
const routes = [
  [
    "inventory",
    "/dashboard/inventario/" + id,
    "Inventário",
    "inventory-heading",
    "Carregando inventário",
  ],
  [
    "identity",
    "/dashboard/individual/" + id,
    "Identidade",
    "identity-heading",
    "Carregando ficha",
  ],
  [
    "status",
    "/dashboard/status/" + id,
    "Status",
    "status-heading",
    "Carregando status",
  ],
  [
    "notes",
    "/dashboard/anotacoes",
    "Anotações",
    "gallery-heading",
    "Carregando anotações",
  ],
  [
    "gallery",
    "/dashboard/galeria",
    "Galeria de fichas",
    "gallery-heading",
    "Carregando fichas",
  ],
  [
    "tables",
    "/dashboard/mesas",
    "Mesas",
    "encounters-empty-title",
    "Carregando mesas",
  ],
];
if (evidence) await mkdir(evidence, { recursive: true });
const shot = async (name) => {
  if (evidence) await p.screenshot({ path: evidence + "/" + name + ".png" });
};
const wait = (fn, arg, timeout = 20000) =>
  p.waitForFunction(fn, arg, { timeout });
const layout = (headingId) =>
  p.evaluate((headingId) => {
    const title = document.getElementById(headingId);
    const heading = title?.getBoundingClientRect();
    const content = document.querySelector("[data-dashboard-content]");
    const outer = content?.getBoundingClientRect();
    const skeletons = [
      ...(content?.querySelectorAll('[data-slot="skeleton"]') ?? []),
    ];
    return {
      title: title?.textContent?.trim(),
      heading: heading && { x: heading.x, y: heading.y, h: heading.height },
      content: outer && { x: outer.x, y: outer.y, w: outer.width },
      skeletons: skeletons.length,
      anyAnimated: skeletons.some(
        (e) => getComputedStyle(e).animationName !== "none",
      ),
      allDecorative: skeletons.every(
        (e) =>
          e.getAttribute("aria-hidden") === "true" ||
          e.closest('[aria-hidden="true"]'),
      ),
      busy: content?.querySelectorAll('[aria-busy="true"]').length,
      enabledControls: [
        ...(content?.querySelectorAll("button,input,select,textarea") ?? []),
      ]
        .filter((e) => !e.disabled)
        .map((e) => e.textContent.trim()),
    };
  }, headingId);
await p.cdp("Page.bringToFront", {});
await p.cdp("Network.enable", {});
await p.cdp("Network.setCacheDisabled", { cacheDisabled: true });
try {
  for (const [width, height, mobile] of [
    [1440, 900, false],
    [768, 1024, false],
    [390, 844, true],
  ]) {
    const viewport = width + "x" + height;
    await p.cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      mobile,
      deviceScaleFactor: 1,
    });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await p.cdp("Emulation.setEmulatedMedia", {
      features: [
        {
          name: "prefers-reduced-motion",
          value: mobile ? "reduce" : "no-preference",
        },
      ],
    });
    for (const [name, url, title, headingId, label] of routes) {
      if (
        baseline &&
        !["inventory", "identity", "status", "tables"].includes(name)
      )
        continue;
      await p.cdp("Network.setBlockedURLs", { urls: [blocked] });
      await p.goto(origin + url, { timeout: 50000 });
      await wait(
        () =>
          !!document.querySelector("[data-dashboard-content]") &&
          document.readyState === "complete",
      );
      const first = await layout(headingId);
      assert(first.content, name + " root missing");
      if (!baseline) {
        assert.equal(first.title, title, name + " initial heading");
        assert.equal(first.allDecorative, true);
        if (mobile)
          assert.equal(
            first.anyAnimated,
            false,
            name + " respected reduced motion",
          );
        if (["inventory", "identity", "status", "tables"].includes(name)) {
          assert(
            first.skeletons > 0 && first.busy > 0,
            name + " has a real pending body",
          );
          assert.deepEqual(
            first.enabledControls,
            [],
            name + " enabled edit before readiness",
          );
        }
      }
      await shot(viewport + "-" + name + "-loading");
      if (baseline) {
        console.log(JSON.stringify({ viewport, name, initial: first }));
        continue;
      }
      await p.cdp("Network.setBlockedURLs", { urls: [] });
      await p.goto(origin + url, { timeout: 50000 });
      await wait(
        ({ name, headingId, label }) => {
          if (
            !document.getElementById(headingId) ||
            !document.querySelector("[data-dashboard-content]")
          )
            return false;
          const text = document.querySelector(
            "[data-dashboard-content]",
          ).innerText;
          if (document.querySelector('span[aria-label="' + label + '"]'))
            return false;
          if (name === "identity")
            return [...document.querySelectorAll("input")].some(
              (el) => el.value === "Sentinela 556",
            );
          if (name === "notes")
            return (
              text.includes("Pessoa sintética #556") &&
              text.toLowerCase().includes("nenhuma anotação")
            );
          if (name === "inventory")
            return text.includes("pontos de equipamento usados");
          if (name === "status")
            return !!document.querySelector('[aria-label^="Rolar dado para"]');
          if (name === "gallery")
            return text.toLowerCase().includes("sentinela 556");
          return text.includes("Você ainda não tem mesas");
        },
        { name, headingId, label },
        40000,
      );
      const final = await layout(headingId);
      assert.equal(final.title, title);
      // Compare within the page content; the global dashboard sidebar may
      // hydrate from its CSS media-dependent initial state independently.
      const relativeX = Math.abs(
        final.heading.x - final.content.x - (first.heading.x - first.content.x),
      );
      const relativeY = Math.abs(
        final.heading.y - final.content.y - (first.heading.y - first.content.y),
      );
      assert(
        relativeX <= 2 && relativeY <= 2,
        name +
          " fixed heading moved within page content: " +
          JSON.stringify({ first, final }),
      );
      await shot(viewport + "-" + name + "-loaded");
      console.log(
        JSON.stringify({
          viewport,
          name,
          initial: first,
          resolved: final,
          contentRelativeHeadingShiftPx: [relativeX, relativeY],
          dashboardShellWidthChangePx: final.content.w - first.content.w,
        }),
      );
    }
  }
  if (!baseline) {
    await p.goto(origin + "/dashboard/individual/synthetic-missing-556", {
      timeout: 50000,
    });
    await wait(() =>
      Array.from(document.querySelectorAll('[role="alert"]')).some(
        (e) => e.textContent === "Ficha não encontrada",
      ),
    );
    assert.equal(
      await p.evaluate(
        () => !!document.querySelector('span[aria-label="Carregando ficha"]'),
      ),
      false,
    );
    console.log(
      JSON.stringify({
        case: "missing direct character",
        resolvedError: true,
        activeSkeleton: false,
      }),
    );
  }
} finally {
  await p.cdp("Network.setBlockedURLs", { urls: [] });
  await p.cdp("Network.setCacheDisabled", { cacheDisabled: false });
}
