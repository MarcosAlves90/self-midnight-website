const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { port = 19715, evidence: out = "/tmp/midnight-operational-gear" } =
  typeof operationalOptions === "undefined" ? {} : operationalOptions;
if (!Number.isSafeInteger(port) || port < 1 || port > 65535)
  throw Error("invalid loopback port");
await mkdir(out, { recursive: true });
const p = (await taskSpace("Midnight 600 operational gear QA")).page("p1");
const role = (r, n) => `loc=role:${r}[name="${n}"]`;
const choose = (selector, value) =>
  p.evaluate(
    ({ selector, value }) => {
      const el = document.querySelector(selector);
      if (!el?.querySelector(`option[value="${value}"]`))
        throw Error(`missing ${selector} ${value}`);
      Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        "value",
      ).set.call(el, value);
      el.dispatchEvent(new Event("change", { bubbles: true }));
    },
    { selector, value },
  );
await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [w, h, mobile] of [
    [1440, 900, false],
    [390, 844, true],
    [320, 740, true],
  ]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", {
      width: w,
      height: h,
      deviceScaleFactor: 1,
      mobile,
    });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    const room = randomUUID();
    const url =
      "https://127.0.0.1:" +
      port +
      "/tools/benchmarks/inventory-browser/?role=owner&authoring=1&gear=1&room=" +
      room;
    await p.goto(url, { timeout: 25000 });
    const names = [
      "Cetro de treino",
      "Escudo de treino",
      "Multiferramenta de treino",
      "Proteção de treino",
    ];
    const choices = ["close-damage", "shield", "multi-tool", "protection"];
    for (let i = 0; i < choices.length; i++) {
      await p.click(role("button", "Adicionar item"));
      await p.fill("#asset-name", names[i]);
      await p.evaluate(() =>
        [...document.querySelectorAll("summary")]
          .find((x) => x.textContent.trim() === "Opções de equipamento")
          .click(),
      );
      await choose("#asset-profile-kind", choices[i]);
      if (i === 0) {
        await p.fill("#asset-damage-rank", "2");
        await choose("#asset-critical-threshold", "19");
        await p.click(role("checkbox", "Baseado em Força"));
      }
      if (i === 1) await p.fill("#asset-shield-rank", "2");
      if (i === 3) {
        await p.fill("#asset-protection-rank", "3");
        await p.click(role("checkbox", "Impenetrável"));
      }
      const expected = String([3, 4, 1, 6][i]);
      await p.waitForFunction(
        (value) => document.querySelector("#asset-cost")?.value === value,
        expected,
        { timeout: 9000 },
      );
      assert.equal(await p.evaluate(() => window.inventoryFixture.writes), i);
      const dialog = await p.evaluate(() => {
        const x = document.querySelector('[role="dialog"]');
        return { scroll: x.scrollWidth, width: x.clientWidth };
      });
      assert.ok(dialog.scroll <= dialog.width + 1, JSON.stringify(dialog));
      await p.screenshot({ path: `${out}/${w}-${choices[i]}.png` });
      await p.click(role("button", "Adicionar item"));
      await p.waitForSelector(role("button", "Editar " + names[i]));
    }
    assert.deepEqual(
      await p.evaluate(() => window.inventoryFixture.canonicalQuotes),
      [3, 4, 1, 6].map((points) => ({ unit: "EP", points })),
    );
    await p.goto(url, { timeout: 25000 });
    for (const name of names)
      await p.waitForSelector(role("button", "Editar " + name));
    await p.click(role("button", "Editar " + names[0]));
    await p.waitForFunction(
      () => document.querySelector("#asset-damage-rank")?.value === "2",
    );
    assert.deepEqual(
      await p.evaluate(() => [
        document.querySelector("#asset-critical-threshold").value,
        Array.from(document.querySelectorAll('[role="checkbox"]')).some(
          (x) =>
            x.getAttribute("aria-checked") === "true" &&
            x.closest("label")?.textContent.includes("Baseado em Força"),
        ),
      ]),
      ["19", true],
    );
    await p.click(role("button", "Cancelar"));
    await p.click(role("button", "Editar " + names[3]));
    await p.waitForFunction(
      () => document.querySelector("#asset-protection-rank")?.value === "3",
    );
    assert.ok(
      await p.evaluate(() =>
        [...document.querySelectorAll('[role="checkbox"]')].some(
          (item) =>
            item.getAttribute("aria-checked") === "true" &&
            item.closest("label")?.textContent.includes("Impenetrável"),
        ),
      ),
    );
    console.log(
      JSON.stringify({
        viewport: `${w}×${h}`,
        quotes: [3, 4, 1, 6],
        reload: true,
        overflow: false,
      }),
    );
  }
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
