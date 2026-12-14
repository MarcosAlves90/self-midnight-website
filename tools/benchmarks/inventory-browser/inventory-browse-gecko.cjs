// Supplemental Gecko/BiDi check for the local synthetic Inventory browsing fixture.
// Start an isolated headless Gecko browser; do not point this at a live application.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const wsLib = require(require.resolve("ws", { paths: [process.cwd()] }));
const bidiPort = Number(process.env.MIDNIGHT_BIDI_PORT ?? 19767);
const fixturePort = Number(process.env.MIDNIGHT_FIXTURE_PORT ?? 19766);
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
    const url = `https://127.0.0.1:${fixturePort}/tools/benchmarks/inventory-browser/?role=owner&browse=1&room=${randomUUID()}`;
    for (const width of [1440, 320]) {
      await req("browsingContext.setViewport", { context, viewport: { width, height: 840 }, devicePixelRatio: 1 });
      await req("browsingContext.navigate", { context, url, wait: "complete" });
      await until(() => document.querySelector('select option[value="vehicle"]') !== null);
      await fill('select:has(option[value="vehicle"])', "device");
      await fill('input[aria-label="Buscar itens"]', "barreira sintetica");
      await click("Cards");
      await until(() => [...document.querySelectorAll("li>article h3")].filter((item) =>
        item.getBoundingClientRect().width).map((item) => item.textContent).join() === "Dispositivo sintético");
      await click("Projetos");
      await click("Itens");
      await until(() => document.querySelector('input[aria-label="Buscar itens"]').value === "barreira sintetica");
      assert.equal(await js(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(await js(() => window.inventoryFixture.writes), 0);
      await req("browsingContext.navigate", { context, url, wait: "complete" });
      await until(() => [...document.querySelectorAll("button")].some((b) =>
        b.textContent.trim() === "Cards" && b.getAttribute("aria-pressed") === "true"));
      console.log(JSON.stringify({browser:s.capabilities.browserName,width,preserved:true,writes:0}));
    }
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
