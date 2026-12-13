// The actual inventory UI with a loopback synthetic transport; the route
// handoff itself is tested separately against the Auth and Firestore emulators.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, jpeg, evidence } = coverOptions;
const p = (await taskSpace(space)).page("p1");
if (evidence) await mkdir(evidence, { recursive: true });
const shot = async (name) => {
  if (!evidence) return;
  await p.waitForFunction(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return (
      !dialog ||
      (Number(getComputedStyle(dialog).opacity) > 0.99 &&
        dialog.getBoundingClientRect().height > 220)
    );
  });
  await p.screenshot({ path: evidence + "/" + name + ".png" });
};
const options = '[id="asset-image-mode"]';
const edited = 'loc=role:button[name="Editar Kit sintético"]';
const heading = 'loc=role:heading[name="Inventário"]';
const open = async (role, room) =>
  p.goto(
    "https://127.0.0.1:19715/tools/benchmarks/inventory-browser/?role=" +
      role +
      "&room=" +
      room,
    { timeout: 26000 },
  );
const wait = (fn, arg) => p.waitForFunction(fn, arg, { timeout: 8000 });
const showDialog = async () => {
  await p.click(edited, { label: "Edit the synthetic item" });
  await p.waitForSelector('loc=role:dialog[name="Editar item"]');
};
const cover = async () =>
  p.evaluate(
    () =>
      Array.from(document.querySelectorAll("img")).find(
        (e) =>
          e.src.includes("/fixture-image/") && e.complete && e.naturalWidth > 0,
      )?.src,
  );
const waitCover = async (previous = "") => {
  await wait(
    (previous) =>
      Array.from(document.querySelectorAll("img")).some(
        (e) =>
          e.src.includes("/fixture-image/") &&
          e.src !== previous &&
          e.complete &&
          e.naturalWidth > 0,
      ),
    previous,
  );
  return cover();
};
const save = 'loc=role:button[name="Salvar item"]';
async function chooseFile() {
  await p.selectOption(options, "upload");
  await p.setInputFiles("#asset-image-file", [jpeg]);
  await wait(() =>
    Array.from(document.querySelectorAll("img")).some(
      (e) => e.src.startsWith("blob:") && e.complete && e.naturalWidth > 0,
    ),
  );
}
await p.cdp("Page.bringToFront", {});
await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [width, height, mobile] of [
    [1440, 900, false],
    [390, 844, true],
  ]) {
    const room = randomUUID();
    await p.cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      mobile,
      deviceScaleFactor: 1,
    });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await open("owner", room);
    await p.waitForSelector(heading);
    await p.click('loc=role:button[name="Adicionar item"]', {
      label: "Open the new item form",
    });
    await p.waitForSelector('loc=role:dialog[name="Adicionar item"]');
    await p.fill("#asset-name", "Kit sintético");
    await chooseFile();
    await p.click('[role="dialog"] button[type="submit"]', {
      label: "Create item with cover",
    });
    await p.waitForSelector('loc=role:dialog[name="Adicionar item"]', {
      state: "hidden",
    });
    const first = await waitCover();
    assert.equal(await p.evaluate(() => window.inventoryFixture.uploads), 1);
    await open("owner", room);
    await p.waitForSelector(heading);
    assert.equal(await waitCover(), first);

    await showDialog();
    await p.fill("#asset-name", "Kit revisado");
    await chooseFile();
    await p.evaluate(() => {
      window.inventoryFixture.failNextAttachment = true;
    });
    await p.click(save, { label: "Exercise a temporary cover conflict" });
    await p.waitForSelector('[role="alert"]');
    assert.equal(
      await p.evaluate(() => document.querySelector("#asset-name").value),
      "Kit revisado",
    );
    await p.waitForSelector('loc=role:button[name="Manter imagem atual"]');
    await wait(() =>
      Array.from(document.querySelectorAll('[role="alert"]')).some((e) =>
        e.textContent.includes("vincular a imagem"),
      ),
    );
    await shot(width + "-owner-retry");
    await p.click(save, { label: "Retry with the same draft" });
    await p.waitForSelector('loc=role:dialog[name="Editar item"]', {
      state: "hidden",
    });
    await wait(() => window.inventoryFixture.statuses.join(",") === "409,200");
    const second = await waitCover(first);
    assert.notEqual(second, first);
    await open("owner", room);
    await p.click('loc=role:button[name="Tabela"]', {
      label: "Verify the table cover",
    });
    assert.equal(await waitCover(), second);
    await p.click('loc=role:button[name="Cards"]', {
      label: "Verify the card cover",
    });
    assert.equal(await waitCover(), second);
    await shot(width + "-persisted-cover");

    await open("admin", room);
    await p.click('loc=role:button[name="Editar Kit revisado"]', {
      label: "Edit the other account item",
    });
    await p.waitForSelector('loc=role:dialog[name="Editar item"]');
    await wait(
      () =>
        document.querySelector('option[value="upload"]').disabled &&
        document
          .getElementById("asset-image-upload-help")
          .textContent.includes("Somente o dono"),
    );
    assert.equal(await p.evaluate(() => window.inventoryFixture.uploads), 0);
    await shot(width + "-admin-guidance");
    await p.selectOption(options, "link");
    await p.waitForSelector("#asset-image-link");
    assert.equal(await p.evaluate(() => window.inventoryFixture.uploads), 0);
    console.log(
      JSON.stringify({
        viewport: width + "x" + height,
        ownerReload: true,
        failedDraftPreserved: true,
        retry: true,
        tableAndCard: true,
        adminUploads: 0,
        adminCanUseLink: true,
      }),
    );
  }
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
