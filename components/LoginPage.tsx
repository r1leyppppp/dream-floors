import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, LoaderCircle, LockKeyhole, MoonStar, UserRound } from "lucide-react";
import { ApiError, loginUser, registerUser } from "@/lib/api";
import type { AuthResult } from "@/lib/types";

interface LoginPageProps {
  error?: string | null;
  onSuccess: (result: AuthResult, isNewAccount: boolean) => Promise<void> | void;
}

type Mode = "login" | "register";

const PROMISES = [
  "写下原梦，楼层替你保存事实、顺序和最后的感受。",
  "草稿只有你自己能看到；整栋楼通过审核后才会进入社区。",
  "换一台设备登录，楼层、插画和游玩进度都还在。",
];

export function LoginPage({ error: initialError, onSuccess }: LoginPageProps) {
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [adminCode, setAdminCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setPassword("");
    setConfirm("");
    setShowPassword(false);
    setShowConfirm(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (mode === "register" && password !== confirm) {
      setError("两次输入的密码不一样。");
      return;
    }
    setBusy(true);
    try {
      const result =
        mode === "login"
          ? await loginUser(username.trim(), password)
          : await registerUser({
              username: username.trim(),
              password,
              displayName: displayName.trim() || username.trim(),
              ...(adminCode.trim() ? { adminCode: adminCode.trim() } : {}),
            });
      await onSuccess(result, mode === "register");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "这次没有完成，请稍后再试。");
    } finally {
      setBusy(false);
    }
  }

  const message = error ?? initialError;

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[var(--site-bg)] text-foreground">
      <div className="page-grain" aria-hidden="true" />
      <div className="relative z-10 mx-auto grid min-h-dvh w-full max-w-[1240px] lg:grid-cols-[1.02fr_0.98fr]">
        <section className="relative hidden overflow-hidden lg:block">
          <img
            src="/images/login-community.png"
            alt="夜色里的梦楼社区，每扇亮着的窗都是别人的一场梦"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-[#131209]/55" aria-hidden="true" />
          <div className="relative flex h-full flex-col justify-between px-12 py-12">
            <p className="eyebrow flex items-center gap-2 text-[#e6c9a0]">
              <MoonStar className="size-4" aria-hidden="true" />
              DREAM FLOORS · 梦
            </p>

            <div className="max-w-[680px]">
              <h1 className="heading-2 hero-title max-w-[12em]">
                每一场梦，
                <br />
                都是一层楼。
              </h1>
              <p className="body-3 mt-6 max-w-[30em] text-[#e8ddca]">
                把记得的梦写下来，它会被搭成可以亲手走下去的楼层。登录后，你的楼、草稿和走过的分岔都跟着账号走。
              </p>
            </div>

            <ul className="max-w-[30em] space-y-3 border-t border-white/15 pt-6">
              {PROMISES.map((promise) => (
                <li key={promise} className="body-5 flex gap-3 text-[#cdbda6]">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[#e6c9a0]" aria-hidden="true" />
                  {promise}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="flex flex-col px-5 pb-10 pt-6 sm:px-10 lg:justify-center lg:px-14">
          <div className="lg:hidden">
            <div className="flex items-center gap-2">
              <MoonStar className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
              <span className="text-xl leading-none text-foreground">梦</span>
              <span className="caption-4 tracking-[0.28em] text-[var(--site-muted)]">DREAM FLOORS</span>
            </div>
            <div className="mt-5 flex items-center gap-4">
              <img
                src="/images/login-community.png"
                alt="夜色里的梦楼社区插画"
                className="h-20 w-20 shrink-0 rounded-2xl border border-[var(--site-border)] object-cover"
              />
              <div className="min-w-0">
                <h1 className="heading-6 leading-snug">每一场梦，都是一层楼。</h1>
                <p className="caption-2 mt-1 text-[var(--site-muted)]">写下你的梦，把它建成可以走进去的地方。</p>
              </div>
            </div>
          </div>

          <div className="mt-6 w-full sm:mt-8 lg:mt-0 lg:max-w-[420px]">
            <div className="flex items-center gap-1 rounded-full border border-[var(--site-border)] bg-[var(--site-surface)] p-1" role="tablist" aria-label="登录或注册">
              <button
                type="button"
                role="tab"
                onClick={() => switchMode("login")}
                aria-selected={mode === "login"}
                className={`flex-1 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  mode === "login"
                    ? "bg-[var(--site-accent)] text-[var(--site-on-accent)]"
                    : "text-[var(--site-muted)] hover:text-foreground"
                }`}
              >
                登录
              </button>
              <button
                type="button"
                role="tab"
                onClick={() => switchMode("register")}
                aria-selected={mode === "register"}
                className={`flex-1 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  mode === "register"
                    ? "bg-[var(--site-accent)] text-[var(--site-on-accent)]"
                    : "text-[var(--site-muted)] hover:text-foreground"
                }`}
              >
                注册新账号
              </button>
            </div>

            <h2 className="heading-6 mt-6">{mode === "login" ? "回到你的梦楼" : "先给自己一个名字"}</h2>
            <p className="body-6 mt-2 text-[var(--site-muted)]">
              {mode === "login"
                ? "用注册时的用户名和密码登录。登录状态保存在这台设备上，刷新不会退出。"
                : "注册只需要用户名和密码。每个账号从一栋空楼开始，别人看不到你的草稿。"}
            </p>

            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="field">
                <span className="field-label">用户名</span>
                <span className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--site-border)] bg-[var(--site-bg)] px-3 transition focus-within:border-[var(--site-accent)]">
                  <UserRound className="size-4 shrink-0 text-[var(--site-muted)]" aria-hidden="true" />
                  <input
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    autoComplete="username"
                    required
                    minLength={3}
                    maxLength={24}
                    className="w-full bg-transparent py-2.5 text-sm text-foreground outline-none placeholder:text-[var(--site-muted)]"
                    placeholder="至少 3 个字符，例如 linmeng"
                  />
                </span>
              </label>

              {mode === "register" ? (
                <label className="field">
                  <span className="field-label">昵称（选填）</span>
                  <span className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--site-border)] bg-[var(--site-bg)] px-3 transition focus-within:border-[var(--site-accent)]">
                    <UserRound className="size-4 shrink-0 text-[var(--site-muted)]" aria-hidden="true" />
                    <input
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      maxLength={24}
                      className="w-full bg-transparent py-2.5 text-sm text-foreground outline-none placeholder:text-[var(--site-muted)]"
                      placeholder="显示在作者名里，不填就用用户名"
                    />
                  </span>
                </label>
              ) : null}

              <label className="field">
                <span className="field-label">密码</span>
                <span className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--site-border)] bg-[var(--site-bg)] px-3 transition focus-within:border-[var(--site-accent)]">
                  <KeyRound className="size-4 shrink-0 text-[var(--site-muted)]" aria-hidden="true" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    required
                    minLength={8}
                    maxLength={128}
                    className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-foreground outline-none placeholder:text-[var(--site-muted)]"
                    placeholder="至少 8 位"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "隐藏密码" : "显示密码"}
                    aria-pressed={showPassword}
                    className="shrink-0 rounded p-1 text-[var(--site-muted)] transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--site-accent)]"
                  >
                    {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  </button>
                </span>
              </label>

              {mode === "register" ? (
                <>
                  <label className="field">
                    <span className="field-label">再输一次密码</span>
                    <span className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--site-border)] bg-[var(--site-bg)] px-3 transition focus-within:border-[var(--site-accent)]">
                      <KeyRound className="size-4 shrink-0 text-[var(--site-muted)]" aria-hidden="true" />
                      <input
                        type={showConfirm ? "text" : "password"}
                        value={confirm}
                        onChange={(event) => setConfirm(event.target.value)}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        maxLength={128}
                        className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-foreground outline-none placeholder:text-[var(--site-muted)]"
                        placeholder="和上面一致"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((value) => !value)}
                        aria-label={showConfirm ? "隐藏密码" : "显示密码"}
                        aria-pressed={showConfirm}
                        className="shrink-0 rounded p-1 text-[var(--site-muted)] transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--site-accent)]"
                      >
                        {showConfirm ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                      </button>
                    </span>
                  </label>
                  <label className="field">
                    <span className="field-label">管理员邀请码（普通玩家留空）</span>
                    <input
                      value={adminCode}
                      onChange={(event) => setAdminCode(event.target.value)}
                      maxLength={120}
                      className="field-control mt-2"
                      placeholder="只有审核员账号需要"
                    />
                  </label>
                </>
              ) : null}

              {message ? (
                <p role="alert" className="notice notice-error">
                  {message}
                </p>
              ) : null}

              <button type="submit" disabled={busy} className="btn btn-primary btn-md w-full">
                {busy ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowRight className="size-4" aria-hidden="true" />
                )}
                {busy ? "正在进入…" : mode === "login" ? "进入梦楼" : "注册并进入"}
              </button>

              <p className="caption-5 flex items-center justify-center gap-1.5 text-center text-[var(--site-muted)]">
                <LockKeyhole className="size-3" aria-hidden="true" />
                密码经过加盐哈希保存在服务端，不会以明文写入浏览器。
              </p>
            </form>

            <p className="caption-5 mt-5 text-[var(--site-muted)]">
              {mode === "login" ? "第一次来？" : "已经有账号？"}
              <button
                type="button"
                onClick={() => switchMode(mode === "login" ? "register" : "login")}
                className="ml-1 text-[var(--site-accent)] underline-offset-4 hover:underline"
              >
                {mode === "login" ? "注册一个新账号" : "回到登录"}
              </button>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
