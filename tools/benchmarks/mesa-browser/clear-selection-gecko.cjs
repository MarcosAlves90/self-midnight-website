// Separate synthetic Gecko profile. No account or production page.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const WebSocket = require(require.resolve("ws", { paths: [process.cwd()] }));
const port = Number(process.env.MIDNIGHT_BIDI_PORT ?? 19769);
const fixturePort = Number(process.env.MESA_BENCH_PORT ?? 19768);
const socket = new WebSocket(`ws://127.0.0.1:${port}/session`);
const pending = new Map();
let sequence = 0;
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++sequence;
  const timeout = setTimeout(() => reject(Error("Timeout: " + method)), 18000);
  pending.set(id, (result) => {
    clearTimeout(timeout);
    if (result.type === "error") reject(Error(result.message));
    else resolve(result.result);
  });
  socket.send(JSON.stringify({ id, method, params }));
});
socket.on("message", (data) => {
  const result = JSON.parse(String(data));
  const done = pending.get(result.id);
  pending.delete(result.id);
  done?.(result);
});
socket.on("error", (error) => { console.error(error); process.exitCode = 1; });
socket.on("open", async () => {
  try {
    const session = await send("session.new", { capabilities: { alwaysMatch: {} } });
    const { context } = await send("browsingContext.create", { type: "tab" });
    const evaluate = async (fn, arg) => {
      const r = await send("script.evaluate", { expression: "(" + fn.toString() + ")(" + JSON.stringify(arg ?? null) + ")",
        target: { context }, awaitPromise: true });
      if (r.type !== "success") throw Error(JSON.stringify(r));
      return r.result.value;
    };
    const wait = async (fn) => {
      for (let i = 0; i < 60; i++) {
        if (await evaluate(fn)) return;
        await new Promise((r) => setTimeout(r, 140));
      }
      throw Error("Did not settle: " + fn);
    };
    const click = (x, y) => send("input.performActions", { context, actions: [{
      type: "pointer", id: "mouse", parameters: { pointerType: "mouse" },
      actions: [{ type: "pointerMove", x, y, origin: "viewport" },
        { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }],
    }] });
    for (const width of [1440, 390]) {
      await send("browsingContext.setViewport", { context, viewport: { width, height: 840 }, devicePixelRatio: 1 });
      await send("browsingContext.navigate", { context, wait: "complete",
        url: `http://127.0.0.1:${fixturePort}/tools/benchmarks/mesa-browser/regression.html?positionControls=1&room=${randomUUID()}` });
      await wait(() => Boolean(document.querySelector('[data-encounter-participant-id="lead"]')));
      assert.equal(await evaluate(() => !!document.querySelector("[data-canvas-selection-toolbar]")), false);
      const hit = async (selector) => JSON.parse(await evaluate((sel) => {
        const node = document.querySelector(sel);
        const rect = node.getBoundingClientRect();
        for (let y = Math.max(2, Math.ceil(rect.top)); y < Math.min(innerHeight - 2, rect.bottom); y += 2)
          for (let x = Math.max(2, Math.ceil(rect.left)); x < Math.min(innerWidth - 2, rect.right); x += 2)
            if (node.contains(document.elementFromPoint(x, y))) return JSON.stringify({ x, y });
        throw Error("No hit for " + sel);
      }, selector));
      await wait(() => {
        const node = document.querySelector('[data-encounter-participant-id="lead"]');
        const box = node?.getBoundingClientRect();
        return box && box.width > 2 && node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      });
      const token = await hit('[data-encounter-participant-id="lead"]');
      await click(token.x, token.y);
      await wait(() => !!document.querySelector("[data-canvas-selection-toolbar]"));
      const ground = JSON.parse(await evaluate(() => {
        for (let y = 90; y < innerHeight - 100; y += 14)
          for (let x = 70; x < innerWidth - 70; x += 14)
            if (document.elementFromPoint(x, y)?.matches("[data-map-grid]")) return JSON.stringify({ x, y });
        throw Error("No empty ground");
      }));
      await click(ground.x, ground.y);
      await wait(() => !document.querySelector("[data-canvas-selection-toolbar]"));
      assert.equal(await evaluate(() => window.mesaRegression.writes.length + window.mesaRegression.artWrites.length), 0);
      console.log(JSON.stringify({ browser: session.capabilities.browserName, width, pointerCleared: true, writes: 0 }));
    }
  } catch (error) { console.error(error); process.exitCode = 1; }
  finally { try { await send("session.end"); } catch {} socket.close(); }
});
