import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  LoaderCircle,
  LogOut,
  MoonStar,
  Play,
  RefreshCw,
  ShieldCheck,
  Undo2,
  X,
  XCircle,
} from "lucide-react";
import {
  fetchAdminBuildings,
  fetchAdminPreview,
  statusLabel,
  unpublishBuilding,
} from "@/lib/api";
import { validateFloorContent } from "@/lib/validation";
import type {
  AdminBuildingCard,
  AdminPreview,
  PendingBuilding,
  User,
} from "@/lib/types";

interface AdminReviewProps {
  buildings: PendingBuilding[];
  loading: boolean;
  error: string | null;
  busyId: string | null;
  user: User;
  onLogout: () => void;
  onReview: (buildingId: string, decision: "approve" | "reject", note: string) => Promise<void>;
  onRefresh: () => void;
  onPreview: (floorId: string) => void;
}

type AdminTab = "pending" | "published";

function when(value: string | null): string {
  if (!value) return "还没有记录";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { hour12: false });
}

export function AdminReview({ buildings, loading, error, busyId, user, onLogout, onReview, onRefresh, onPreview }: AdminReviewProps) {
  const [tab, setTab] = useState<AdminTab>("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const [published, setPublished] = useState<AdminBuildingCard[]>([]);
  const [publishedLoading, setPublishedLoading] = useState(false);
  const [publishedError, setPublishedError] = useState<string | null>(null);
  const [confirmUnpublish, setConfirmUnpublish] = useState<string | null>(null);
  const [unpublishing, setUnpublishing] = useState<string | null>(null);

  const [preview, setPreview] = useState<AdminPreview | null>(null);
  const [previewBusy, setPreviewBusy] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const issuesByFloor = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const building of buildings) {
      for (const floor of building.floors) out[floor.id] = validateFloorContent(floor.content);
    }
    return out;
  }, [buildings]);

  async function loadPublished() {
    setPublishedLoading(true);
    setPublishedError(null);
    try {
      setPublished(await fetchAdminBuildings());
    } catch (caught) {
      setPublishedError(caught instanceof Error ? caught.message : "没有读到梦楼列表。");
    } finally {
      setPublishedLoading(false);
    }
  }

  useEffect(() => {
    void loadPublished();
  }, []);

  useEffect(() => {
    if (!preview) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPreview(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [preview]);

  async function act(buildingId: string, decision: "approve" | "reject") {
    const note = (notes[buildingId] ?? "").trim();
    setActionError(null);
    try {
      await onReview(buildingId, decision, note);
      void loadPublished();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "这次审核没有完成。");
    }
  }

  async function openPreview(buildingId: string) {
    setPreviewBusy(buildingId);
    setPreviewError(null);
    try {
      setPreview(await fetchAdminPreview(buildingId));
    } catch (caught) {
      setPreviewError(caught instanceof Error ? caught.message : "没有读到这栋楼的整栋预览。");
    } finally {
      setPreviewBusy(null);
    }
  }

  async function unpublish(building: AdminBuildingCard) {
    setUnpublishing(building.id);
    setPublishedError(null);
    try {
      await unpublishBuilding(building.id);
      setConfirmUnpublish(null);
      await loadPublished();
      onRefresh();
    } catch (caught) {
      setPublishedError(caught instanceof Error ? caught.message : "这栋楼没有撤下。");
    } finally {
      setUnpublishing(null);
    }
  }

  return (
    <>
      <div className="border-b border-[var(--site-border)]">
        <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="flex items-center gap-2">
            <MoonStar className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
            <span className="text-xl leading-none text-foreground">梦</span>
            <span className="caption-4 tracking-[0.24em] text-[var(--site-muted)]">REVIEW DESK · 审核工作台</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="caption-2 max-w-[160px] truncate text-[var(--site-muted)]">{user.name} · 审核员</span>
            <button type="button" onClick={onLogout} className="btn btn-secondary btn-xsm">
              <LogOut className="size-3.5" aria-hidden="true" />
              退出登录
            </button>
          </div>
        </div>
      </div>

      <main className="mx-auto w-full max-w-[1120px] px-5 pb-16 pt-6 sm:px-8 sm:pt-8">
        <header className="max-w-[760px]">
          <p className="eyebrow flex items-center gap-2">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Admin · 审核台
          </p>
          <h1 className="heading-2 hero-title mt-3">整栋楼，一起看。</h1>
          <p className="body-3 mt-4 text-[var(--site-muted)]">
            每张卡片是一栋楼这次投稿的全部楼层。通过后它们一起出现在社区；退回时整组回到作者手里，草稿不会出现在这里。试玩预览会在结尾给出「回到审核台」，看完可以直接回到列表。
          </p>
        </header>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="审核分类" className="flex flex-wrap gap-2">
            {(
              [
                ["pending", `待审核 · ${buildings.length}`],
                ["published", `已公开作品 · ${published.length}`],
              ] as Array<[AdminTab, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={`chip ${tab === value ? "chip-accent" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onRefresh();
              void loadPublished();
            }}
            disabled={loading}
            className="btn btn-ghost btn-sm"
          >
            {loading ? (
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-3.5" aria-hidden="true" />
            )}
            刷新
          </button>
        </div>

      {error ? (
        <p role="alert" className="notice notice-error mt-5">
          {error}
        </p>
      ) : null}
      {actionError ? (
        <p role="alert" className="notice notice-error mt-5">
          {actionError}
        </p>
      ) : null}
      {previewError ? (
        <p role="alert" className="notice notice-error mt-5">
          {previewError}
        </p>
      ) : null}

      {tab === "pending" ? (
        <>
          {loading && buildings.length === 0 ? (
            <p className="mt-8 flex items-center gap-2 text-sm text-[var(--site-muted)]">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              正在读取审核队列…
            </p>
          ) : null}

          {!loading && buildings.length === 0 ? (
            <div className="panel-quiet mt-6 p-10 text-center">
              <CheckCircle2 className="mx-auto size-5 text-[var(--site-ok)]" aria-hidden="true" />
              <p className="heading-6 mt-3">现在没有待审核的楼</p>
              <p className="body-6 mt-2 text-[var(--site-muted)]">作者整栋投稿后会出现在这里。</p>
            </div>
          ) : null}

          <div className="mt-6 space-y-5">
            {buildings.map((building) => {
              const busy = busyId === building.id;
              const issueCount = building.floors.reduce(
                (sum, floor) => sum + (issuesByFloor[floor.id]?.length ?? 0),
                0,
              );
              return (
                <article key={building.id} className="panel p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="caption-3 tracking-[0.2em] text-[var(--site-muted)]">
                        Building · {building.floors.length} 层 · 作者 {building.author}
                      </p>
                      <h2 className="heading-6 mt-1">{building.displayName}</h2>
                      <p className="caption-5 mt-1 text-[var(--site-muted)]">
                        投稿于 {when(building.submittedAt)}
                      </p>
                    </div>
                    <span className={`chip ${issueCount === 0 ? "border-[#3f5a4a] text-[#a9c9b4]" : "border-[#6d4238] text-[#e0a991]"}`}>
                      {issueCount === 0 ? "整栋结构检查通过" : `${issueCount} 个结构问题`}
                    </span>
                  </div>

                  <div className="mt-4 space-y-3">
                    {building.floors.map((floor) => {
                      const issues = issuesByFloor[floor.id] ?? [];
                      return (
                        <div key={floor.id} className="panel-inset p-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex min-w-0 items-start gap-3">
                              <img
                                src={floor.cover ?? "/images/door.jpg"}
                                alt={`${floor.content.title}的封面`}
                                loading="lazy"
                                className="h-20 w-28 shrink-0 rounded-lg object-cover"
                              />
                              <div className="min-w-0">
                                <p className="caption-5 tracking-[0.18em] text-[var(--site-muted)]">
                                  Floor {String(floor.slot).padStart(2, "0")}
                                </p>
                                <p className="title-3 mt-1 font-serif">{floor.content.title}</p>
                                <p className="caption-5 mt-1 text-[var(--site-muted)]">
                                  {floor.content.scenes.length} 个场景 · {floor.content.facts.length} 条原梦事实
                                </p>
                                <button
                                  type="button"
                                  onClick={() => onPreview(floor.id)}
                                  className="btn btn-secondary btn-xsm mt-2"
                                >
                                  <Play className="size-3" aria-hidden="true" />
                                  试玩这一层
                                </button>
                              </div>
                            </div>
                            <span className={`caption-5 ${issues.length === 0 ? "text-[var(--site-ok)]" : "text-[#e0a991]"}`}>
                              {issues.length === 0 ? "结构通过" : `${issues.length} 个问题`}
                            </span>
                          </div>

                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            <div className="rounded-lg border border-[var(--site-border)] p-2.5">
                              <p className="caption-5 tracking-[0.18em] text-[var(--site-muted)]">原梦事实</p>
                              <ul className="caption-5 mt-1.5 space-y-1 leading-5 text-[var(--site-muted)]">
                                {floor.content.facts.length > 0 ? (
                                  floor.content.facts.map((fact) => <li key={fact}>「{fact}」</li>)
                                ) : (
                                  <li>（没有列出原梦事实）</li>
                                )}
                              </ul>
                            </div>
                            <div className="rounded-lg border border-[var(--site-border)] p-2.5">
                              <p className="caption-5 tracking-[0.18em] text-[var(--site-muted)]">场景表</p>
                              <ul className="caption-5 mt-1.5 space-y-1 leading-5 text-[var(--site-muted)]">
                                {floor.content.scenes.map((scene) => (
                                  <li key={scene.id}>
                                    {scene.title} · {scene.choices.length === 0 ? "结局" : `${scene.choices.length} 个选择`}
                                    {scene.adapted ? " · 改编" : ""}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          {issues.length > 0 ? (
                            <ul className="caption-5 mt-2 space-y-1 leading-5 text-[#e0a991]">
                              {issues.slice(0, 4).map((issue) => (
                                <li key={issue}>· {issue}</li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  <div className="field mt-4">
                    <label className="field-label" htmlFor={`note-${building.id}`}>
                      审核意见（选填，会同时写给这一组的所有楼层）
                    </label>
                    <textarea
                      id={`note-${building.id}`}
                      value={notes[building.id] ?? ""}
                      onChange={(event) =>
                        setNotes((current) => ({ ...current, [building.id]: event.target.value }))
                      }
                      rows={2}
                      placeholder="例如：第四层的两个结局之间还缺一条分岔，请补上后再整栋投稿。"
                      className="field-control mt-2"
                    />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void act(building.id, "approve")}
                      disabled={busy || issueCount > 0}
                      className="btn btn-primary btn-sm"
                    >
                      {busy ? (
                        <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      )}
                      通过整栋楼并公开
                    </button>
                    <button
                      type="button"
                      onClick={() => void act(building.id, "reject")}
                      disabled={busy}
                      className="btn btn-secondary btn-sm"
                    >
                      <XCircle className="size-3.5" aria-hidden="true" />
                      整栋退回作者
                    </button>
                    <button
                      type="button"
                      onClick={() => void openPreview(building.id)}
                      disabled={previewBusy === building.id}
                      className="btn btn-ghost btn-sm"
                    >
                      {previewBusy === building.id ? (
                        <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Play className="size-3.5" aria-hidden="true" />
                      )}
                      整栋楼预览
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : null}

      {tab === "published" ? (
        <section className="mt-6">
          {publishedLoading && published.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-[var(--site-muted)]">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              正在读取所有梦楼…
            </p>
          ) : null}
          {publishedError ? (
            <p role="alert" className="notice notice-error">
              {publishedError}
            </p>
          ) : null}
          {!publishedLoading && published.length === 0 ? (
            <div className="panel-quiet p-10 text-center">
              <p className="heading-6">还没有梦楼</p>
              <p className="body-6 mt-2 text-[var(--site-muted)]">玩家注册后会各自有一栋空楼。</p>
            </div>
          ) : null}

          <div className="space-y-3">
            {published.map((building) => (
              <article key={building.id} className="panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="heading-6 truncate">{building.displayName}</h2>
                      <span className={`chip ${building.inCommunity ? "chip-accent" : ""}`}>
                        {building.inCommunity ? "社区可见" : "未公开"}
                      </span>
                      {building.submitted > 0 ? <span className="chip">审核中 · {building.submitted}</span> : null}
                    </div>
                    <p className="caption-5 mt-1 text-[var(--site-muted)]">
                      作者 {building.ownerId} · 共 {building.floorCount} 层 · 公开 {building.approved} 层 · 更新于{" "}
                      {when(building.updatedAt)}
                    </p>
                    <p className="caption-5 mt-0.5 text-[var(--site-muted)]">
                      首次公开：{when(building.publishedAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void openPreview(building.id)}
                      disabled={previewBusy === building.id}
                      className="btn btn-secondary btn-sm"
                    >
                      {previewBusy === building.id ? (
                        <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Play className="size-3.5" aria-hidden="true" />
                      )}
                      整栋楼预览
                    </button>
                    {building.approved > 0 || building.submitted > 0 ? (
                      confirmUnpublish === building.id ? (
                        <div className="notice notice-warn flex flex-wrap items-center gap-2 text-xs">
                          <span>撤下后立刻离开社区，作者可以重新投稿。</span>
                          <button
                            type="button"
                            onClick={() => void unpublish(building)}
                            disabled={unpublishing === building.id}
                            className="btn btn-danger btn-xsm"
                          >
                            {unpublishing === building.id ? (
                              <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                            ) : null}
                            确认撤下
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmUnpublish(null)}
                            className="btn btn-ghost btn-xsm"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmUnpublish(building.id)}
                          className="btn btn-ghost btn-sm text-[#e0a991]"
                        >
                          <Undo2 className="size-3.5" aria-hidden="true" />
                          从社区撤下
                        </button>
                      )
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {preview ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 px-4 py-6 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPreview(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-preview-title"
            className="panel max-h-full w-full max-w-3xl overflow-y-auto p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Whole building preview</p>
                <h2 id="admin-preview-title" className="heading-5 mt-2">
                  {preview.building.displayName}
                </h2>
                <p className="caption-5 mt-1 text-[var(--site-muted)]">
                  {preview.floors.length} 层 · 作者 {preview.building.ownerId} · 首次公开{" "}
                  {when(preview.building.publishedAt)}
                </p>
              </div>
              <button type="button" onClick={() => setPreview(null)} aria-label="关闭预览" className="btn btn-ghost btn-xsm">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <p className="caption-5 mt-3 text-[var(--site-muted)]">
              这里显示整栋楼的当前状态，草稿也在内；只有开放和已公开的楼层会出现在社区。
            </p>

            <div className="mt-4 space-y-2">
              {preview.floors.map((floor) => (
                <div key={floor.id} className="panel-inset flex flex-wrap items-center gap-3 p-3">
                  <img
                    src={floor.cover ?? "/images/door.jpg"}
                    alt={`${floor.content.title}的封面`}
                    loading="lazy"
                    className="h-16 w-24 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="caption-5 tracking-[0.16em] text-[var(--site-muted)]">
                      Floor {String(floor.slot).padStart(2, "0")} · {statusLabel(floor.status)}
                    </p>
                    <p className="title-3 mt-0.5 truncate font-serif">{floor.content.title}</p>
                    <p className="caption-5 mt-0.5 text-[var(--site-muted)]">
                      {floor.content.scenes.length} 个场景 · {floor.content.mood || "未定氛围"}
                    </p>
                  </div>
                  <button type="button" onClick={() => onPreview(floor.id)} className="btn btn-secondary btn-xsm">
                    <Play className="size-3" aria-hidden="true" />
                    试玩
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </main>
    </>
  );
}
