import { useEffect, useMemo, useState } from "react";
import { Link2, LoaderCircle, Plus, Save, Trash2, Volume2 } from "lucide-react";
import { isSoundKey, playDreamSound, SOUND_LABELS } from "@/lib/sound";
import type {
  Building,
  DreamFloor,
  FloorRecord,
  Linkage,
  LinkageEffectType,
  Scene,
} from "@/lib/types";

interface LinkageEditorProps {
  building: Building;
  floors: FloorRecord[];
  busy: boolean;
  onSave: (linkages: Linkage[]) => Promise<void>;
}

const EFFECT_TYPES: Array<{ value: LinkageEffectType; label: string; hint: string }> = [
  { value: "image", label: "换一幅画面", hint: "目标这一幕改用另一张插画。" },
  { value: "line", label: "多一句台词", hint: "在目标场景文字后面补一句只有触发过的人才会看见的话。" },
  { value: "sound", label: "响一段声音", hint: "进入目标场景时播放一段合成声音。" },
  { value: "choice", label: "多一个选择", hint: "在目标场景里多出一个本来不存在的选项。" },
];

function firstSceneWithChoice(content: DreamFloor): Scene | undefined {
  return content.scenes.find((scene) => scene.choices.length > 0) ?? content.scenes[0];
}

function newLinkage(floors: FloorRecord[]): Linkage | null {
  const triggerFloor =
    floors.find((floor) => floor.content.scenes.some((scene) => scene.choices.length > 0)) ?? floors[0];
  if (!triggerFloor) return null;
  const triggerScene = firstSceneWithChoice(triggerFloor.content);
  const triggerChoice = triggerScene?.choices[0];
  const targetFloor = floors.find((floor) => floor.id !== triggerFloor.id) ?? triggerFloor;
  const targetScene = targetFloor.content.scenes[0];
  if (!triggerScene || !triggerChoice || !targetScene) return null;
  return {
    id: `link-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    triggerFloorId: triggerFloor.id,
    triggerSceneId: triggerScene.id,
    triggerChoiceId: triggerChoice.id,
    targetFloorId: targetFloor.id,
    targetSceneId: targetScene.id,
    effect: { type: "line", text: "上一层的选择在这里留下了一点痕迹。" },
    note: "",
  };
}

export function LinkageEditor({ building, floors, busy, onSave }: LinkageEditorProps) {
  const [draft, setDraft] = useState<Linkage[]>(building.linkages ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setDraft(building.linkages ?? []);
  }, [building.linkages]);

  const floorById = useMemo(() => new Map(floors.map((floor) => [floor.id, floor])), [floors]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(building.linkages ?? []);

  function updateLink(index: number, patch: Partial<Linkage>) {
    setDraft((current) => current.map((link, itemIndex) => (itemIndex === index ? { ...link, ...patch } : link)));
    setNotice("");
    setError(null);
  }

  function setTriggerFloor(index: number, floorId: string) {
    const floor = floorById.get(floorId);
    const scene = floor ? firstSceneWithChoice(floor.content) : undefined;
    updateLink(index, {
      triggerFloorId: floorId,
      triggerSceneId: scene?.id ?? "",
      triggerChoiceId: scene?.choices[0]?.id ?? "",
    });
  }

  function setTriggerScene(index: number, sceneId: string) {
    const link = draft[index];
    const scene = floorById.get(link.triggerFloorId)?.content.scenes.find((item) => item.id === sceneId);
    updateLink(index, { triggerSceneId: sceneId, triggerChoiceId: scene?.choices[0]?.id ?? "" });
  }

  function setTargetFloor(index: number, floorId: string) {
    const scene = floorById.get(floorId)?.content.scenes[0];
    updateLink(index, { targetFloorId: floorId, targetSceneId: scene?.id ?? "" });
  }

  function setEffectType(index: number, type: LinkageEffectType) {
    const link = draft[index];
    const target = floorById.get(link.targetFloorId);
    const imageKey = Object.keys(target?.content.images ?? {})[0];
    const nextScene = target?.content.scenes.find((scene) => scene.id !== link.targetSceneId)?.id ?? "";
    switch (type) {
      case "image":
        updateLink(index, { effect: { type, imageKey } });
        break;
      case "line":
        updateLink(index, { effect: { type, text: link.effect.text || "上一层的选择在这里留下了一点痕迹。" } });
        break;
      case "sound":
        updateLink(index, { effect: { type, sound: "bell" } });
        break;
      case "choice":
        updateLink(index, {
          effect: {
            type,
            choiceLabel: "做一件本来不会做的事",
            choiceConsequence: "另一层的梦把这一步接了下去。",
            choiceNext: nextScene,
          },
        });
        break;
    }
  }

  function patchEffect(index: number, patch: Partial<Linkage["effect"]>) {
    updateLink(index, { effect: { ...draft[index].effect, ...patch } });
  }

  async function save() {
    setError(null);
    for (const [index, link] of draft.entries()) {
      const floor = floorById.get(link.triggerFloorId);
      const scene = floor?.content.scenes.find((item) => item.id === link.triggerSceneId);
      const target = floorById.get(link.targetFloorId);
      const label = link.note || `联动 ${index + 1}`;
      if (!floor || !scene || !scene.choices.some((choice) => choice.id === link.triggerChoiceId)) {
        setError(`「${label}」还没有选好触发的那条选择。`);
        return;
      }
      if (!target || !target.content.scenes.some((item) => item.id === link.targetSceneId)) {
        setError(`「${label}」还没有选好要被影响的场景。`);
        return;
      }
      if (link.effect.type === "line" && !link.effect.text?.trim()) {
        setError(`「${label}」还没有写要出现的那句话。`);
        return;
      }
      if (link.effect.type === "choice" && !link.effect.choiceNext) {
        setError(`「${label}」追加的选项还没有选去向。`);
        return;
      }
    }
    setSaving(true);
    try {
      await onSave(draft);
      setNotice("联动已保存，下一次进入目标场景就会生效。");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "联动没有保存成功。");
    } finally {
      setSaving(false);
    }
  }

  const triggerFloors = floors.filter((floor) => floor.content.scenes.some((scene) => scene.choices.length > 0));

  return (
    <div className="rounded-[var(--site-radius)] border border-border p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 text-[10px] tracking-[0.2em] text-[var(--site-muted)]">
            <Link2 className="size-3" aria-hidden="true" />
            同楼联动
          </p>
          <p className="mt-2 text-[10px] leading-5 text-[var(--site-muted)]">
            选「哪一层的哪条选择」触发，再选「哪一层的哪一幕」发生变化。玩家走过触发点后，进入目标场景才会看到变化。
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[9px] text-[var(--site-muted)]">
          {draft.length} 条
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {draft.map((link, index) => {
          const triggerFloor = floorById.get(link.triggerFloorId);
          const triggerScenes = triggerFloor?.content.scenes ?? [];
          const triggerScene = triggerScenes.find((scene) => scene.id === link.triggerSceneId);
          const targetFloor = floorById.get(link.targetFloorId);
          const targetScenes = targetFloor?.content.scenes ?? [];
          const targetImages = Object.keys(targetFloor?.content.images ?? {});
          return (
            <div key={link.id} className="rounded-[calc(var(--site-radius)*0.8)] border border-border bg-background/25 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9px] tracking-[0.16em] text-[var(--site-accent)]">
                  LINK {String(index + 1).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={() => setDraft((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  className="inline-flex items-center gap-1 text-[9px] text-[var(--site-muted)] transition hover:text-[#e0a991]"
                >
                  <Trash2 className="size-3" aria-hidden="true" />
                  删除
                </button>
              </div>

              <div className="mt-2 grid gap-2">
                <label className="block text-[9px] tracking-[0.12em] text-[var(--site-muted)]">
                  触发：楼层 · 场景 · 选择
                  <span className="mt-1 grid gap-1 sm:grid-cols-3">
                    <select
                      value={link.triggerFloorId}
                      onChange={(event) => setTriggerFloor(index, event.target.value)}
                      className="min-w-0 rounded border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                    >
                      {triggerFloors.map((floor) => (
                        <option key={floor.id} value={floor.id}>
                          {String(floor.slot).padStart(2, "0")} · {floor.content.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={link.triggerSceneId}
                      onChange={(event) => setTriggerScene(index, event.target.value)}
                      className="min-w-0 rounded border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                    >
                      {triggerScenes.map((scene) => (
                        <option key={scene.id} value={scene.id} disabled={scene.choices.length === 0}>
                          {scene.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={link.triggerChoiceId}
                      onChange={(event) => updateLink(index, { triggerChoiceId: event.target.value })}
                      className="min-w-0 rounded border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                    >
                      {(triggerScene?.choices ?? []).map((choice) => (
                        <option key={choice.id} value={choice.id}>
                          {choice.label}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>

                <label className="block text-[9px] tracking-[0.12em] text-[var(--site-muted)]">
                  影响：楼层 · 场景
                  <span className="mt-1 grid gap-1 sm:grid-cols-2">
                    <select
                      value={link.targetFloorId}
                      onChange={(event) => setTargetFloor(index, event.target.value)}
                      className="min-w-0 rounded border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                    >
                      {floors.map((floor) => (
                        <option key={floor.id} value={floor.id}>
                          {String(floor.slot).padStart(2, "0")} · {floor.content.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={link.targetSceneId}
                      onChange={(event) => updateLink(index, { targetSceneId: event.target.value })}
                      className="min-w-0 rounded border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                    >
                      {targetScenes.map((scene) => (
                        <option key={scene.id} value={scene.id}>
                          {scene.title}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>

                <label className="block text-[9px] tracking-[0.12em] text-[var(--site-muted)]">
                  变化
                  <select
                    value={link.effect.type}
                    onChange={(event) => setEffectType(index, event.target.value as LinkageEffectType)}
                    className="mt-1 w-full rounded border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                  >
                    {EFFECT_TYPES.map((effect) => (
                      <option key={effect.value} value={effect.value}>
                        {effect.label}
                      </option>
                    ))}
                  </select>
                </label>

                {link.effect.type === "image" ? (
                  <select
                    value={link.effect.imageKey ?? ""}
                    onChange={(event) => patchEffect(index, { imageKey: event.target.value })}
                    className="w-full rounded border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                  >
                    {targetImages.map((key) => (
                      <option key={key} value={key}>
                        改用画面 · {key}
                      </option>
                    ))}
                  </select>
                ) : null}

                {link.effect.type === "line" ? (
                  <textarea
                    value={link.effect.text ?? ""}
                    onChange={(event) => patchEffect(index, { text: event.target.value })}
                    rows={2}
                    placeholder="只有触发了这一条选择的人，才会在这里多看见一句话。"
                    className="w-full resize-y rounded border border-border bg-background/40 px-2 py-1.5 font-serif text-[11px] leading-5 text-foreground outline-none focus:border-[var(--site-accent)]"
                  />
                ) : null}

                {link.effect.type === "sound" ? (
                  <label className="flex items-center gap-2 text-[10px] text-[var(--site-muted)]">
                    声音
                    <select
                      value={link.effect.sound ?? "bell"}
                      onChange={(event) => patchEffect(index, { sound: event.target.value })}
                      className="min-w-0 flex-1 rounded border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                    >
                      {Object.entries(SOUND_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const sound = link.effect.sound ?? "bell";
                        if (isSoundKey(sound)) playDreamSound(sound);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-border px-2 py-1.5 text-[10px] transition hover:border-[var(--site-accent)]"
                    >
                      <Volume2 className="size-3" aria-hidden="true" />
                      试听
                    </button>
                  </label>
                ) : null}

                {link.effect.type === "choice" ? (
                  <div className="space-y-1.5">
                    <input
                      value={link.effect.choiceLabel ?? ""}
                      onChange={(event) => patchEffect(index, { choiceLabel: event.target.value })}
                      placeholder="追加的选项文字"
                      className="w-full rounded border border-border bg-background/40 px-2 py-1.5 text-[11px] text-foreground outline-none focus:border-[var(--site-accent)]"
                    />
                    <textarea
                      value={link.effect.choiceConsequence ?? ""}
                      onChange={(event) => patchEffect(index, { choiceConsequence: event.target.value })}
                      rows={2}
                      placeholder="选了这个新选项之后会发生什么"
                      className="w-full resize-y rounded border border-border bg-background/40 px-2 py-1.5 font-serif text-[11px] leading-5 text-foreground outline-none focus:border-[var(--site-accent)]"
                    />
                    <div className="grid gap-1.5 sm:grid-cols-[1fr_1fr]">
                      <select
                        value={link.effect.choiceNext ?? ""}
                        onChange={(event) => patchEffect(index, { choiceNext: event.target.value })}
                        className="min-w-0 rounded border border-border bg-[var(--site-surface)] px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                      >
                        <option value="">选一个去向…</option>
                        {targetScenes.map((scene) => (
                          <option key={scene.id} value={scene.id}>
                            去向 · {scene.title}
                          </option>
                        ))}
                      </select>
                      <input
                        value={link.effect.choiceClue ?? ""}
                        onChange={(event) => patchEffect(index, { choiceClue: event.target.value })}
                        placeholder="带走线索（选填）"
                        className="min-w-0 rounded border border-border bg-background/40 px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                      />
                    </div>
                    <div className="grid items-center gap-1.5 sm:grid-cols-[1fr_1fr_auto]">
                      <label className="flex items-center gap-1.5 text-[9px] text-[var(--site-muted)]">
                        画面 X %
                        <input
                          type="number"
                          min={4}
                          max={96}
                          value={link.effect.choiceX ?? ""}
                          onChange={(event) => {
                            const value =
                              event.target.value === ""
                                ? undefined
                                : Math.min(96, Math.max(4, Number(event.target.value)));
                            patchEffect(index, {
                              choiceX: value,
                              ...(value === undefined ? { choiceY: undefined } : {}),
                            });
                          }}
                          placeholder="留空"
                          className="min-w-0 flex-1 rounded border border-border bg-background/40 px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[9px] text-[var(--site-muted)]">
                        画面 Y %
                        <input
                          type="number"
                          min={4}
                          max={96}
                          value={link.effect.choiceY ?? ""}
                          onChange={(event) => {
                            const value =
                              event.target.value === ""
                                ? undefined
                                : Math.min(96, Math.max(4, Number(event.target.value)));
                            patchEffect(index, {
                              choiceY: value,
                              ...(value === undefined ? { choiceX: undefined } : {}),
                            });
                          }}
                          placeholder="留空"
                          className="min-w-0 flex-1 rounded border border-border bg-background/40 px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => patchEffect(index, { choiceX: undefined, choiceY: undefined })}
                        className="rounded border border-border px-2 py-1.5 text-[9px] text-[var(--site-muted)] transition hover:border-[var(--site-accent)] hover:text-foreground"
                      >
                        改回底部列表
                      </button>
                    </div>
                    <p className="text-[9px] leading-4 text-[var(--site-muted)]">
                      填了坐标，这个追加选项就浮在目标插画的那个位置（X 从左、Y 从上，4–96）；留空则显示在画面底部的选项列表。
                    </p>
                  </div>
                ) : null}

                <input
                  value={link.note ?? ""}
                  onChange={(event) => updateLink(index, { note: event.target.value })}
                  placeholder="给这条联动起个名字（选填）"
                  className="w-full rounded border border-border bg-background/40 px-2 py-1.5 text-[10px] text-foreground outline-none focus:border-[var(--site-accent)]"
                />
                <p className="text-[9px] leading-4 text-[var(--site-muted)]">
                  {EFFECT_TYPES.find((effect) => effect.value === link.effect.type)?.hint}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {floors.length < 1 || triggerFloors.length === 0 ? (
        <p className="mt-3 text-[10px] leading-5 text-[var(--site-muted)]">
          至少需要一层带选择的梦，才能配置联动。
        </p>
      ) : null}

      {error ? <p className="mt-3 text-[10px] leading-5 text-[#e0a991]">{error}</p> : null}
      {notice && !dirty ? <p className="mt-3 text-[10px] leading-5 text-[var(--site-accent)]">{notice}</p> : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            const link = newLinkage(floors);
            if (link) setDraft((current) => [...current, link]);
          }}
          disabled={triggerFloors.length === 0}
          className="inline-flex items-center gap-1 rounded-[calc(var(--site-radius)*0.7)] border border-border px-2.5 py-1.5 text-[10px] text-foreground transition hover:border-[var(--site-accent)] disabled:opacity-45"
        >
          <Plus className="size-3" aria-hidden="true" />
          加一条联动
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || busy || !dirty}
          className="inline-flex items-center gap-1 rounded-[calc(var(--site-radius)*0.7)] bg-[var(--site-accent)] px-2.5 py-1.5 text-[10px] font-medium text-[var(--site-on-accent)] transition hover:brightness-110 disabled:opacity-45"
        >
          {saving ? (
            <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-3" aria-hidden="true" />
          )}
          保存联动
        </button>
      </div>
    </div>
  );
}
