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
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

DEFAULT_URL = "http://127.0.0.1:19502/tools/benchmarks/mesa-browser/index.html"


def local_fixture_url(value):
    try:
        url = urlsplit(value)
        valid = (url.scheme == "http" and url.hostname in {"127.0.0.1", "::1", "localhost"}
                 and url.port is not None and not url.username and url.password is None)
    except ValueError:
        valid = False
    if not valid:
        raise argparse.ArgumentTypeError("use a local HTTP fixture URL with an explicit port")
    return value


def fixture_visit(url, size, warm=False):
    parts = urlsplit(url)
    inputs = [(key, value) for key, value in parse_qsl(parts.query, keep_blank_values=True)
              if key not in {"size", "visit"}]
    inputs.append(("size", size))
    if warm:
        inputs.append(("visit", "warm"))
    return urlunsplit(parts._replace(query=urlencode(inputs), fragment=""))


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default=DEFAULT_URL, type=local_fixture_url, help="Fixture URL (baseline when paired)")
    parser.add_argument("--compare-url", type=local_fixture_url, help="Candidate fixture URL; alternate before/after runs")
    parser.add_argument("--port", type=int, default=29502)
    parser.add_argument("--sizes", type=int, nargs="+", choices=[8, 64], default=[8, 64])
    parser.add_argument("--trials", type=int, default=3)
    parser.add_argument("--width", type=int, default=1024)
    parser.add_argument("--height", type=int, default=720)
    parser.add_argument("--firefox", default="firefox-esr")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args(argv)
    if args.trials < 1:
        parser.error("at least one trial is required")
    if args.compare_url and args.trials < 3:
        parser.error("at least three trials are required for paired runs")
    if args.compare_url and fixture_visit(args.compare_url, 8) == fixture_visit(args.url, 8):
        parser.error("baseline and candidate must have distinct URLs")
    if args.compare_url and args.screenshots:
        parser.error("collect screenshots separately from paired timing runs")
    return args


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
return {start, target};
"""

DRAG_ARM = """
const [points] = arguments;
const hit = ([x,y]) => document.elementFromPoint(x,y);
const token = document.querySelector('[data-encounter-participant-id="piece-0"]');
const grid = document.querySelector('[data-map-grid]');
const bounds = token.getBoundingClientRect();
const center = [Math.round(bounds.x+bounds.width/2), Math.round(bounds.y+bounds.height/2)];
const destination = hit(points.target);
if (center.some((coordinate,i) => coordinate !== points.start[i]) ||
    !token.contains(hit(points.start)) || !destination || !grid.contains(destination) ||
    destination.closest('[data-map-control], [data-encounter-participant-id], button')) return false;
const before = JSON.stringify(window.mesaBench.position);
const writes = window.mesaBench.writes.length;
window.mesaBenchDrag = {before, writes, start: points.start, target: points.target};
window.addEventListener('pointerdown', event => {
  window.mesaBenchDrag.downAt = [event.clientX, event.clientY];
  window.mesaBenchDrag.downToken = event.target.closest('[data-encounter-participant-id]')?.dataset.encounterParticipantId;
}, {capture:true, once:true});
window.addEventListener('pointerup', event => {
  window.mesaBenchDrag.up = performance.now();
  window.mesaBenchDrag.upAt = [event.clientX, event.clientY];
}, {capture:true, once:true});
return true;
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

    def resize(self, width_target, height_target):
        for _ in range(4):
            outer = self.command("WebDriver:GetWindowRect")
            width, height = self.script("return [innerWidth,innerHeight]")
            if (width, height) == (width_target, height_target):
                return
            self.command("WebDriver:SetWindowRect", width=outer["width"] + width_target - width,
                         height=outer["height"] + height_target - height)
        raise RuntimeError(f"Viewport ignored: {width}x{height}")

    def drag(self):
        def move(x, y, duration):
            return {"type": "pointerMove", "x": x, "y": y, "duration": duration, "origin": "viewport"}

        def perform(*sequence):
            self.command("WebDriver:PerformActions", actions=[
                {"type": "pointer", "id": "mouse", "parameters": {"pointerType": "mouse"},
                 "actions": sequence},
            ])

        # The initial viewport fit can move the canvas during setup, before
        # the stopwatch starts. Arm the gesture only on fresh, verified points.
        for _ in range(4):
            self.script(
                "const done=arguments[arguments.length-1];"
                "requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)));",
                asynchronous=True,
            )
            points = self.script(DRAG_PREP)
            x0, y0 = points["start"]
            x1, y1 = points["target"]
            perform(move(x0, y0, 0))
            if self.script(DRAG_ARM, points):
                break
        else:
            raise RuntimeError("Canvas did not settle on the expected drag origin and destination")
        perform({"type": "pointerDown", "button": 0})
        try:
            observed = self.script("return window.mesaBenchDrag.downToken")
            if observed != "piece-0":
                raise RuntimeError(f"Unexpected native pointer-down: {self.script('return window.mesaBenchDrag')!r}")
            perform(move(x1, y1, 80))
            perform({"type": "pointerUp", "button": 0})
        finally:
            self.command("WebDriver:ReleaseActions")
        return self.script(DRAG_CHECK, asynchronous=True)["ms"]

    def screenshot(self, directory, name):
        if directory is None:
            return
        directory.mkdir(parents=True, exist_ok=True)
        image = self.command("WebDriver:TakeScreenshot", full=False, scroll=False)
        (directory / f"{name}.png").write_bytes(base64.b64decode(image))

    def close(self):
        try:
            self.command("WebDriver:DeleteSession")
        finally:
            self.source.close()
            self.connection.close()


def trial(args, fixture_url, size, number):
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
                driver.resize(args.width, args.height)
                driver.command("WebDriver:Navigate", url=fixture_visit(fixture_url, size))
                cold = driver.script(READY, asynchronous=True)
                assert cold["tokens"] == size and cold["active"] == "piece-0", cold
                driver.command("WebDriver:Navigate", url=fixture_visit(fixture_url, size, warm=True))
                warm = driver.script(READY, asynchronous=True)
                assert warm["tokens"] == size and warm["active"] == "piece-0", warm
                result = {"coldOpen": cold["open"], "warmOpen": warm["open"]}
                if number == 1:
                    driver.screenshot(args.screenshots, f"{size}-{args.width}-initial")
                for kind in ("select", "panel", "turn", "panKeys", "zoom"):
                    result[kind] = driver.script(INTERACTION, kind, asynchronous=True)["ms"]
                    if kind == "panel" and number == 1:
                        driver.screenshot(args.screenshots, f"{size}-{args.width}-panel")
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


def summarize(samples):
    summary = {}
    for action in samples[0]:
        row = [sample[action] for sample in samples]
        summary[action] = {"median": round(statistics.median(row), 2), "min": min(row), "max": max(row)}
    return summary


def paired_summary(samples):
    baseline_summary, candidate_summary = (summarize(samples[name]) for name in ("baseline", "candidate"))
    result = {}
    for action, baseline in baseline_summary.items():
        candidate = candidate_summary[action]
        deltas = [
            after[action] - before[action]
            for before, after in zip(samples["baseline"], samples["candidate"], strict=True)
        ]
        result[action] = {
            "baseline": baseline,
            "candidate": candidate,
            "pairedMedianDelta": round(statistics.median(deltas), 2),
            "rangesOverlap": max(baseline["min"], candidate["min"]) <= min(baseline["max"], candidate["max"]),
        }
    return result


def capture(args, run_trial=trial, emit=print):
    def output(record):
        emit(json.dumps(record), flush=True)

    viewport = [args.width, args.height]
    for size in args.sizes:
        if args.compare_url is None:
            samples = []
            for number in range(1, args.trials + 1):
                sample = run_trial(args, args.url, size, number)
                samples.append(sample)
                output({"size": size, "trial": number, **sample})
            output({"size": size, "viewport": viewport, "summaryMs": summarize(samples)})
            continue

        variants = (("baseline", args.url), ("candidate", args.compare_url))
        paired = {name: [] for name, _ in variants}
        for number in range(1, args.trials + 1):
            # Each pair has the same scene/viewport and a new profile for each run.
            # Alternate which build runs first to reduce browser/host warm-up bias.
            order = variants if number % 2 else reversed(variants)
            for name, url in order:
                sample = run_trial(args, url, size, number)
                paired[name].append(sample)
                output({"size": size, "viewport": viewport, "trial": number, "variant": name, "url": url, **sample})
        output({"size": size, "viewport": viewport, "samplesPerVariant": args.trials,
                "comparisonMs": paired_summary(paired)})


if __name__ == "__main__":
    capture(parse_args())
