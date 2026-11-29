import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  DoorOpen,
  GitBranch,
  Lightbulb,
  Link2,
  LoaderCircle,
  MapPin,
  MoonStar,
  PenLine,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { SceneArt } from "./SceneArt";
import { ChoiceList, ChoiceOverlay, useNarrowViewport } from "./ChoiceOverlay";
import { ClearRecordsDialog } from "./ClearRecordsDialog";
import { clearProgress, fetchFloor, fetchProgress, saveProgress } from "@/lib/api";
import { moodTheme, moodVars } from "@/lib/mood";
import { isSoundKey, playDreamSound, SOUND_LABELS } from "@/lib/sound";
import type {
  AchievementUnlock,
  Choice,
  ChoiceRecord,
  FloorRecord,
  Linkage,
  PlayContext,
  Scene,
} from "@/lib/types";

interface DreamPlayerProps {
  floor: FloorRecord;
  play: PlayContext;
  canEdit: boolean;
  exitLabel: string;
  onExit: () => void;
  onEdit: () => void;
}

function noticeRecord(record: ChoiceRecord | null): ChoiceRecord | null {
  return record;
}

export function DreamPlayer({ floor, play, canEdit, exitLabel, onExit, onEdit }: DreamPlayerProps) {
  const content = floor.content;
  const firstSceneId = content.scenes[0]?.id ?? "";
  const [sceneId, setSceneId] = useState(firstSceneId);
  const [history, setHistory] = useState<ChoiceRecord[]>([]);
  const [notice, setNotice] = useState<ChoiceRecord | null>(null);
  const [storedCount, setStoredCount] = useState(0);
  const [loadingProgress, setLoadingProgress] = useState(true);
  const [progressError, setProgressError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState("");
  const [liveLinkages, setLiveLinkages] = useState<Linkage[] | null>(null);
  const [unlockedNow, setUnlockedNow] = useState<AchievementUnlock[]>([]);
  const loadedRef = useRef(false);
  const narrow = useNarrowViewport();
  const linkages = liveLinkages ?? play.linkages;

  const scene = content.scenes.find((item) => item.id === sceneId) ?? content.scenes[0];
  const sceneIndex = content.scenes.findIndex((item) => item.id === scene?.id);
  const theme = moodTheme(content.mood || content.visualBible);
  const themeStyle = moodVars(theme) as CSSProperties;

  useEffect(() => {
    let cancelled = false;
    fetchProgress(floor.id)
      .then((records) => {
        if (cancelled) return;
        const valid = records.filter((record) => content.scenes.some((item) => item.id === record.sceneId));
        setHistory(valid);
        setStoredCount(valid.length);
        const last = valid[valid.length - 1];
        if (last && content.scenes.some((item) => item.id === last.next)) setSceneId(last.next);
        loadedRef.current = true;
      })
      .catch((error) => {
        if (cancelled) return;
        setProgressError(error instanceof Error ? error.message : "没有读到之前的进度。");
      })
      .finally(() => {
        if (!cancelled) setLoadingProgress(false);
      });
    return () => {
      cancelled = true;
    };
  }, [floor.id, content.scenes]);

  const triggerMet = useMemo(() => {
    return (link: Linkage): boolean => {
      if (link.triggerFloorId === floor.id) {
        return history.some(
          (record) => record.sceneId === link.triggerSceneId && record.choiceId === link.triggerChoiceId,
        );
      }
      const records = play.progressByFloor[link.triggerFloorId] ?? [];
      return records.some(
        (record) => record.sceneId === link.triggerSceneId && record.choiceId === link.triggerChoiceId,
      );
    };
  }, [floor.id, history, play.progressByFloor]);

  const activeLinkages = useMemo(() => {
    if (!scene) return [] as Linkage[];
    return linkages.filter(
      (link) => link.targetFloorId === floor.id && link.targetSceneId === scene.id && triggerMet(link),
    );
  }, [linkages, floor.id, scene, triggerMet]);

  const extraChoices = useMemo<Choice[]>(() => {
    const ids = new Set(content.scenes.map((item) => item.id));
    return activeLinkages
      .filter((link) => link.effect.type === "choice")
      .map((link) => ({
        id: `link-${link.id}`,
        label: link.effect.choiceLabel || "做一件本来不会做的事",
        consequence: link.effect.choiceConsequence || "另一层的梦把这一步接了下去。",
        next: link.effect.choiceNext || "",
        adapted: true,
        clue: link.effect.choiceClue,
        ...(link.effect.choiceX !== undefined && link.effect.choiceY !== undefined
          ? { x: link.effect.choiceX, y: link.effect.choiceY }
          : {}),
      }))
      .filter((choice) => ids.has(choice.next));
  }, [activeLinkages, content.scenes]);

  const extraLines = activeLinkages
    .filter((link) => link.effect.type === "line" && link.effect.text)
    .map((link) => ({ id: link.id, text: link.effect.text as string, note: link.note }));

  const soundKey = activeLinkages
    .filter((link) => link.effect.type === "sound")
    .map((link) => link.effect.sound || "bell")
    .filter(isSoundKey)
    .join("|");

  const imageOverride = activeLinkages
    .filter((link) => link.effect.type === "image")
    .map((link) => link.effect.imageKey)
    .filter((key): key is string => Boolean(key))
    .map((key) => content.images[key])
    .filter(Boolean)
    .pop();

  const image = imageOverride ?? content.images[scene?.imageKey ?? ""] ?? Object.values(content.images)[0];
  const soundEffects = soundKey ? soundKey.split("|") : [];

  useEffect(() => {
    for (const key of soundEffects) {
      if (isSoundKey(key)) playDreamSound(key);
    }
    // Sound should fire once per scene and once per new effect set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene?.id, soundKey]);

  const choices: Choice[] = scene ? [...scene.choices, ...extraChoices] : [];
  const isEnding = choices.length === 0;

  function persist(records: ChoiceRecord[]) {
    setStoredCount(records.length);
    saveProgress(floor.id, records)
      .then(async ({ achievements }) => {
        if (achievements.length > 0) {
          setUnlockedNow((current) => {
            const seen = new Set(current.map((item) => `${item.buildingId}:${item.achievementId}`));
            return [
              ...current,
              ...achievements.filter((item) => !seen.has(`${item.buildingId}:${item.achievementId}`)),
            ];
          });
        }
        const refreshed = await fetchFloor(floor.id);
        setLiveLinkages(refreshed.play.linkages);
      })
      .catch((error) => {
        setProgressError(error instanceof Error ? error.message : "这一步没有记到服务端。");
      });
  }

  function choose(choiceId: string) {
    if (!scene) return;
    const choice = choices.find((item) => item.id === choiceId);
    if (!choice) return;
    if (!content.scenes.some((item) => item.id === choice.next)) {
      setProgressError("这个选择还没有接上下一幕，作者可能正在修改。");
      return;
    }
    const record: ChoiceRecord = {
      sceneId: scene.id,
      sceneTitle: scene.title,
      choiceId: choice.id,
      label: choice.label,
      consequence: choice.consequence,
      next: choice.next,
      at: new Date().toISOString(),
      ...(choice.clue ? { clue: choice.clue } : {}),
    };
    const nextHistory = [...history, record];
    setHistory(nextHistory);
    persist(nextHistory);
    setNotice(noticeRecord(record));
    setSceneId(choice.next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function rewindTo(record: ChoiceRecord) {
    const index = history.findIndex((item) => item.at === record.at && item.choiceId === record.choiceId);
    const next = index >= 0 ? history.slice(0, index) : history;
    setSceneId(record.sceneId);
    setHistory(next);
    setNotice(null);
    persist(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function restart() {
    setSceneId(firstSceneId);
    setHistory([]);
    setNotice(null);
    persist([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function confirmClear() {
    setClearing(true);
    setClearError(null);
    try {
      await clearProgress(floor.id);
      const refreshed = await fetchFloor(floor.id);
      setLiveLinkages(refreshed.play.linkages);
      setHistory([]);
      setStoredCount(0);
      setNotice(null);
      setSceneId(firstSceneId);
      setDialogOpen(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setClearError(error instanceof Error ? error.message : "记录没有清空，请再试一次。");
    } finally {
      setClearing(false);
    }
  }

  async function copyShareLink() {
    const url = `${window.location.origin}${window.location.pathname}#floor=${floor.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareNotice("分享链接已复制");
    } catch {
      window.location.hash = `floor=${floor.id}`;
      setShareNotice("当前地址已经是分享链接，可从地址栏复制");
    }
    window.setTimeout(() => setShareNotice(""), 4000);
  }

  if (!scene) return null;

  const decisionPoints = history.filter((record) => {
    const source = content.scenes.find((item) => item.id === record.sceneId);
    return source && source.choices.length > 0;
  });
  const lastDecision = decisionPoints[decisionPoints.length - 1];
  const clues = Array.from(new Set(history.map((record) => record.clue).filter((clue): clue is string => Boolean(clue))));
  const linkedFloorName = (floorId: string) =>
    play.floors.find((item) => item.id === floorId)?.title ?? "另一层";

  const outgoingLinkages = useMemo(() => {
    const seen = new Set<string>();
    return linkages.filter((link) => {
      if (link.targetFloorId === floor.id) return false;
      if (seen.has(link.id)) return false;
      const hit = history.some(
        (record) => record.sceneId === link.triggerSceneId && record.choiceId === link.triggerChoiceId,
      );
      if (hit) seen.add(link.id);
      return hit;
    });
  }, [linkages, floor.id, history]);
  const outgoingChoiceLinks = outgoingLinkages.filter((link) => link.effect.type === "choice");
  const nextOutgoingTitle = outgoingChoiceLinks[0]
    ? linkedFloorName(outgoingChoiceLinks[0].targetFloorId)
    : "";

  function linkageEffect(link: Linkage): string {
    if (link.note) return link.note;
    switch (link.effect.type) {
      case "image":
        return "另一层的一幕换成了新的画面";
      case "line":
        return link.effect.text ? `多了一句「${link.effect.text.slice(0, 26)}…」` : "多了一段补写";
      case "sound":
        return "另一层多了一段声音";
      case "choice":
        return link.effect.choiceLabel ? `多了一个选择「${link.effect.choiceLabel}」` : "多了一个原本不会出现的选择";
    }
  }

  return (
    <div className={`floor-theme floor-theme-${theme.key}`} style={themeStyle} data-mood={theme.key}>
      <div className="floor-ambient" aria-hidden="true" />
      <main className="relative z-10 mx-auto w-full max-w-[1180px] px-4 pb-20 pt-5 sm:px-8 sm:pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--site-muted)] transition hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              {exitLabel}
            </button>
            <span className="h-3 w-px bg-border" aria-hidden="true" />
            <span className="text-[10px] tracking-[0.2em] text-[var(--site-muted)]">
              FLOOR {String(floor.slot).padStart(2, "0")} · {content.title}
            </span>
            <span className="hidden text-[10px] tracking-[0.14em] sm:inline" style={{ color: theme.accent }}>
              氛围 · {theme.name}
            </span>
          </div>
          <div className="flex items-center gap-4">
            {shareNotice ? (
              <span className="text-[10px] text-[var(--site-accent)]">{shareNotice}</span>
            ) : null}
            {floor.status === "approved" || canEdit ? (
              <button
                type="button"
                onClick={() => void copyShareLink()}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--site-muted)] transition hover:text-foreground"
              >
                <Link2 className="size-3.5" aria-hidden="true" />
                复制分享链接
              </button>
            ) : null}
            <span className="hidden items-center gap-1.5 text-[10px] text-[var(--site-muted)] sm:inline-flex">
              <MapPin className="size-3" aria-hidden="true" />
              {loadingProgress ? "读取进度…" : `已记录 ${storedCount} 个选择`}
            </span>
            {canEdit ? (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--site-muted)] transition hover:text-foreground"
              >
                <PenLine className="size-3.5" aria-hidden="true" />
                编辑这一层
              </button>
            ) : null}
          </div>
        </div>

        {!canEdit ? (
          <p className="mt-3 text-[10px] text-[var(--site-muted)]">
            作者 · {floor.authorName} · 你的选择只记在这栋楼的你名下，不会改动作者的梦。
          </p>
        ) : null}

        {progressError ? (
          <p role="alert" className="mt-3 rounded-[var(--site-radius)] border border-[#7d4a3b] bg-[#2a1712] px-3 py-2 text-[11px] leading-5 text-[#f1d7c9]">
            {progressError}
          </p>
        ) : null}

        {unlockedNow.length > 0 ? (
          <div className="mt-4 rounded-[var(--site-radius)] border border-[var(--site-accent)] bg-[var(--site-surface)] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <p className="eyebrow flex items-center gap-2">
                <Sparkles className="size-3.5 text-[var(--site-accent)]" aria-hidden="true" />
                Achievement · 成就解锁
              </p>
              <button
                type="button"
                onClick={() => setUnlockedNow([])}
                className="text-[10px] text-[var(--site-muted)] transition hover:text-foreground"
              >
                收起
              </button>
            </div>
            <ul className="mt-2 space-y-2">
              {unlockedNow.map((item) => (
                <li key={`${item.buildingId}-${item.achievementId}`} className="flex items-start gap-2 text-sm">
                  <span className="text-base leading-6" aria-hidden="true">{item.icon}</span>
                  <span>
                    <span className="font-semibold text-foreground">{item.name}</span>
                    <span className="ml-1 text-xs text-[var(--site-muted)]">{item.description}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {isEnding ? (
          <section className="mt-6 pb-6">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--site-border)] pb-4">
              <div>
                <p className="eyebrow flex items-center gap-2">
                  <MoonStar className="size-3.5" aria-hidden="true" />
                  Dream wake · 梦醒
                </p>
                <p className="body-6 mt-2 text-[var(--site-muted)]">
                  这一趟走到这里，灯慢慢灭下去。下面是走这一条路留下的东西。
                </p>
              </div>
              <span className="chip">结局 · {scene.title}</span>
            </div>

            <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
              <div className="min-w-0">
                <div className="scene-stage">
                  <SceneArt image={image} title={scene.title} />
                </div>
                <p className="eyebrow mt-6">Ending · 这一趟的结尾</p>
                <h1 className="heading-2 mt-3">{scene.title}</h1>
                <p className="body-1 mt-4 max-w-[680px] whitespace-pre-wrap font-serif text-[var(--site-fg)]">
                  {scene.text}
                </p>

                {extraLines.map((line) => (
                  <p
                    key={line.id}
                    className="mt-4 flex gap-2 border-l-2 border-[var(--site-accent)] pl-4 font-serif text-sm leading-7 text-[var(--site-fg)]"
                  >
                    <Link2 className="mt-1.5 size-3.5 shrink-0 text-[var(--site-accent)]" aria-hidden="true" />
                    {line.text}
                  </p>
                ))}

                {outgoingChoiceLinks.length > 0 ? (
                  <div className="mt-6 rounded-[var(--site-radius)] border border-[var(--site-accent)]/50 bg-[var(--site-surface)]/60 p-4">
                    <p className="caption-3 tracking-[0.2em] text-[var(--site-accent)]">带出了什么</p>
                    <p className="body-6 mt-2 font-serif text-[var(--site-fg)]">
                      这一趟带出了
                      {outgoingChoiceLinks.map((link, index) => (
                        <span key={link.id}>
                          {index > 0 ? "、" : ""}「
                          {link.effect.choiceClue || link.effect.choiceLabel || "一样东西"}」
                        </span>
                      ))}
                      。回到电梯，进入《{nextOutgoingTitle}》，那里会多出一个这次才有的选择。
                    </p>
                    <button type="button" onClick={onExit} className="btn btn-primary btn-sm mt-3">
                      <DoorOpen className="size-3.5" aria-hidden="true" />
                      回到电梯，去《{nextOutgoingTitle}》
                    </button>
                  </div>
                ) : null}

                <div className="panel mt-8 p-5">
                  <p className="caption-3 tracking-[0.2em] text-[var(--site-accent)]">梦醒之后</p>
                  <p className="body-6 mt-2 text-[var(--site-muted)]">
                    这一场梦停在这里。可以回到电梯换一层，或者从上一次分岔点重走，把另一条路的线索带回来。
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={onExit} className="btn btn-primary btn-sm">
                      <DoorOpen className="size-3.5" aria-hidden="true" />
                      回到电梯
                    </button>
                    <button type="button" onClick={restart} className="btn btn-secondary btn-sm">
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      重走这一层
                    </button>
                    {lastDecision ? (
                      <button type="button" onClick={() => rewindTo(lastDecision)} className="btn btn-secondary btn-sm">
                        <GitBranch className="size-3.5" aria-hidden="true" />
                        回到上一个分岔点
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              <aside className="space-y-4">
                <div className="panel p-4">
                  <p className="caption-3 tracking-[0.2em] text-[var(--site-muted)]">这一趟改变了什么</p>
                  {history.length > 0 ? (
                    <ol className="mt-4 space-y-4">
                      {history.map((record, index) => (
                        <li key={`${record.at}-${record.choiceId}-wake`} className="relative pl-5">
                          <span
                            className={`absolute left-0 top-1.5 size-1.5 rounded-full ${
                              index === history.length - 1 ? "bg-[var(--site-accent)]" : "bg-[var(--site-border)]"
                            }`}
                            aria-hidden="true"
                          />
                          <p className="caption-5 text-[var(--site-muted)]">
                            {String(index + 1).padStart(2, "0")} · {record.sceneTitle}
                          </p>
                          <p className="title-4 mt-1 font-serif">{record.label}</p>
                          <p className="body-6 mt-1 text-[var(--site-muted)]">{record.consequence}</p>
                          {record.clue ? (
                            <p className="chip chip-accent mt-2 inline-flex">
                              <Lightbulb className="size-2.5" aria-hidden="true" />
                              {record.clue}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="body-6 mt-3 text-[var(--site-muted)]">这一趟没有做出选择，只是走到了门口。</p>
                  )}
                </div>

                <div className="panel p-4">
                  <p className="flex items-center gap-2 caption-3 tracking-[0.2em] text-[var(--site-muted)]">
                    <Lightbulb className="size-3" aria-hidden="true" />
                    留下的线索
                  </p>
                  {clues.length > 0 ? (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {clues.map((clue) => (
                        <li key={clue} className="chip chip-accent">
                          「{clue}」
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="body-6 mt-3 text-[var(--site-muted)]">
                      这一条路没有留下可以带走的线索。换一条分支，可能会看见别的东西。
                    </p>
                  )}
                </div>

                <div className="panel p-4">
                  <p className="flex items-center gap-2 caption-3 tracking-[0.2em] text-[var(--site-muted)]">
                    <Link2 className="size-3" aria-hidden="true" />
                    对别的梦的影响
                  </p>
                  {outgoingLinkages.length > 0 ? (
                    <ul className="mt-3 space-y-3">
                      {outgoingLinkages.map((link) => (
                        <li key={link.id}>
                          <p className="title-4 flex items-center gap-1.5">
                            <span className="size-1.5 rounded-full bg-[var(--site-accent)]" aria-hidden="true" />
                            {linkedFloorName(link.targetFloorId)}
                          </p>
                          <p className="body-6 mt-1 text-[var(--site-muted)]">{linkageEffect(link)}</p>
                          <p className="caption-5 mt-1 text-[var(--site-muted)]">
                            回到电梯，进入这一层时会带着这次的改变。
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="body-6 mt-3 text-[var(--site-muted)]">
                      这条路没有触发别的楼层。换一条分支，可能会改变另一层的某一幕。
                    </p>
                  )}
                </div>

                {activeLinkages.length > 0 ? (
                  <div className="panel p-4">
                    <p className="flex items-center gap-2 caption-3 tracking-[0.2em] text-[var(--site-accent)]">
                      <Link2 className="size-3" aria-hidden="true" />
                      这一幕受别层影响
                    </p>
                    <ul className="body-6 mt-3 space-y-2 text-[var(--site-muted)]">
                      {activeLinkages.map((link) => (
                        <li key={link.id}>
                          {link.note || `${linkedFloorName(link.triggerFloorId)}的选择改变了这一幕`}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </aside>
            </div>
          </section>
        ) : (
          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_250px]">
            <div className="scene-stage min-w-0" key={scene.id}>
              <SceneArt
                image={image}
                title={scene.title}
                overlay={
                  narrow ? undefined : (
                    <ChoiceOverlay
                      choices={choices.map((choice) => ({ id: choice.id, label: choice.label, x: choice.x, y: choice.y }))}
                      onPick={choose}
                    />
                  )
                }
              />

              {narrow ? (
                <ChoiceList
                  choices={choices.map((choice) => ({ id: choice.id, label: choice.label }))}
                  onPick={choose}
                />
              ) : null}

              <div className="mt-5 flex flex-wrap items-center gap-2 text-[10px] tracking-[0.16em] text-[var(--site-muted)]">
                <span>
                  SCENE {String(sceneIndex + 1).padStart(2, "0")} / {String(content.scenes.length).padStart(2, "0")}
                </span>
                <span aria-hidden="true">·</span>
                <span className={scene.adapted ? "text-[var(--site-accent)]" : ""}>
                  {scene.adapted ? "游戏改编" : "原梦场景"}
                </span>
                {soundEffects.length > 0 ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[var(--site-accent)]">
                      <Volume2 className="size-3" aria-hidden="true" />
                      声音跟着这一幕
                    </span>
                  </>
                ) : null}
              </div>

              <h1 className="mt-2 font-serif text-3xl leading-tight text-foreground sm:text-4xl">{scene.title}</h1>

              {notice ? (
                <div className="mt-4 rounded-[var(--site-radius)] border border-[var(--site-accent)]/45 bg-[var(--site-surface)]/55 px-4 py-3" aria-live="polite">
                  <p className="text-[9px] tracking-[0.2em] text-[var(--site-accent)]">
                    刚才「{notice.label}」
                  </p>
                  <p className="mt-1.5 font-serif text-sm leading-7 text-[var(--site-fg)]">{notice.consequence}</p>
                  {notice.clue ? (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-[var(--site-accent)]">
                      <Lightbulb className="size-3" aria-hidden="true" />
                      带走线索：{notice.clue}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <p className="mt-4 whitespace-pre-wrap font-serif text-base leading-8 text-[var(--site-fg)] sm:text-lg sm:leading-9">
                {scene.text}
              </p>

              {extraLines.map((line) => (
                <p
                  key={line.id}
                  className="mt-4 flex gap-2 border-l border-[var(--site-accent)]/60 pl-4 font-serif text-sm leading-7 text-[var(--site-fg)]"
                >
                  <Link2 className="mt-1.5 size-3.5 shrink-0 text-[var(--site-accent)]" aria-hidden="true" />
                  {line.text}
                </p>
              ))}

              <p className="mt-5 flex items-center gap-1.5 text-[10px] text-[var(--site-muted)]">
                <Sparkles className="size-3" aria-hidden="true" />
                {narrow
                  ? "选项列在画面下方。点一下，就会直接走进下一幕，后果写在接下来这一幕里。"
                  : "选项浮在画面里。点一下，就会直接走进下一幕，后果写在接下来这一幕里。"}
              </p>
            </div>

            <aside className="space-y-5">
              <div className="rounded-[var(--site-radius)] border border-border bg-[var(--site-surface)]/30 p-4">
                <p className="text-[10px] tracking-[0.2em] text-[var(--site-muted)]">THIS RUN · 这一趟</p>
                <ol className="mt-3 space-y-2">
                  {history.map((record, index) => {
                    const isLast = index === history.length - 1;
                    return (
                      <li key={`${record.at}-${record.choiceId}`} className="flex gap-2 text-[11px] leading-5">
                        <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${isLast ? "bg-[var(--site-accent)]" : "bg-border"}`} />
                        <span className="min-w-0">
                          <span className="block text-[var(--site-muted)]">{record.sceneTitle}</span>
                          <span className="block text-foreground">{record.label}</span>
                          {record.clue ? (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[9px] text-[var(--site-accent)]">
                              <Lightbulb className="size-2.5" aria-hidden="true" />
                              {record.clue}
                            </span>
                          ) : null}
                        </span>
                      </li>
                    );
                  })}
                  {history.length === 0 && !loadingProgress ? (
                    <li className="text-[11px] leading-5 text-[var(--site-muted)]">还没有做选择。</li>
                  ) : null}
                </ol>
                {loadingProgress ? (
                  <p className="mt-3 flex items-center gap-1.5 text-[10px] text-[var(--site-muted)]">
                    <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                    正在读取服务端进度
                  </p>
                ) : sceneId !== firstSceneId ? (
                  <p className="mt-3 border-t border-border pt-3 text-[10px] leading-5 text-[var(--site-muted)]">
                    现在停在：{scene.title}
                  </p>
                ) : null}
              </div>

              <div className="rounded-[var(--site-radius)] border border-border p-4">
                <p className="flex items-center gap-2 text-[10px] tracking-[0.2em] text-[var(--site-muted)]">
                  <GitBranch className="size-3" aria-hidden="true" />
                  分岔点
                </p>
                {decisionPoints.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {decisionPoints
                      .slice()
                      .reverse()
                      .map((record) => (
                        <button
                          key={`${record.at}-${record.choiceId}-rewind`}
                          type="button"
                          onClick={() => rewindTo(record)}
                          className="flex w-full items-center justify-between gap-2 rounded-[calc(var(--site-radius)*0.7)] border border-border px-2.5 py-2 text-left text-[11px] text-[var(--site-muted)] transition hover:border-[var(--site-accent)] hover:text-foreground"
                        >
                          <span className="truncate">回到「{record.sceneTitle}」</span>
                          <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
                        </button>
                      ))}
                  </div>
                ) : (
                  <p className="mt-3 text-[11px] leading-5 text-[var(--site-muted)]">
                    做出第一个选择后，这里会出现可以回头重走的分岔点。重走会重新计算这一栋楼的联动。
                  </p>
                )}
              </div>

              <div className="rounded-[var(--site-radius)] border border-border p-4">
                <p className="flex items-center gap-2 text-[10px] tracking-[0.2em] text-[var(--site-muted)]">
                  <DoorOpen className="size-3" aria-hidden="true" />
                  楼层记录
                </p>
                <p className="mt-3 text-[11px] leading-5 text-[var(--site-muted)]">
                  选择记录保存在服务端的你名下，按这栋楼和这一层分开；换设备也能接着走，不会影响其他玩家。
                </p>
                {soundEffects.length > 0 ? (
                  <p className="mt-2 text-[10px] leading-5 text-[var(--site-muted)]">
                    声音：{soundEffects.map((key) => (isSoundKey(key) ? SOUND_LABELS[key] : key)).join("、")}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={restart}
                    className="inline-flex items-center gap-1.5 text-[10px] text-[var(--site-muted)] transition hover:text-foreground"
                  >
                    <Play className="size-3" aria-hidden="true" />
                    从门口重走
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setClearError(null);
                      setDialogOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-[10px] text-[var(--site-muted)] transition hover:text-foreground"
                  >
                    <Trash2 className="size-3" aria-hidden="true" />
                    清空本层记录
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}

        <ClearRecordsDialog
          open={dialogOpen}
          busy={clearing}
          error={clearError}
          onCancel={() => {
            if (!clearing) setDialogOpen(false);
          }}
          onConfirm={confirmClear}
        />
      </main>
    </div>
  );
}
