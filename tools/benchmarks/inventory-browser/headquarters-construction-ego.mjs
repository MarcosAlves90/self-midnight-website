const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const evidence = "/tmp/midnight-605-ego";
await mkdir(evidence, { recursive: true });
const t = await taskSpace("Midnight 605 headquarters QA");
const p = t.page("p1");
console.log({ space: t.id });
const role = (kind, name) => `loc=role:${kind}[name="${name}"]`;
const setSelect = (id, value) => p.evaluate(({ id, value }) => {
  const select = id === "sample"
    ? [...document.querySelectorAll('[role="dialog"] select')].find((entry) => [
        ...entry.options,
      ].some((candidate) => candidate.value === "team"))
    : document.getElementById(id);
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}, { id, value });
const open = async () => {
  await p.click(role("button", "Catálogo de equipamentos"));
  await p.fill(role("textbox", "Buscar catálogo"), "Construir base");
  await p.click(role("button", "Abrir editor: Construir base de equipe"));
  await p.waitForSelector("#headquarters-size");
};
const quote = (points) => p.waitForFunction((points) => document.querySelector("#asset-cost")?.value === String(points) &&
  [...document.querySelectorAll('[role="dialog"] [role="status"]')].some((status) =>
    status.textContent.includes("Total: " + points + " PE")), points);
const submit = () => p.click('[role="dialog"] button[type="submit"]');
await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true], [320, 690, true]]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    const room = randomUUID();
    await p.goto(`https://127.0.0.1:19762/tools/benchmarks/inventory-browser/?authoring=1&gear=1&role=owner&room=${room}`, { timeout: 22000 });
    await open();
    await p.fill("#asset-name", "Sede Íris de treino");
    await setSelect("sample", "team");
    await quote(7);
    await p.click(role("checkbox", "Sistema de segurança"));
    await quote(8);
    await p.fill("#headquarters-security-ranks", "5");
    await quote(12);
    assert.ok(await p.evaluate(() => document.querySelector('[role="dialog"]').innerText.includes("CD 40")));
    assert.ok(await p.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      return dialog.scrollWidth <= dialog.clientWidth + 1;
    }));
    await p.evaluate(() => document.querySelector("#headquarters-security-ranks").scrollIntoView({ block: "center" }));
    await p.screenshot({ path: `${evidence}/${width}-headquarters-quote.png` });
    await p.click(role("checkbox", "Sistema de segurança"));
    await quote(7);
    await submit();
    await p.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    assert.deepEqual(await p.evaluate(room => {
      const item = JSON.parse(localStorage.getItem("inventory-browser-555:" + room)).assets
        .find((entry) => entry.name === "Sede Íris de treino");
      return [item.pointCost, item.profile.toughness, item.profile.construction.facilities.map(({ id }) => id),
        window.inventoryFixture.writes, window.inventoryFixture.canonicalQuotes];
    }, room), [7, 10, ["communications", "computer", "library", "living-space"], 1, [{ unit: "EP", points: 7 }]]);
    await p.reload({ timeout: 22000 });
    await p.waitForFunction(() => document.body.innerText.includes("Sede Íris de treino"));
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
    console.log({ width, baseline: 7, rankFiveSecurity: 12, oneConfirmedWrite: true, reloaded: true });
  }
  await p.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  await p.goto(`https://127.0.0.1:19762/tools/benchmarks/inventory-browser/?headquartersCampaign=1&role=owner&room=${randomUUID()}`, { timeout: 22000 });
  await p.click(role("button", "Carregar bases"));
  await p.selectOption(role("combobox", "Abrir base disponível"), "f".repeat(64));
  await p.click('summary:text-is("Rateio da sede")');
  await p.selectOption(role("combobox", "Íris: ficha"), "ficha-iris");
  await p.selectOption(role("combobox", "Eco: ficha"), "ficha-eco");
  await p.fill(role("spinbutton", "PE de Íris"), "4");
  await p.fill(role("spinbutton", "PE de Eco"), "3");
  await p.waitForFunction(() => [...document.querySelectorAll('[role="status"]')]
    .some((entry) => entry.textContent.includes("7 de 7")));
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.evaluate(() => [...document.querySelectorAll("summary")].find((item) => item.textContent.includes("Rateio da sede"))
    .scrollIntoView({ block: "start", behavior: "instant" }));
  await p.screenshot({ path: `${evidence}/390-campaign-funding.png` });
  await p.click(role("button", "Confirmar rateio"));
  await p.waitForFunction(() => window.headquartersFixture.commands.length === 1 && ![...document.querySelectorAll("button")]
    .find((item) => item.textContent.includes("Atualizar bases"))?.disabled);
  assert.deepEqual(await p.evaluate(() => window.headquartersFixture.commands[0]), {
    type: "share", baseId: "f".repeat(64), expectedRevision: 0,
    contributions: [{ userId: "synthetic-owner", characterId: "ficha-iris", equipmentPoints: 4 },
      { userId: "synthetic-player", characterId: "ficha-eco", equipmentPoints: 3 }],
  });
  await p.click(role("button", "Preparar reconstrução"));
  await p.fill("#headquarters-toughness", "12");
  await p.waitForFunction(() => [...document.querySelectorAll("button")]
    .find((item) => item.textContent.includes("Confirmar reconstrução"))?.disabled);
  await p.fill("#headquarters-toughness", "10");
  await p.waitForFunction(() => ![...document.querySelectorAll("button")]
    .find((item) => item.textContent.includes("Confirmar reconstrução"))?.disabled);
  await p.click(role("button", "Cancelar rascunho"));
  assert.equal(await p.evaluate(() => window.headquartersFixture.commands.length), 1);
  console.log({ width: 390, shares: [4, 3], rebuildOutsideBudgetDisabled: true, canceledRebuildWrites: 0 });
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
