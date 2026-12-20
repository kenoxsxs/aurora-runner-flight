// SUNDRIFT COURIER — tiny WebGL1 engine: vertex-coloured low-poly geometry,
// one directional sun, warm distance fog, no textures and no network assets.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const DEG = Math.PI / 180;

export function matIdentity() {
  return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
}
export function matMultiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
export function matPerspective(fovDeg, aspect, near, far) {
  const f = 1 / Math.tan(fovDeg * DEG / 2), nf = 1 / (near - far);
  return [f / aspect,0,0,0, 0,f,0,0, 0,0,(far + near) * nf,-1, 0,0,2 * far * near * nf,0];
}
export function matTranslate(x, y, z) {
  const m = matIdentity(); m[12] = x; m[13] = y; m[14] = z; return m;
}
export function matRotateX(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1];
}
export function matRotateY(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1];
}
export function matRotateZ(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1];
}
export function matScale(x, y, z) {
  return [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1];
}
// Compose translate * rotY * rotX * rotZ * scale — the order every prop uses.
export function compose(x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  let m = matTranslate(x, y, z);
  m = matMultiply(m, matRotateY(ry));
  m = matMultiply(m, matRotateX(rx));
  m = matMultiply(m, matRotateZ(rz));
  m = matMultiply(m, matScale(sx, sy, sz));
  return m;
}
export function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}
function transformNormal(m, n) {
  const x = m[0] * n[0] + m[4] * n[1] + m[8] * n[2];
  const y = m[1] * n[0] + m[5] * n[1] + m[9] * n[2];
  const z = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

// Accumulates flat-shaded triangles: position, normal, rgb per vertex.
export class MeshBuilder {
  constructor() { this.data = []; }
  tri(a, b, c, color, m = null) {
    let A = a, B = b, C = c;
    if (m) { A = transformPoint(m, a); B = transformPoint(m, b); C = transformPoint(m, c); }
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [A, B, C]) this.data.push(p[0], p[1], p[2], nx, ny, nz, color[0], color[1], color[2]);
  }
  quad(a, b, c, d, color, m = null) { this.tri(a, b, c, color, m); this.tri(a, c, d, color, m); }
  // Axis-aligned box centred at origin, size w/h/d, optionally transformed.
  box(w, h, d, color, m = null, topColor = null) {
    const x = w / 2, y = h / 2, z = d / 2;
    const p = [
      [-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],
      [-x,-y, z],[x,-y, z],[x,y, z],[-x,y, z],
    ];
    const shade = (f) => [color[0] * f, color[1] * f, color[2] * f];
    this.quad(p[4], p[5], p[6], p[7], color, m);              // front (+z)
    this.quad(p[1], p[0], p[3], p[2], shade(0.72), m);        // back
    this.quad(p[5], p[1], p[2], p[6], shade(0.86), m);        // right
    this.quad(p[0], p[4], p[7], p[3], shade(0.8), m);         // left
    this.quad(p[7], p[6], p[2], p[3], topColor || shade(1.08), m); // top
    this.quad(p[0], p[1], p[5], p[4], shade(0.55), m);        // bottom
  }
  // Tapered box (frustum): bottom w1/d1 at -h/2, top w2/d2 at +h/2.
  frustum(w1, d1, w2, d2, h, color, m = null) {
    const y = h / 2;
    const b = [[-w1/2,-y,-d1/2],[w1/2,-y,-d1/2],[w1/2,-y,d1/2],[-w1/2,-y,d1/2]];
    const t = [[-w2/2, y,-d2/2],[w2/2, y,-d2/2],[w2/2, y,d2/2],[-w2/2, y,d2/2]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(b[i], b[j], t[j], t[i], color, m);
    }
    this.quad(t[3], t[2], t[1], t[0], color, m);
    this.quad(b[0], b[1], b[2], b[3], color, m);
  }
  cone(r, h, seg, color, m = null) {
    for (let i = 0; i < seg; i++) {
      const a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
      this.tri([Math.cos(a1) * r, -h / 2, Math.sin(a1) * r],
               [Math.cos(a2) * r, -h / 2, Math.sin(a2) * r],
               [0, h / 2, 0], color, m);
    }
  }
  cylinder(r1, r2, h, seg, color, m = null, capTop = true) {
    for (let i = 0; i < seg; i++) {
      const a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
      const b1 = [Math.cos(a1) * r1, -h / 2, Math.sin(a1) * r1];
      const b2 = [Math.cos(a2) * r1, -h / 2, Math.sin(a2) * r1];
      const t1 = [Math.cos(a1) * r2,  h / 2, Math.sin(a1) * r2];
      const t2 = [Math.cos(a2) * r2,  h / 2, Math.sin(a2) * r2];
      this.quad(b1, b2, t2, t1, color, m);
      if (capTop) this.tri([0, h / 2, 0], t1, t2, color, m);
    }
  }
  sphere(r, seg, rings, color, m = null) {
    for (let j = 0; j < rings; j++) {
      const p1 = j / rings * Math.PI, p2 = (j + 1) / rings * Math.PI;
      for (let i = 0; i < seg; i++) {
        const a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
        const pt = (p, a) => [r * Math.sin(p) * Math.cos(a), r * Math.cos(p), r * Math.sin(p) * Math.sin(a)];
        this.quad(pt(p1, a1), pt(p1, a2), pt(p2, a2), pt(p2, a1), color, m);
      }
    }
  }
  // Glowing checkpoint ring standing in the XY plane, facing +z.
  ring(R, tube, seg, color, m = null) {
    for (let i = 0; i < seg; i++) {
      const a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
      const c1 = [Math.cos(a1) * R, Math.sin(a1) * R, 0];
      const c2 = [Math.cos(a2) * R, Math.sin(a2) * R, 0];
      const o1 = [Math.cos(a1) * (R + tube), Math.sin(a1) * (R + tube), 0];
      const o2 = [Math.cos(a2) * (R + tube), Math.sin(a2) * (R + tube), 0];
      const i1 = [Math.cos(a1) * (R - tube), Math.sin(a1) * (R - tube), 0];
      const i2 = [Math.cos(a2) * (R - tube), Math.sin(a2) * (R - tube), 0];
      const f = tube * 0.7;
      const shift = (p, dz) => [p[0], p[1], p[2] + dz];
      this.quad(shift(o1, f), shift(o2, f), shift(i2, f), shift(i1, f), color, m);
      this.quad(shift(o2, -f), shift(o1, -f), shift(i1, -f), shift(i2, -f), color, m);
      this.quad(shift(o1, -f), shift(o2, -f), shift(o2, f), shift(o1, f), color, m);
      this.quad(shift(i2, -f), shift(i1, -f), shift(i1, f), shift(i2, f), color, m);
      void c1; void c2;
    }
  }
  get vertexCount() { return this.data.length / 9; }
}

const VERT = `
attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vCol; varying vec3 vNorm; varying float vDist;
void main(){
  vec4 world = uModel * vec4(aPos, 1.0);
  vec4 clip = uMVP * vec4(aPos, 1.0);
  gl_Position = clip;
  vCol = aCol;
  vNorm = normalize(mat3(uModel) * aNorm);
  vDist = -clip.z;
}`;
const FRAG = `
precision mediump float;
varying vec3 vCol; varying vec3 vNorm; varying float vDist;
uniform vec3 uSun; uniform vec3 uFog; uniform float uFogNear; uniform float uFogFar;
uniform float uEmissive;
void main(){
  vec3 n = normalize(vNorm);
  float diff = max(dot(n, normalize(uSun)), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 lit = vCol * (0.38 + 0.30 * hemi + 0.62 * diff) + vCol * uEmissive;
  float f = smoothstep(uFogNear, uFogFar, vDist);
  gl_FragColor = vec4(mix(lit, uFog, f), 1.0);
}`;

export class Renderer {
  constructor(canvas) {
    this.gl = canvas.getContext('webgl', { antialias: true }) || canvas.getContext('experimental-webgl');
    const gl = this.gl;
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
    this.prog = prog;
    this.loc = {};
    for (const n of ['aPos', 'aNorm', 'aCol']) this.loc[n] = gl.getAttribLocation(prog, n);
    for (const n of ['uMVP', 'uModel', 'uSun', 'uFog', 'uFogNear', 'uFogFar', 'uEmissive'])
      this.loc[n] = gl.getUniformLocation(prog, n);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
  }
  makeBuffer(builder) {
    const gl = this.gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.data), gl.STATIC_DRAW);
    return { buf, count: builder.vertexCount };
  }
  begin(w, h, sky) {
    const gl = this.gl;
    gl.viewport(0, 0, w, h);
    gl.clearColor(sky[0], sky[1], sky[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(this.loc.uSun, -0.55, 0.42, -0.72);
    gl.uniform3f(this.loc.uFog, 0.98, 0.72, 0.52);
    gl.uniform1f(this.loc.uFogNear, 420);
    gl.uniform1f(this.loc.uFogFar, 1750);
  }
  draw(mesh, viewProj, model = matIdentity(), emissive = 0) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
    const stride = 9 * 4;
    gl.enableVertexAttribArray(this.loc.aPos);
    gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.loc.aNorm);
    gl.vertexAttribPointer(this.loc.aNorm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(this.loc.aCol);
    gl.vertexAttribPointer(this.loc.aCol, 3, gl.FLOAT, false, stride, 24);
    gl.uniformMatrix4fv(this.loc.uMVP, false, matMultiply(viewProj, model));
    gl.uniformMatrix4fv(this.loc.uModel, false, model);
    gl.uniform1f(this.loc.uEmissive, emissive);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }
  drawDynamic(builder, viewProj, model = matIdentity(), emissive = 0) {
    const gl = this.gl;
    if (!this.dynBuf) this.dynBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.data), gl.DYNAMIC_DRAW);
    this.draw({ buf: this.dynBuf, count: builder.vertexCount }, viewProj, model, emissive);
  }
}
