const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const evidence = "/tmp/midnight-607-ego";
await mkdir(evidence, { recursive: true });
const task = await taskSpace("Midnight 607 construct links QA");
const p = task.page("p1");
console.log({ space: task.id });
await p.cdp("Page.bringToFront", {});
const open = (role) => p.goto(`https://127.0.0.1:19764/tools/benchmarks/inventory-browser/?entities=1&role=${role}&room=${randomUUID()}`, { timeout: 22000 });
await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [width,height,mobile] of [[1440,900,false],[390,844,true],[320,690,true]]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await open("owner");
    const toggle = 'loc=role:button[name="Consultar constructos e companheiros"]';
    await p.waitForSelector(toggle);
    assert.deepEqual(await p.evaluate(() => window.entityFixture.reads), []);
    await p.click(toggle);
    await p.waitForSelector('loc=role:link[name="Abrir ficha de Íris"]');
    await p.waitForSelector('loc=role:link[name="Abrir Mesa: Oficina da Aurora"]');
    const panel = await p.evaluate(() => {
      const region = document.querySelector('[aria-label="Constructos e companheiros"]');
      return {
        links: [...region.querySelectorAll("a")].map((item) => item.getAttribute("href")),
        reads: window.entityFixture.reads, writes: window.inventoryFixture.writes,
        overflows: region.scrollWidth > region.clientWidth || document.documentElement.scrollWidth > innerWidth,
        statuses: ["Capanga", "Sidekick", "45 PP pela vantagem", "não recupera Dano naturalmente"].every((label) => region.textContent.includes(label)),
      };
    });
    assert.deepEqual(panel, {
      links: ["/dashboard/status/synthetic-inventory#fichas-companheiras","/dashboard/individual/assistant-sheet","/dashboard/mesas?mesa=synthetic-607&painel=construct"],
      reads: ["assistant-sheet"], writes: 0, overflows: false, statuses: true,
    });
    await p.evaluate(() => document.querySelector('[aria-label="Constructos e companheiros"]').scrollIntoView({ block:"center", behavior:"instant" }));
    await p.screenshot({ path: `${evidence}/${width}-entity-links.png` });
    await p.evaluate(() => window.entityFixture.revoke());
    await p.waitForFunction(() => document.body.innerText.includes("Ficha vinculada indisponível nesta conta."));
    assert.equal(await p.evaluate(() => !!document.querySelector('a[href="/dashboard/individual/assistant-sheet"]')), false);
    console.log({ width, scopedReads: 1, positionConfirmed: true, revokeCleared: true, inventoryWrites: 0 });
  }
  for (const [width,height,mobile] of [[1440,900,false],[390,844,true],[320,690,true]]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await p.goto("http://127.0.0.1:19765/tools/benchmarks/mesa-browser/?painel=construct&role=player", { timeout: 22000 });
    await p.waitForSelector('loc=role:dialog[name="Sessão da mesa"]');
    await p.waitForFunction(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const target = document.activeElement;
      return target?.getAttribute("aria-label") === "Ciclo de vida de Construct" &&
        !!dialog && Math.abs(dialog.getBoundingClientRect().left) < 0.25 &&
        target.getBoundingClientRect().left >= 0;
    });
    assert.deepEqual(await p.evaluate(() => {
      const panel = document.activeElement;
      const rect = panel.getBoundingClientRect();
      return [panel.closest("details").open, rect.bottom > 0 && rect.top < innerHeight,
        panel.textContent.includes("Peça sintética 2"), panel.textContent.includes("Reparar Construct"), window.mesaBench.writes.length];
    }), [true, true, true, false, 0]);
    await p.screenshot({ path: `${evidence}/${width}-mesa-construct-controls.png` });
    await p.click('loc=role:button[name="Fechar sessão da mesa"]');
    await p.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    console.log({ width, constructDockOpened: true, focusOnConstruct: true, unauthorizedRepairHidden: true, sceneWrites: 0 });
  }
  await open("admin");
  await p.waitForFunction(() => typeof window.inventoryFixture === "object" && document.querySelector("h1"));
  assert.deepEqual(await p.evaluate(() => [document.querySelector('[aria-label="Constructos e companheiros"]'), window.entityFixture.reads]), [null, []]);
  console.log({ otherAccount: "hidden", scopedReads: 0 });
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
