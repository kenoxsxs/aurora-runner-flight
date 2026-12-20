// SUNDRIFT COURIER — arcade flight model with real consequences: throttle
// discipline, stall, fuel burn, crosswind on final, hull damage and a
// touchdown judged on sink rate, alignment and centreline.
import { clamp, DEG } from './engine3d.js';
import { terrainHeight, RUNWAY, canyonX } from './terrain.js';

export function newFlight() {
  return {
    pos: [canyonX(560), 150, 560],
    heading: 0,            // radians, 0 = north (-z)
    pitch: 0.02, roll: 0,
    speed: 62,             // world units per second
    throttle: 0.62,
    fuel: 100, hull: 100,
    gearDown: true,
    verticalSpeed: 0,
    stalled: false, grounded: false,
    score: 0, time: 0,
    message: '', messageUntil: 0,
    finished: false, result: null,
  };
}

export const knots = (f) => Math.round(f.speed * 2.35);
export const feet = (f) => Math.max(0, Math.round(f.pos[1] * 6.2));
export const headingDeg = (f) => ((Math.round(f.heading / DEG) % 360) + 360) % 360;

// Crosswind strengthens near the runway: the final approach is the exam.
export function crosswind(f) {
  const d = Math.hypot(f.pos[0] - RUNWAY.x, f.pos[2] - RUNWAY.z);
  return clamp(1 - d / 620, 0, 1) * 7.5; // units/s pushing east
}

export function stepFlight(f, input, dt) {
  if (f.finished) return;
  f.time += dt;
  const { pitchIn, rollIn, throttleIn } = input;

  f.throttle = clamp(f.throttle + throttleIn * dt * 0.55, 0, 1);
  if (f.fuel <= 0) f.throttle = 0;
  f.fuel = Math.max(0, f.fuel - dt * (0.22 + f.throttle * f.throttle * 1.35));

  // Attitude: bank to turn, pitch trades speed for height.
  const targetRoll = rollIn * 0.95;
  f.roll += (targetRoll - f.roll) * Math.min(1, dt * 3.2);
  const turnRate = Math.sin(f.roll) * 0.62 * clamp(58 / Math.max(f.speed, 20), 0.55, 1.5);
  f.heading += turnRate * dt;
  const targetPitch = pitchIn * 0.42 - Math.abs(Math.sin(f.roll)) * 0.05;
  f.pitch += (targetPitch - f.pitch) * Math.min(1, dt * 2.6);

  // Energy: engine thrust vs drag vs gravity along the flight path.
  const thrust = f.throttle * 26;
  const drag = 0.0042 * f.speed * f.speed + (f.gearDown ? 1.6 : 0);
  const gravity = Math.sin(f.pitch) * 17;
  f.speed = clamp(f.speed + (thrust - drag - gravity) * dt, 0, 118);

  f.stalled = f.speed < 34 && !f.grounded;
  let sink = 0;
  if (f.stalled) { sink = (34 - f.speed) * 0.85; f.pitch -= dt * 0.35; }

  const vx = Math.sin(f.heading) * Math.cos(f.pitch) * f.speed + crosswind(f);
  const vz = -Math.cos(f.heading) * Math.cos(f.pitch) * f.speed;
  const vy = Math.sin(f.pitch) * f.speed - sink;
  f.verticalSpeed = vy;
  f.pos[0] += vx * dt;
  f.pos[1] += vy * dt;
  f.pos[2] += vz * dt;
  f.pos[0] = clamp(f.pos[0], -980, 980);
  f.pos[2] = clamp(f.pos[2], -980, 980);
  f.pos[1] = Math.min(f.pos[1], 430);

  const ground = terrainHeight(f.pos[0], f.pos[2]);
  const gearClearance = f.gearDown ? 4.6 : 2.2;
  if (f.pos[1] <= ground + gearClearance) {
    touchDown(f, ground);
  } else {
    f.grounded = false;
  }
}

function onRunway(f) {
  return Math.abs(f.pos[0] - RUNWAY.x) < RUNWAY.width / 2 + 3
      && Math.abs(f.pos[2] - RUNWAY.z) < RUNWAY.length / 2 + 6
      && Math.abs(((f.heading / DEG) % 360 + 360) % 360) < 24;
}

function touchDown(f, ground) {
  const sinkRate = -f.verticalSpeed;
  if (onRunway(f) && f.gearDown && sinkRate < 13 && Math.abs(f.roll) < 0.42) {
    // A landing. Grade it like a checkride.
    const centre = 1 - clamp(Math.abs(f.pos[0] - RUNWAY.x) / (RUNWAY.width / 2), 0, 1);
    const softness = clamp(1 - sinkRate / 13, 0, 1);
    const speedScore = clamp(1 - Math.abs(knots(f) - 118) / 90, 0, 1);
    const landing = Math.round(400 + centre * 300 + softness * 350 + speedScore * 200);
    f.score += landing;
    f.pos[1] = ground + 4.6;
    f.grounded = true;
    f.speed = Math.max(0, f.speed - 26 * 0.016);
    if (f.speed < 14) {
      f.finished = true;
      f.result = {
        title: landing > 1050 ? 'GREASED IT' : landing > 800 ? 'SMOOTH TOUCHDOWN' : 'DOWN SAFE',
        detail: `Landing +${landing} · sink ${Math.round(sinkRate * 6.2 * 60)} fpm · centreline ${Math.round(centre * 100)}%`,
        grade: gradeFor(f.score),
      };
    }
    return;
  }
  // Terrain strike: damage scales with sink rate and speed.
  const impact = Math.max(0, sinkRate) * 4.5 + Math.max(0, f.speed - 55) * 0.9 + (f.gearDown ? 0 : 26);
  f.hull = clamp(f.hull - impact, 0, 100);
  f.pos[1] = ground + (f.gearDown ? 4.6 : 2.2);
  f.pitch = Math.max(f.pitch, 0.06);
  f.speed *= 0.55;
  if (f.hull <= 0 || sinkRate > 26) {
    f.finished = true;
    f.result = {
      title: onRunway(f) && !f.gearDown ? 'GEAR-UP LANDING' : 'CRASHED',
      detail: `Sink ${Math.round(sinkRate * 6.2 * 60)} fpm at ${knots(f)} kt — the island wins this one.`,
      grade: gradeFor(f.score),
    };
  } else {
    f.message = 'HARD CONTACT — HULL ' + Math.round(f.hull) + '%';
    f.messageUntil = f.time + 2.4;
    f.grounded = true;
  }
}

export function gradeFor(score) {
  if (score >= 4200) return 'S';
  if (score >= 3400) return 'A';
  if (score >= 2500) return 'B';
  if (score >= 1500) return 'C';
  return 'D';
}
