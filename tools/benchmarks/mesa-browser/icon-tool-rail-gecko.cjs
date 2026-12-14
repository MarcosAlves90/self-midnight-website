// Separate synthetic Gecko profile. No account or production page.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const WebSocket = require(require.resolve("ws", { paths: [process.cwd()] }));
const port = Number(process.env.MIDNIGHT_BIDI_PORT ?? 19772);
const fixturePort = Number(process.env.MESA_BENCH_PORT ?? 19771);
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
    const move = (x, y) => send("input.performActions", { context, actions: [{
      type: "pointer", id: "mouse", parameters: { pointerType: "mouse" },
      actions: [{ type: "pointerMove", x, y, origin: "viewport" }],
    }] });
    for (const [width,height] of [[1440,900],[640,280]]) {
      await send("browsingContext.setViewport", { context, viewport: { width, height }, devicePixelRatio: 1 });
      await send("browsingContext.navigate", { context, wait: "complete",
        url: `http://127.0.0.1:${fixturePort}/tools/benchmarks/mesa-browser/regression.html?positionControls=1&layerTiming=1&room=${randomUUID()}` });
      await wait(() => !!document.querySelector('[data-art-tool="cursor"]'));
      const panel = JSON.parse(await evaluate(() => {
        const b=document.querySelector('[data-art-tool="cursor"]');
        const choices=[...document.querySelectorAll('[data-art-tool]')];
        const r=b.getBoundingClientRect();
        const list=b.parentElement;
        return JSON.stringify({x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),
          allIconOnly:choices.every((button)=>!button.textContent.trim()&&!button.title),
          scroll:list.scrollHeight>list.clientHeight});
      }));
      assert.equal(panel.allIconOnly,true);
      if(height<400) assert.equal(panel.scroll,true);
      await move(panel.x,panel.y);
      await new Promise((r)=>setTimeout(r,200));
      assert.equal(await evaluate(()=>!!document.querySelector('[role="tooltip"]')),false);
      await wait(()=>document.querySelector('[role="tooltip"]')?.textContent.includes("Cursor"));
      await move(panel.x-78,panel.y);
      await wait(()=>!document.querySelector('[role="tooltip"]'));
      await evaluate(()=>document.querySelector('[data-art-tool="layers"]').focus());
      await wait(()=>document.querySelector('[role="tooltip"]')?.textContent.includes("Camadas"));
      assert.equal(await evaluate(()=>{
        const button=document.activeElement, r=button.getBoundingClientRect();
        return button.getAttribute("data-art-tool")==="layers" &&
          button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),true);
      console.log(JSON.stringify({browser:session.capabilities.browserName,width,height,hoverDelayed:true,focusTooltip:true,scrolled:panel.scroll}));
    }
  } catch (error) { console.error(error); process.exitCode = 1; }
  finally { try { await send("session.end"); } catch {} socket.close(); }
});
