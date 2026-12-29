// Lightweight Web Audio API sound effects
class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('g3d_muted') === '1';
  }
  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  toggle() {
    this.muted = !this.muted;
    localStorage.setItem('g3d_muted', this.muted ? '1' : '0');
    if (!this.muted) this.click();
    return this.muted;
  }
  tone(freq, dur = 0.08, type = 'triangle', vol = 0.06, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  click() { this.tone(540, 0.045, 'triangle', 0.05); }
  interact() { this.tone(480, 0.06, 'sine', 0.06); this.tone(720, 0.09, 'sine', 0.05, 0.05); }
  cash() { this.tone(880, 0.08, 'triangle', 0.07); this.tone(1175, 0.14, 'triangle', 0.08, 0.06); }
  loss() { this.tone(240, 0.13, 'sawtooth', 0.05); this.tone(175, 0.16, 'sawtooth', 0.05, 0.09); }
  siren() { this.tone(620, 0.15, 'sawtooth', 0.045); this.tone(880, 0.16, 'sawtooth', 0.045, 0.14); }
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.07, i * 0.08)); }
}

export const sfx = new SoundFX();
