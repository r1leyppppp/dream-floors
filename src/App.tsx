import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { SiteHeader, type Route } from "@/components/SiteHeader";
import { HomePage } from "@/components/HomePage";
import { CommunityPage } from "@/components/CommunityPage";
import { CommunityBuildingPage } from "@/components/CommunityBuildingPage";
import { MyBuildingPage } from "@/components/MyBuildingPage";
import { DreamComposer } from "@/components/DreamComposer";
import { GenerationStage, type GenerationJob, type GenerationStageState } from "@/components/GenerationStage";
import { FloorEditor } from "@/components/FloorEditor";
import { DreamPlayer } from "@/components/DreamPlayer";
import { AdminReview } from "@/components/AdminReview";
import { AchievementsPage } from "@/components/AchievementsPage";
import { LoginPage } from "@/components/LoginPage";
import { OnboardingPage } from "@/components/OnboardingPage";
import { ApiSettingsPage } from "@/components/ApiSettingsPage";
import {
  ApiError,
  createBlankFloor,
  deleteFloor,
  fetchBuilding,
  fetchCommunity,
  fetchCommunityBuilding,
  fetchFloor,
  fetchGenerationSettings,
  fetchMe,
  fetchMyAchievements,
  fetchPending,
  generateFloorForSlot,
  generateImage,
  logoutUser,
  reviewBuilding,
  saveBuildingLinkages,
  saveFloorContent,
  setFloorStatus,
  submitBuilding,
  withdrawBuilding,
} from "@/lib/api";
import type {
  AchievementEntry,
  AuthResult,
  Building,
  CommunityBuilding,
  DreamFloor,
  FloorRecord,
  GenerationOptions,
  GenerationSettings,
  Linkage,
  PendingBuilding,
  PlayContext,
  User,
} from "@/lib/types";

type NavTarget = "home" | "community" | "community-building" | "building" | "achievements" | "admin";
type View = NavTarget | "compose" | "editor" | "play" | "settings" | "welcome";
type PlayOrigin = "building" | "community" | "communityBuilding" | "admin";

type DeepLink =
  | { kind: "floor"; id: string }
  | { kind: "community-building"; id: string }
  | { kind: "admin" };

function messageOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "这次没有完成，请稍后再试。";
}

function imageWarningFor(settings: GenerationSettings | null): string | null {
  if (!settings) {
    return "没有读到 API 状态。文字和分支已经保存，三张画面保留占位图；之后可以在「API 设置」里补上插画 Key 再逐张生成。";
  }
  if (!settings.keyStorageReady) {
    return "站点还没有完成 Key 加密配置（缺少 MENG_KEY_SECRET）。文字和分支已经保存，三张画面保留占位图。";
  }
  if (!settings.keys.image) {
    return "还没有填写插画 Key。文字和分支已经保存，三张画面保留占位图；之后可以在「API 设置」补上插画 Key 再逐张生成。";
  }
  return null;
}

const ONBOARD_PREFIX = "meng:onboarded:";

function hasSeenOnboarding(userId: string): boolean {
  try {
    return window.localStorage.getItem(`${ONBOARD_PREFIX}${userId}`) === "1";
  } catch {
    return false;
  }
}

function markOnboardingSeen(userId: string): void {
  try {
    window.localStorage.setItem(`${ONBOARD_PREFIX}${userId}`, "1");
  } catch {
    /* 私有模式下写不进去，最多下次再显示一次。 */
  }
}

function parseDeepLink(): DeepLink | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash.replace(/^#\/?/, "");
  const query = new URLSearchParams(window.location.search);
  const floor = hash.startsWith("floor=")
    ? hash.slice(6)
    : hash.startsWith("floor/")
      ? hash.slice(6)
      : query.get("floor") ?? "";
  if (floor) return { kind: "floor", id: decodeURIComponent(floor) };
  if (hash === "admin" || query.get("admin") === "1") return { kind: "admin" };
  const building = hash.startsWith("community/") ? hash.slice(10) : query.get("building") ?? "";
  if (building) return { kind: "community-building", id: decodeURIComponent(building) };
  return null;
}

export default function App() {
  const [view, setView] = useState<View>("home");
  const [user, setUser] = useState<User | null>(null);
  const [admin, setAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [deepLink, setDeepLink] = useState<DeepLink | null>(() => parseDeepLink());
  const deepHandled = useRef(false);

  const [building, setBuilding] = useState<Building | null>(null);
  const [floors, setFloors] = useState<FloorRecord[]>([]);
  const [community, setCommunity] = useState<CommunityBuilding[]>([]);
  const [communityBuilding, setCommunityBuilding] = useState<CommunityBuilding | null>(null);
  const [pending, setPending] = useState<PendingBuilding[]>([]);
  const [achievements, setAchievements] = useState<AchievementEntry[]>([]);
  const [achievementsError, setAchievementsError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [activeFloor, setActiveFloor] = useState<FloorRecord | null>(null);
  const [activePlay, setActivePlay] = useState<PlayContext | null>(null);
  const [playOrigin, setPlayOrigin] = useState<PlayOrigin>("building");
  const [composeSlot, setComposeSlot] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [creatingBlank, setCreatingBlank] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [genStage, setGenStage] = useState<GenerationStageState | null>(null);
  const genToken = useRef(0);
  const [busyFloorId, setBusyFloorId] = useState<string | null>(null);

  const loadBuilding = useCallback(async () => {
    const result = await fetchBuilding();
    setBuilding(result.building);
    setFloors(result.floors);
    return result.floors;
  }, []);

  const loadCommunity = useCallback(async () => {
    const result = await fetchCommunity();
    setCommunity(result);
  }, []);

  const loadPending = useCallback(async () => {
    const result = await fetchPending();
    setPending(result);
  }, []);

  const loadAchievements = useCallback(async () => {
    try {
      setAchievements(await fetchMyAchievements());
      setAchievementsError(null);
    } catch (error) {
      setAchievementsError(messageOf(error));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchMe()
      .then(async (result) => {
        if (cancelled) return;
        setUser(result.user);
        setAdmin(result.admin);
        setAuthError(null);
        if (result.admin) {
          setView("admin");
          try {
            await loadPending();
          } catch (error) {
            setPageError(messageOf(error));
          }
          return;
        }
        await Promise.all([loadBuilding(), loadCommunity(), loadAchievements()]);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          setAuthError(null);
        } else {
          setAuthError(messageOf(error));
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadBuilding, loadCommunity, loadAchievements, loadPending]);

  useEffect(() => {
    function onUnauthorized() {
      setUser(null);
      setAdmin(false);
      setActiveFloor(null);
      setActivePlay(null);
      setView("home");
    }
    window.addEventListener("meng:unauthorized", onUnauthorized);
    return () => window.removeEventListener("meng:unauthorized", onUnauthorized);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view]);

  async function refreshCurrent(target: NavTarget) {
    setLoading(true);
    setPageError(null);
    try {
      if (target === "building" || target === "home" || target === "achievements") {
        await loadBuilding();
      }
      if (target === "home" || target === "building" || target === "achievements") await loadAchievements();
      if (target === "community") await loadCommunity();
      if (target === "community-building") {
        if (!communityBuilding) {
          await loadCommunity();
          setView("community");
          return;
        }
        setCommunityBuilding(await fetchCommunityBuilding(communityBuilding.id));
      }
      if (target === "admin") await loadPending();
    } catch (error) {
      setPageError(messageOf(error));
    } finally {
      setLoading(false);
    }
  }

  function navigate(target: NavTarget) {
    setView(target);
    void refreshCurrent(target);
  }

  async function openFloor(floorId: string, origin: PlayOrigin, target: "play" | "editor") {
    setPageError(null);
    setLoading(true);
    try {
      const result = await fetchFloor(floorId);
      if (target === "editor" && !result.canEdit) throw new Error("只有作者能编辑这一层。");
      setActiveFloor(result.floor);
      setActivePlay(result.play);
      setPlayOrigin(origin);
      setView(target);
    } catch (error) {
      setPageError(messageOf(error));
    } finally {
      setLoading(false);
    }
  }

  async function openCommunityBuilding(buildingId: string) {
    setPageError(null);
    setLoading(true);
    try {
      setCommunityBuilding(await fetchCommunityBuilding(buildingId));
      setView("community-building");
    } catch (error) {
      setPageError(messageOf(error));
    } finally {
      setLoading(false);
    }
  }

  async function enterSession(result: AuthResult, isNewAccount = false) {
    setUser(result.user);
    setAdmin(result.admin);
    setAuthError(null);
    setPageError(null);
    if (result.admin) {
      setView("admin");
      try {
        await loadPending();
      } catch (error) {
        setPageError(messageOf(error));
      }
      return;
    }
    try {
      await Promise.all([loadBuilding(), loadCommunity(), loadAchievements()]);
    } catch (error) {
      setPageError(messageOf(error));
    }
    if (isNewAccount && !hasSeenOnboarding(result.user.id)) {
      markOnboardingSeen(result.user.id);
      setView("welcome");
    }
  }

  useEffect(() => {
    if (!user || !deepLink || deepHandled.current) return;
    deepHandled.current = true;
    const target = deepLink;
    setDeepLink(null);
    if (target.kind === "floor") {
      void openFloor(target.id, "community", "play");
    } else if (target.kind === "community-building") {
      void openCommunityBuilding(target.id);
    } else if (target.kind === "admin") {
      if (admin) {
        navigate("admin");
      } else {
        setPageError("这个页面只有管理员能打开。");
      }
    }
  }, [user, deepLink, admin]);

  useEffect(() => {
    if (!admin) return;
    const previewing = view === "play" && playOrigin === "admin";
    if (view !== "admin" && !previewing) setView("admin");
  }, [admin, view, playOrigin]);

  async function handleLogout() {
    try {
      await logoutUser();
    } catch {
      // The local session is cleared even if the network request fails.
    }
    setUser(null);
    setAdmin(false);
    setBuilding(null);
    setFloors([]);
    setCommunity([]);
    setPending([]);
    setAchievements([]);
    setAchievementsError(null);
    setActiveFloor(null);
    setActivePlay(null);
    setPageError(null);
    setDeepLink(null);
    deepHandled.current = true;
    setView("home");
  }

  function compose(slot: number) {
    setComposeSlot(slot);
    setGenerateError(null);
    setView("compose");
  }

  function patchStageJob(key: string, patch: Partial<GenerationJob>) {
    setGenStage((current) =>
      current
        ? { ...current, jobs: current.jobs.map((job) => (job.key === key ? { ...job, ...patch } : job)) }
        : current,
    );
  }

  async function runImages(floor: FloorRecord, keys: string[]) {
    const token = ++genToken.current;
    setGenStage((current) =>
      current
        ? {
            ...current,
            running: true,
            warning: null,
            jobs: current.jobs.map((job) =>
              keys.includes(job.key) ? { ...job, state: "pending", message: undefined } : job,
            ),
          }
        : current,
    );
    const settings = await fetchGenerationSettings().catch(() => null);
    if (token !== genToken.current) return;
    const warning = imageWarningFor(settings);
    if (warning) {
      setGenStage((current) =>
        current
          ? {
              ...current,
              running: false,
              warning,
              jobs: current.jobs.map((job) =>
                keys.includes(job.key) ? { ...job, state: "skipped", message: warning } : job,
              ),
            }
          : current,
      );
      return;
    }

    let content = floor.content;
    for (const key of keys) {
      if (token !== genToken.current) return;
      patchStageJob(key, { state: "running", message: undefined });
      try {
        const result = await generateImage(floor.id, key);
        if (token !== genToken.current) return;
        const image = content.images[key];
        if (!image) {
          patchStageJob(key, { state: "error", message: "这一层的画面配置里找不到这张图的提示。" });
          continue;
        }
        const tooLarge = result.src.length > 250_000;
        const note = tooLarge
          ? "画面已生成，但体积较大，只在本次页面显示；要长期保存，请使用返回图片地址的插画服务。"
          : undefined;
        const nextContent: DreamFloor = {
          ...content,
          images: {
            ...content.images,
            [key]: tooLarge
              ? { ...image, label: "placeholder", note }
              : { ...image, src: result.src, label: "generated", note: undefined },
          },
        };
        if (tooLarge) {
          content = nextContent;
          patchStageJob(key, { state: "unpersisted", src: result.src, message: note });
          continue;
        }
        try {
          const updated = await saveFloorContent(floor.id, nextContent);
          if (token !== genToken.current) return;
          content = updated.content;
          replaceFloor(updated);
          setGenStage((current) => (current ? { ...current, floor: updated } : current));
          patchStageJob(key, {
            state: "done",
            src: result.src,
            message: result.provider?.mock ? "已生成（本地 mock 测试画面，不是真实模型）。" : undefined,
          });
        } catch (caught) {
          patchStageJob(key, {
            state: "unpersisted",
            src: result.src,
            message: `画面已生成，但写入楼层失败：${messageOf(caught)}。可以只重试这一张。`,
          });
        }
      } catch (caught) {
        if (token !== genToken.current) return;
        patchStageJob(key, { state: "error", message: messageOf(caught) });
      }
    }
    if (token !== genToken.current) return;
    setGenStage((current) => (current ? { ...current, running: false } : current));
    void loadBuilding();
  }

  async function handleGenerate(dream: string, options: GenerationOptions) {
    setGenerating(true);
    setGenerateError(null);
    genToken.current += 1;
    setGenStage(null);
    try {
      const result = await generateFloorForSlot(composeSlot, dream, options);
      setActiveFloor(result.floor);
      setActivePlay(null);
      await loadBuilding();
      const settings = await fetchGenerationSettings().catch(() => null);
      const warning = imageWarningFor(settings);
      const jobs: GenerationJob[] = Object.values(result.floor.content.images).map((image) => ({
        key: image.key,
        alt: image.alt,
        state: warning ? "skipped" : "pending",
        message: warning ?? undefined,
      }));
      setGenStage({
        floor: result.floor,
        jobs,
        provider: result.provider,
        running: false,
        warning,
      });
      toast.success("故事和分支已保存，正在用你自己的 Key 画关键画面。");
      if (!warning && jobs.length > 0) void runImages(result.floor, jobs.map((job) => job.key));
    } catch (error) {
      const message = messageOf(error);
      setGenerateError(message);
      toast.error(message);
    } finally {
      setGenerating(false);
    }
  }

  function retryStageImage(key: string) {
    if (!genStage || genStage.running) return;
    void runImages(genStage.floor, [key]);
  }

  function skipStageImages() {
    genToken.current += 1;
    setGenStage((current) =>
      current
        ? {
            ...current,
            running: false,
            jobs: current.jobs.map((job) =>
              job.state === "pending" || job.state === "running"
                ? { ...job, state: "skipped", message: "已跳过，可以在编辑器里单独生成这一张。" }
                : job,
            ),
          }
        : current,
    );
  }

  function enterEditorFromStage() {
    genToken.current += 1;
    setGenStage(null);
    setView("editor");
    void loadBuilding();
  }

  function leaveStage() {
    genToken.current += 1;
    setGenStage(null);
    navigate("building");
  }

  async function handleBlank() {
    setCreatingBlank(true);
    setGenerateError(null);
    try {
      const floor = await createBlankFloor(composeSlot);
      setActiveFloor(floor);
      setActivePlay(null);
      await loadBuilding();
      setView("editor");
    } catch (error) {
      setGenerateError(messageOf(error));
    } finally {
      setCreatingBlank(false);
    }
  }

  function replaceFloor(updated: FloorRecord) {
    setActiveFloor((current) => (current && current.id === updated.id ? updated : current));
    setFloors((current) => current.map((floor) => (floor.id === updated.id ? updated : floor)));
  }

  async function saveContent(content: DreamFloor): Promise<FloorRecord> {
    if (!activeFloor) throw new Error("没有正在编辑的楼层。");
    const updated = await saveFloorContent(activeFloor.id, content);
    replaceFloor(updated);
    return updated;
  }

  async function playtest(content: DreamFloor) {
    const updated = await saveContent(content);
    const fresh = await fetchFloor(updated.id);
    setActiveFloor(fresh.floor);
    setActivePlay(fresh.play);
    setPlayOrigin("building");
    setView("play");
  }

  async function changeStatus(status: "open" | "submit", content: DreamFloor) {
    const updated = await saveContent(content);
    const next = await setFloorStatus(updated.id, status);
    replaceFloor(next);
    await Promise.all([loadBuilding(), status === "submit" ? loadPending() : Promise.resolve()]);
  }

  async function submitWholeBuilding(floorIds?: string[]) {
    await submitBuilding(floorIds);
    await Promise.all([loadBuilding(), loadCommunity()]);
    if (admin) await loadPending();
  }

  async function withdrawWholeBuilding(scope: "pending" | "all" = "pending") {
    await withdrawBuilding(scope);
    await Promise.all([loadBuilding(), loadCommunity()]);
    if (admin) await loadPending();
  }

  async function deleteDreamFloor(floorId: string) {
    const result = await deleteFloor(floorId);
    if (result.building) setBuilding(result.building);
    setFloors(result.floors);
    await loadAchievements();
  }

  async function saveLinkages(linkages: Linkage[]) {
    if (!building) throw new Error("还没有自己的梦楼。");
    const saved = await saveBuildingLinkages(building.id, linkages);
    setBuilding((current) => (current ? { ...current, linkages: saved } : current));
  }

  async function review(buildingId: string, decision: "approve" | "reject", note: string) {
    setBusyFloorId(buildingId);
    try {
      await reviewBuilding(buildingId, decision, note);
      if (admin) {
        await loadPending();
      } else {
        await Promise.all([loadPending(), loadCommunity(), loadBuilding()]);
      }
    } finally {
      setBusyFloorId(null);
    }
  }

  if (checking) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <p className="flex items-center gap-2 text-sm text-[var(--site-muted)]">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          正在打开梦境公寓…
        </p>
      </div>
    );
  }

  if (!user) {
    return <LoginPage error={authError} onSuccess={enterSession} />;
  }

  if (admin) {
    const adminPreview =
      view === "play" && playOrigin === "admin" && activeFloor !== null && activePlay !== null;
    return (
      <div className="relative min-h-dvh overflow-x-hidden bg-background text-foreground">
        <div className="page-grain" aria-hidden="true" />
        <div className="relative z-10">
          {pageError ? (
            <div className="mx-auto mt-4 w-full max-w-[1120px] px-5 sm:px-8">
              <p role="alert" className="notice notice-error">
                {pageError}
              </p>
            </div>
          ) : null}
          {adminPreview && activeFloor && activePlay ? (
            <DreamPlayer
              key={activeFloor.id}
              floor={activeFloor}
              play={activePlay}
              canEdit={false}
              exitLabel="回到审核台"
              onExit={() => navigate("admin")}
              onEdit={() => undefined}
            />
          ) : (
            <AdminReview
              buildings={pending}
              loading={loading}
              error={null}
              busyId={busyFloorId}
              user={user}
              onLogout={handleLogout}
              onReview={review}
              onRefresh={() => void refreshCurrent("admin")}
              onPreview={(floorId) => void openFloor(floorId, "admin", "play")}
            />
          )}
        </div>
      </div>
    );
  }

  const featuredBuilding = community.find((item) => item.featured) ?? community[0] ?? null;

  const headerRoute: Route =
    view === "editor" || view === "compose" || view === "settings"
      ? "building"
      : view === "welcome"
        ? "home"
        : view === "play"
          ? playOrigin === "community" || playOrigin === "communityBuilding"
            ? "community"
            : playOrigin === "admin"
              ? "admin"
              : "building"
          : view === "community-building"
            ? "community"
            : view;

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-background text-foreground">
      <div className="page-grain" aria-hidden="true" />
      <div className="relative z-10">
        <SiteHeader route={headerRoute} user={user} admin={admin} onNavigate={navigate} onLogout={handleLogout} />

        {pageError ? (
          <div className="mx-auto mt-4 w-full max-w-[1180px] px-5 sm:px-8">
            <p role="alert" className="notice notice-error">
              {pageError}
            </p>
          </div>
        ) : null}

        {view === "home" ? (
          <HomePage
            user={user}
            floors={floors}
            community={community}
            featured={featuredBuilding}
            achievements={achievements}
            onCommunity={() => navigate("community")}
            onBuilding={() => navigate("building")}
            onFeatured={(buildingId) => void openCommunityBuilding(buildingId)}
            onAchievements={() => navigate("achievements")}
          />
        ) : null}

        {view === "welcome" ? (
          <OnboardingPage
            featured={featuredBuilding}
            onPlay={() => {
              if (featuredBuilding) void openCommunityBuilding(featuredBuilding.id);
              else navigate("community");
            }}
            onBuild={() => setView("settings")}
            onSkip={() => navigate("home")}
          />
        ) : null}

        {view === "settings" ? (
          <ApiSettingsPage
            onBack={() => navigate("building")}
            onPlay={() => {
              if (featuredBuilding) void openCommunityBuilding(featuredBuilding.id);
              else navigate("community");
            }}
          />
        ) : null}

        {view === "achievements" ? (
          <AchievementsPage
            achievements={achievements}
            loading={loading}
            error={achievementsError}
            onRefresh={() => void refreshCurrent("achievements")}
          />
        ) : null}

        {view === "community" ? (
          <CommunityPage
            buildings={community}
            loading={loading}
            error={null}
            onOpen={(buildingId) => void openCommunityBuilding(buildingId)}
            onRefresh={() => void refreshCurrent("community")}
          />
        ) : null}

        {view === "community-building" && communityBuilding ? (
          <CommunityBuildingPage
            building={communityBuilding}
            loading={loading}
            error={null}
            onBack={() => navigate("community")}
            onPlay={(floorId) => void openFloor(floorId, "communityBuilding", "play")}
            onRefresh={() => void refreshCurrent("community-building")}
          />
        ) : null}

        {view === "building" && building ? (
          <MyBuildingPage
            building={building}
            floors={floors}
            loading={loading}
            busyFloorId={busyFloorId}
            onPlay={(floorId) => void openFloor(floorId, "building", "play")}
            onEdit={(floorId) => void openFloor(floorId, "building", "editor")}
            onCompose={compose}
            onSubmitBuilding={submitWholeBuilding}
            onWithdrawBuilding={withdrawWholeBuilding}
            onDeleteFloor={deleteDreamFloor}
            onSaveLinkages={saveLinkages}
            onSettings={() => setView("settings")}
            onRefresh={() => void refreshCurrent("building")}
          />
        ) : null}

        {view === "compose" && genStage ? (
          <GenerationStage
            stage={genStage}
            onEnterEditor={enterEditorFromStage}
            onRetry={retryStageImage}
            onSkipRemaining={skipStageImages}
            onBack={leaveStage}
          />
        ) : view === "compose" ? (
          <DreamComposer
            slot={composeSlot}
            busy={generating || creatingBlank}
            error={generateError}
            onGenerate={(dream, options) => void handleGenerate(dream, options)}
            onBlank={() => void handleBlank()}
            onBack={() => navigate("building")}
            onOpenSettings={() => setView("settings")}
          />
        ) : null}

        {view === "editor" && activeFloor ? (
          <FloorEditor
            key={activeFloor.id}
            floor={activeFloor}
            onBack={() => navigate("building")}
            onSave={async (content) => {
              await saveContent(content);
            }}
            onPlaytest={playtest}
            onSetStatus={changeStatus}
          />
        ) : null}

        {view === "play" && activeFloor && activePlay ? (
          <DreamPlayer
            key={activeFloor.id}
            floor={activeFloor}
            play={activePlay}
            canEdit={
              activeFloor.ownerId === user.id &&
              (activeFloor.status === "draft" || activeFloor.status === "open" || activeFloor.status === "rejected")
            }
            exitLabel={
              playOrigin === "communityBuilding"
                ? "回到这栋楼的电梯"
                : playOrigin === "community"
                  ? "回到社区梦楼"
                  : playOrigin === "admin"
                    ? "回到审核台"
                    : "回到我的梦楼"
            }
            onExit={() =>
              navigate(
                playOrigin === "community"
                  ? "community"
                  : playOrigin === "communityBuilding"
                    ? "community-building"
                    : playOrigin === "admin"
                      ? "admin"
                      : "building",
              )
            }
            onEdit={() => void openFloor(activeFloor.id, "building", "editor")}
          />
        ) : null}

        </div>
    </div>
  );
}
