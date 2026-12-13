// Supplemental Gecko/BiDi check for the local synthetic Inventory authoring fixture.
// Start an isolated headless Gecko browser; do not point this at a live application.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const wsLib = require(require.resolve("ws", { paths: [process.cwd()] }));
const bidiPort = Number(process.env.MIDNIGHT_BIDI_PORT ?? 19747);
const fixturePort = Number(process.env.MIDNIGHT_FIXTURE_PORT ?? 19746);
const socket = new wsLib(`ws://127.0.0.1:${bidiPort}/session`);
const waiting = new Map();
let id = 0;
const req = (method, params = {}) =>
  new Promise((res, rej) => {
    const i = ++id;
    const t = setTimeout(() => rej(Error("Timeout " + method)), 18000);
    waiting.set(i, (msg) => {
      clearTimeout(t);
      if (msg.type === "error") rej(Error(msg.error + ": " + msg.message));
      else res(msg.result);
    });
    socket.send(JSON.stringify({ id: i, method, params }));
  });
socket.on("message", (msg) => {
  const m = JSON.parse(String(msg));
  const f = waiting.get(m.id);
  if (f) {
    waiting.delete(m.id);
    f(m);
  }
});
socket.on("error", (err) => {
  console.error(err.message);
  process.exitCode = 1;
});
socket.on("open", async () => {
  try {
    const s = await req("session.new", {
      capabilities: { alwaysMatch: { acceptInsecureCerts: true } },
    });
    const context = (await req("browsingContext.create", { type: "tab" }))
      .context;
    const evalJs = async (expression) => {
      const r = await req("script.evaluate", {
        expression,
        target: { context },
        awaitPromise: true,
      });
      if (r.type !== "success") throw Error(JSON.stringify(r));
      return r.result.value;
    };
    const js = (fn, arg) =>
      evalJs("(" + fn.toString() + ")(" + JSON.stringify(arg ?? null) + ")");
    const until = async (fn, arg) => {
      for (let j = 0; j < 50; j++) {
        if (await js(fn, arg)) return;
        await new Promise((r) => setTimeout(r, 120));
      }
      throw Error("No match " + fn + " / " + JSON.stringify(arg));
    };
    const click = async (text) => {
      await until(
        (text) =>
          !![...document.querySelectorAll("button")].find(
            (b) =>
              (b.textContent.trim() === text ||
                b.getAttribute("aria-label") === text) &&
              b.getBoundingClientRect().width &&
              !b.closest("[aria-hidden=true]"),
          ),
        text,
      );
      await js(
        (text) =>
          [...document.querySelectorAll("button")]
            .find(
              (b) =>
                (b.textContent.trim() === text ||
                  b.getAttribute("aria-label") === text) &&
                b.getBoundingClientRect().width &&
                !b.closest("[aria-hidden=true]"),
            )
            .click(),
        text,
      );
    };
    const fill = async (selector, value) =>
      js(
        ([selector, value]) => {
          const e = document.querySelector(selector);
          if (!e) throw Error(selector);
          const base =
            e instanceof HTMLSelectElement
              ? HTMLSelectElement.prototype
              : HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(base, "value").set.call(e, value);
          e.dispatchEvent(
            new Event(e instanceof HTMLSelectElement ? "change" : "input", {
              bubbles: true,
            }),
          );
        },
        [selector, value],
      );
    const url = `https://127.0.0.1:${fixturePort}/tools/benchmarks/inventory-browser/?role=owner&authoring=1&room=${randomUUID()}`;
    await req("browsingContext.setViewport", {
      context,
      viewport: { width: 1440, height: 900 },
      devicePixelRatio: 1,
    });
    await req("browsingContext.navigate", { context, url, wait: "complete" });
    await click("Adicionar item");
    await fill("#asset-name", "Traje sintético Gecko");
    await fill("#asset-kind", "device");
    await click("Compor poder do dispositivo");
    await until(() =>
      [...document.querySelectorAll("label")].some(
        (x) => x.textContent.trim() === "Nome do poder",
      ),
    );
    const label = await js(
      () =>
        [...document.querySelectorAll("label")].find(
          (x) => x.textContent.trim() === "Nome do poder",
        ).htmlFor,
    );
    await fill('[id="' + label + '"]', "Núcleo sintético Gecko");
    await until(() =>
      Array.from(
        document.querySelectorAll(
          'nav[aria-label="Etapas do editor de poder"] button',
        ),
      ).some((b) => b.textContent.includes("Efeitos")),
    );
    await js(() =>
      Array.from(
        document.querySelectorAll(
          'nav[aria-label="Etapas do editor de poder"] button',
        ),
      )
        .find((b) => b.textContent.includes("Efeitos"))
        .click(),
    );
    for (const effect of ["Proteção", "Salto"]) {
      await click("Adicionar efeito");
      await until(
        () =>
          !!document.querySelector('[type="search"][placeholder="Ex.: Dano"]'),
      );
      await fill('[type="search"][placeholder="Ex.: Dano"]', effect);
      await click("Adicionar " + effect);
    }
    await click("Usar no rascunho");
    await until(() => !!document.body.innerText.includes("Proteção, Salto"));
    assert.equal(await js(() => window.inventoryFixture.writes), 0);
    const shot = await req("browsingContext.captureScreenshot", {
      context,
      origin: "viewport",
    });
    if (process.env.MIDNIGHT_GECKO_SCREENSHOT)
      fs.writeFileSync(
        process.env.MIDNIGHT_GECKO_SCREENSHOT,
        Buffer.from(shot.data, "base64"),
      );
    await click("Adicionar item");
    await until(() => window.inventoryFixture.canonicalQuotes.length === 1);
    const result = await js(() =>
      JSON.stringify({
        writes: window.inventoryFixture.writes,
        libraryWrites: window.inventoryFixture.libraryWrites,
        quotes: window.inventoryFixture.canonicalQuotes,
        userAgent: navigator.userAgent,
      }),
    );
    const parsed = JSON.parse(result);
    assert.equal(parsed.writes, 1);
    assert.equal(parsed.libraryWrites, 0);
    assert.deepEqual(parsed.quotes, [{ unit: "PP", points: 2 }]);
    await req("browsingContext.navigate", { context, url, wait: "complete" });
    await until(() =>
      [...document.querySelectorAll("[aria-label]")].some(
        (x) => x.getAttribute("aria-label") === "Editar Traje sintético Gecko",
      ),
    );
    console.log(
      JSON.stringify({
        browser: s?.capabilities?.browserName,
        browserVersion: s?.capabilities?.browserVersion,
        ...parsed,
        reload: true,
      }),
    );
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    try {
      await req("session.end");
    } catch {}
    socket.close();
  }
});
