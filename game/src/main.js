// SUNDRIFT COURIER — main loop: input, chase/cockpit/tower cameras, sky,
// clouds, birds, turbine blades, exhaust trail and the sortie state machine.
// Cut the throttle, thread the canyon, nail the crosswind.
import {
  Renderer, MeshBuilder, compose, clamp, lerp, DEG,
  matPerspective, matMultiply, matRotateY, matRotateX, matRotateZ, matTranslate,
} from './engine3d.js';
import { buildTerrain, buildOcean, buildProps, buildRunway, terrainHeight, canyonX, TURBINES, RUNWAY } from './terrain.js';
import { buildAircraft, buildShadow } from './aircraft.js';
import { newFlight, stepFlight } from './physics.js';
import { newMission, updateMission, dropCargo, buildMissionProps, RINGS } from './missions.js';
import { Hud } from './hud.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('gl');
const renderer = new Renderer(canvas);
const hud = new Hud();
const audio = new FlightAudio();

const terrainMesh = renderer.makeBuffer(buildTerrain());
const propsMesh = renderer.makeBuffer(buildProps());
const runwayMesh = renderer.makeBuffer(buildRunway());

let flight = newFlight();
let mission = newMission();
let view = 0; // 0 chase, 1 cockpit, 2 tower
const VIEW_NAMES = ['CHASE CAM', 'COCKPIT', 'TOWER CAM'];
let paused = false;
let started = false;
let titleUntil = 6;
const keys = {};
let mouseSteer = null;
const trail = [];
const camPos = [0, 170, 620];
let alarmTimer = 0;

// Deterministic screenshot poses (?shot=cover|cockpit|approach|drop) — the
// same real render the player sees, parked at a photogenic moment.
const shot = new URLSearchParams(location.search).get('shot');
function applyShot(name) {
  started = true; titleUntil = -1;
  if (name === 'cover') {
    flight.pos = [canyonX(300) - 6, 132, 300];
    flight.heading = 0.06; flight.roll = -0.28; flight.pitch = 0.03;
    flight.speed = 64; flight.throttle = 0.66; flight.score = 750;
    mission.ringIndex = 1; RINGS[0].done = true; mission.combo = 1.5;
    flight.message = 'RING CLEAR +750'; flight.messageUntil = 99;
  } else if (name === 'cockpit') {
    view = 1;
    flight.pos = [canyonX(95), 121, 95];
    flight.heading = -0.03; flight.roll = 0.14; flight.pitch = 0.01;
    flight.speed = 60; flight.throttle = 0.6; flight.score = 1500;
    mission.ringIndex = 2; RINGS[0].done = RINGS[1].done = true; mission.combo = 2;
  } else if (name === 'approach') {
    mission.stage = 'land'; mission.dropped = true;
    flight.pos = [RUNWAY.x - 14, RUNWAY.elev + 34, RUNWAY.z + 235];
    flight.heading = 0.05; flight.roll = 0.10; flight.pitch = -0.055;
    flight.speed = 50; flight.throttle = 0.38; flight.score = 3980;
    flight.gearDown = true; flight.fuel = 46;
  } else if (name === 'drop') {
    mission.stage = 'drop';
    flight.pos = [-30, 138, -150];
    flight.heading = -0.52; flight.roll = -0.34; flight.pitch = 0.02;
    flight.speed = 58; flight.throttle = 0.58; flight.score = 3200;
    RINGS.forEach((r) => { r.done = true; });
    mission.cargo = { pos: [-148, 66, -305], vel: [0, 0, 0], landed: false, score: 0 };
    mission.dropped = true;
  }
  flight.time = 12;
}
if (shot) applyShot(shot);

function reset() {
  flight = newFlight();
  mission = newMission();
  trail.length = 0;
  hud.hideResult();
  titleUntil = flight.time + 5;
}

addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  audio.start();
  started = true;
  if (e.code === 'KeyV' || e.code === 'KeyC') view = (view + 1) % 3;
  if (e.code === 'KeyG') flight.gearDown = !flight.gearDown;
  if (e.code === 'KeyP') paused = !paused;
  if (e.code === 'KeyM') audio.toggleMute();
  if (e.code === 'KeyR') reset();
  if (e.code === 'Space') {
    if (flight.finished) reset();
    else if (dropCargo(mission, flight)) audio.drop();
  }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('pointermove', (e) => {
  if (e.buttons) mouseSteer = { x: (e.clientX / innerWidth - 0.5) * 2, y: (e.clientY / innerHeight - 0.5) * 2 };
});
canvas.addEventListener('pointerup', () => { mouseSteer = null; });
canvas.addEventListener('pointerdown', () => { audio.start(); started = true; });

function readInput() {
  let pitchIn = 0, rollIn = 0, throttleIn = 0;
  if (keys.KeyW || keys.ArrowUp) pitchIn -= 1;      // W = nose down (stick forward)
  if (keys.KeyS || keys.ArrowDown) pitchIn += 1;    // S = pull up
  if (keys.KeyA || keys.ArrowLeft) rollIn -= 1;
  if (keys.KeyD || keys.ArrowRight) rollIn += 1;
  if (keys.ShiftLeft || keys.ShiftRight || keys.KeyE) throttleIn += 1;
  if (keys.ControlLeft || keys.ControlRight || keys.KeyQ) throttleIn -= 1;
  if (mouseSteer) { rollIn = clamp(mouseSteer.x * 1.6, -1, 1); pitchIn = clamp(mouseSteer.y * 1.6, -1, 1); }
  return { pitchIn, rollIn, throttleIn };
}

function lookAt(eye, target, upHint = [0, 1, 0]) {
  const z = norm3(sub3(eye, target));
  const x = norm3(cross3(upHint, z));
  const y = cross3(z, x);
  return [
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1,
  ];
}
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm3 = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function planeMatrix(f) {
  let m = matTranslate(f.pos[0], f.pos[1], f.pos[2]);
  m = matMultiply(m, matRotateY(-f.heading));
  m = matMultiply(m, matRotateX(f.pitch));
  m = matMultiply(m, matRotateZ(-f.roll));
  return m;
}

function buildSky(time) {
  const b = new MeshBuilder();
  // Sun disc + halo low over the north-west ridge (golden hour).
  const sunDir = norm3([-0.48, 0.34, -0.72]);
  const sx = flight.pos[0] + sunDir[0] * 1500;
  const sy = flight.pos[1] + sunDir[1] * 1500;
  const sz = flight.pos[2] + sunDir[2] * 1500;
  b.sphere(72, 18, 12, [1.0, 0.82, 0.45], compose(sx, sy, sz));
  b.sphere(118, 18, 12, [1.0, 0.68, 0.38], compose(sx, sy, sz, 0, 0, 0, 1, 1, 0.25));
  // Layered clouds drifting over the ridges.
  const clouds = [
    [-420, 300, -500, 90], [380, 330, -260, 110], [-260, 280, 60, 75],
    [460, 300, 240, 95], [-520, 320, 420, 120], [120, 360, -720, 130],
    [560, 285, -620, 85], [-80, 315, 700, 100],
  ];
  for (const [cx, cy, cz, s] of clouds) {
    const drift = Math.sin(time * 0.02 + cx) * 14;
    const warm = [0.99, 0.86, 0.74], shade = [0.92, 0.72, 0.66];
    b.sphere(s, 10, 7, warm, compose(cx + drift, cy, cz, 0, 0, 0, 1.25, 0.42, 0.8));
    b.sphere(s * 0.62, 10, 7, shade, compose(cx + drift + s * 0.5, cy - s * 0.05, cz + 12, 0, 0, 0, 1.05, 0.4, 0.75));
    b.sphere(s * 0.5, 10, 7, warm, compose(cx + drift - s * 0.6, cy + s * 0.08, cz - 8, 0, 0, 0, 1.2, 0.3, 0.7));
  }
  // Distant island silhouettes on the horizon.
  for (const [ix, iz, s] of [[-1250, -900, 420], [1150, -1050, 520], [1350, 500, 380], [-1300, 650, 460]]) {
    b.cone(s, s * 0.52, 9, [0.45, 0.42, 0.55], compose(ix, s * 0.2, iz));
    b.cone(s * 0.4, s * 0.3, 9, [0.85, 0.82, 0.85], compose(ix, s * 0.42, iz));
  }
  return b;
}

function buildAmbient(time) {
  const b = new MeshBuilder();
  // Turbine blades spinning on the ridges.
  for (const [tx, tz] of TURBINES) {
    const ty = terrainHeight(tx, tz) + 47;
    for (let i = 0; i < 3; i++) {
      const a = time * 1.7 + i * (Math.PI * 2 / 3) + tx;
      b.box(1.1, 17, 0.35, [0.95, 0.96, 0.97],
        compose(tx + Math.sin(a) * 8.5, ty + Math.cos(a) * 8.5, tz + 5.2, 0, 0, -a));
    }
    b.sphere(1.7, 8, 6, [0.9, 0.9, 0.92], compose(tx, ty, tz + 5.2));
  }
  // Gulls circling the harbour.
  for (let i = 0; i < 9; i++) {
    const a = time * 0.22 + i * 0.9;
    const gx = -300 + Math.cos(a) * (60 + i * 9);
    const gz = -330 + Math.sin(a) * (60 + i * 9);
    const gy = 88 + Math.sin(time * 0.9 + i * 2) * 7;
    const flap = Math.sin(time * 9 + i * 1.7) * 0.55;
    for (const s of [-1, 1])
      b.box(4.6, 0.22, 1.3, [0.97, 0.96, 0.93],
        compose(gx + s * 2.2, gy + Math.abs(flap) * 1.2, gz, -a, 0, s * flap));
    b.box(1.1, 0.7, 3.2, [0.95, 0.94, 0.9], compose(gx, gy, gz, -a));
  }
  // Exhaust puffs trailing the plane.
  for (const p of trail) {
    const s = 0.8 + p.age * 2.6;
    b.sphere(s, 7, 5, [0.94, 0.90, 0.86], compose(p.pos[0], p.pos[1], p.pos[2]));
  }
  return b;
}

let last = performance.now();
let simTime = shot ? 12 : 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

  if (!paused && !shot) {
    simTime += dt;
    const input = readInput();
    const wasFinished = flight.finished;
    stepFlight(flight, input, dt);
    const event = updateMission(mission, flight, dt);
    if (event === 'ring') audio.ring();
    if (event === 'drop') audio.thump();
    if (flight.finished && !wasFinished) { hud.showResult(flight); audio.thump(); }
    if (flight.stalled) {
      alarmTimer -= dt;
      if (alarmTimer <= 0) { audio.alarm(); alarmTimer = 0.55; }
    }
    audio.update(flight.throttle, flight.speed, flight.stalled);
    // Trail emission.
    if (flight.throttle > 0.25 && !flight.grounded) {
      trail.push({ pos: [flight.pos[0] - Math.sin(flight.heading) * 8,
                         flight.pos[1] - 0.6,
                         flight.pos[2] + Math.cos(flight.heading) * 8], age: 0 });
    }
    for (const p of trail) { p.age += dt; p.pos[1] += dt * 2.2; }
    while (trail.length && trail[0].age > 1.5) trail.shift();
    if (trail.length > 90) trail.splice(0, trail.length - 90);
  }

  const f = flight;
  const input = readInput();
  // Camera rig.
  let eye, target, up = [0, 1, 0];
  const fwd = [Math.sin(f.heading), 0, -Math.cos(f.heading)];
  if (view === 0) {
    const back = 31, upOff = 8.5;
    const desired = [
      f.pos[0] - fwd[0] * back + Math.cos(f.heading) * Math.sin(f.roll) * 6,
      f.pos[1] + upOff - f.pitch * 16,
      f.pos[2] - fwd[2] * back - Math.sin(f.heading) * Math.sin(f.roll) * 6,
    ];
    const k = shot ? 1 : 1 - Math.exp(-dt * 4.2);
    camPos[0] = lerp(camPos[0], desired[0], k);
    camPos[1] = lerp(camPos[1], desired[1], k);
    camPos[2] = lerp(camPos[2], desired[2], k);
    eye = [...camPos];
    target = [f.pos[0] + fwd[0] * 40, f.pos[1] + 1.5 + f.pitch * 30, f.pos[2] + fwd[2] * 40];
    up = [Math.sin(f.roll) * 0.35, 1, Math.cos(f.roll) * 0.0];
  } else if (view === 1) {
    eye = [f.pos[0] - fwd[0] * 0.5, f.pos[1] + 3.6, f.pos[2] - fwd[2] * 0.5];
    const lookPitch = f.pitch - 0.035;
    target = [
      eye[0] + Math.sin(f.heading) * Math.cos(lookPitch) * 120,
      eye[1] + Math.sin(lookPitch) * 120,
      eye[2] - Math.cos(f.heading) * Math.cos(lookPitch) * 120,
    ];
    up = [-Math.sin(f.roll) * Math.cos(f.heading), Math.cos(f.roll), -Math.sin(f.roll) * Math.sin(f.heading)];
    camPos[0] = eye[0]; camPos[1] = eye[1]; camPos[2] = eye[2];
  } else {
    eye = [RUNWAY.x + 95, RUNWAY.elev + 52, RUNWAY.z + 120];
    target = [...f.pos];
    camPos[0] = eye[0]; camPos[1] = eye[1]; camPos[2] = eye[2];
  }
  const proj = matPerspective(view === 1 ? 68 : 60, w / h, 0.5, 4200);
  const viewProj = matMultiply(proj, lookAt(eye, target, up));

  renderer.begin(w, h, [0.99, 0.71, 0.47]);
  renderer.drawDynamic(buildSky(simTime), viewProj, undefined, 0.55);
  renderer.drawDynamic(buildOcean(simTime), viewProj);
  renderer.draw(terrainMesh, viewProj);
  renderer.draw(propsMesh, viewProj);
  renderer.draw(runwayMesh, viewProj);
  renderer.drawDynamic(buildAmbient(simTime), viewProj);
  renderer.drawDynamic(buildMissionProps(mission, f, simTime), viewProj, undefined, 0.38);
  const groundY = terrainHeight(f.pos[0], f.pos[2]);
  if (view !== 1)
    renderer.drawDynamic(buildShadow(f.pos[0], Math.max(groundY, 0.6), f.pos[2], f.heading, f.pos[1] - groundY), viewProj);
  const plane = buildAircraft(simTime, {
    pitchInput: input.pitchIn, rollInput: input.rollIn, throttle: f.throttle, hideProp: view === 1, cockpitNose: view === 1,
  }, f.gearDown);
  renderer.drawDynamic(plane, viewProj, planeMatrix(f));

  document.body.classList.toggle('cockpit', view === 1);
  hud.showTitle((shot === 'cover' || (!shot && f.time < titleUntil)) && !f.finished);
  hud.update(f, mission, VIEW_NAMES[view] + (paused ? ' · PAUSED' : ''));
}
requestAnimationFrame(frame);
