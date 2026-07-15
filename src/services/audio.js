export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.context = null;
    this.master = null;
  }

  initialize() {
    if (this.context) {
      this.context.resume();
      return;
    }
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextClass) return;
    this.context = new AudioContextClass();
    this.master = this.context.createGain();
    this.updateSettings(this.settings);
    this.master.connect(this.context.destination);
  }

  updateSettings(settings) {
    this.settings = settings;
    if (this.master) this.master.gain.value = settings.volume * 0.35;
  }

  tone(frequency = 220, duration = 0.08, type = 'sine', volume = 0.08, slide = 0) {
    if (!this.context || !this.settings.volume) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, frequency + slide), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  noise(duration = 0.08, volume = 0.05) {
    if (!this.context || !this.settings.volume) return;
    const length = Math.floor(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    gain.gain.setValueAtTime(volume, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + duration);
    source.connect(gain);
    gain.connect(this.master);
    source.start();
  }

  handle(event) {
    const sounds = {
      shoot: () => this.tone(event.weapon === 'mortar' ? 90 : event.weapon === 'needle' ? 420 : 240, event.weapon === 'mortar' ? 0.18 : 0.05, event.weapon === 'mortar' ? 'sawtooth' : 'triangle', 0.07, event.weapon === 'mortar' ? -45 : 100),
      hit: () => this.noise(0.05, 0.05),
      hurt: () => this.tone(125, 0.2, 'sawtooth', 0.12, -60),
      pickup: () => this.tone(520, 0.06, 'sine', 0.08, 180),
      level: () => [0, 90, 180].forEach((offset, index) => globalThis.setTimeout(() => this.tone(350 + offset, 0.25, 'triangle', 0.09, 120), index * 85)),
      door: () => this.tone(70, 0.4, 'sawtooth', 0.08, -25),
      boss: () => this.tone(55, 0.7, 'sawtooth', 0.12, 25),
      enemyShoot: () => this.tone(100, 0.08, 'square', 0.025, 30),
      telegraph: () => this.tone(70, 0.35, 'sawtooth', 0.06, 100),
      explosion: () => this.noise(0.18, 0.12),
      switch: () => this.tone(240, 0.08, 'triangle', 0.05, 90),
      dodge: () => this.tone(180, 0.1, 'triangle', 0.06, 100),
      reroll: () => this.tone(240, 0.12, 'triangle', 0.07, 200),
    };
    sounds[event.name]?.();
  }
}
