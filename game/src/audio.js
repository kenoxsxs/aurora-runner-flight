// SUNDRIFT COURIER — synthesised WebAudio: engine growl tied to throttle,
// wind rush tied to airspeed, ring chime, stall warble, touchdown thump.
// No audio files, starts on first key press (browser autoplay rules).
export class FlightAudio {
  constructor() { this.ctx = null; this.muted = false; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Engine: sawtooth + sub oscillator through a lowpass.
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineSub = ctx.createOscillator(); this.engineSub.type = 'square';
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineSub.start();
    // Wind: looping filtered noise.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.wind = ctx.createBufferSource(); this.wind.buffer = buf; this.wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 700; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.0;
    this.wind.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master); this.wind.start();
  }
  update(throttle, speed, stalled) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + throttle * 95 + (stalled ? Math.sin(t * 22) * 6 : 0);
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineSub.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.05 + throttle * 0.10, t, 0.1);
    this.windFilter.frequency.setTargetAtTime(420 + speed * 9, t, 0.15);
    this.windGain.gain.setTargetAtTime(this.muted ? 0 : Math.min(0.16, speed / 700), t, 0.15);
  }
  blip(freq, dur, type = 'sine', gain = 0.22, slide = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur);
  }
  ring() { this.blip(880, 0.28); setTimeout(() => this.blip(1318, 0.4), 90); }
  drop() { this.blip(520, 0.5, 'triangle', 0.2, -320); }
  thump() { this.blip(72, 0.35, 'sine', 0.5, -30); }
  alarm() { this.blip(1180, 0.16, 'square', 0.07); }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}
