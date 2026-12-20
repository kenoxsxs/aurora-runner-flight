// SUNDRIFT COURIER — one sortie, three jobs: thread five canyon rings at
// target speed, drop the mail pod into the harbour flare zone, then land
// on the cliff runway in a crosswind.
import { MeshBuilder, compose, clamp } from './engine3d.js';
import { canyonX, DROP_ZONE, RUNWAY } from './terrain.js';
import { knots } from './physics.js';

export const RINGS = [
  { z: 360, alt: 138, r: 30, targetKt: 150 },
  { z: 150, alt: 122, r: 28, targetKt: 145 },
  { z: -60, alt: 112, r: 27, targetKt: 140 },
  { z: -270, alt: 118, r: 27, targetKt: 140 },
  { z: -450, alt: 128, r: 29, targetKt: 135 },
].map((r) => ({ ...r, x: canyonX(r.z), done: false }));

export function newMission() {
  for (const r of RINGS) r.done = false;
  return {
    stage: 'rings',        // rings -> drop -> land
    ringIndex: 0,
    combo: 1,
    cargo: null,           // {pos, vel, landed, score}
    dropped: false,
  };
}

export function objective(m) {
  if (m.stage === 'rings') {
    const r = RINGS[m.ringIndex];
    return { label: `RING ${m.ringIndex + 1}/5 · ${r.targetKt} KT`, pos: [r.x, r.alt, r.z] };
  }
  if (m.stage === 'drop')
    return { label: 'DROP THE MAIL POD · SPACE', pos: [DROP_ZONE.x, 95, DROP_ZONE.z] };
  return { label: 'LAND RWY 36 · CROSSWIND', pos: [RUNWAY.x, RUNWAY.elev + 8, RUNWAY.z] };
}

export function updateMission(m, f, dt) {
  if (m.stage === 'rings') {
    const r = RINGS[m.ringIndex];
    const d = Math.hypot(f.pos[0] - r.x, f.pos[1] - r.alt, f.pos[2] - r.z);
    if (d < r.r) {
      r.done = true;
      const speedBonus = clamp(1 - Math.abs(knots(f) - r.targetKt) / 70, 0, 1);
      const centreBonus = clamp(1 - d / r.r, 0, 1);
      const pts = Math.round((220 + speedBonus * 160 + centreBonus * 120) * m.combo);
      f.score += pts;
      m.combo = Math.min(2, m.combo + 0.25);
      f.message = `RING CLEAR +${pts}`;
      f.messageUntil = f.time + 2.2;
      m.ringIndex++;
      if (m.ringIndex >= RINGS.length) {
        m.stage = 'drop';
        f.message = 'ALL RINGS — DROP THE POD OVER THE HARBOUR';
        f.messageUntil = f.time + 3.2;
      }
      return 'ring';
    }
    // Flew well past a ring: combo resets, ring stays live behind you.
    if (f.pos[2] < r.z - 190) m.combo = 1;
  }
  if (m.cargo && !m.cargo.landed) {
    const c = m.cargo;
    c.vel[1] -= 22 * dt;
    c.vel[0] *= 1 - dt * 0.55; c.vel[2] *= 1 - dt * 0.55; // parachute drag
    c.pos[0] += c.vel[0] * dt; c.pos[1] += c.vel[1] * dt; c.pos[2] += c.vel[2] * dt;
    if (c.pos[1] <= 16) {
      c.landed = true;
      const d = Math.hypot(c.pos[0] - DROP_ZONE.x, c.pos[2] - DROP_ZONE.z);
      const pts = d < DROP_ZONE.r ? Math.round(900 * clamp(1 - d / (DROP_ZONE.r * 1.6), 0.25, 1)) : 120;
      c.score = pts;
      f.score += pts;
      f.message = d < DROP_ZONE.r ? `POD ON TARGET +${pts}` : `POD DOWN +${pts}`;
      f.messageUntil = f.time + 3;
      m.stage = 'land';
      return 'drop';
    }
  }
  return null;
}

export function dropCargo(m, f) {
  if (m.stage !== 'drop' || m.dropped) return false;
  m.dropped = true;
  m.cargo = {
    pos: [f.pos[0], f.pos[1] - 4, f.pos[2]],
    vel: [Math.sin(f.heading) * f.speed * 0.85, -2, -Math.cos(f.heading) * f.speed * 0.85],
    landed: false, score: 0,
  };
  return true;
}

// Rings, flare zone, cargo pod + parachute, guide chevrons to the objective.
export function buildMissionProps(m, f, time) {
  const b = new MeshBuilder();
  RINGS.forEach((r, i) => {
    if (m.stage !== 'rings' && r.done) return;
    const active = m.stage === 'rings' && i === m.ringIndex;
    const pulse = active ? 1 + Math.sin(time * 4) * 0.035 : 1;
    const color = r.done ? [0.35, 0.85, 0.45] : active ? [1.0, 0.78, 0.22] : [0.55, 0.75, 0.85];
    b.ring(r.r * pulse, active ? 1.5 : 1.0, 36, color, compose(r.x, r.alt, r.z));
    if (active) {
      // Corner posts of light so the gate reads at distance.
      for (const a of [0.6, 2.5, 3.7, 5.6]) {
        b.sphere(2.1, 8, 6, [1, 0.92, 0.55],
          compose(r.x + Math.cos(a) * r.r, r.alt + Math.sin(a) * r.r, r.z));
      }
    }
  });
  // Harbour flare zone: burning ring + smoke column marker.
  if (m.stage === 'drop' || m.cargo) {
    const { x, z, r } = DROP_ZONE;
    b.cylinder(r, r, 1.2, 28, [0.98, 0.45, 0.15], compose(x, 15, z));
    b.cylinder(r * 0.62, r * 0.62, 1.5, 24, [1.0, 0.8, 0.3], compose(x, 15.4, z));
    for (let i = 0; i < 7; i++) {
      const yy = 20 + i * 9 + Math.sin(time * 1.6 + i) * 1.6;
      b.sphere(3.4 + i * 0.8, 7, 5, [0.92, 0.55, 0.35],
        compose(x + Math.sin(time + i * 1.3) * 3, yy, z + Math.cos(time * 0.8 + i) * 3));
    }
  }
  if (m.cargo) {
    const c = m.cargo;
    b.box(2.6, 2.2, 3.6, [0.08, 0.48, 0.55], compose(c.pos[0], c.pos[1], c.pos[2], time * 0.7));
    if (!c.landed)
      b.cone(5.2, 3.2, 10, [0.98, 0.55, 0.20], compose(c.pos[0], c.pos[1] + 5.4, c.pos[2], 0, Math.PI, 0));
  }
  // Floating chevrons from the plane toward the objective.
  const obj = objective(m);
  for (let i = 1; i <= 3; i++) {
    const t = 0.22 + i / 5.2;
    const x = f.pos[0] + (obj.pos[0] - f.pos[0]) * t;
    const y = f.pos[1] + (obj.pos[1] - f.pos[1]) * t + Math.sin(time * 3 + i) * 1.2;
    const z = f.pos[2] + (obj.pos[2] - f.pos[2]) * t;
    const yaw = Math.atan2(obj.pos[0] - f.pos[0], -(obj.pos[2] - f.pos[2]));
    b.cone(1.9, 5.2, 4, [1.0, 0.85, 0.3], compose(x, y, z, -yaw, -Math.PI / 2, 0));
  }
  return b;
}
