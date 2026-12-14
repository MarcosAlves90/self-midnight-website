const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const evidence = "/tmp/midnight-607-ego";
await mkdir(evidence, { recursive: true });
const task = await taskSpace("Midnight 607 construct links QA");
const p = task.page("p1");
console.log({ space: task.id });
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
      links: ["/dashboard/status/synthetic-inventory#fichas-companheiras","/dashboard/individual/assistant-sheet","/dashboard/mesas?mesa=synthetic-607#construct-lifecycle"],
      reads: ["assistant-sheet"], writes: 0, overflows: false, statuses: true,
    });
    await p.evaluate(() => document.querySelector('[aria-label="Constructos e companheiros"]').scrollIntoView({ block:"center", behavior:"instant" }));
    await p.screenshot({ path: `${evidence}/${width}-entity-links.png` });
    await p.evaluate(() => window.entityFixture.revoke());
    await p.waitForFunction(() => document.body.innerText.includes("Ficha vinculada indisponível nesta conta."));
    assert.equal(await p.evaluate(() => !!document.querySelector('a[href="/dashboard/individual/assistant-sheet"]')), false);
    console.log({ width, scopedReads: 1, positionConfirmed: true, revokeCleared: true, inventoryWrites: 0 });
  }
  await open("admin");
  await p.waitForFunction(() => typeof window.inventoryFixture === "object" && document.querySelector("h1"));
  assert.deepEqual(await p.evaluate(() => [document.querySelector('[aria-label="Constructos e companheiros"]'), window.entityFixture.reads]), [null, []]);
  console.log({ otherAccount: "hidden", scopedReads: 0 });
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
