const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { port = 19715, evidence = "/tmp/midnight-alternate-equipment" } =
  typeof alternateOptions === "undefined" ? {} : alternateOptions;
if (!Number.isSafeInteger(port) || port < 1 || port > 65535)
  throw Error("invalid loopback port");
await mkdir(evidence, { recursive: true });
const p = (await taskSpace("Midnight 601 group QA")).page("p1");
const role = (type, label) => `loc=role:${type}[name="${label}"]`;
const readQuote = (expected) =>
  p.waitForFunction(
    (value) =>
      [...document.querySelectorAll('[role="status"]')].some((row) =>
        row.textContent.includes(value),
      ),
    expected,
    { timeout: 8000 },
  );
async function noOverflow() {
  const measured = await p.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const title = dialog
      .querySelector('[data-slot="dialog-title"]')
      .getBoundingClientRect();
    const close = dialog
      .querySelector('[data-slot="dialog-close"]')
      .getBoundingClientRect();
    return {
      viewport: dialog.clientWidth,
      content: dialog.scrollWidth,
      titleClear: title.right <= close.left + 1,
    };
  });
  assert.ok(
    measured.content <= measured.viewport + 1 && measured.titleClear,
    JSON.stringify(measured),
  );
}
await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [width, height, mobile] of [
    [1440, 900, false],
    [390, 844, true],
    [320, 690, true],
  ]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      mobile,
      deviceScaleFactor: 1,
    });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    const url = `https://127.0.0.1:${port}/tools/benchmarks/inventory-browser/?alternate=1&role=owner&room=${randomUUID()}`;
    await p.goto(url, { timeout: 25000 });
    await p.click(role("button", "Criar grupo de equipamentos"));
    await p.fill("#equipment-group-label", "Cinto Eclipse");
    for (const label of [
      "Escudo de treino · 8 PE integral",
      "Modo de treino · 6 PE integral",
      "Proteção de treino · 4 PE integral",
    ])
      await p.click(role("checkbox", label));
    await readQuote("18 → 10 PE");
    await noOverflow();
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
    await p.screenshot({ path: `${evidence}/${width}-confirm.png` });
    if (width === 320) {
      const fits = await p.evaluate(() => {
        const submit = document.querySelector(
          '[role="dialog"] button[type="submit"]',
        );
        submit.scrollIntoView({ block: "center" });
        const rect = submit.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= innerHeight;
      });
      assert.ok(fits);
      await p.screenshot({ path: `${evidence}/${width}-confirm-footer.png` });
    }
    await p.click(role("button", "Confirmar custo do grupo"));
    const edit = role("button", "Editar Cinto Eclipse");
    await p.waitForSelector(edit);
    assert.deepEqual(
      await p.evaluate(() => window.inventoryFixture.groupQuotes),
      [{ previousPoints: 18, nextPoints: 10 }],
    );

    await p.goto(url, { timeout: 25000 });
    await p.click(edit);
    if (mobile)
      await p.evaluate(() => {
        const select = document.querySelector("#equipment-group-kind");
        Object.getOwnPropertyDescriptor(
          HTMLSelectElement.prototype,
          "value",
        ).set.call(select, "item-modes");
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
    await p.click(role("checkbox", "Escudo de treino · 8 PE integral"));
    await readQuote("10 → 15 PE");
    await noOverflow();
    await p.screenshot({ path: `${evidence}/${width}-reprice.png` });
    await p.click(role("button", "Confirmar custo do grupo"));
    await p.waitForSelector(edit);
    assert.deepEqual(
      await p.evaluate(() => window.inventoryFixture.groupQuotes),
      [{ previousPoints: 10, nextPoints: 15 }],
    );

    await p.click(edit);
    await p.click(role("button", "Preparar dissolução"));
    await readQuote("7 → 10 PE");
    const writesBeforeCancel = await p.evaluate(
      () => window.inventoryFixture.writes,
    );
    await p.click(role("button", "Cancelar"));
    assert.equal(
      await p.evaluate(() => window.inventoryFixture.writes),
      writesBeforeCancel,
    );
    await p.click(edit);
    await p.waitForFunction(
      () => document.querySelector("#equipment-group-base")?.value === "cast",
    );
    assert.ok(
      await p.evaluate(() =>
        document
          .querySelector('[role="dialog"]')
          ?.textContent.includes("Escudo de treino"),
      ),
    );
    assert.equal(
      await p.evaluate(
        () => document.querySelector("#equipment-group-kind")?.value,
      ),
      mobile ? "item-modes" : "collection",
    );
    await p.goto(url + "&alternateScene=1", { timeout: 25000 });
    await p.waitForFunction(() =>
      document
        .querySelector('[role="status"]')
        ?.textContent.includes("Ataque disponível"),
    );
    await p.screenshot({ path: `${evidence}/${width}-tabletop-switch.png` });
    await p.click(
      role("button", "Trocar para Proteção de treino · Cinto Eclipse"),
    );
    await p.waitForFunction(() =>
      document
        .querySelector('[role="status"]')
        ?.textContent.includes("Proteção ativa"),
    );
    assert.ok(
      await p.evaluate(() =>
        document
          .querySelector('[role="status"]')
          ?.textContent.includes("Sem ataque deste grupo"),
      ),
    );
    assert.equal(
      await p.evaluate(
        () =>
          Array.from(document.querySelectorAll("button")).filter((item) =>
            item.textContent.includes("Trocar para"),
          ).length,
      ),
      0,
    );
    await p.goto(url, { timeout: 25000 });
    await p.focus(edit);
    await p.keyboard.press("Space");
    await p.waitForSelector(role("button", "Preparar dissolução"));
    await p.focus(role("button", "Preparar dissolução"));
    await p.keyboard.press("Space");
    await readQuote("7 → 10 PE");
    await p.focus(role("button", "Confirmar dissolução"));
    await p.keyboard.press("Space");
    await p.waitForFunction(
      () =>
        document.activeElement?.textContent.trim() ===
        "Criar grupo de equipamentos",
    );
    assert.equal(
      await p.evaluate(
        () =>
          [...document.querySelectorAll("button")].filter(
            (button) => button.textContent.trim() === "Editar Cinto Eclipse",
          ).length,
      ),
      0,
    );
    console.log(
      JSON.stringify({
        viewport: `${width}×${height}`,
        create: [18, 10],
        reprice: [10, 15],
        keptRetiredItem: true,
        cancelWithoutWrite: true,
        reload: true,
        tabletopSwitch: true,
        dissolutionFocus: true,
        overflow: false,
      }),
    );
  }
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
