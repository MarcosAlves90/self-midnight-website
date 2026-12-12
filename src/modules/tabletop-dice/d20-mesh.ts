type Vec = readonly [number, number, number];
type Triangle = readonly [Vec, Vec, Vec];
const phi = (1 + Math.sqrt(5)) / 2;
const vertices: readonly Vec[] = [
  [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
  [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
  [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
];
const indices = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
] as const;
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalize = (v: Vec): Vec => {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
};
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const average = (points: Triangle): Vec => [
  (points[0][0] + points[1][0] + points[2][0]) / 3,
  (points[0][1] + points[1][1] + points[2][1]) / 3,
  (points[0][2] + points[1][2] + points[2][2]) / 3,
];
const mesh = indices.map(([a, b, c]) => {
  const points: Triangle = [normalize(vertices[a]!), normalize(vertices[b]!), normalize(vertices[c]!)];
  return { points, normal: normalize(average(points)) };
});
const faceNumbers = Array<number>(mesh.length).fill(0);
let nextFace = 1;
for (const [index, { normal }] of mesh.entries()) {
  if (faceNumbers[index]) continue;
  const opposite = mesh.findIndex((face) => dot(face.normal, normal) < -0.9999);
  faceNumbers[index] = nextFace;
  faceNumbers[opposite] = 21 - nextFace++;
}
const rollFrames = new Map(faceNumbers.map((face, index) => {
  const normal = mesh[index]!.normal;
  const up = Math.abs(normal[1]) > 0.95 ? [1, 0, 0] as const : [0, 1, 0] as const;
  const right = normalize(cross(up, normal));
  const vertical = cross(normal, right);
  return [face, { normal, right, vertical }] as const;
}));

export function isD20Face(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 20;
}

export type D20Polygon = { face: number; points: Triangle; center: Vec; facing: number };

/** Orthographic projection of a real triangulated icosahedron. The animation
 * supplies motion only: at progress 1 the requested server face faces us. */
export function d20Frame(face: number, progress: number, offset: number): D20Polygon[] {
  const base = rollFrames.get(face);
  if (!base || !Number.isFinite(progress) || !Number.isFinite(offset)) return [];
  const remaining = 1 - Math.min(1, Math.max(0, progress));
  const angleX = remaining * remaining * (7.3 + 0.37 * offset);
  const angleY = remaining * remaining * (12.3 - 0.43 * offset);
  const sinX = Math.sin(angleX), cosX = Math.cos(angleX);
  const sinY = Math.sin(angleY), cosY = Math.cos(angleY);
  const orient = (vector: Vec): Vec => {
    const x = dot(vector, base.right), y = dot(vector, base.vertical), z = dot(vector, base.normal);
    const y1 = y * cosX - z * sinX, z1 = y * sinX + z * cosX;
    return [x * cosY + z1 * sinY, y1, z1 * cosY - x * sinY];
  };
  return mesh.flatMap(({ points, normal }, index) => {
    const facing = orient(normal)[2];
    if (facing <= 0) return [];
    const projected: Triangle = [orient(points[0]), orient(points[1]), orient(points[2])];
    return [{ face: faceNumbers[index]!, points: projected, center: average(projected), facing }];
  }).sort((a, b) => a.center[2] - b.center[2]);
}
