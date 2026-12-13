// Touch assistance only on genuinely empty canvas. Never expand a layer's
// pointer surface over real targets, or use a stroke hidden by another layer.
const TOUCH_RADIUS = 16;

export function nearbyExposedStroke(viewport: HTMLElement, x: number, y: number): string | undefined {
  const document = viewport.ownerDocument;
  let best: { key: string; distance: number } | undefined;
  for (const svg of viewport.querySelectorAll<SVGSVGElement>("[data-stroke-ink]")) {
    const bounds = svg.getBoundingClientRect();
    if (x < bounds.left - TOUCH_RADIUS || x > bounds.right + TOUCH_RADIUS ||
        y < bounds.top - TOUCH_RADIUS || y > bounds.bottom + TOUCH_RADIUS) continue;
    const shape = svg.querySelector<SVGPolylineElement | SVGCircleElement>("[data-art-select-key]");
    const matrix = shape?.getScreenCTM?.();
    const key = shape?.getAttribute("data-art-select-key");
    if (!shape || !matrix || !key) continue;
    const point = (px: number, py: number) => new DOMPoint(px, py).matrixTransform(matrix);
    let nearest: DOMPoint | undefined;
    let distance = TOUCH_RADIUS;
    const consider = (p: DOMPoint) => {
      const delta = Math.hypot(x - p.x, y - p.y);
      if (delta >= distance || document.elementFromPoint(p.x, p.y) !== shape) return;
      distance = delta;
      nearest = p;
    };
    if ("points" in shape) {
      const points = Array.from(shape.points, ({ x, y }) => point(x, y));
      for (let index = 1; index < points.length; index++) {
        const a = points[index - 1], b = points[index];
        const dx = b.x - a.x, dy = b.y - a.y, squared = dx * dx + dy * dy;
        if (!squared) continue;
        const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / squared));
        consider(new DOMPoint(a.x + dx * t, a.y + dy * t));
      }
    } else consider(point(shape.cx.baseVal.value, shape.cy.baseVal.value));
    if (nearest && (!best || distance < best.distance)) best = { key, distance };
  }
  return best?.key;
}
