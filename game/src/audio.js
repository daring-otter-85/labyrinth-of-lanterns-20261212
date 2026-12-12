// Every sound is synthesised live with WebAudio — chimes, a gate's deep bell, a
// soft night pad under it all. No audio files, no network, and nothing plays
// until the player's first click or key press, as browsers require.

export class SoundBank {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
    this.ambient = null;
    this.emberStreak = 0;
  }

  /** Create the context on a user gesture; safe to call again and again. */
  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.context.destination);
    this.startAmbient();
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.context.currentTime, 0.03);
    }
    return this.muted;
  }

  /** One shaped oscillator note: frequency glide, quick attack, soft decay. */
  tone({ freq = 440, end = null, type = 'sine', seconds = 0.25, gain = 0.16, delay = 0 }) {
    if (!this.context || this.muted) return;
    const at = this.context.currentTime + delay;
    const osc = this.context.createOscillator();
    const amp = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), at + seconds);
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(gain, at + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(at);
    osc.stop(at + seconds + 0.05);
  }

  /** A breath of filtered noise, for brambles, recoils and the snuffed flame. */
  noise({ seconds = 0.3, gain = 0.1, from = 1200, to = 300, delay = 0 }) {
    if (!this.context || this.muted) return;
    const at = this.context.currentTime + delay;
    const length = Math.max(1, Math.floor(this.context.sampleRate * seconds));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), at + seconds);
    const amp = this.context.createGain();
    amp.gain.setValueAtTime(gain, at);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    source.connect(filter).connect(amp).connect(this.master);
    source.start(at);
  }

  /** A slow two-oscillator night pad with a wandering filter, kept very quiet. */
  startAmbient() {
    if (!this.context || this.ambient) return;
    const gain = this.context.createGain();
    gain.gain.value = 0.028;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const lfo = this.context.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.context.createGain();
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain).connect(filter.frequency);
    const notes = [110, 164.81, 220];
    const oscillators = notes.map((freq, i) => {
      const osc = this.context.createOscillator();
      osc.type = i === 2 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      osc.detune.value = i * 4 - 4;
      osc.connect(filter);
      osc.start();
      return osc;
    });
    filter.connect(gain).connect(this.master);
    lfo.start();
    this.ambient = { oscillators, lfo, gain };
  }

  /** Play the sound for a world event; unknown events stay silent. */
  play(eventType) {
    if (!this.context || this.muted) return;
    switch (eventType) {
      case 'ember': {
        this.emberStreak = Math.min(this.emberStreak + 1, 12);
        const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
        const note = scale[Math.min(this.emberStreak - 1, scale.length - 1)];
        this.tone({ freq: note, type: 'sine', seconds: 0.32, gain: 0.13 });
        this.tone({ freq: note * 2, type: 'sine', seconds: 0.18, gain: 0.04 });
        break;
      }
      case 'key':
        this.emberStreak = 0;
        [659.25, 830.61, 987.77].forEach((freq, i) => {
          this.tone({ freq, type: 'triangle', seconds: 0.4, gain: 0.15, delay: i * 0.09 });
        });
        break;
      case 'gate':
        this.tone({ freq: 196, end: 196, type: 'sine', seconds: 1.4, gain: 0.22 });
        this.tone({ freq: 294, type: 'sine', seconds: 1.1, gain: 0.12, delay: 0.05 });
        this.tone({ freq: 587.33, type: 'sine', seconds: 0.9, gain: 0.07, delay: 0.12 });
        break;
      case 'locked':
        this.tone({ freq: 140, end: 90, type: 'square', seconds: 0.16, gain: 0.05 });
        this.noise({ seconds: 0.14, gain: 0.05, from: 2400, to: 900 });
        break;
      case 'flask':
        this.tone({ freq: 392, end: 587.33, type: 'sine', seconds: 0.3, gain: 0.12 });
        this.noise({ seconds: 0.22, gain: 0.03, from: 700, to: 1600 });
        break;
      case 'heart':
        this.tone({ freq: 523.25, type: 'triangle', seconds: 0.35, gain: 0.14 });
        this.tone({ freq: 783.99, type: 'triangle', seconds: 0.45, gain: 0.12, delay: 0.12 });
        break;
      case 'hurt':
        this.emberStreak = 0;
        this.tone({ freq: 330, end: 110, type: 'sawtooth', seconds: 0.4, gain: 0.1 });
        this.noise({ seconds: 0.35, gain: 0.09, from: 900, to: 180 });
        break;
      case 'snuffed':
        this.noise({ seconds: 0.7, gain: 0.12, from: 1600, to: 120 });
        this.tone({ freq: 220, end: 55, type: 'sine', seconds: 0.8, gain: 0.1 });
        break;
      case 'low-oil':
        // Two soft warning ticks as the flame begins to gutter.
        this.tone({ freq: 880, type: 'sine', seconds: 0.14, gain: 0.07 });
        this.tone({ freq: 880, type: 'sine', seconds: 0.14, gain: 0.07, delay: 0.22 });
        break;
      case 'path':
        this.tone({ freq: 740, end: 990, type: 'sine', seconds: 0.12, gain: 0.045 });
        break;
      case 'click':
        this.tone({ freq: 660, type: 'triangle', seconds: 0.09, gain: 0.07 });
        break;
      case 'start':
        [392, 523.25, 659.25].forEach((freq, i) => {
          this.tone({ freq, type: 'triangle', seconds: 0.35, gain: 0.11, delay: i * 0.08 });
        });
        break;
      case 'complete':
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          this.tone({ freq, type: 'triangle', seconds: 0.55, gain: 0.14, delay: i * 0.13 });
        });
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51].forEach((freq, i) => {
          this.tone({ freq, type: 'triangle', seconds: 0.7, gain: 0.15, delay: i * 0.16 });
        });
        this.tone({ freq: 261.63, type: 'sine', seconds: 1.8, gain: 0.12, delay: 0.1 });
        break;
      case 'over':
        [392, 329.63, 261.63, 196].forEach((freq, i) => {
          this.tone({ freq, type: 'sine', seconds: 0.6, gain: 0.13, delay: i * 0.22 });
        });
        break;
      default:
        break;
    }
  }
}
