// SUNDRIFT COURIER — the courier plane, built part by part: tapered fuselage,
// high wing with struts and flaps, glass canopy, spinning prop, tail feathers,
// fixed gear with spats, nav lights and a mail pod under the belly.
// Local axes: nose = -z, right wing = +x, up = +y. Length ~13 units.
import { MeshBuilder, compose } from './engine3d.js';

const CREAM = [0.97, 0.93, 0.85];
const RED = [0.82, 0.20, 0.16];
const TEAL = [0.08, 0.48, 0.55];
const DARK = [0.16, 0.17, 0.20];
const GLASS = [0.35, 0.72, 0.85];
const TYRE = [0.10, 0.10, 0.11];

export function buildAircraft(time, controls, gearDown) {
  const b = new MeshBuilder();
  const { pitchInput = 0, rollInput = 0, throttle = 0.6, hideProp = false, cockpitNose = false } = controls;

  // Fuselage: three tapered sections so the silhouette curves.
  b.frustum(2.5, 3.4, 2.9, 3.9, 4.6, CREAM, compose(0, 0, -2.6, 0, Math.PI / 2, 0));
  b.frustum(2.9, 3.9, 2.2, 3.0, 4.2, CREAM, compose(0, 0.15, 1.6, 0, Math.PI / 2, 0));
  b.frustum(2.2, 3.0, 0.7, 1.1, 4.6, CREAM, compose(0, 0.55, 5.6, 0, Math.PI / 2, 0));
  // Red cheatline stripe along both flanks.
  for (const s of [-1, 1]) {
    b.box(0.14, 0.85, 9.5, RED, compose(s * 1.42, -0.35, 0.6));
    b.box(0.14, 0.5, 4.4, TEAL, compose(s * 1.05, 0.1, 5.4));
  }
  // Engine cowling + intake + exhaust stubs.
  b.cylinder(1.55, 1.35, 1.7, 10, RED, compose(0, 0, -5.4, 0, Math.PI / 2, 0));
  b.box(1.7, 0.8, 0.5, DARK, compose(0, -1.15, -5.9));
  for (const s of [-1, 1])
    b.cylinder(0.22, 0.22, 1.6, 6, DARK, compose(s * 1.5, -0.9, -4.6, 0, Math.PI / 2.4, 0));
  // Spinner + two-blade prop (blur disc + blades, speed from throttle).
  b.cone(0.55, 1.5, 8, TEAL, compose(0, 0, -6.9, 0, -Math.PI / 2, 0));
  const propAngle = time * (14 + throttle * 46);
  const blur = [0.75, 0.78, 0.80];
  if (!hideProp) b.cylinder(4.35, 4.35, 0.07, 24, blur, compose(0, 0, -6.35, 0, Math.PI / 2, 0));
  for (const s of hideProp ? [] : [0, Math.PI]) {
    const a = propAngle + s;
    b.box(0.62, 4.1, 0.16, DARK,
      compose(Math.sin(a) * 2.1, Math.cos(a) * 2.1, -6.42, 0, 0, -a));
    b.box(0.66, 0.9, 0.18, [0.98, 0.80, 0.25],
      compose(Math.sin(a) * 3.85, Math.cos(a) * 3.85, -6.42, 0, 0, -a));
  }
  if (cockpitNose) return b; // cockpit view: cowling + spinner only, no wing in the face
  // Glass canopy with frame pillars and a pilot silhouette inside.
  b.sphere(1.45, 10, 7, GLASS, compose(0, 1.55, -0.7, 0, 0, 0, 0.92, 0.78, 1.55));
  b.box(2.5, 0.35, 4.6, RED, compose(0, 1.15, -0.7));
  b.sphere(0.52, 8, 6, [0.85, 0.62, 0.45], compose(0, 1.75, -0.2));
  b.box(1.1, 1.0, 0.9, TEAL, compose(0, 1.05, -0.1));
  for (const s of [-1, 1])
    b.box(0.16, 1.15, 0.16, DARK, compose(s * 1.18, 1.8, -2.15, 0, 0.5, s * 0.25));

  // High wing: centre section + tapered outer panels with red tips.
  b.box(6.4, 0.42, 3.1, CREAM, compose(0, 2.35, -0.55));
  for (const s of [-1, 1]) {
    b.frustum(8.6, 3.0, 8.6, 1.9, 0.38, CREAM,
      compose(s * 7.4, 2.42, -0.5, 0, 0, s * 0.045));
    b.box(1.7, 0.44, 2.0, RED, compose(s * 11.6, 2.62, -0.5, 0, 0, s * 0.045));
    // Aileron that deflects with roll input.
    b.box(4.6, 0.22, 1.05, TEAL,
      compose(s * 8.6, 2.34, 1.35, 0, -rollInput * s * 0.5, s * 0.045));
    // Flap inboard.
    b.box(3.4, 0.22, 1.0, TEAL, compose(s * 3.4, 2.28, 1.3));
    // Lift struts down to the fuselage.
    b.cylinder(0.14, 0.14, 5.6, 5, DARK, compose(s * 3.1, 0.7, -1.5, 0, 0, s * 0.98));
    b.cylinder(0.14, 0.14, 5.6, 5, DARK, compose(s * 3.1, 0.7, 0.5, 0, 0, s * 0.98));
    // Nav light: red left, green right, white strobe at the tip.
    b.sphere(0.34, 7, 5, s < 0 ? [1, 0.15, 0.1] : [0.15, 1, 0.35],
      compose(s * 12.45, 2.62, -0.5));
  }
  // Tail: fin with rudder, stabiliser with elevators.
  b.frustum(0.4, 3.4, 0.34, 1.7, 3.6, RED, compose(0, 2.4, 7.3, 0, 0, 0));
  b.box(0.3, 2.9, 1.5, TEAL, compose(0, 2.2, 8.9, 0, rollInput * 0.35, 0));
  b.sphere(0.3, 7, 5, [1, 1, 1], compose(0, 4.35, 7.6));
  for (const s of [-1, 1]) {
    b.frustum(4.4, 2.2, 4.4, 1.4, 0.3, CREAM, compose(s * 2.4, 1.15, 7.9));
    b.box(3.6, 0.2, 0.95, RED, compose(s * 2.5, 1.1, 9.35, 0, pitchInput * 0.55, 0));
  }
  // Mail pod under the belly (the cargo the mission drops).
  b.frustum(2.0, 4.6, 1.5, 3.6, 1.5, TEAL, compose(0, -2.15, 0.4, 0, Math.PI / 2, 0));
  b.box(2.05, 0.5, 1.2, [0.98, 0.80, 0.25], compose(0, -2.2, 0.4));

  // Fixed gear with wheel spats; tucks up when gear is raised.
  const drop = gearDown ? 1 : 0.12;
  for (const s of [-1, 1]) {
    b.cylinder(0.17, 0.17, 3.1 * drop, 5, DARK, compose(s * 2.2, -1.6 - 1.3 * drop, -1.6, 0, 0, s * 0.22));
    if (gearDown) {
      b.cylinder(1.05, 1.05, 0.62, 12, TYRE, compose(s * 2.75, -3.55, -1.6, 0, 0, Math.PI / 2));
      b.cylinder(0.5, 0.5, 0.7, 8, [0.85, 0.86, 0.88], compose(s * 2.75, -3.55, -1.6, 0, 0, Math.PI / 2));
      b.frustum(0.85, 2.9, 0.7, 2.2, 1.5, RED, compose(s * 2.75, -2.95, -1.6, 0, Math.PI / 2, 0));
    }
  }
  if (gearDown) {
    b.cylinder(0.15, 0.15, 2.4, 5, DARK, compose(0, -2.6, -4.4));
    b.cylinder(0.72, 0.72, 0.5, 10, TYRE, compose(0, -3.95, -4.4, 0, 0, Math.PI / 2));
  }
  // Pitot tube + antenna mast and wire.
  b.cylinder(0.07, 0.07, 1.8, 4, DARK, compose(-6.5, 1.9, -2.2, 0, Math.PI / 2, 0));
  b.cylinder(0.08, 0.08, 1.5, 4, DARK, compose(0, 3.1, 1.6));
  return b;
}

// Soft blob shadow projected on the ground under the plane.
export function buildShadow(x, y, z, heading, heightAbove) {
  const b = new MeshBuilder();
  const s = Math.max(0.35, 1 - heightAbove / 260);
  const dark = [0.05, 0.10, 0.10];
  const m = compose(x, y + 0.4, z, -heading, 0, 0, s, 1, s);
  b.box(24, 0.15, 3.2, dark, m);
  b.box(3.2, 0.15, 13.5, dark, m);
  return b;
}
