// @ts-nocheck -- references backend features not yet set up; typed once their tables exist
import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Trophy, Swords, Users, UserPlus, Dumbbell, Plus } from "lucide-react";
import { Wordmark } from "./brand";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { useMyProfile, useUser } from "@/hooks/use-session";
import { InstallPrompt } from "./install-prompt";
import { FirstRunSetup } from "./first-run-setup";
import { NotificationsButton } from "./notifications-button";
import { useI18n } from "@/i18n/i18n-provider";

const nav = [
  { to: "/leaderboards" as const, label: "TOP", icon: Trophy },
  { to: "/battles" as const, label: "BATTLES", icon: Swords },
  { to: "/crews" as const, label: "CREW", icon: Users },
  { to: "/workouts" as const, label: "SPLIT", icon: Dumbbell },
];

export function SiteHeader() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { user, ready } = useUser();
  const { t } = useI18n();
  const { data: profile } = useMyProfile(user?.id);
  if (/^\/(u|battles|crews|workouts|settings)(\/|$)/.test(pathname)) return null;
  return (
    <header className="sticky top-0 z-40 flex h-[68px] items-center justify-between border-b border-border/60 bg-background/95 px-4 backdrop-blur-xl md:px-6">
      <div className="flex items-center">
        {user && profile && <Link to="/u/$username" params={{ username: profile.username }} aria-label="My profile" title="My profile" className="flex h-[52px] w-[52px] items-center justify-center rounded-full border border-border bg-card p-0.5 transition hover:border-primary/50">
          <Avatar className="h-12 w-12"><AvatarImage src={profile.avatar_url ?? undefined} /><AvatarFallback className="bg-elevated text-xs font-bold">{(profile.username ?? "R").slice(0, 2).toUpperCase()}</AvatarFallback></Avatar>
        </Link>}
        {user && !profile && <Link to="/settings" aria-label="My profile" title="My profile" className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-muted-foreground"><Avatar className="h-11 w-11"><AvatarFallback>R</AvatarFallback></Avatar></Link>}
        {ready && !user && <Button asChild size="sm" variant="hero"><Link to="/auth">{t("signIn")}</Link></Button>}
      </div>
      <div className="flex items-center gap-2">
        {user && <Link to="/people" aria-label="Find friends" title="Find friends" className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-elevated hover:text-foreground"><UserPlus className="h-5 w-5" /></Link>}
        {user && <NotificationsButton />}
      </div>
    </header>
  );
}

export function DesktopSidebar() {
  const { user } = useUser();
  const { t } = useI18n();
  if (!user) return null;
  return <aside className="sticky top-[68px] hidden h-[calc(100vh-68px)] w-[220px] shrink-0 flex-col border-r border-border/70 bg-background/70 px-3 py-6 lg:flex">
    <p className="px-3 pb-3 text-[9px] font-black uppercase tracking-[.22em] text-muted-foreground">Workspace</p>
    <nav className="space-y-1">
      {nav.map(({to,label,icon:Icon})=><Link key={to} to={to} className="group flex min-h-12 items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-muted-foreground transition-all duration-200 hover:translate-x-0.5 hover:bg-elevated hover:text-foreground" activeProps={{className:"!bg-primary/10 !text-primary shadow-[inset_2px_0_0_var(--primary)]"}}><Icon className="h-[18px] w-[18px] transition group-hover:scale-110"/>{label==="TOP"?t("top"):label==="BATTLES"?t("battles"):label==="CREW"?t("crews"):t("split")}</Link>)}
    </nav>
    <div className="mt-auto space-y-2">
      <Link to="/records/new" className="flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-3 text-xs font-bold uppercase tracking-widest text-primary-foreground transition-colors hover:bg-primary/90"><Dumbbell className="h-4 w-4"/> {t("submitLift")}</Link>
    </div>
  </aside>;
}

export function MobileNav() {
  const item = "relative flex h-[48px] min-w-0 flex-1 items-center justify-center rounded-full text-foreground/90 transition-all duration-200 active:scale-95 [&_svg]:h-[26px] [&_svg]:w-[26px] [&_svg]:stroke-[2.6]";
  const active = { className: "!bg-[#080808] !text-primary shadow-[inset_0_1px_5px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.05)]" };
  return <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-50 translate-y-1 px-4 pb-[calc(env(safe-area-inset-bottom)+4px)] pt-0 lg:hidden">
    <div className="mx-auto flex h-[60px] max-w-xl items-center gap-1 rounded-full border border-white/15 bg-[#201d1e] p-[5px] shadow-[0_8px_28px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.16)] ring-1 ring-black/70 backdrop-blur-2xl">
      <Link to="/leaderboards" aria-label="TOP" title="TOP" className={item} activeProps={active}><Trophy fill="currentColor" /></Link>
      <Link to="/battles" aria-label="BATTLES" title="BATTLES" className={item} activeProps={active}><Swords fill="currentColor" /></Link>
      <Link to="/records/new" aria-label="Add a lift" title="Add" className={item}><span className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[#ffb17a]/70 bg-[radial-gradient(circle_at_35%_28%,#ffb36b,#ff6a32_62%,#d94420)] text-white shadow-[0_0_12px_rgba(255,112,54,0.55),inset_0_1px_2px_rgba(255,255,255,0.38)]"><Plus className="!h-[22px] !w-[22px] !stroke-[3]" /></span></Link>
      <Link to="/crews" aria-label="CREW" title="CREW" className={item} activeProps={active}><Users fill="currentColor" /></Link>
      <Link to="/workouts" aria-label="SPLIT" title="SPLIT" className={item} activeProps={active}><Dumbbell /></Link>
    </div>
  </nav>;
}

export function PageShell({ children }: { children: ReactNode }) {
  return <div className="min-h-screen pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0"><SiteHeader/><div className="mx-auto flex max-w-[1600px]"><DesktopSidebar/><main className="min-w-0 flex-1 px-4 py-7 md:px-6 md:py-10 lg:px-9"><div className="mx-auto w-full max-w-7xl">{children}</div></main></div><MobileNav/><InstallPrompt/><FirstRunSetup/></div>;
}
export function SiteFooter() { const { t } = useI18n(); return <footer className="border-t border-border py-10 pb-28 md:pb-10"><div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 md:flex-row md:items-center md:justify-between md:px-6"><Wordmark/><nav className="flex flex-wrap gap-5 text-sm text-muted-foreground"><Link to="/leaderboards" className="hover:text-foreground">{t("top")}</Link><Link to="/terms" className="hover:text-foreground">Terms</Link><Link to="/privacy" className="hover:text-foreground">Privacy</Link></nav><p className="eyebrow">Strength is social.</p></div></footer>; }
