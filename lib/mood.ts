export type MoodKey = "eerie" | "bright" | "cold" | "warm" | "dusk";

export interface MoodTheme {
  key: MoodKey;
  name: string;
  cue: string;
  bg: string;
  surface: string;
  fg: string;
  muted: string;
  accent: string;
  onAccent: string;
  border: string;
  glow: string;
  scrim: string;
  filter: string;
  ambient: string;
  placeholderTop: string;
  placeholderBottom: string;
  motion: number;
}

const THEMES: Record<MoodKey, MoodTheme> = {
  eerie: {
    key: "eerie",
    name: "烛光旧木",
    cue: "昏暗、旧木、不稳定的光源",
    bg: "#0e0b09",
    surface: "#1a1511",
    fg: "#e9ddc8",
    muted: "#a6937d",
    accent: "#c9a063",
    onAccent: "#1a130c",
    border: "#3a3027",
    glow: "rgba(201, 160, 99, 0.17)",
    scrim: "rgba(7, 6, 5, 0.78)",
    filter: "saturate(0.82) contrast(1.03) brightness(0.93)",
    ambient:
      "radial-gradient(ellipse 72% 48% at 50% 0%, rgba(201, 160, 99, 0.2), transparent 66%), radial-gradient(ellipse 50% 42% at 12% 82%, rgba(78, 103, 104, 0.13), transparent 72%)",
    placeholderTop: "#18130f",
    placeholderBottom: "#0b0907",
    motion: 720,
  },
  bright: {
    key: "bright",
    name: "白昼开阔",
    cue: "明亮、开阔、影子很短",
    bg: "#ece5d6",
    surface: "#f7f2e6",
    fg: "#242019",
    muted: "#68604f",
    accent: "#95551f",
    onAccent: "#fff8ec",
    border: "#cbbfa9",
    glow: "rgba(255, 246, 220, 0.72)",
    scrim: "rgba(34, 27, 17, 0.46)",
    filter: "saturate(1.06) contrast(0.98) brightness(1.08)",
    ambient:
      "radial-gradient(ellipse 78% 58% at 50% 0%, rgba(255, 249, 229, 0.96), transparent 72%), radial-gradient(ellipse 48% 42% at 82% 74%, rgba(217, 177, 117, 0.28), transparent 74%)",
    placeholderTop: "#f7efdd",
    placeholderBottom: "#e4dac6",
    motion: 480,
  },
  cold: {
    key: "cold",
    name: "冷雾站台",
    cue: "冷清、朦胧、声音被压低",
    bg: "#0a1015",
    surface: "#121b22",
    fg: "#e3edf0",
    muted: "#97abb4",
    accent: "#a9cbd5",
    onAccent: "#07141a",
    border: "#27404a",
    glow: "rgba(169, 203, 213, 0.16)",
    scrim: "rgba(5, 10, 14, 0.72)",
    filter: "saturate(0.7) contrast(0.98) brightness(1.01)",
    ambient:
      "radial-gradient(ellipse 70% 44% at 50% 0%, rgba(169, 203, 213, 0.17), transparent 68%), radial-gradient(ellipse 60% 50% at 50% 100%, rgba(38, 66, 78, 0.34), transparent 72%)",
    placeholderTop: "#111a21",
    placeholderBottom: "#080d12",
    motion: 820,
  },
  warm: {
    key: "warm",
    name: "暖光房间",
    cue: "温暖、柔软、有点不真实",
    bg: "#17100b",
    surface: "#241912",
    fg: "#f3e3cd",
    muted: "#b9a087",
    accent: "#e0a565",
    onAccent: "#241207",
    border: "#463226",
    glow: "rgba(224, 165, 101, 0.21)",
    scrim: "rgba(12, 7, 4, 0.7)",
    filter: "saturate(1.05) brightness(1.04)",
    ambient:
      "radial-gradient(ellipse 72% 50% at 50% 0%, rgba(224, 165, 101, 0.22), transparent 68%), radial-gradient(ellipse 48% 40% at 88% 76%, rgba(168, 91, 52, 0.16), transparent 72%)",
    placeholderTop: "#21150e",
    placeholderBottom: "#0f0a07",
    motion: 620,
  },
  dusk: {
    key: "dusk",
    name: "安静过渡",
    cue: "克制、微暗、光线跟着梦走",
    bg: "#0f1110",
    surface: "#181d1a",
    fg: "#e6e3d6",
    muted: "#9ca39a",
    accent: "#c2b183",
    onAccent: "#15130c",
    border: "#303832",
    glow: "rgba(194, 177, 131, 0.15)",
    scrim: "rgba(6, 8, 7, 0.74)",
    filter: "saturate(0.86) brightness(0.99)",
    ambient:
      "radial-gradient(ellipse 68% 46% at 50% 0%, rgba(194, 177, 131, 0.16), transparent 68%), radial-gradient(ellipse 52% 42% at 18% 78%, rgba(76, 105, 108, 0.12), transparent 72%)",
    placeholderTop: "#151815",
    placeholderBottom: "#0b0d0c",
    motion: 650,
  },
};

const KEYWORDS: Array<{ key: MoodKey; words: Array<[string, number]> }> = [
  {
    key: "bright",
    words: [
      ["白昼", 8],
      ["白天", 8],
      ["明亮", 7],
      ["阳光", 6],
      ["太阳", 5],
      ["晴朗", 6],
      ["晴", 4],
      ["操场", 5],
      ["开阔", 5],
      ["耀眼", 5],
      ["刺眼", 4],
      ["放学", 3],
      ["蓝天", 4],
      ["白云", 3],
      ["夏日", 3],
      ["午后", 2],
    ],
  },
  {
    key: "cold",
    words: [
      ["雪", 8],
      ["冬", 6],
      ["冷", 6],
      ["雾", 6],
      ["车站", 5],
      ["站台", 5],
      ["雨", 4],
      ["潮湿", 4],
      ["朦胧", 5],
      ["灰", 3],
      ["冰", 5],
      ["风", 2],
      ["末班", 3],
      ["空荡", 3],
    ],
  },
  {
    key: "eerie",
    words: [
      ["阴森", 8],
      ["阴", 3],
      ["木", 4],
      ["旧", 3],
      ["镜", 4],
      ["烛", 5],
      ["黑", 4],
      ["暗", 4],
      ["屋", 2],
      ["潮", 3],
      ["腐", 5],
      ["夜", 2],
      ["影", 2],
      ["关节", 3],
      ["老楼", 4],
    ],
  },
  {
    key: "warm",
    words: [
      ["温暖", 7],
      ["暖", 6],
      ["橙", 5],
      ["黄", 3],
      ["灯", 3],
      ["家", 3],
      ["怀旧", 5],
      ["温柔", 5],
      ["厨房", 4],
      ["晚霞", 5],
      ["夏夜", 3],
      ["柔软", 4],
      ["不真实", 1],
    ],
  },
  {
    key: "dusk",
    words: [
      ["安静", 4],
      ["寂静", 4],
      ["梦", 2],
      ["空旷", 3],
      ["过渡", 3],
      ["说不清", 2],
    ],
  },
];

export function moodTheme(text: string | undefined | null): MoodTheme {
  const value = (text ?? "").trim();
  if (!value) return THEMES.dusk;
  const scores: Record<MoodKey, number> = { eerie: 0, bright: 0, cold: 0, warm: 0, dusk: 0 };
  for (const group of KEYWORDS) {
    for (const [word, weight] of group.words) {
      if (value.includes(word)) scores[group.key] += weight;
    }
  }
  const winner = (Object.keys(scores) as MoodKey[]).reduce((best, key) =>
    scores[key] > scores[best] ? key : best,
  );
  return scores[winner] > 0 ? THEMES[winner] : THEMES.dusk;
}

export function moodVars(theme: MoodTheme): Record<string, string> {
  return {
    "--site-bg": theme.bg,
    "--site-fg": theme.fg,
    "--site-muted": theme.muted,
    "--site-accent": theme.accent,
    "--site-on-accent": theme.onAccent,
    "--site-surface": theme.surface,
    "--site-border": theme.border,
    "--background": theme.bg,
    "--foreground": theme.fg,
    "--card": theme.surface,
    "--card-foreground": theme.fg,
    "--popover": theme.surface,
    "--popover-foreground": theme.fg,
    "--primary": theme.accent,
    "--primary-foreground": theme.onAccent,
    "--secondary": theme.surface,
    "--secondary-foreground": theme.fg,
    "--muted": theme.surface,
    "--muted-foreground": theme.muted,
    "--accent": theme.surface,
    "--accent-foreground": theme.fg,
    "--border": theme.border,
    "--input": theme.border,
    "--ring": theme.accent,
    "--floor-bg": theme.bg,
    "--floor-surface": theme.surface,
    "--floor-fg": theme.fg,
    "--floor-muted": theme.muted,
    "--floor-accent": theme.accent,
    "--floor-border": theme.border,
    "--floor-glow": theme.glow,
    "--floor-art-scrim": theme.scrim,
    "--floor-art-filter": theme.filter,
    "--floor-ambient": theme.ambient,
    "--floor-placeholder-top": theme.placeholderTop,
    "--floor-placeholder-bottom": theme.placeholderBottom,
    "--floor-motion": `${theme.motion}ms`,
  };
}
