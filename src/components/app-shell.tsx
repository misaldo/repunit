// @ts-nocheck -- references backend features not yet set up; typed once their tables exist
import type { ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Trophy, Swords, Users, UserPlus, LogOut, Settings, UserRound, Dumbbell, Plus } from "lucide-react";
import { Wordmark } from "./brand";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { supabase } from "@/integrations/supabase/client";
import { useMyProfile, useUser } from "@/hooks/use-session";
import { InstallPrompt } from "./install-prompt";
import { FirstRunSetup } from "./first-run-setup";
import { useI18n, LANGUAGES, LANGUAGE_LABELS } from "@/i18n/i18n-provider";

const nav = [
  { to: "/leaderboards" as const, label: "TOP", icon: Trophy },
  { to: "/battles" as const, label: "BATTLES", icon: Swords },
  { to: "/crews" as const, label: "CREW", icon: Users },
  { to: "/workouts" as const, label: "SPLIT", icon: Dumbbell },
];

export function SiteHeader() {
  const { user, ready } = useUser();
  const { language, setLanguage, t } = useI18n();
  const { data: profile } = useMyProfile(user?.id);
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error("Could not sign out. Please try again.");
      return;
    }
    qc.clear();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <header className="sticky top-0 z-40 flex h-[68px] items-center justify-between border-b border-border/60 bg-background/95 px-4 backdrop-blur-xl md:px-6">
      <div className="flex items-center gap-3"><div className="md:hidden"><Wordmark /></div><div className="hidden md:block"><span className="eyebrow">STRENGTH IS SOCIAL</span></div></div>
      <div className="flex items-center gap-3">
{ready && !user && <Button asChild size="sm" variant="hero"><Link to="/auth">{t("signIn")}</Link></Button>}
        {user && <Link to="/people" aria-label="Find friends" title="Find friends" className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-elevated hover:text-foreground"><UserPlus className="h-5 w-5" /></Link>}
        {user && <details className="group relative">
          <summary className="flex cursor-pointer list-none items-center rounded-full border border-border bg-card p-1 transition hover:border-primary/50 [&::-webkit-details-marker]:hidden">
            <Avatar className="h-9 w-9"><AvatarImage src={profile?.avatar_url ?? undefined} /><AvatarFallback className="bg-elevated text-xs font-bold">{(profile?.username ?? "R").slice(0,2).toUpperCase()}</AvatarFallback></Avatar>
          </summary>
          <div className="absolute right-0 top-12 z-50 w-64 rounded-xl border border-border bg-card p-2 shadow-xl shadow-black/30">
            <div className="border-b border-border px-3 py-3"><p className="font-semibold">{profile?.display_name || profile?.username || "Lifter"}</p><p className="text-xs text-muted-foreground">@{profile?.username ?? "member"}</p></div>
            {profile && <Link to="/u/$username" params={{ username: profile.username }} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-elevated"><UserRound className="h-4 w-4" /> {t("myProfile")}</Link>}
            <div className="px-3 py-2"><label htmlFor="repunit-language" className="mb-2 block text-xs font-semibold text-muted-foreground">{t("language")}</label><select id="repunit-language" value={language} onChange={(event) => setLanguage(event.target.value as (typeof LANGUAGES)[number])} className="min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground">{LANGUAGES.map((code) => <option key={code} value={code}>{t(LANGUAGE_LABELS[code])}</option>)}</select></div>
            <Link to="/settings" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition hover:bg-elevated"><Settings className="h-4 w-4" /> {t("settings")}</Link>
            <button onClick={signOut} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground"><LogOut className="h-4 w-4" /> {t("logOut")}</button>
          </div>
        </details>}
      </div>
    </header>
  );
}

export function DesktopSidebar() {
  const { user } = useUser();
  const { t } = useI18n();
  if (!user) return null;
  return <aside className="sticky top-[68px] hidden h-[calc(100vh-68px)] w-[220px] shrink-0 flex-col border-r border-border/70 bg-background/70 px-3 py-6 lg:flex">
    <div className="px-3 pb-7"><Wordmark /></div>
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
  const item = "relative flex h-full min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold uppercase tracking-[0.04em] text-muted-foreground transition-colors active:scale-[0.98]";
  const active = { className: "!bg-primary/10 !text-primary" };
  return <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
    <div className="mx-auto flex h-[76px] max-w-xl items-center justify-between gap-1 px-2">
      <Link to="/leaderboards" className={item} activeProps={active}><Trophy className="h-5 w-5"/><span>TOP</span></Link>
      <Link to="/battles" className={item} activeProps={active}><Swords className="h-5 w-5"/><span>BATTLES</span></Link>
      <Link to="/records/new" aria-label="Add a lift" className="relative -mt-5 flex h-[62px] w-[62px] shrink-0 flex-col items-center justify-center rounded-xl border-4 border-background bg-primary text-primary-foreground shadow-none transition-colors hover:bg-primary/90 active:scale-[0.98]">
        <Plus className="h-7 w-7"/><span className="text-[9px] font-black uppercase tracking-wider">Add</span>
      </Link>
      <Link to="/crews" className={item} activeProps={active}><Users className="h-5 w-5"/><span>CREW</span></Link>
      <Link to="/workouts" className={item} activeProps={active}><Dumbbell className="h-5 w-5"/><span>SPLIT</span></Link>
    </div>
  </nav>;
}

export function PageShell({ children }: { children: ReactNode }) {
  return <div className="min-h-screen pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0"><SiteHeader/><div className="mx-auto flex max-w-[1600px]"><DesktopSidebar/><main className="min-w-0 flex-1 px-4 py-7 md:px-6 md:py-10 lg:px-9"><div className="mx-auto w-full max-w-7xl">{children}</div></main></div><MobileNav/><InstallPrompt/><FirstRunSetup/></div>;
}
export function SiteFooter() { const { t } = useI18n(); return <footer className="border-t border-border py-10 pb-28 md:pb-10"><div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 md:flex-row md:items-center md:justify-between md:px-6"><Wordmark/><nav className="flex flex-wrap gap-5 text-sm text-muted-foreground"><Link to="/leaderboards" className="hover:text-foreground">{t("top")}</Link><Link to="/terms" className="hover:text-foreground">Terms</Link><Link to="/privacy" className="hover:text-foreground">Privacy</Link></nav><p className="eyebrow">Strength is social.</p></div></footer>; }
