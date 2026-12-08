// All sounds are synthesised with WebAudio at run time: a kick thump, the referee's
// whistle, a crowd cheer made of filtered noise, and UI clicks. No audio files, no
// network. The context is created on the first user gesture; before that every call
// is a silent no-op, so staged screenshots stay quiet.

export function createSoundBoard() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch {
      return false;
    }
    return true;
  }

  /** Call from a key or pointer handler so the browser allows sound. */
  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(freq, dur, type, gainValue, slideTo) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gainValue, filterFreq, filterType) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = filterType || 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = context.createGain();
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + dur + 0.02);
  }

  /** A boot hitting the ball: low thump plus a short noise burst. */
  function playKick(power) {
    const p = Math.min(1, Math.max(0.2, power || 0.6));
    tone(140, 0.09, 'sine', 0.5 * p, 55);
    noise(0.06, 0.25 * p, 900, 'lowpass');
  }

  /** The referee's whistle: one blast, or three short blasts for full time. */
  function playWhistle(kind) {
    const blasts = kind === 'full' ? [0.22, 0.22, 0.55] : kind === 'half' ? [0.3, 0.3] : [0.35];
    let at = 0;
    for (const dur of blasts) {
      window.setTimeout(() => tone(2350, dur, 'square', 0.12, 2100), at * 1000);
      at += dur + 0.09;
    }
  }

  /** A crowd roar that swells and fades after a goal. */
  function playCheer() {
    noise(2.4, 0.5, 1100, 'bandpass');
    noise(1.6, 0.28, 2400, 'highpass');
  }

  /** A soft bounce when the ball hits the ground hard. */
  function playBounce() {
    noise(0.05, 0.12, 500, 'lowpass');
  }

  function playClick() {
    tone(660, 0.06, 'triangle', 0.18);
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return { unlock, playKick, playWhistle, playCheer, playBounce, playClick, toggleMute };
}
