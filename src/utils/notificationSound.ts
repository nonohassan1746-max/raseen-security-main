// Lightweight notification chime synthesizer using Web Audio API (no external audio assets required)
let audioCtxRef: AudioContext | null = null;

export function playNotificationChime(urgent = false): void {
  try {
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtxRef) {
      audioCtxRef = new AudioCtx();
    }
    if (audioCtxRef.state === "suspended") {
      audioCtxRef.resume().catch(() => {});
    }

    const now = audioCtxRef.currentTime;
    const notes = urgent ? [880, 1174.66, 880] : [659.25, 880];

    notes.forEach((freq, idx) => {
      if (!audioCtxRef) return;
      const osc = audioCtxRef.createOscillator();
      const gain = audioCtxRef.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.13);

      gain.gain.setValueAtTime(0.001, now + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(urgent ? 0.14 : 0.09, now + idx * 0.13 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.13 + 0.18);

      osc.connect(gain);
      gain.connect(audioCtxRef.destination);
      osc.start(now + idx * 0.13);
      osc.stop(now + idx * 0.13 + 0.2);
    });
  } catch {
    // Ignore autoplay errors silently when browser blocks audio prior to user gesture
  }
}

export function playChatMessageSound(): void {
  try {
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtxRef) {
      audioCtxRef = new AudioCtx();
    }
    if (audioCtxRef.state === "suspended") {
      audioCtxRef.resume().catch(() => {});
    }

    const now = audioCtxRef.currentTime;
    const notes = [587.33, 880]; // Crisp D5 -> A5 chat chime
    notes.forEach((freq, idx) => {
      if (!audioCtxRef) return;
      const osc = audioCtxRef.createOscillator();
      const gain = audioCtxRef.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.09 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.16);

      osc.connect(gain);
      gain.connect(audioCtxRef.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.18);
    });
  } catch {
    // Ignore autoplay restrictions prior to user gesture
  }
}

