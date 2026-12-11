"""Exercise the synthetic fixture in a dedicated Moto headless Firefox profile."""
import argparse
import base64
from contextlib import suppress
import json
import os
from pathlib import Path
import socket
import statistics
import subprocess
import tempfile
import time

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--url", default="http://127.0.0.1:19502/tools/benchmarks/mesa-browser/index.html")
parser.add_argument("--port", type=int, default=29502)
parser.add_argument("--sizes", type=int, nargs="+", choices=[8, 64], default=[8, 64])
parser.add_argument("--trials", type=int, default=3)
parser.add_argument("--width", type=int, default=1024)
parser.add_argument("--height", type=int, default=720)
parser.add_argument("--firefox", default="firefox-esr")
parser.add_argument("--screenshots", type=Path)
args = parser.parse_args()
assert args.trials > 0

READY = """
const done = arguments[arguments.length - 1];
const expires = performance.now() + 45000;
function check() {
  const trace = window.mesaBench;
  if (trace?.mount && document.querySelector('[data-map-grid]') &&
      document.querySelector('[data-encounter-participant-id="piece-0"]')) {
    done({open: trace.mount, viewport: [innerWidth, innerHeight], tokens:
      document.querySelectorAll('[data-encounter-participant-id]').length,
      active: trace.active});
  } else if (performance.now() >= expires) {
    done({error: 'Fixture did not mount', title: document.title,
      status: document.querySelector('vite-error-overlay')?.shadowRoot?.textContent?.slice(0, 4000),
      bootErrors: window.mesaBenchBootErrors, trace});
  } else requestAnimationFrame(check);
}
check();
"""

INTERACTION = """
const [kind] = arguments;
const done = arguments[arguments.length - 1];
const trace = window.mesaBench, viewport = document.querySelector('[data-map-viewport]');
const grid = document.querySelector('[data-map-grid]');
const token = document.querySelector('[data-encounter-participant-id="piece-0"]');
const lookup = label => [...document.querySelectorAll('button')].find(b =>
  (b.getAttribute('aria-label') === label || b.textContent.trim() === label) &&
  !b.disabled && b.getBoundingClientRect().width > 0);
const key = button => viewport.dispatchEvent(new KeyboardEvent('keydown', {key: button, bubbles: true, cancelable: true}));
const current = {pan: grid.style.backgroundPosition, zoom: grid.style.backgroundSize,
  active: trace.active, writes: trace.writes.length};
let changed;
const start = performance.now();
try {
  if (kind === 'panKeys') {
    viewport.focus(); for (let i = 0; i < 12; i++) key('ArrowRight');
    changed = () => grid.style.backgroundPosition !== current.pan && document.activeElement === viewport;
  } else if (kind === 'zoom') {
    const button = lookup('Aumentar zoom'); if (!button) throw Error('missing zoom button');
    button.click(); changed = () => grid.style.backgroundSize !== current.zoom;
  } else if (kind === 'select') {
    token.focus(); token.click(); changed = () => token.getAttribute('aria-pressed') === 'true';
  } else if (kind === 'panel') {
    const button = lookup('Ajustes do mapa'); if (!button) throw Error('missing map settings button');
    button.click(); changed = () => button.getAttribute('aria-expanded') === 'true';
  } else if (kind === 'turn') {
    const button = lookup('Próximo turno'); if (!button) throw Error('missing permitted next turn');
    button.click(); changed = () => trace.active === 'piece-1' &&
      trace.writes.length === current.writes + 1 && trace.writes.at(-1) === 'advance-turn';
  }
} catch (error) { done({kind, error: String(error), trace}); return; }
function check() {
  if (changed()) {
    if (kind !== 'turn' && trace.writes.length !== current.writes)
      done({kind, error: 'Local input wrote an encounter event', trace});
    else done({ms: performance.now() - start});
  } else if (performance.now() - start > 5000) {
    done({kind, error: 'Expected observable condition not reached', trace,
      grid: grid.getAttribute('style'), token: token.getAttribute('aria-pressed')});
  } else requestAnimationFrame(check);
}
requestAnimationFrame(check);
"""

DRAG_PREP = """
const map = document.querySelector('[data-map-viewport]');
const grid = document.querySelector('[data-map-grid]');
const token = document.querySelector('[data-encounter-participant-id="piece-0"]');
const t = token.getBoundingClientRect(), bounds = map.getBoundingClientRect();
const start = [Math.round(t.x + t.width / 2), Math.round(t.y + t.height / 2)];
if (!token.contains(document.elementFromPoint(...start))) return {error:'Token center is obscured', start};
const cell = parseFloat(grid.style.backgroundSize);
const candidates = [[0,-2],[-2,0],[0,2],[2,0]].map(([dx,dy]) =>
  [Math.round(start[0]+dx*cell), Math.round(start[1]+dy*cell)]);
const target = candidates.find(([x,y]) => {
  if (x <= Math.max(0,bounds.left) || x >= Math.min(innerWidth,bounds.right) ||
      y <= Math.max(0,bounds.top) || y >= Math.min(innerHeight,bounds.bottom)) return false;
  const hit = document.elementFromPoint(x,y);
  return hit && grid.contains(hit) &&
    !hit.closest('[data-map-control], [data-encounter-participant-id], button');
});
if (!target) return {error:'No unobscured synthetic destination', start, candidates, cell};
const before = JSON.stringify(window.mesaBench.position);
const writes = window.mesaBench.writes.length;
window.mesaBenchDrag = {before, writes, start, target};
window.addEventListener('pointerdown', event => {
  window.mesaBenchDrag.downAt = [event.clientX, event.clientY];
  window.mesaBenchDrag.downToken = event.target.closest('[data-encounter-participant-id]')?.dataset.encounterParticipantId;
}, {capture:true, once:true});
window.addEventListener('pointerup', event => {
  window.mesaBenchDrag.up = performance.now();
  window.mesaBenchDrag.upAt = [event.clientX, event.clientY];
}, {capture:true, once:true});
return {start, target};
"""

DRAG_CHECK = """
const done = arguments[arguments.length-1], trace = window.mesaBench, drag = window.mesaBenchDrag;
const expires = performance.now() + 5000;
function check() {
  if (drag.up && trace.writes.length === drag.writes + 1 &&
      trace.writes.at(-1) === 'set-position' && JSON.stringify(trace.position) !== drag.before) {
    done({ms: trace.commitAt - drag.up});
  } else if (performance.now() > expires) done({error:'Drag did not commit exactly once', trace, drag});
  else requestAnimationFrame(check);
}
check();
"""


class Marionette:
    def __init__(self, port):
        deadline = time.monotonic() + 20
        while True:
            try:
                self.connection = socket.create_connection(("127.0.0.1", port), timeout=80)
                break
            except OSError:
                if time.monotonic() > deadline:
                    raise
                time.sleep(0.15)
        self.source = self.connection.makefile("rb")
        self.count = 0
        self._receive()

    def _receive(self):
        length = bytearray()
        while True:
            char = self.source.read(1)
            if char == b":":
                return json.loads(self.source.read(int(length)))
            if not char:
                raise EOFError("Marionette connection closed")
            length.extend(char)

    def command(self, name, **params):
        self.count += 1
        payload = json.dumps([0, self.count, name, params]).encode()
        self.connection.sendall(str(len(payload)).encode() + b":" + payload)
        _, response_id, error, result = self._receive()
        assert response_id == self.count
        if error:
            raise RuntimeError(error)
        return result.get("value", result) if isinstance(result, dict) else result

    def script(self, code, *values, asynchronous=False):
        command = "WebDriver:ExecuteAsyncScript" if asynchronous else "WebDriver:ExecuteScript"
        value = self.command(command, script=code, args=values)
        if isinstance(value, dict) and value.get("error"):
            raise RuntimeError(value)
        return value

    def resize(self):
        for _ in range(4):
            outer = self.command("WebDriver:GetWindowRect")
            width, height = self.script("return [innerWidth,innerHeight]")
            if (width, height) == (args.width, args.height):
                return
            self.command("WebDriver:SetWindowRect", width=outer["width"] + args.width - width,
                         height=outer["height"] + args.height - height)
        raise RuntimeError(f"Viewport ignored: {width}x{height}")

    def drag(self):
        points = self.script(DRAG_PREP)
        x0, y0 = points["start"]
        x1, y1 = points["target"]
        def move(x, y, duration):
            return {"type": "pointerMove", "x": x, "y": y, "duration": duration, "origin": "viewport"}

        def perform(*sequence):
            self.command("WebDriver:PerformActions", actions=[
                {"type": "pointer", "id": "mouse", "parameters": {"pointerType": "mouse"},
                 "actions": sequence},
            ])

        perform(move(x0, y0, 0), {"type": "pointerDown", "button": 0})
        try:
            observed = self.script("return window.mesaBenchDrag.downToken")
            assert observed == "piece-0", observed
            perform(move(x1, y1, 80))
            perform({"type": "pointerUp", "button": 0})
        finally:
            self.command("WebDriver:ReleaseActions")
        return self.script(DRAG_CHECK, asynchronous=True)["ms"]

    def screenshot(self, name):
        if args.screenshots is None:
            return
        args.screenshots.mkdir(parents=True, exist_ok=True)
        image = self.command("WebDriver:TakeScreenshot", full=False, scroll=False)
        (args.screenshots / f"{name}.png").write_bytes(base64.b64decode(image))

    def close(self):
        try:
            self.command("WebDriver:DeleteSession")
        finally:
            self.source.close()
            self.connection.close()


def trial(size, number):
    with tempfile.TemporaryDirectory(prefix="mesa-502-fx-") as directory:
        path = Path(directory)
        (path / "user.js").write_text(
            f'user_pref("marionette.port", {args.port});\n'
            'user_pref("media.autoplay.default", 5);\n'
            'user_pref("app.shield.optoutstudies.enabled", false);\n'
            'user_pref("datareporting.healthreport.uploadEnabled", false);\n'
            'user_pref("network.captive-portal-service.enabled", false);\n'
            'user_pref("network.connectivity-service.enabled", false);\n',
            encoding="utf-8",
        )
        with (path / "firefox.log").open("wb") as log:
            firefox = subprocess.Popen(
                [args.firefox, "--headless", "--no-remote", "--profile", directory, "--marionette"],
                env={**os.environ, "MOZ_HEADLESS": "1"}, stdout=log, stderr=log,
            )
            driver = None
            try:
                driver = Marionette(args.port)
                driver.command("WebDriver:NewSession", capabilities={"alwaysMatch": {}})
                driver.command("WebDriver:SetTimeouts", script=60000, pageLoad=70000)
                driver.resize()
                url = f"{args.url}?size={size}"
                driver.command("WebDriver:Navigate", url=url)
                cold = driver.script(READY, asynchronous=True)
                assert cold["tokens"] == size and cold["active"] == "piece-0", cold
                driver.command("WebDriver:Navigate", url=url + "&visit=warm")
                warm = driver.script(READY, asynchronous=True)
                assert warm["tokens"] == size and warm["active"] == "piece-0", warm
                result = {"coldOpen": cold["open"], "warmOpen": warm["open"]}
                if number == 1:
                    driver.screenshot(f"{size}-{args.width}-initial")
                for kind in ("select", "panel", "turn", "panKeys", "zoom"):
                    result[kind] = driver.script(INTERACTION, kind, asynchronous=True)["ms"]
                    if kind == "panel" and number == 1:
                        driver.screenshot(f"{size}-{args.width}-panel")
                    if kind == "select":
                        result["moveRelease"] = driver.drag()
                errors = driver.script("return [...window.mesaBenchBootErrors, window.mesaBench.error].filter(Boolean)")
                assert not errors, errors
                return {key: round(value, 2) for key, value in result.items()}
            finally:
                if driver:
                    with suppress(EOFError, OSError, RuntimeError):
                        driver.close()
                firefox.terminate()
                try:
                    firefox.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    firefox.kill()
                    firefox.wait(timeout=10)


for size in args.sizes:
    samples = []
    for index in range(args.trials):
        sample = trial(size, index + 1)
        samples.append(sample)
        print(json.dumps({"size": size, "trial": index + 1, **sample}), flush=True)
    summary = {}
    for action in samples[0]:
        row = [sample[action] for sample in samples]
        summary[action] = {"median": round(statistics.median(row), 2), "min": min(row), "max": max(row)}
    print(json.dumps({"size": size, "viewport": [args.width, args.height], "summaryMs": summary}), flush=True)
