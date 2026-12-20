// SUNDRIFT COURIER — golden-hour volcanic island: a winding canyon valley
// between two ridges, teal ocean, a harbour town, lighthouse, wind turbines
// and the cliff-top runway the courier must land on.
import { MeshBuilder, compose, clamp, lerp } from './engine3d.js';

// Deterministic pseudo-random so every load (and screenshot) is identical.
export function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Canyon centreline x as a function of z: the route the rings follow.
export function canyonX(z) {
  return Math.sin(z * 0.0042) * 95 + Math.sin(z * 0.0013 + 1.7) * 60;
}

export const RUNWAY = { x: 30, z: -560, heading: 0, length: 190, width: 26, elev: 46 };
export const DROP_ZONE = { x: -150, z: -330, r: 42 };

function ridgeNoise(x, z) {
  return Math.sin(x * 0.011 + z * 0.006) * 14
       + Math.sin(x * 0.023 - z * 0.017) * 8
       + Math.sin((x + z) * 0.045) * 3.5;
}

// Island heightfield. Ocean floor is below y=0; the valley floor sits ~18-30,
// ridges climb to ~150, the volcano shoulder in the north-east to ~210.
export function terrainHeight(x, z) {
  const dx = (x - canyonX(z)) / 330;              // distance from valley axis
  const dz = (z + 40) / 780;                      // island length falloff
  const island = Math.exp(-(dz * dz)) ;
  const side = clamp(Math.abs(dx), 0, 1.6);
  let h = -26 + island * 52;                      // coastal shelf
  h += Math.pow(side, 2.1) * 122 * island;        // canyon walls / ridges
  h += ridgeNoise(x, z) * clamp(side, 0.15, 1) * island;
  // Volcano cone, north-east shoulder.
  const vx = x - 430, vz = z + 430;
  const vd = Math.hypot(vx, vz);
  h += Math.max(0, 215 * (1 - vd / 380)) * island;
  // South headland the flight starts over.
  const sx = x + 60, sz = z - 640;
  h += Math.max(0, 70 * (1 - Math.hypot(sx, sz) / 330));
  // Flatten the runway plateau and the harbour shelf.
  const rx = Math.abs(x - RUNWAY.x) / 85, rz = Math.abs(z - RUNWAY.z) / 150;
  const rFlat = clamp(1 - Math.max(rx, rz), 0, 1);
  h = lerp(h, RUNWAY.elev, Math.pow(rFlat, 1.5));
  const hx = Math.abs(x + 235) / 130, hz = Math.abs(z + 300) / 170;
  const hFlat = clamp(1 - Math.max(hx, hz), 0, 1);
  h = lerp(h, 14, Math.pow(hFlat, 1.5) * 0.92);
  return h;
}

const PAL = {
  sand:   [0.93, 0.78, 0.52],
  grass:  [0.34, 0.58, 0.30],
  meadow: [0.44, 0.66, 0.33],
  forest: [0.16, 0.42, 0.24],
  rock:   [0.55, 0.42, 0.34],
  cliff:  [0.72, 0.48, 0.33],
  snow:   [0.96, 0.95, 0.94],
  lava:   [0.98, 0.42, 0.16],
};

function groundColor(h, slope, rand) {
  let c;
  if (h < 2.5) c = PAL.sand;
  else if (h < 26) c = slope > 0.55 ? PAL.cliff : PAL.meadow;
  else if (h < 62) c = slope > 0.6 ? PAL.rock : (rand > 0.5 ? PAL.grass : PAL.forest);
  else if (h < 128) c = slope > 0.5 ? PAL.cliff : PAL.forest;
  else if (h < 208) c = PAL.rock;
  else c = PAL.snow;
  const v = 0.96 + rand * 0.08;
  return [c[0] * v, c[1] * v, c[2] * v];
}

export function buildTerrain() {
  const b = new MeshBuilder();
  const rand = seeded(20261220);
  const SIZE = 1900, STEP = 26;
  const n = Math.floor(SIZE / STEP);
  const heights = [];
  for (let j = 0; j <= n; j++) {
    heights[j] = [];
    for (let i = 0; i <= n; i++) {
      const x = -SIZE / 2 + i * STEP, z = -SIZE / 2 + j * STEP;
      heights[j][i] = terrainHeight(x, z);
    }
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x0 = -SIZE / 2 + i * STEP, z0 = -SIZE / 2 + j * STEP;
      const x1 = x0 + STEP, z1 = z0 + STEP;
      const h00 = heights[j][i], h10 = heights[j][i + 1];
      const h01 = heights[j + 1][i], h11 = heights[j + 1][i + 1];
      const hAvg = (h00 + h10 + h01 + h11) / 4;
      if (hAvg < -14) continue; // deep floor hidden by ocean
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / STEP;
      const c = groundColor(hAvg, slope, rand());
      // Alternate the diagonal so the facets read as hand-built low-poly.
      if ((i + j) % 2 === 0) {
        b.tri([x0, h00, z0], [x0, h01, z1], [x1, h11, z1], c);
        b.tri([x0, h00, z0], [x1, h11, z1], [x1, h10, z0], c);
      } else {
        b.tri([x0, h00, z0], [x0, h01, z1], [x1, h10, z0], c);
        b.tri([x1, h10, z0], [x0, h01, z1], [x1, h11, z1], c);
      }
    }
  }
  return b;
}

export function buildOcean(time) {
  const b = new MeshBuilder();
  const R = 2600, SEG = 40;
  const deep = [0.05, 0.38, 0.52], shallow = [0.10, 0.62, 0.66];
  for (let j = 0; j < SEG; j++) {
    for (let i = 0; i < SEG; i++) {
      const x0 = -R + (2 * R * i) / SEG, x1 = -R + (2 * R * (i + 1)) / SEG;
      const z0 = -R + (2 * R * j) / SEG, z1 = -R + (2 * R * (j + 1)) / SEG;
      const wave = (x, z) => Math.sin(x * 0.012 + time * 1.3) * 0.55 + Math.cos(z * 0.009 - time) * 0.45;
      const d = clamp(Math.hypot((x0 + x1) / 2, (z0 + z1) / 2) / 900, 0, 1);
      const c = [lerp(shallow[0], deep[0], d), lerp(shallow[1], deep[1], d), lerp(shallow[2], deep[2], d)];
      b.quad([x0, wave(x0, z0), z0], [x0, wave(x0, z1), z1],
             [x1, wave(x1, z1), z1], [x1, wave(x1, z0), z0], c);
    }
  }
  return b;
}

function house(b, x, z, rand) {
  const y = terrainHeight(x, z);
  const w = 9 + rand() * 7, d = 8 + rand() * 6, h = 6 + rand() * 6;
  const walls = [[0.96,0.90,0.80],[0.98,0.82,0.62],[0.92,0.72,0.58],[0.85,0.88,0.92]][Math.floor(rand() * 4)];
  const roof = [[0.78,0.30,0.20],[0.62,0.24,0.18],[0.30,0.42,0.58]][Math.floor(rand() * 3)];
  const ry = rand() * Math.PI;
  b.box(w, h, d, walls, compose(x, y + h / 2, z, ry));
  // Pitched roof: a squashed, rotated frustum reads as tiles from the air.
  b.frustum(w * 1.12, d * 1.12, w * 0.25, d * 0.9, 3.4, roof, compose(x, y + h + 1.7, z, ry));
  b.box(w * 0.22, h * 0.4, 0.4, [0.25, 0.18, 0.14], compose(x, y + h * 0.25, z + d / 2 + 0.2, ry));
}

function pine(b, x, z, s, rand) {
  const y = terrainHeight(x, z);
  b.cylinder(0.5 * s, 0.35 * s, 3 * s, 5, [0.38, 0.26, 0.17], compose(x, y + 1.5 * s, z));
  const green = rand() > 0.5 ? [0.13, 0.40, 0.22] : [0.18, 0.50, 0.26];
  b.cone(3.4 * s, 8 * s, 7, green, compose(x, y + 6.5 * s, z));
  b.cone(2.4 * s, 6 * s, 7, green, compose(x, y + 10 * s, z));
}

export function buildProps() {
  const b = new MeshBuilder();
  const rand = seeded(777);
  // Harbour town on the west shelf.
  for (let i = 0; i < 46; i++) {
    const x = -235 + (rand() - 0.5) * 170;
    const z = -300 + (rand() - 0.5) * 230;
    if (terrainHeight(x, z) > 3) house(b, x, z, rand);
  }
  // Village by the runway.
  for (let i = 0; i < 14; i++) {
    const x = RUNWAY.x + 62 + rand() * 70;
    const z = RUNWAY.z + (rand() - 0.5) * 170;
    if (terrainHeight(x, z) > 20) house(b, x, z, rand);
  }
  // Pine forest scattered on the valley walls.
  let planted = 0, guard = 0;
  while (planted < 420 && guard++ < 4000) {
    const z = -720 + rand() * 1440;
    const x = canyonX(z) + (rand() - 0.5) * 760;
    const h = terrainHeight(x, z);
    if (h < 6 || h > 105) continue;
    if (Math.abs(x - RUNWAY.x) < 60 && Math.abs(z - RUNWAY.z) < 140) continue;
    pine(b, x, z, 0.8 + rand() * 0.9, rand);
    planted++;
  }
  // Lighthouse on the south-west point, red/white bands.
  const lx = -330, lz = 300, ly = Math.max(terrainHeight(lx, lz), 4);
  b.cylinder(9, 11, 7, 10, [0.55, 0.5, 0.48], compose(lx, ly + 3, lz));
  for (let i = 0; i < 4; i++) {
    b.cylinder(6.4 - i * 0.55, 5.9 - i * 0.55, 11, 10,
      i % 2 ? [0.96, 0.94, 0.90] : [0.85, 0.22, 0.18], compose(lx, ly + 12 + i * 11, lz));
  }
  b.cylinder(4.6, 4.6, 5, 8, [0.16, 0.20, 0.28], compose(lx, ly + 58, lz));
  b.cone(5.6, 6, 8, [0.85, 0.22, 0.18], compose(lx, ly + 63, lz));
  b.sphere(2.6, 8, 6, [1.0, 0.9, 0.55], compose(lx, ly + 58, lz));
  // Wind turbines along the east ridge (blades are dynamic, towers static).
  for (const [tx, tz] of [[300, 180], [345, 40], [320, -120], [-360, -60]]) {
    const ty = terrainHeight(tx, tz);
    b.cylinder(1.6, 2.6, 46, 7, [0.93, 0.94, 0.95], compose(tx, ty + 23, tz));
    b.box(4, 4, 9, [0.9, 0.91, 0.93], compose(tx, ty + 47, tz));
  }
  // Sailboats in the bay.
  for (const [bx, bz, ry] of [[-420, -180, 0.6], [-380, -420, -0.4], [330, 420, 1.2], [-460, 90, 0.2]]) {
    b.frustum(5, 17, 2.4, 11, 3.2, [0.92, 0.90, 0.86], compose(bx, 1.6, bz, ry));
    b.cylinder(0.28, 0.28, 17, 5, [0.4, 0.3, 0.2], compose(bx, 10, bz, ry));
    const m = compose(bx, 0, bz, ry);
    b.tri([0, 3.4, 0.6], [0, 17.5, 0.6], [0, 3.4, 8.5], [0.98, 0.96, 0.92], m);
    b.tri([0, 3.4, -0.6], [0, 3.4, -7.5], [0, 15.5, -0.6], [0.95, 0.55, 0.25], m);
  }
  // Volcano crater glow + lava streak.
  b.cylinder(26, 34, 6, 12, PAL.lava, compose(430, terrainHeight(430, -430) + 1, -430));
  return b;
}

export const TURBINES = [[300, 180], [345, 40], [320, -120], [-360, -60]];

export function buildRunway() {
  const b = new MeshBuilder();
  const { x, z, length, width, elev } = RUNWAY;
  const y = elev + 0.35;
  // Apron + strip.
  b.box(width + 26, 0.7, length + 44, [0.42, 0.44, 0.46], compose(x, y - 0.35, z));
  b.box(width, 0.8, length, [0.20, 0.21, 0.24], compose(x, y - 0.3, z));
  // Threshold piano keys, centreline dashes, edge stripes.
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    b.box(2.2, 0.25, 13, [0.97, 0.97, 0.95], compose(x + i * 3.4, y + 0.25, z + length / 2 - 10));
    b.box(2.2, 0.25, 13, [0.97, 0.97, 0.95], compose(x + i * 3.4, y + 0.25, z - length / 2 + 10));
  }
  for (let d = -length / 2 + 26; d < length / 2 - 20; d += 18)
    b.box(1.5, 0.25, 9, [0.98, 0.85, 0.35], compose(x, y + 0.25, z + d));
  for (const s of [-1, 1])
    b.box(1.1, 0.25, length - 4, [0.97, 0.97, 0.95], compose(x + s * (width / 2 - 1.2), y + 0.25, z));
  // Approach light gantries south of the threshold (the landing direction).
  for (let i = 1; i <= 4; i++) {
    const az = z + length / 2 + i * 26;
    const ay = terrainHeight(x, az);
    b.box(15, 1.2, 1.2, [0.85, 0.86, 0.88], compose(x, ay + 7, az));
    for (const s of [-6, -3, 0, 3, 6])
      b.sphere(1.15, 6, 5, [1.0, 0.92, 0.6], compose(x + s, ay + 7.6, az));
    b.cylinder(0.5, 0.5, 7, 5, [0.6, 0.62, 0.65], compose(x - 6.5, ay + 3.5, az));
    b.cylinder(0.5, 0.5, 7, 5, [0.6, 0.62, 0.65], compose(x + 6.5, ay + 3.5, az));
  }
  // Control tower + hangar.
  const tx = x + 52, tz = z + 30, ty = terrainHeight(tx, tz);
  b.box(11, 30, 11, [0.92, 0.88, 0.82], compose(tx, ty + 15, tz));
  b.box(15, 7, 15, [0.14, 0.30, 0.42], compose(tx, ty + 33, tz));
  b.box(17, 1.6, 17, [0.78, 0.30, 0.20], compose(tx, ty + 37.5, tz));
  const hx = x - 58, hz = z - 20, hy = terrainHeight(hx, hz);
  b.box(38, 15, 30, [0.72, 0.74, 0.76], compose(hx, hy + 7.5, hz));
  b.frustum(42, 34, 8, 30, 8, [0.30, 0.46, 0.60], compose(hx, hy + 19, hz));
  b.box(26, 11, 1, [0.25, 0.28, 0.32], compose(hx, hy + 5.5, hz + 15.4));
  // Windsocks.
  for (const s of [-1, 1]) {
    const wx = x + s * (width / 2 + 9), wz = z + length / 2 - 22;
    const wy = terrainHeight(wx, wz);
    b.cylinder(0.35, 0.35, 12, 5, [0.9, 0.9, 0.9], compose(wx, wy + 6, wz));
    b.cone(1.7, 8, 7, [0.98, 0.5, 0.16], compose(wx + 4.4, wy + 11.4, wz, 0, 0, Math.PI / 2 + 0.18));
  }
  return b;
}
