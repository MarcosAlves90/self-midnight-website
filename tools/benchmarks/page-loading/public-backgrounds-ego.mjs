// Existing public app via localhost builds; never submit credentials.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, baselinePort, port, evidence } = publicBackgroundOptions;
assert(Number.isInteger(space) && Number.isInteger(baselinePort) && Number.isInteger(port));
const page = (await taskSpace(space)).page("p1");
const layer = ".parallax-layer";
const images = layer + " picture img";
const assets = /(?:midnight-main-menu_bafpwg|landing-page_vgw7yx|login-page_tkiymv|gifprivacypolicy_ncr1rl)\.gif/;
const cloud = "https://res.cloudinary.com/dflvo098t/image/upload/";
const blockedAuth = ["*identitytoolkit.googleapis.com*", "*securetoken.googleapis.com*", "*firebaseapp.com/*"];
const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 25000 });
const shot = (name) => evidence && page.screenshot({ path: evidence + "/" + name + ".png" });
if (evidence) await mkdir(evidence, { recursive: true });

async function profile(w, h, touch, reduced) {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, mobile: touch, deviceScaleFactor: 1 });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: touch });
  await page.cdp("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }],
  });
}
const summary = () => page.evaluate(({ images, pattern }) => {
  const backgrounds = [...document.querySelectorAll(images)].map((image) => ({
    currentSrc: image.currentSrc,
    width: image.naturalWidth,
    height: image.naturalHeight,
    filter: getComputedStyle(image).filter,
  }));
  const resources = performance.getEntriesByType("resource").filter(({ name }) => new RegExp(pattern).test(name));
  return {
    backgrounds,
    requests: resources.map(({ name, transferSize, encodedBodySize, duration }) =>
      ({ name, transferSize, encodedBodySize, duration: Math.round(duration) })),
    lcp: Math.round(window.publicBackgroundVitals.lcp),
    cls: window.publicBackgroundVitals.cls,
    blockedMs: Math.round(window.publicBackgroundVitals.longTaskMs),
  };
}, { images, pattern: assets.source });

async function imageReady(count) {
  await wait(({ images, count }) => {
    const found = [...document.querySelectorAll(images)];
    return found.length === count && found.every(i => i.complete && i.naturalWidth > 0);
  }, { images, count });
}
function assertVariant(src, optimized, still) {
  assert.ok(src.startsWith(cloud) && assets.test(src), src);
  assert.equal(src.includes("pg_1"), still, src);
  assert.equal(src.includes("e_blur:"), optimized, src);
  assert.equal(src.includes("fl_awebp"), optimized && !still, src);
}

const hook = await page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `
  window.publicBackgroundVitals = { lcp: 0, cls: 0, longTaskMs: 0 };
  const observe = (type, consume) => {
    try { new PerformanceObserver(list => list.getEntries().forEach(consume)).observe({type, buffered:true}); }
    catch { /* The harness may run on an engine without this entry type. */ }
  };
  observe("largest-contentful-paint", e => { window.publicBackgroundVitals.lcp = e.startTime; });
  observe("layout-shift", e => { if (!e.hadRecentInput) window.publicBackgroundVitals.cls += e.value; });
  observe("longtask", e => { window.publicBackgroundVitals.longTaskMs += e.duration; });
` });

await page.cdp("Page.bringToFront", {});
await page.cdp("Network.enable", {});
await page.cdp("Network.setBlockedURLs", { urls: blockedAuth });
try {
  for (const [label, root, optimized] of [["before", baselinePort, false], ["after", port, true]]) {
    const base = "http://127.0.0.1:" + root;
    await page.cdp("Network.setCacheDisabled", { cacheDisabled: true });
    for (const [width,height,touch,reduced] of [
      [1440, 900, false, false], [390, 844, true, false], [320, 568, true, false],
      [1024, 768, false, true], [844, 390, true, true],
    ]) {
      const still = width <= 768 || reduced;
      const viewport = width + "x" + height;
      await profile(width,height,touch,reduced);
      for (const [name, route] of [["hero","/"],["login","/login"],["signup","/signup"],["privacy","/politica-de-privacidade"]]) {
        if (width !== 390 && width !== 1440 && name !== "hero" && name !== "login") continue;
        await page.goto(base + route, { timeout: 45000 });
        await imageReady(1);
        const current = await summary();
        assertVariant(current.backgrounds[0].currentSrc,optimized,still);
        assert.equal(current.requests.length,1,JSON.stringify(current.requests));
        assert.equal(current.backgrounds[0].filter,"none");
        if (name === "login" || name === "signup") {
          const input = 'form input[type="email"]';
          await page.waitForSelector(input);
          await page.focus(input);
          assert.equal(await page.evaluate(s=>{
            const e=document.querySelector(s), r=e.getBoundingClientRect();
            const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
            for (let node = e; node; node = node.parentElement) {
              if (getComputedStyle(node).filter !== "none") return false;
            }
            return e === document.activeElement && e === hit;
          },input),true);
        }
        if (width === 390 || width === 1440) await shot(label+"-"+name+"-"+width);
        console.log(JSON.stringify({label,viewport,still,route:name,...current}));
        if (name === "hero" && (width === 390 || width === 1440)) {
          await page.evaluate(s => document.querySelectorAll(s)[1].parentElement.scrollIntoView(),layer);
          await imageReady(2);
          const scrolled = await summary();
          assert.ok(scrolled.backgrounds[1].currentSrc.includes("landing-page_vgw7yx"));
          assertVariant(scrolled.backgrounds[1].currentSrc,optimized,still);
          assert.equal(scrolled.requests.length,2,JSON.stringify(scrolled.requests));
          await shot(label+"-secondary-"+width);
          console.log(JSON.stringify({label,viewport,still,route:"secondary",...scrolled}));
        }
      }
    }
    // Three cold transfers under the same emulated network; then repeat warm.
    await profile(390,844,true,false);
    await page.cdp("Network.emulateNetworkConditions", {
      offline:false, latency:100, downloadThroughput:200000, uploadThroughput:80000,
    });
    for (const cache of ["cold","warm"]) {
      await page.cdp("Network.setCacheDisabled",{cacheDisabled:cache==="cold"});
      for (let round=1;round<=3;round++) {
        await page.goto(base+"/",{timeout:45000});
        await imageReady(1);
        await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,350)));
        const metrics=await summary();
        assertVariant(metrics.backgrounds[0].currentSrc,optimized,true);
        assert.equal(metrics.requests.length,1);
        console.log(JSON.stringify({label,route:"hero",throttled:true,cache,round,...metrics}));
      }
    }
    await page.cdp("Network.emulateNetworkConditions", {
      offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,
    });
  }

  // A very short fine-pointer viewport previously had less than 8 px of
  // vertical overscan. Verify the image still covers its parent at both edges.
  await profile(844, 240, false, false);
  await page.goto("http://127.0.0.1:" + port + "/", { timeout: 45000 });
  await imageReady(1);
  for (const [x, y, sign] of [[1,1,1],[842,238,-1]]) {
    await page.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await wait(({ layer, sign }) => {
      const bg = document.querySelector(layer);
      const moved = new DOMMatrixReadOnly(getComputedStyle(bg).transform);
      const box = bg.getBoundingClientRect(), parent = bg.parentElement.getBoundingClientRect();
      return sign * moved.m42 > 3 && box.left <= parent.left && box.right >= parent.right &&
        box.top <= parent.top && box.bottom >= parent.bottom;
    }, { layer, sign });
  }
  console.log(JSON.stringify({shortFinePointerViewport:"844x240",parallaxBothEdgesCovered:true}));

  await profile(390,844,true,false);
  await page.cdp("Network.setCacheDisabled", { cacheDisabled: true });
  await page.cdp("Network.setBlockedURLs", { urls: [...blockedAuth, cloud + "*e_blur:180/login-page_tkiymv.gif"] });
  await page.goto("http://127.0.0.1:"+port+"/login",{timeout:45000});
  await page.waitForSelector("[data-parallax-failed]");
  assert.equal(await page.evaluate(({ images }) => !document.querySelector(images) &&
    !!document.querySelector('form input[type="email"]') && !performance.getEntriesByType("resource")
      .some(e=>e.name.endsWith("/image/upload/login-page_tkiymv.gif")), { images }),true);
  await shot("after-mobile-failed-static");
  console.log(JSON.stringify({blockedStaticUsesThemedFallback:true,noOriginalGifRequest:true,formAvailable:true}));
} finally {
  await page.cdp("Network.setBlockedURLs",{urls:[]});
  await page.cdp("Network.setCacheDisabled",{cacheDisabled:false});
  await page.cdp("Network.emulateNetworkConditions",{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await page.cdp("Page.removeScriptToEvaluateOnNewDocument", { identifier: hook.identifier });
}
