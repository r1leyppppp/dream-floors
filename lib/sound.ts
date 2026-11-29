export type SoundKey = "bell" | "steps" | "wood" | "whisper" | "wind" | "clock";

export const SOUND_LABELS: Record<SoundKey, string> = {
  bell: "一声远处铃响",
  steps: "木地板上的脚步",
  wood: "木制关节的轻响",
  whisper: "贴得很近的低语",
  wind: "穿过门缝的风",
  clock: "缓慢的钟摆",
};

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!context) {
      const ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!ctor) return null;
      context = new ctor();
    }
    if (context.state === "suspended") void context.resume();
    return context;
  } catch {
    return null;
  }
}

function tone(
  ctx: AudioContext,
  type: OscillatorType,
  frequency: number,
  start: number,
  duration: number,
  volume: number,
  endFrequency?: number,
) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.06, duration / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function noise(ctx: AudioContext, start: number, duration: number, volume: number, cutoff: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index += 1) {
    data[index] = (Math.random() * 2 - 1) * (1 - index / data.length);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + duration * 0.25);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(start);
  source.stop(start + duration);
}

export function playDreamSound(key: SoundKey): void {
  const ctx = audio();
  if (!ctx) return;
  const start = ctx.currentTime + 0.03;
  try {
    switch (key) {
      case "bell":
        tone(ctx, "sine", 880, start, 2.4, 0.05);
        tone(ctx, "sine", 1318, start + 0.02, 1.8, 0.025);
        break;
      case "steps":
        for (let index = 0; index < 4; index += 1) noise(ctx, start + index * 0.34, 0.16, 0.06, 420);
        break;
      case "wood":
        for (let index = 0; index < 3; index += 1) {
          tone(ctx, "square", 180 - index * 14, start + index * 0.19, 0.09, 0.035, 120);
        }
        break;
      case "whisper":
        noise(ctx, start, 1.6, 0.045, 1600);
        noise(ctx, start + 0.2, 1.2, 0.03, 2400);
        break;
      case "wind":
        noise(ctx, start, 2.2, 0.05, 700);
        break;
      case "clock":
        tone(ctx, "triangle", 990, start, 0.08, 0.05);
        tone(ctx, "triangle", 990, start + 0.9, 0.08, 0.05);
        break;
    }
  } catch {
    // Audio is an enhancement; a blocked context should not stop the dream.
  }
}

export function isSoundKey(value: string): value is SoundKey {
  return value in SOUND_LABELS;
}
