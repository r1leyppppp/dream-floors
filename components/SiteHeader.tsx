import { useEffect, useState } from "react";
import { BookOpen, Building2, Compass, LogOut, Menu, MoonStar, ShieldCheck, Trophy, X } from "lucide-react";
import type { User } from "@/lib/types";

export type Route = "home" | "community" | "building" | "achievements" | "admin";

interface SiteHeaderProps {
  route: Route;
  user: User;
  admin: boolean;
  onNavigate: (route: Route) => void;
  onLogout: () => void;
}

const NAV: Array<{ id: Route; label: string; icon: typeof BookOpen; hint: string }> = [
  { id: "home", label: "主页", icon: BookOpen, hint: "电梯大厅" },
  { id: "community", label: "社区梦楼", icon: Compass, hint: "走进别人的梦" },
  { id: "building", label: "我的梦楼", icon: Building2, hint: "写梦与投稿" },
  { id: "achievements", label: "成就", icon: Trophy, hint: "从梦里带走的东西" },
];

export function SiteHeader({ route, user, admin, onNavigate, onLogout }: SiteHeaderProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [route]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function go(target: Route) {
    setOpen(false);
    onNavigate(target);
  }

  const links = admin ? [...NAV, { id: "admin" as Route, label: "审核台", icon: ShieldCheck, hint: "整栋楼审核" }] : NAV;

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5">
      <div className="float-nav mx-auto flex w-full max-w-[1180px] items-center justify-between gap-3 rounded-full px-3 py-2 sm:px-4">
        <button type="button" onClick={() => go("home")} className="flex items-center gap-2 rounded-full px-2 py-1" aria-label="回到梦的主页">
          <MoonStar className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
          <span className="text-xl leading-none text-foreground">梦</span>
          <span className="caption-4 hidden tracking-[0.28em] text-[var(--site-muted)] sm:inline">DREAM FLOORS</span>
        </button>

        <nav className="hidden items-center gap-1 md:flex" aria-label="主导航">
          {links.map((item) => {
            const active = route === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--site-surface-2)] text-[var(--site-accent)]"
                    : "text-[var(--site-muted)] hover:bg-[var(--site-surface)] hover:text-foreground"
                }`}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <span className="hidden max-w-[140px] truncate text-xs text-[var(--site-muted)] sm:inline">{user.name}</span>
          <button
            type="button"
            onClick={onLogout}
            className="btn btn-ghost btn-xsm hidden sm:inline-flex"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
            退出
          </button>
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            className="btn btn-secondary btn-sm md:hidden"
            aria-expanded={open}
            aria-controls="site-menu"
          >
            {open ? <X className="size-4" aria-hidden="true" /> : <Menu className="size-4" aria-hidden="true" />}
            <span className="sr-only">{open ? "关闭菜单" : "打开菜单"}</span>
          </button>
        </div>
      </div>

      {open ? (
        <div id="site-menu" role="dialog" aria-modal="true" aria-label="站点菜单" className="menu-panel fixed inset-0 z-50 flex flex-col px-6 pb-8 pt-5 md:hidden">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <MoonStar className="size-4 text-[var(--site-accent)]" aria-hidden="true" />
              <span className="text-xl leading-none text-foreground">梦</span>
              <span className="text-xs tracking-[0.28em] text-[var(--site-muted)]">DREAM FLOORS</span>
            </span>
            <button type="button" onClick={() => setOpen(false)} className="btn btn-secondary btn-sm" aria-label="关闭菜单">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <nav className="mt-10 flex flex-1 flex-col" aria-label="手机主导航">
            {links.map((item, index) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.id)}
                  style={{ "--i": index } as React.CSSProperties}
                  aria-current={active ? "page" : undefined}
                  className={`menu-link flex items-center gap-4 border-b border-[var(--site-border)] py-5 text-left ${
                    active ? "text-[var(--site-accent)]" : "text-foreground"
                  }`}
                >
                  <Icon className="size-5" aria-hidden="true" />
                  <span className="flex-1">
                    <span className="heading-6 block">{item.label}</span>
                    <span className="caption-5 mt-0.5 block text-[var(--site-muted)]">{item.hint}</span>
                  </span>
                  {active ? <span className="size-1.5 rounded-full bg-[var(--site-accent)]" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </nav>

          <div className="mt-6 flex items-center justify-between gap-4 border-t border-[var(--site-border)] pt-5">
            <span className="truncate text-sm text-[var(--site-muted)]">{user.name}</span>
            <button type="button" onClick={onLogout} className="btn btn-secondary btn-sm">
              <LogOut className="size-4" aria-hidden="true" />
              退出登录
            </button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
