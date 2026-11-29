import { useMemo, useState } from "react";
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  KeyRound,
  Link2,
  LoaderCircle,
  PenLine,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Undo2,
} from "lucide-react";
import type { Building, FloorRecord, FloorStatus, Linkage } from "@/lib/types";
import { statusLabel } from "@/lib/api";
import { moodTheme } from "@/lib/mood";
import { validateFloorContent } from "@/lib/validation";
import {
  buildingStatus,
  DIRECTORY_BATCH,
  displaySlots,
  draftFloorCount,
  ELEVATOR_PAGE_SIZE,
  openedFloorCount,
  slotLabel,
  VACANT_BATCH,
  vacantSlots,
} from "@/lib/floors";
import { LinkageEditor } from "./LinkageEditor";
import { DeleteFloorDialog } from "./DeleteFloorDialog";

interface MyBuildingPageProps {
  building: Building;
  floors: FloorRecord[];
  loading: boolean;
  busyFloorId: string | null;
  onPlay: (floorId: string) => void;
  onEdit: (floorId: string) => void;
  onCompose: (slot: number) => void;
  onSubmitBuilding: (floorIds?: string[]) => Promise<void>;
  onWithdrawBuilding: (scope?: "pending" | "all") => Promise<void>;
  onDeleteFloor: (floorId: string) => Promise<void>;
  onSaveLinkages: (linkages: Linkage[]) => Promise<void>;
  onSettings: () => void;
  onRefresh: () => void;
}

type DirectoryFilter = "all" | "open" | "draft" | "vacant";

function statusStyle(status: FloorStatus): string {
  switch (status) {
    case "draft":
      return "border-[#5a4a33] text-[#d8b98a]";
    case "open":
      return "border-[#3f5a4a] text-[#a9c9b4]";
    case "submitted":
      return "border-[#5a5133] text-[#e0cf9a]";
    case "approved":
      return "border-[var(--site-accent)]/60 text-[var(--site-accent)]";
    case "rejected":
      return "border-[#6d4238] text-[#e0a991]";
  }
}

function canEdit(status: FloorStatus): boolean {
  return status === "draft" || status === "open" || status === "rejected";
}

function isDraft(status: FloorStatus): boolean {
  return status === "draft" || status === "rejected";
}

function shortStatus(status: FloorStatus): string {
  if (status === "draft") return "DRAFT";
  if (status === "submitted") return "REVIEW";
  if (status === "rejected") return "BACK";
  if (status === "approved") return "PUBLIC";
  return "OPEN";
}

export function MyBuildingPage({
  building,
  floors,
  loading,
  busyFloorId,
  onPlay,
  onEdit,
  onCompose,
  onSubmitBuilding,
  onWithdrawBuilding,
  onDeleteFloor,
  onSaveLinkages,
  onSettings,
  onRefresh,
}: MyBuildingPageProps) {
  const [visibleCount, setVisibleCount] = useState(DIRECTORY_BATCH);
  const [vacantPage, setVacantPage] = useState(0);
  const [elevatorPage, setElevatorPage] = useState(0);
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishNotice, setPublishNotice] = useState("");
  const [publishError, setPublishError] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmWithdrawAll, setConfirmWithdrawAll] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FloorRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteNotice, setDeleteNotice] = useState("");
  const [filter, setFilter] = useState<DirectoryFilter>("all");
  const [query, setQuery] = useState("");

  const bySlot = new Map(floors.map((floor) => [floor.slot, floor]));
  const sorted = [...floors].sort((a, b) => a.slot - b.slot);
  const slots = displaySlots(floors);
  const vacancies = vacantSlots(floors);
  const created = slots.length - vacancies.length;
  const unopened = vacancies.length + draftFloorCount(floors);
  const opened = openedFloorCount(floors);
  const status = buildingStatus(floors);

  const candidates = floors.filter((floor) => floor.status === "open" || floor.status === "rejected");
  const submittedCount = floors.filter((floor) => floor.status === "submitted").length;
  const approvedCount = floors.filter((floor) => floor.status === "approved").length;
  const drafts = draftFloorCount(floors);
  const rejectedCount = floors.filter((floor) => floor.status === "rejected").length;
  const publishedBefore = Boolean(building.publishedAt);
  const withdrawn = publishedBefore && approvedCount === 0 && submittedCount === 0;
  const candidateIssues = candidates
    .map((floor) => ({ floor, issues: validateFloorContent(floor.content) }))
    .filter((item) => item.issues.length > 0);
  const firstBlocked = candidateIssues[0];
  const selected = candidates.filter((floor) => selectedIds.includes(floor.id));
  const selectedBlocked = candidateIssues.filter((item) => selectedIds.includes(item.floor.id));
  const buildingBadge = withdrawn ? "已从社区撤下" : statusLabel(status);
  const buildingBadgeClass = withdrawn ? "border-[#6d4238] text-[#e0a991]" : statusStyle(status);

  const vacantPages = Math.max(1, Math.ceil(vacancies.length / VACANT_BATCH));
  const vacantIndex = vacantPage % vacantPages;
  const vacantShown = vacancies.slice(vacantIndex * VACANT_BATCH, vacantIndex * VACANT_BATCH + VACANT_BATCH);

  const elevatorPages = Math.max(1, Math.ceil(slots.length / ELEVATOR_PAGE_SIZE));
  const elevatorIndex = elevatorPage % elevatorPages;
  const elevatorShown = slots.slice(
    elevatorIndex * ELEVATOR_PAGE_SIZE,
    elevatorIndex * ELEVATOR_PAGE_SIZE + ELEVATOR_PAGE_SIZE,
  );
  const firstEmpty = vacancies[0];
  const current = floors.filter((floor) => floor.status === "open" || floor.status === "approved").length;
  const nextSlot = firstEmpty ?? Math.min((slots[slots.length - 1] ?? 0) + 1, 400);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredFloors = useMemo(() => {
    return sorted.filter((floor) => {
      if (filter === "open" && isDraft(floor.status)) return false;
      if (filter === "draft" && !isDraft(floor.status)) return false;
      if (filter === "vacant") return false;
      if (!normalizedQuery) return true;
      const haystack = [
        slotLabel(floor.slot),
        floor.content.title,
        floor.content.subtitle,
        floor.content.mood ?? "",
        statusLabel(floor.status),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [sorted, filter, normalizedQuery]);

  const shownFloors = filteredFloors.slice(0, visibleCount);
  const openFilterCount = floors.filter((floor) => !isDraft(floor.status)).length;
  const draftFilterCount = floors.filter((floor) => isDraft(floor.status)).length;

  function chooseFilter(next: DirectoryFilter) {
    setFilter(next);
    setVisibleCount(DIRECTORY_BATCH);
  }

  function changeQuery(next: string) {
    setQuery(next);
    setVisibleCount(DIRECTORY_BATCH);
  }

  async function publish(action: "submit" | "withdraw", scope: "pending" | "all" = "pending", floorIds?: string[]) {
    setPublishBusy(true);
    setPublishError(null);
    setPublishNotice("");
    try {
      if (action === "submit") {
        await onSubmitBuilding(floorIds);
        setSelecting(false);
        setSelectedIds([]);
        setPublishNotice(
          floorIds
            ? `已把选中的 ${floorIds.length} 层送去审核。审核通过后，这栋楼会重新出现在社区。`
            : "整栋楼已送去审核。草稿楼层仍留在这栋楼里，不会公开。",
        );
      } else {
        await onWithdrawBuilding(scope);
        setConfirmWithdrawAll(false);
        setPublishNotice(
          scope === "all"
            ? "整栋楼已从社区撤下。楼层、插画和存档都还在，随时可以重新投稿。"
            : "已撤回审核中的楼层，它们回到开放状态。已公开的楼层不受影响。",
        );
      }
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : "这次整栋楼操作没有完成。");
    } finally {
      setPublishBusy(false);
    }
  }

  function startSelecting() {
    setSelecting(true);
    setSelectedIds(candidates.map((floor) => floor.id));
    setPublishError(null);
    setPublishNotice("");
  }

  function toggleSelected(floorId: string) {
    setSelectedIds((current) =>
      current.includes(floorId) ? current.filter((id) => id !== floorId) : [...current, floorId],
    );
  }

  function linkagesTouching(floorId: string): number {
    return building.linkages.filter(
      (link) =>
        link.triggerFloorId === floorId ||
        link.targetFloorId === floorId ||
        (link.requires ?? []).some((requirement) => requirement.type === "choice" && requirement.floorId === floorId),
    ).length;
  }

  function openDelete(floor: FloorRecord) {
    setDeleteTarget(floor);
    setDeleteError(null);
    setDeleteNotice("");
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await onDeleteFloor(target.id);
      setDeleteTarget(null);
      setDeleteNotice(
        `已删除 ${slotLabel(target.slot)}F《${target.content.title}》，这一层恢复为空层，可以重新写一场梦。`,
      );
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "这次删除没有完成，请稍后再试。");
    } finally {
      setDeleteBusy(false);
    }
  }

  const emptyCopy =
    filter === "draft"
      ? {
          title: "还没有草稿",
          body: "从空层写一场梦，生成或手写都可以；草稿只留在你自己的楼里。",
        }
      : filter === "open"
        ? {
            title: "还没有已开放楼层",
            body: "在编辑页把准备好的楼层设为「开放」，它才会随整栋楼投稿。",
          }
        : normalizedQuery
          ? {
              title: "没有找到这一层",
              body: "换个标题、氛围或层号试试，也可以清空搜索看全部楼层。",
            }
          : {
              title: "电梯还是空的",
              body: "从 01 层开始写下第一场梦，这一层的灯就会亮。",
            };

  return (
    <main className="mx-auto w-full max-w-[1180px] px-5 pb-16 pt-6 sm:px-8 sm:pt-10">
      <header className="max-w-[760px]">
        <p className="eyebrow flex flex-wrap items-center gap-2">
          <span>My building · 我的梦楼</span>
          <span className={`chip ${buildingBadgeClass}`}>{buildingBadge}</span>
        </p>
        <h1 className="heading-2 hero-title mt-3">{building.displayName}</h1>
        <p className="body-3 mt-4 text-[var(--site-muted)]">
          每场梦是一层，没有固定层数。已开放 {String(opened).padStart(2, "0")} 层，就有{" "}
          {String(opened + 6).padStart(2, "0")} 层标为未开放，草稿也算在未开放里。
        </p>
      </header>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="chip chip-accent">已开放 · {current}</span>
        <span className="chip">草稿 · {drafts + rejectedCount}</span>
        <span className="chip">审核中 · {submittedCount}</span>
        <span className="chip">社区公开 · {approvedCount}</span>
        <span className="chip">未开放空层 · {vacancies.length}</span>
        <span className="ml-auto flex items-center gap-2">
          <button type="button" onClick={onSettings} className="btn btn-secondary btn-sm">
            <KeyRound className="size-3.5" aria-hidden="true" />
            API 设置
          </button>
          <button type="button" onClick={onRefresh} disabled={loading} className="btn btn-ghost btn-sm">
            {loading ? (
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-3.5" aria-hidden="true" />
            )}
            刷新
          </button>
          <button type="button" onClick={() => onCompose(nextSlot)} className="btn btn-primary btn-sm">
            <Plus className="size-3.5" aria-hidden="true" />
            写下第 {slotLabel(nextSlot)} 层
          </button>
        </span>
      </div>

      <section className="panel mt-6 p-5" aria-labelledby="publish-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-[640px]">
            <p id="publish-title" className="flex items-center gap-2 caption-3 tracking-[0.2em] text-[var(--site-muted)]">
              <Send className="size-3" aria-hidden="true" />
              整栋楼投稿
            </p>
            <p className="body-6 mt-3 text-[var(--site-muted)]">
              {withdrawn
                ? "这栋楼已经整栋从社区撤下。楼层、插画和游玩存档都还在，点「重新投稿」可以挑选这次要公开的已开放楼层。"
                : "审核按整栋楼进行。把楼层设为「开放」后整栋投稿，通过后一起出现在社区；草稿留在这栋楼里，不随楼公开。"}
              {approvedCount > 0 ? ` 现在已有 ${approvedCount} 层在社区公开。` : ""}
              {submittedCount > 0 ? ` ${submittedCount} 层正在审核中。` : ""}
            </p>
            {firstBlocked ? (
              <p className="mt-2 text-xs leading-5 text-[#e0a991]">
                还不能投稿：「{firstBlocked.floor.content.title || `${slotLabel(firstBlocked.floor.slot)} 层`}」
                {firstBlocked.issues[0]}
              </p>
            ) : null}
            {publishNotice ? <p className="mt-2 text-xs leading-5 text-[var(--site-accent)]">{publishNotice}</p> : null}
            {publishError ? (
              <p role="alert" className="mt-2 text-xs leading-5 text-[#e0a991]">
                {publishError}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {candidates.length > 0 && !selecting ? (
              withdrawn ? (
                <button type="button" onClick={startSelecting} disabled={publishBusy} className="btn btn-primary btn-sm">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  重新投稿
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void publish("submit")}
                  disabled={publishBusy || firstBlocked !== undefined}
                  className="btn btn-primary btn-sm"
                >
                  {publishBusy ? (
                    <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                  )}
                  {approvedCount > 0 || submittedCount > 0 ? "投稿其余开放楼层" : "投稿整栋楼"}
                </button>
              )
            ) : null}
            {submittedCount > 0 ? (
              <button
                type="button"
                onClick={() => void publish("withdraw", "pending")}
                disabled={publishBusy}
                className="btn btn-secondary btn-sm"
              >
                <Undo2 className="size-3.5" aria-hidden="true" />
                撤回审核中
              </button>
            ) : null}
            {approvedCount > 0 ? (
              confirmWithdrawAll ? (
                <div className="notice notice-warn flex flex-wrap items-center gap-2 text-xs">
                  <span>整栋楼会立刻从社区消失，确定撤下？</span>
                  <button
                    type="button"
                    onClick={() => void publish("withdraw", "all")}
                    disabled={publishBusy}
                    className="btn btn-danger btn-xsm"
                  >
                    确认撤下
                  </button>
                  <button type="button" onClick={() => setConfirmWithdrawAll(false)} className="btn btn-ghost btn-xsm">
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmWithdrawAll(true)}
                  disabled={publishBusy}
                  className="btn btn-ghost btn-sm text-[#e0a991]"
                >
                  <Undo2 className="size-3.5" aria-hidden="true" />
                  从社区撤下整栋楼
                </button>
              )
            ) : null}
            {candidates.length === 0 && submittedCount === 0 && approvedCount === 0 ? (
              <span className="caption-5 max-w-[220px] leading-5 text-[var(--site-muted)]">
                还没有可投稿的楼层：先把编辑好的楼层设为「开放」。
              </span>
            ) : null}
          </div>
        </div>

        {selecting ? (
          <div className="panel-inset mt-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="caption-3 tracking-[0.18em] text-[var(--site-muted)]">
                选择这次公开哪些楼层 · 已选 {selected.length} / {candidates.length}
              </p>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setSelectedIds(candidates.map((floor) => floor.id))} className="caption-4 text-[var(--site-muted)] hover:text-foreground">
                  全选
                </button>
                <button type="button" onClick={() => setSelectedIds([])} className="caption-4 text-[var(--site-muted)] hover:text-foreground">
                  全不选
                </button>
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {candidates.map((floor) => {
                const checked = selectedIds.includes(floor.id);
                const issues = validateFloorContent(floor.content);
                return (
                  <button
                    key={floor.id}
                    type="button"
                    onClick={() => toggleSelected(floor.id)}
                    aria-pressed={checked}
                    className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                      checked ? "border-[var(--site-accent)] bg-[var(--site-bg)]" : "border-[var(--site-border)] hover:border-[var(--site-accent)]"
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border text-xs ${
                        checked ? "border-[var(--site-accent)] text-[var(--site-accent)]" : "border-[var(--site-border)] text-transparent"
                      }`}
                      aria-hidden="true"
                    >
                      ✓
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-[var(--site-muted)]">{slotLabel(floor.slot)}</span>
                        <span className="truncate text-sm text-foreground">{floor.content.title}</span>
                        <span className={`chip ${statusStyle(floor.status)}`}>{statusLabel(floor.status)}</span>
                      </span>
                      <span className={`mt-1 block text-xs leading-5 ${issues.length > 0 ? "text-[#e0a991]" : "text-[var(--site-muted)]"}`}>
                        {issues.length > 0 ? `还不能投稿：${issues[0]}` : floor.content.mood || "内容检查通过"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedBlocked.length > 0 ? (
              <p className="mt-2 text-xs leading-5 text-[#e0a991]">
                选中的楼层里还有 {selectedBlocked.length} 层没准备好，先取消选择或回去补完。
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void publish("submit", "pending", selected.map((floor) => floor.id))}
                disabled={publishBusy || selected.length === 0 || selectedBlocked.length > 0}
                className="btn btn-primary btn-sm"
              >
                {publishBusy ? (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                )}
                提交选中的 {selected.length} 层
              </button>
              <button type="button" onClick={() => setSelecting(false)} disabled={publishBusy} className="btn btn-ghost btn-sm">
                取消
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="caption-3 tracking-[0.22em] text-[var(--site-muted)]">Floor directory · 楼层目录</p>
              <p className="caption-5 mt-1 text-[var(--site-muted)]">
                {created} 层有梦 · {unopened} 层未开放（含 {drafts} 层草稿）
              </p>
            </div>
            <div className="field w-full sm:w-[260px]">
              <label htmlFor="floor-search" className="sr-only">
                搜索楼层
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--site-muted)]" aria-hidden="true" />
                <input
                  id="floor-search"
                  value={query}
                  onChange={(event) => changeQuery(event.target.value)}
                  placeholder="搜标题、氛围或层号"
                  className="field-control field-control-search"
                />
              </div>
            </div>
          </div>

          <div role="tablist" aria-label="楼层分类" className="mt-4 flex flex-wrap gap-2">
            {(
              [
                ["all", `全部 · ${floors.length}`],
                ["open", `已开放 · ${openFilterCount}`],
                ["draft", `草稿 · ${draftFilterCount}`],
                ["vacant", `空层 · ${vacancies.length}`],
              ] as Array<[DirectoryFilter, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={filter === value}
                onClick={() => chooseFilter(value)}
                className={`chip ${filter === value ? "chip-accent" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>

          {deleteNotice ? (
            <p className="caption-5 mt-3 text-[var(--site-accent)]">{deleteNotice}</p>
          ) : null}

          {filter !== "vacant" && shownFloors.length === 0 ? (
            <div className="panel-quiet mt-4 p-8 text-center">
              <DoorOpen className="mx-auto size-5 text-[var(--site-muted)]" aria-hidden="true" />
              <p className="heading-6 mt-3">{emptyCopy.title}</p>
              <p className="body-6 mx-auto mt-2 max-w-[420px] text-[var(--site-muted)]">{emptyCopy.body}</p>
              {floorFilterCta()}
            </div>
          ) : null}

          <div className="mt-4 space-y-4">
            {filter !== "vacant"
              ? shownFloors.map((floor) => {
                  const theme = moodTheme(floor.content.mood || floor.content.visualBible);
                  return (
                    <article key={floor.id} className="panel overflow-hidden">
                      <div className="grid sm:grid-cols-[180px_minmax(0,1fr)]">
                        <div className="relative aspect-[16/10] bg-black/30 sm:aspect-auto sm:min-h-[190px]">
                          <img
                            src={floor.cover ?? "/images/door.jpg"}
                            alt={`${floor.content.title}的封面`}
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                          <span className="absolute left-2 top-2 rounded bg-[#0b0a08]/78 px-2 py-0.5 font-mono text-xs text-[#f2ecdf]">
                            {slotLabel(floor.slot)}
                          </span>
                          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-[#0b0a08]/78 px-2 py-0.5 text-xs text-[#f2ecdf]">
                            <span className="size-1.5 rounded-full" style={{ backgroundColor: theme.accent }} aria-hidden="true" />
                            {theme.name}
                          </span>
                        </div>
                        <div className="min-w-0 p-4 sm:p-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`chip ${statusStyle(floor.status)}`}>{statusLabel(floor.status)}</span>
                            <span className="caption-5 text-[var(--site-muted)]">
                              {floor.content.scenes.length} 个场景 · {floor.content.facts.length} 条原梦事实
                            </span>
                          </div>
                          <h2 className="heading-6 mt-2">{floor.content.title}</h2>
                          <p className="caption-2 mt-1 text-[var(--site-muted)]">
                            {floor.content.subtitle} · 作者 {floor.authorName}
                          </p>
                          <p className="body-6 mt-3 flex items-start gap-2 text-[var(--site-muted)]">
                            <span className="mt-2 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: theme.accent }} aria-hidden="true" />
                            {floor.content.mood || theme.cue}
                          </p>
                          {floor.reviewNote ? (
                            <p className="mt-3 rounded-lg border border-[var(--site-border)] bg-[var(--site-bg)] px-3 py-2 text-xs leading-5 text-[var(--site-muted)]">
                              审核意见：{floor.reviewNote}
                            </p>
                          ) : null}
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            <button type="button" onClick={() => onPlay(floor.id)} className="btn btn-primary btn-sm">
                              <Play className="size-3.5" aria-hidden="true" />
                              试玩
                            </button>
                            {canEdit(floor.status) ? (
                              <button
                                type="button"
                                onClick={() => onEdit(floor.id)}
                                disabled={busyFloorId === floor.id}
                                className="btn btn-secondary btn-sm"
                              >
                                <PenLine className="size-3.5" aria-hidden="true" />
                                {floor.status === "draft" || floor.status === "rejected" ? "继续编辑" : "编辑"}
                              </button>
                            ) : null}
                            {isDraft(floor.status) ? (
                              <button
                                type="button"
                                onClick={() => openDelete(floor)}
                                disabled={deleteBusy && deleteTarget?.id === floor.id}
                                className="btn btn-danger-quiet btn-sm"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                                删除梦境
                              </button>
                            ) : null}
                            {floor.status === "submitted" ? (
                              <span className="caption-5 inline-flex items-center gap-1 text-[var(--site-muted)]">
                                <Send className="size-3" aria-hidden="true" />
                                审核前，其他玩家看不到这一层
                              </span>
                            ) : null}
                            {floor.status === "approved" ? (
                              <span className="caption-5 inline-flex items-center gap-1 text-[var(--site-muted)]">
                                <span className="size-1 rounded-full bg-[var(--site-accent)]" aria-hidden="true" />
                                已在社区公开
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })
              : null}

            {filter === "vacant" ? renderVacancies() : null}
          </div>

          {filter !== "vacant" && filteredFloors.length > visibleCount ? (
            <button
              type="button"
              onClick={() => setVisibleCount((current) => current + DIRECTORY_BATCH)}
              className="btn btn-ghost btn-sm mt-4 w-full border-dashed"
            >
              再显示 {Math.min(DIRECTORY_BATCH, filteredFloors.length - visibleCount)} 层
              <span className="caption-5">（还有 {filteredFloors.length - visibleCount} 层）</span>
            </button>
          ) : null}

          {filter === "all" && !normalizedQuery && vacancies.length > 0 ? (
            <div className="panel-quiet mt-6 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="caption-3 tracking-[0.22em] text-[var(--site-muted)]">Vacant · 未开放空层</p>
                <div className="flex items-center gap-2 caption-5 text-[var(--site-muted)]">
                  <span>
                    {vacantIndex * VACANT_BATCH + 1}–{Math.min(vacancies.length, (vacantIndex + 1) * VACANT_BATCH)} / 共{" "}
                    {vacancies.length} 层
                  </span>
                  {vacantPages > 1 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setVacantPage((current) => (current - 1 + vacantPages) % vacantPages)}
                        className="rounded border border-[var(--site-border)] p-1 transition hover:border-[var(--site-accent)]"
                        aria-label="上一批空层"
                      >
                        <ChevronLeft className="size-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setVacantPage((current) => (current + 1) % vacantPages)}
                        className="rounded border border-[var(--site-border)] p-1 transition hover:border-[var(--site-accent)]"
                        aria-label="下一批空层"
                      >
                        <ChevronRight className="size-3" aria-hidden="true" />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {vacantShown.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onCompose(slot)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                      slot === firstEmpty
                        ? "border-[var(--site-accent)] bg-[var(--site-bg)] hover:border-[var(--site-accent)]"
                        : "border-[var(--site-border)] hover:border-[var(--site-accent)]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span className="font-mono text-xs text-[var(--site-muted)]">{slotLabel(slot)}</span>
                      {slot === firstEmpty ? "空着，等你的下一场梦" : "写下这层梦"}
                    </span>
                    <Plus className="size-3.5 text-[var(--site-accent)]" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <p className="caption-5 mt-3 leading-5 text-[var(--site-muted)]">
                每多开放一层，未开放层数就再加 6。空层可以交给模型搭骨架，也可以从空白开始手写。
              </p>
            </div>
          ) : null}
        </section>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="elevator-shell mx-auto w-full max-w-[320px] rounded-2xl p-3">
            <div className="elevator-face rounded-xl px-5 pb-5 pt-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="text-xs tracking-[0.24em] text-[#d9c6a4]/70">ELEVATOR</span>
                <span className="inline-flex items-center gap-1 text-xs tracking-[0.14em] text-[#d9c6a4]/70">
                  <ArrowUp className="size-3" aria-hidden="true" />
                  上行
                </span>
              </div>

              <div className="mt-5 flex items-baseline justify-between">
                <div>
                  <p className="text-xs tracking-[0.22em] text-[#d9c6a4]/55">OPEN</p>
                  <p className="mt-1 font-mono text-5xl leading-none text-[#f2dfbd]">{String(current).padStart(2, "0")}</p>
                </div>
                <div className="text-right text-xs leading-5 text-[#d9c6a4]/55">
                  <p>我的主楼</p>
                  <p>共 {created} 层有梦</p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-2">
                {elevatorShown.map((slot) => {
                  const floor = bySlot.get(slot);
                  const theme = floor ? moodTheme(floor.content.mood || floor.content.visualBible) : null;
                  return floor ? (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => onPlay(floor.id)}
                      aria-label={`进入 ${slotLabel(slot)} 层 ${floor.content.title}`}
                      title={`${floor.content.title} · 氛围 ${theme?.name}`}
                      className="floor-button floor-button-active"
                    >
                      <span>{slotLabel(slot)}</span>
                      <span className="text-[8px] tracking-[0.14em]">{shortStatus(floor.status)}</span>
                      <span className="mt-0.5 size-1 rounded-full" style={{ backgroundColor: theme?.accent }} />
                    </button>
                  ) : (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => onCompose(slot)}
                      aria-label={`${slotLabel(slot)} 层空着，写下这层梦`}
                      title={`${slotLabel(slot)} 层空着`}
                      className="floor-button floor-button-empty"
                    >
                      <span>{slotLabel(slot)}</span>
                      <span className="text-[8px] tracking-[0.14em]">EMPTY</span>
                    </button>
                  );
                })}
              </div>

              {elevatorPages > 1 ? (
                <div className="mt-3 flex items-center justify-between text-xs text-[#d9c6a4]/60">
                  <button
                    type="button"
                    onClick={() => setElevatorPage((current) => (current - 1 + elevatorPages) % elevatorPages)}
                    className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 transition hover:border-[#f2dfbd]/50"
                  >
                    <ChevronLeft className="size-3" aria-hidden="true" />
                    上一批
                  </button>
                  <span className="font-mono">
                    {elevatorIndex + 1} / {elevatorPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setElevatorPage((current) => (current + 1) % elevatorPages)}
                    className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 transition hover:border-[#f2dfbd]/50"
                  >
                    下一批
                    <ChevronRight className="size-3" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-xs tracking-[0.14em] text-[#d9c6a4]/60">
                <span>{firstEmpty ? `${slotLabel(firstEmpty)} 层可直接写梦` : "未开放层都已有草稿"}</span>
                <span>
                  FLOOR {slotLabel(slots[0] ?? 1)}–{slotLabel(slots[slots.length - 1] ?? 1)}
                </span>
              </div>

              <div className="elevator-doors mt-5" aria-hidden="true">
                <span />
                <span />
              </div>
            </div>
          </div>

          <div className="mx-auto mt-5 max-w-[320px] space-y-3">
            <p className="body-6 flex gap-2 text-[var(--site-muted)]">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-[var(--site-accent)]" />
              不同玩家的楼彼此独立；只有你能编辑自己的楼层。
            </p>
            <p className="body-6 flex gap-2 text-[var(--site-muted)]">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-[var(--site-accent)]" />
              游玩进度按玩家、楼栋和楼层保存在服务端，换设备也能接着走。
            </p>
            <p className="body-6 flex gap-2 text-[var(--site-muted)]">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-[var(--site-accent)]" />
              草稿不会随整栋楼公开；审核通过后，访客从这栋楼自己的电梯里挑公开楼层试玩。
            </p>
          </div>
        </aside>
      </div>

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="flex items-center gap-2 caption-3 tracking-[0.22em] text-[var(--site-muted)]">
              <Link2 className="size-3.5" aria-hidden="true" />
              Linkages · 同楼联动
            </p>
            <p className="body-6 mt-2 max-w-2xl text-[var(--site-muted)]">
              让一层的某个选择，真的改变另一层的某一幕。触发只在走过那条选择之后生效；重走分岔点会重新计算。
            </p>
          </div>
          <span className="caption-5 text-[var(--site-muted)]">按楼栋保存，按玩家计算</span>
        </div>
        <div className="mt-4">
          <LinkageEditor building={building} floors={floors} busy={loading} onSave={onSaveLinkages} />
        </div>
      </section>

      <footer className="mt-12 border-t border-[var(--site-border)] pt-5">
        <p className="caption-5 leading-6 text-[var(--site-muted)]">
          原梦文字与草稿只保存在服务端，只有你和审核员能看到；公开到社区的楼层会展示场景、插画与作者名。
        </p>
      </footer>

      <DeleteFloorDialog
        open={deleteTarget !== null}
        busy={deleteBusy}
        error={deleteError}
        slot={deleteTarget?.slot ?? 1}
        title={deleteTarget?.content.title ?? ""}
        linkageCount={deleteTarget ? linkagesTouching(deleteTarget.id) : 0}
        onCancel={() => {
          if (deleteBusy) return;
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </main>
  );

  function floorFilterCta() {
    if (filter === "open") {
      return (
        <button type="button" onClick={() => chooseFilter("draft")} className="btn btn-secondary btn-sm mt-4">
          去看草稿
        </button>
      );
    }
    if (filter === "draft") {
      return (
        <button type="button" onClick={() => onCompose(nextSlot)} className="btn btn-primary btn-sm mt-4">
          <Plus className="size-3.5" aria-hidden="true" />
          写下第 {slotLabel(nextSlot)} 层
        </button>
      );
    }
    return normalizedQuery ? (
      <button type="button" onClick={() => changeQuery("")} className="btn btn-secondary btn-sm mt-4">
        清空搜索
      </button>
    ) : (
      <button type="button" onClick={() => onCompose(nextSlot)} className="btn btn-primary btn-sm mt-4">
        <Plus className="size-3.5" aria-hidden="true" />
        写下第 {slotLabel(nextSlot)} 层
      </button>
    );
  }

  function renderVacancies() {
    if (vacancies.length === 0) {
      return (
        <div className="panel-quiet mt-4 p-8 text-center">
          <DoorOpen className="mx-auto size-5 text-[var(--site-muted)]" aria-hidden="true" />
          <p className="heading-6 mt-3">这一批空层都写满了</p>
          <p className="body-6 mx-auto mt-2 max-w-[420px] text-[var(--site-muted)]">
            开放更多楼层后，会自动再出现 6 层未开放空层。
          </p>
        </div>
      );
    }
    return (
      <div className="panel-quiet mt-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="caption-3 tracking-[0.22em] text-[var(--site-muted)]">Vacant · 未开放空层</p>
          <div className="flex items-center gap-2 caption-5 text-[var(--site-muted)]">
            <span>
              {vacantIndex * VACANT_BATCH + 1}–{Math.min(vacancies.length, (vacantIndex + 1) * VACANT_BATCH)} / 共{" "}
              {vacancies.length} 层
            </span>
            {vacantPages > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => setVacantPage((current) => (current - 1 + vacantPages) % vacantPages)}
                  className="rounded border border-[var(--site-border)] p-1 transition hover:border-[var(--site-accent)]"
                  aria-label="上一批空层"
                >
                  <ChevronLeft className="size-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setVacantPage((current) => (current + 1) % vacantPages)}
                  className="rounded border border-[var(--site-border)] p-1 transition hover:border-[var(--site-accent)]"
                  aria-label="下一批空层"
                >
                  <ChevronRight className="size-3" aria-hidden="true" />
                </button>
              </>
            ) : null}
          </div>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {vacantShown.map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => onCompose(slot)}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                slot === firstEmpty
                  ? "border-[var(--site-accent)] bg-[var(--site-bg)] hover:border-[var(--site-accent)]"
                  : "border-[var(--site-border)] hover:border-[var(--site-accent)]"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span className="font-mono text-xs text-[var(--site-muted)]">{slotLabel(slot)}</span>
                {slot === firstEmpty ? "空着，等你的下一场梦" : "写下这层梦"}
              </span>
              <Plus className="size-3.5 text-[var(--site-accent)]" aria-hidden="true" />
            </button>
          ))}
        </div>
        <p className="caption-5 mt-3 leading-5 text-[var(--site-muted)]">
          每多开放一层，未开放层数就再加 6。空层可以交给模型搭骨架，也可以从空白开始手写。
        </p>
      </div>
    );
  }
}
