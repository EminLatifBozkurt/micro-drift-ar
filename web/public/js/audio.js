// Prosedürel Web Audio SFX ve Sürekli Dinamik Motor Sesi

export class AudioManager {
  constructor() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.engineGain) {
      this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  ensureEngine() {
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (!this.engineOsc) {
      this.engineOsc = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      this.engineOsc.type = 'triangle';
      this.engineOsc.frequency.value = 65;
      this.engineGain.gain.value = 0.0001;
      this.engineOsc.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
    }
  }

  updateEngine(speedVal, active) {
    if (!this.engineOsc || !this.engineGain) return;
    const freq = 65 + speedVal * 18;
    const gain = (!this.muted && active) ? Math.min(0.06, 0.015 + speedVal * 0.004) : 0.0001;
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.06);
    this.engineGain.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.08);
  }

  playTone(freq, duration, type = 'sawtooth', vol = 0.08) {
    if (this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), this.ctx.currentTime + duration);
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }
}
