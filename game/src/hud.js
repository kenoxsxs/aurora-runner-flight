// SUNDRIFT COURIER — flight HUD: compass tape, speed/altitude tapes,
// artificial horizon, mission panel, throttle/fuel/hull bars and the
// route minimap. Big numerals first — readable at thumbnail size.
import { clamp } from './engine3d.js';
import { knots, feet, headingDeg } from './physics.js';
import { objective, RINGS } from './missions.js';
import { canyonX, DROP_ZONE, RUNWAY } from './terrain.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.el = {};
    for (const id of ['spdVal','altVal','hdgVal','scoreVal','missionVal','distVal',
      'thrFill','fuelFill','hullFill','gearVal','msg','warn','compass','horizon',
      'minimap','result','resultTitle','resultDetail','resultGrade','titleCard',
      'comboVal','windVal','vsVal'])
      this.el[id] = $(id);
    this.compassCtx = this.el.compass.getContext('2d');
    this.horizonCtx = this.el.horizon.getContext('2d');
    this.mapCtx = this.el.minimap.getContext('2d');
  }
  showTitle(show) { this.el.titleCard.style.opacity = show ? '1' : '0'; }
  showResult(f) {
    this.el.result.style.display = 'flex';
    this.el.resultTitle.textContent = f.result.title;
    this.el.resultDetail.textContent = f.result.detail;
    this.el.resultGrade.textContent = f.result.grade;
    $('finalScore').textContent = f.score.toLocaleString('en-US');
  }
  hideResult() { this.el.result.style.display = 'none'; }

  update(f, m, viewName) {
    const e = this.el;
    e.spdVal.textContent = knots(f);
    e.altVal.textContent = feet(f).toLocaleString('en-US');
    e.hdgVal.textContent = String(headingDeg(f)).padStart(3, '0') + '°';
    e.scoreVal.textContent = f.score.toLocaleString('en-US');
    const obj = objective(m);
    e.missionVal.textContent = obj.label;
    const dist = Math.round(Math.hypot(f.pos[0] - obj.pos[0], f.pos[2] - obj.pos[2]) * 3.1);
    e.distVal.textContent = dist.toLocaleString('en-US') + ' m · ' + viewName;
    e.comboVal.textContent = m.stage === 'rings' ? 'COMBO ×' + m.combo.toFixed(1) : '';
    e.thrFill.style.width = Math.round(f.throttle * 100) + '%';
    e.fuelFill.style.width = Math.round(f.fuel) + '%';
    e.fuelFill.style.background = f.fuel < 22 ? '#ff5a3c' : '#ffd23c';
    e.hullFill.style.width = Math.round(f.hull) + '%';
    e.hullFill.style.background = f.hull < 40 ? '#ff5a3c' : '#57d977';
    e.gearVal.textContent = f.gearDown ? 'GEAR ▼' : 'GEAR ▲';
    e.gearVal.style.color = f.gearDown ? '#57d977' : '#ffb03c';
    const vs = Math.round(f.verticalSpeed * 6.2 * 60);
    e.vsVal.textContent = (vs >= 0 ? '+' : '') + vs.toLocaleString('en-US') + ' fpm';
    const windKt = Math.round(clamp(1 - Math.hypot(f.pos[0] - RUNWAY.x, f.pos[2] - RUNWAY.z) / 620, 0, 1) * 18);
    e.windVal.textContent = windKt > 2 ? 'WIND → ' + windKt + ' KT' : '';

    // Centre message + warnings.
    const showMsg = f.time < f.messageUntil;
    e.msg.textContent = showMsg ? f.message : '';
    e.msg.style.opacity = showMsg ? '1' : '0';
    let warn = '';
    if (f.stalled) warn = '⚠ STALL — NOSE DOWN';
    else if (f.fuel <= 0) warn = '⚠ FUEL EMPTY — GLIDE';
    else if (f.pos[1] < 62 && m.stage !== 'land') warn = '⚠ TERRAIN';
    else if (m.stage === 'land' && !f.gearDown && f.pos[1] < RUNWAY.elev + 60) warn = '⚠ GEAR UP';
    e.warn.textContent = warn;
    e.warn.style.opacity = warn ? '1' : '0';

    this.drawCompass(headingDeg(f));
    this.drawHorizon(f);
    this.drawMinimap(f, m);
  }

  drawCompass(hdg) {
    const c = this.compassCtx, W = 460, H = 44;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(8,24,38,0.72)';
    c.beginPath(); c.roundRect(0, 0, W, H, 10); c.fill();
    c.font = 'bold 17px system-ui, sans-serif';
    c.textAlign = 'center';
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let deg = 0; deg < 360; deg += 5) {
      let d = deg - hdg; if (d > 180) d -= 360; if (d < -180) d += 360;
      if (Math.abs(d) > 72) continue;
      const x = W / 2 + d * 3.1;
      if (deg % 45 === 0) {
        c.fillStyle = deg === 0 ? '#ffd23c' : '#eaf6ff';
        c.fillText(names[deg], x, 21);
        c.fillRect(x - 1, 26, 2, 9);
      } else if (deg % 30 === 0) {
        c.fillStyle = 'rgba(234,246,255,0.85)';
        c.font = 'bold 12px system-ui, sans-serif';
        c.fillText(String(deg / 10), x, 20);
        c.font = 'bold 17px system-ui, sans-serif';
        c.fillRect(x - 1, 26, 2, 7);
      } else {
        c.fillStyle = 'rgba(234,246,255,0.45)';
        c.fillRect(x - 0.5, 29, 1, 5);
      }
    }
    c.fillStyle = '#ffd23c';
    c.beginPath(); c.moveTo(W / 2 - 8, H - 2); c.lineTo(W / 2 + 8, H - 2); c.lineTo(W / 2, H - 13); c.closePath(); c.fill();
  }

  drawHorizon(f) {
    const c = this.horizonCtx, W = 150, H = 96;
    c.clearRect(0, 0, W, H);
    c.save();
    c.beginPath(); c.roundRect(0, 0, W, H, 12); c.clip();
    c.translate(W / 2, H / 2);
    c.rotate(-f.roll);
    const pitchPx = clamp(f.pitch, -0.6, 0.6) * 90;
    c.fillStyle = '#3d9bd6'; c.fillRect(-W, -H + pitchPx, W * 2, H);
    c.fillStyle = '#8a5a33'; c.fillRect(-W, pitchPx, W * 2, H);
    c.fillStyle = '#ffffff'; c.fillRect(-W, pitchPx - 1.5, W * 2, 3);
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2;
    for (const p of [-30, -15, 15, 30]) {
      const y = pitchPx - p * 1.15, w = Math.abs(p) === 15 ? 34 : 20;
      c.beginPath(); c.moveTo(-w, y); c.lineTo(-9, y); c.moveTo(9, y); c.lineTo(w, y); c.stroke();
    }
    c.restore();
    // Fixed aircraft symbol.
    c.strokeStyle = '#ffd23c'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(W / 2 - 42, H / 2); c.lineTo(W / 2 - 13, H / 2); c.lineTo(W / 2 - 13, H / 2 + 8);
    c.moveTo(W / 2 + 42, H / 2); c.lineTo(W / 2 + 13, H / 2); c.lineTo(W / 2 + 13, H / 2 + 8);
    c.stroke();
    c.fillStyle = '#ffd23c';
    c.beginPath(); c.arc(W / 2, H / 2, 3.4, 0, Math.PI * 2); c.fill();
  }

  drawMinimap(f, m) {
    const c = this.mapCtx, W = 168, H = 196;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(10,52,74,0.88)';
    c.beginPath(); c.roundRect(0, 0, W, H, 12); c.fill();
    const px = (x) => W / 2 + x * 0.14;
    const pz = (z) => H / 2 + z * 0.105;
    // Island silhouette along the canyon.
    c.fillStyle = '#2e7d46';
    c.beginPath();
    for (let z = 720; z >= -760; z -= 60) {
      const x = canyonX(z) - 250;
      if (z === 720) c.moveTo(px(x), pz(z)); else c.lineTo(px(x), pz(z));
    }
    for (let z = -760; z <= 720; z += 60) c.lineTo(px(canyonX(z) + 250), pz(z));
    c.closePath(); c.fill();
    // Route line through rings to the drop zone and runway.
    c.strokeStyle = 'rgba(255,210,60,0.8)'; c.lineWidth = 2; c.setLineDash([5, 4]);
    c.beginPath();
    RINGS.forEach((r, i) => { if (i === 0) c.moveTo(px(r.x), pz(r.z)); else c.lineTo(px(r.x), pz(r.z)); });
    c.lineTo(px(DROP_ZONE.x), pz(DROP_ZONE.z));
    c.lineTo(px(RUNWAY.x), pz(RUNWAY.z));
    c.stroke(); c.setLineDash([]);
    RINGS.forEach((r, i) => {
      c.strokeStyle = r.done ? '#57d977' : (m.stage === 'rings' && i === m.ringIndex ? '#ffd23c' : '#bfe6ff');
      c.lineWidth = 2.4;
      c.beginPath(); c.arc(px(r.x), pz(r.z), 5.5, 0, Math.PI * 2); c.stroke();
    });
    c.fillStyle = '#ff7a2f';
    c.beginPath(); c.arc(px(DROP_ZONE.x), pz(DROP_ZONE.z), 5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    c.fillRect(px(RUNWAY.x) - 3, pz(RUNWAY.z) - 11, 6, 22);
    c.font = 'bold 11px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText('RWY 36', px(RUNWAY.x), pz(RUNWAY.z) - 16);
    // Plane arrow.
    c.save();
    c.translate(px(f.pos[0]), pz(f.pos[2]));
    c.rotate(f.heading);
    c.fillStyle = '#ffd23c';
    c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3.5); c.lineTo(-6, 7); c.closePath(); c.fill();
    c.restore();
  }
}
