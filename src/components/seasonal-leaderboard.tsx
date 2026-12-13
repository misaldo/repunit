import { Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Award, ChevronRight, Crown, Dumbbell, Medal, Play, Shield, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { AvatarChip } from "@/components/avatar-chip";
import { Button } from "@/components/ui/button";
import { LiveBattleCard } from "@/components/live-battle-card";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/hooks/use-session";
import { cn } from "@/lib/utils";

type Lift = "total" | "bench" | "squat" | "deadlift";
type LifterRow = {
  rank_position: number;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  weight_kg: number;
  reps: number;
  lift_id: string | null;
  lifted_on: string;
  has_video: boolean;
};
type CrewRow = {
  rank_position: number;
  crew_id: string;
  name: string;
  emblem: string | null;
  accent_color: string | null;
  member_count: number;
  score: number;
  logo_url?: string | null;
  is_mine?: boolean;
};
type Cursor = Record<string, string | number> | null;

function topRpc<T>(name: string, args: Record<string, unknown>) {
  const client = supabase as unknown as {
    rpc: (functionName: string, parameters: Record<string, unknown>) => Promise<{
      data: T | null;
      error: { message: string } | null;
    }>;
  };
  return client.rpc(name, args);
}

function getSeasonWindow(now = new Date()) {
  const year = now.getUTCFullYear();
  const quarter = Math.floor(now.getUTCMonth() / 3);
  const start = new Date(Date.UTC(year, quarter * 3, 1));
  const end = new Date(Date.UTC(year, quarter * 3 + 3, 1));
  const format = (date: Date) => date.toISOString().slice(0, 10);
  const daysLeft = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86_400_000));
  return {
    year,
    number: quarter + 1,
    start: format(start),
    end: format(end),
    daysLeft,
    label: `SEASON 0${quarter + 1}`,
  };
}

function rankTone(rank: number) {
  if (rank === 1) return "text-gold";
  if (rank === 2) return "text-silver";
  if (rank === 3) return "text-bronze";
  return "text-muted-foreground";
}

function LeaderboardRow({
  row,
  currentUserId,
}: {
  row: LifterRow;
  currentUserId: string | undefined;
}) {
  const mine = currentUserId === row.user_id;
  return (
    <div
      className={cn(
        "grid grid-cols-[2.4rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-border/80 px-3 py-3.5 transition-colors last:border-0 sm:grid-cols-[3rem_minmax(0,1fr)_7rem_6.5rem] sm:px-4",
        mine && "bg-primary/[0.09]",
        row.rank_position === 1 && "bg-gold/[0.055]",
      )}
    >
      <span className={cn("font-stat text-2xl tabular-nums sm:text-3xl", rankTone(row.rank_position))}>
        {String(row.rank_position).padStart(2, "0")}
      </span>
      <div className="flex min-w-0 items-center gap-2">
        <Link to="/u/$username" params={{ username: row.username }} className="flex min-w-0 flex-1 items-center gap-3">
          <AvatarChip name={row.username} url={row.avatar_url} className="h-10 w-10 shrink-0 sm:h-11 sm:w-11" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-foreground">
              {row.display_name || row.username}
              {mine && <span className="ml-2 text-[9px] font-black uppercase tracking-wider text-primary">You</span>}
            </span>
            <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">@{row.username}</span>
          </span>
        </Link>
        <span className="flex shrink-0 items-center gap-1">
          <Link to="/u/$username" params={{ username: row.username }} hash="training-split" aria-label="View training split" title="View SPLIT" className="inline-flex h-8 w-8 items-center justify-center border border-border bg-elevated/70 text-muted-foreground transition hover:border-primary/50 hover:text-primary">
            <Dumbbell className="h-4 w-4" />
          </Link>
          {row.lift_id && (
            <Link to="/records/$id" params={{ id: row.lift_id }} aria-label="View PR video and lift results" title="View PR" className="inline-flex h-8 w-8 items-center justify-center border border-primary/50 bg-primary text-primary-foreground transition hover:bg-primary/90">
              <Play className="h-3.5 w-3.5 fill-current" />
            </Link>
          )}
        </span>
      </div>
      <span className="hidden text-right text-xs text-muted-foreground sm:block">
        {row.reps > 1 ? `× ${row.reps} reps` : row.lifted_on}
      </span>
      <span className="text-right">
        <span className="font-stat text-2xl leading-none tabular-nums sm:text-3xl">{Number(row.weight_kg).toLocaleString()}</span>
        <span className="ml-1 text-[10px] font-bold uppercase text-muted-foreground">kg</span>
      </span>
    </div>
  );
}

function CrewLeaderboardRow({
  row,
  currentUser,
}: {
  row: CrewRow;
  currentUser: boolean;
}) {
  return (
    <Link
      to="/crews/$id"
      params={{ id: row.crew_id }}
      className={cn(
        "grid grid-cols-[2.4rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-border/80 px-3 py-3.5 transition-colors last:border-0 hover:bg-elevated/70 sm:grid-cols-[3rem_minmax(0,1fr)_7rem_6.5rem] sm:px-4",
        currentUser && "bg-primary/[0.09]",
        row.rank_position === 1 && "bg-gold/[0.055]",
      )}
    >
      <span className={cn("font-stat text-2xl tabular-nums sm:text-3xl", rankTone(row.rank_position))}>
        {String(row.rank_position).padStart(2, "0")}
      </span>
      <span className="flex min-w-0 items-center gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-elevated sm:h-11 sm:w-11"
          style={{ borderColor: row.accent_color ?? undefined }}
        >
          {row.logo_url ? (
            <img src={row.logo_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="font-stat text-2xl">{row.name.trim().charAt(0) || "C"}</span>
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold text-foreground">
            {row.name}
            {currentUser && <span className="ml-2 text-[9px] font-black uppercase tracking-wider text-primary">Your crew</span>}
          </span>
          <span className="mt-0.5 block text-[10px] text-muted-foreground">{row.member_count} members</span>
        </span>
      </span>
      <span className="hidden text-right text-xs text-muted-foreground sm:block">TOP 5 LIFTERS</span>
      <span className="text-right">
        <span className="font-stat text-2xl leading-none tabular-nums sm:text-3xl">{Math.round(Number(row.score)).toLocaleString()}</span>
        <span className="ml-1 text-[10px] font-bold uppercase text-muted-foreground">kg</span>
      </span>
    </Link>
  );
}

export function SeasonalLeaderboard() {
  const season = useMemo(() => getSeasonWindow(), []);
  const [tab, setTab] = useState<"lifters" | "crews">("lifters");
  const [lift, setLift] = useState<Lift>("total");
  const { user } = useUser();
  const queryClient = useQueryClient();

  const lifters = useInfiniteQuery({
    queryKey: ["season-top-lifters", lift, season.start, user?.id],
    enabled: tab === "lifters",
    initialPageParam: null as Cursor,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 2,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await topRpc<LifterRow[]>("get_season_top_lifters", {
        _lift: lift,
        _season_start: season.start,
        _season_end: season.end,
        _limit: 50,
        _cursor: pageParam,
      });
      if (error) throw error;
      return (data ?? []) as LifterRow[];
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.length < 50) return undefined;
      const last = lastPage.at(-1);
      if (!last) return undefined;
      return {
        weight_kg: last.weight_kg,
        reps: last.reps,
        lifted_on: last.lifted_on,
        user_id: last.user_id,
      };
    },
  });
  const lifterRows = useMemo(() => lifters.data?.pages.flat() ?? [], [lifters.data]);

  const crews = useQuery({
    queryKey: ["season-top-crews", lift, season.start, user?.id],
    enabled: tab === "crews" && !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const [{ data, error }, { data: memberships, error: membershipError }] = await Promise.all([
        topRpc<CrewRow[]>("get_season_top_crews", {
          _lift: lift,
          _season_start: season.start,
          _season_end: season.end,
          _limit: 100,
        }),
        supabase.from("crew_members").select("crew_id").eq("user_id", user!.id),
      ]);
      if (error) throw error;
      if (membershipError) throw membershipError;
      const rows = (data ?? []) as CrewRow[];
      const ids = rows.map((row) => row.crew_id);
      const logos = new Map<string, string>();
      if (ids.length) {
        const { data: logoRows, error: logoError } = await (supabase as any)
          .from("crews").select("id, logo_url").in("id", ids);
        if (!logoError) for (const row of logoRows ?? []) if (row.logo_url) logos.set(row.id, row.logo_url);
      }
      const mine = new Set((memberships ?? []).map((item) => item.crew_id));
      return rows.map((row) => ({
        ...row,
        logo_url: logos.get(row.crew_id) ?? null,
        is_mine: mine.has(row.crew_id),
      }));
    },
  });
  const crewRows = crews.data ?? [];

  const myRank = useQuery({
    queryKey: ["season-my-rank", lift, season.start, user?.id],
    enabled: tab === "lifters" && !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await topRpc<{ rank: number | null; value: number | null; gap_kg: number | null }>(
        "get_my_season_rank",
        { _lift: lift, _season_start: season.start, _season_end: season.end },
      );
      if (error) throw error;
      return data;
    },
  });

  const privacy = useQuery({
    queryKey: ["top-privacy", user?.id],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle();
      if (error) throw error;
      return Boolean((data as unknown as { top_opt_out?: boolean } | null)?.top_opt_out);
    },
  });

  const changePrivacy = async (hidden: boolean) => {
    const { error } = await topRpc<null>("set_top_opt_out", { _opt_out: hidden });
    if (error) {
      toast.error("Could not update TOP privacy");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["top-privacy", user?.id] });
    await queryClient.invalidateQueries({ queryKey: ["season-top-lifters"] });
    await queryClient.invalidateQueries({ queryKey: ["season-my-rank"] });
    toast.success(hidden ? "Hidden from public TOP" : "Visible on public TOP");
  };

  const shareRank = async () => {
    const rank = myRank.data?.rank;
    if (!rank) return;
    const label = lift === "total" ? "Total" : lift.charAt(0).toUpperCase() + lift.slice(1);
    const message = `I'm #${rank} on REPUNIT Season ${season.number} TOP for ${label}. Can you beat me?`;
    try {
      if (navigator.share) await navigator.share({ title: "My REPUNIT seasonal rank", text: message, url: window.location.origin });
      else {
        await navigator.clipboard.writeText(`${message} ${window.location.origin}`);
        toast.success("Rank copied to clipboard");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") toast.error("Could not share your rank");
    }
  };

  const tabs = (value: "lifters" | "crews", label: string, Icon: typeof Trophy) => (
    <button
      key={value}
      type="button"
      onClick={() => setTab(value)}
      aria-pressed={tab === value}
      className={cn(
        "flex min-h-12 flex-1 items-center justify-center gap-2 border-b-2 px-4 text-xs font-black uppercase tracking-[0.16em] transition",
        tab === value ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="h-4 w-4" />{label}
    </button>
  );

  const loadingRows = (
    <div className="divide-y divide-border" aria-label="Loading seasonal rankings">
      {[0, 1, 2, 3, 4].map((n) => (
        <div key={n} className="flex items-center gap-4 px-4 py-4">
          <div className="h-7 w-7 animate-pulse rounded bg-muted" />
          <div className="h-10 w-10 animate-pulse rounded-full bg-muted" />
          <div className="h-3 flex-1 animate-pulse rounded bg-muted" />
          <div className="h-6 w-16 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );

  const currentRowsLoading = tab === "lifters" ? lifters.isLoading : crews.isLoading;
  const currentRowsError = tab === "lifters" ? lifters.isError : crews.isError;
  const empty = tab === "lifters" ? lifterRows.length === 0 : crewRows.length === 0;

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-5 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow text-primary">REPUNIT / COMPETITIVE RANKINGS</p>
          <h1 className="font-stat mt-2 text-6xl font-black uppercase leading-[0.82] tracking-[-0.055em] sm:text-7xl">TOP<span className="text-primary">.</span></h1>
        </div>
        <div className="flex items-center gap-3 sm:pb-1">
          <div className="text-right">
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Current ranking</p>
            <p className="mt-1 text-sm font-bold uppercase tracking-wider">{season.label} · {season.year}</p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center border border-primary/40 bg-primary/10 text-primary">
            <Trophy className="h-5 w-5" />
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden border border-border bg-card">
        <div className="absolute inset-y-0 right-0 hidden w-[34%] border-l border-border/70 bg-primary/[0.035] md:block" />
        <div className="relative grid gap-5 p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_250px] md:items-center md:px-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 border border-primary/40 bg-primary/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.18em] text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Season in progress
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{String(season.number).padStart(2, "0")} / 04 annual seasons</span>
            </div>
            <h2 className="font-stat mt-4 text-4xl font-black uppercase leading-none tracking-tight sm:text-5xl">
              {season.label}<span className="text-primary"> / {season.year}</span>
            </h2>
            <p className="mt-2 text-xs text-muted-foreground">Verified strength decides the champion. Every lift counts toward the season.</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              <span>{season.start} — {new Date(new Date(season.end).getTime() - 86_400_000).toISOString().slice(0, 10)}</span>
              <span className="text-primary">4 seasons every year</span>
            </div>
          </div>
          <div className="relative border-t border-border pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Season closes in</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-stat text-5xl leading-none tabular-nums">{season.daysLeft}</span>
              <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">days</span>
            </div>
            <p className="mt-2 text-[10px] text-muted-foreground">Final rankings lock when the season ends.</p>
          </div>
        </div>
      </section>

      <div className="flex border-b border-border">
        {tabs("lifters", "Lifters", Trophy)}
        {tabs("crews", "Crews", Users)}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Competition category</p>
          <h2 className="mt-1 text-lg font-bold uppercase tracking-wide">{tab === "lifters" ? "Lifter standings" : "Crew standings"}</h2>
        </div>
        <div className="flex flex-wrap gap-1 border border-border bg-surface p-1">
          {(["total", "bench", "squat", "deadlift"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={lift === value}
              onClick={() => setLift(value)}
              className={cn(
                "min-h-9 px-3 text-[9px] font-black uppercase tracking-[0.12em] transition",
                lift === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-elevated hover:text-foreground",
              )}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="min-w-0 border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-4 sm:px-5">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-primary">Season leaderboard</p>
              <h3 className="mt-1 text-base font-bold uppercase tracking-wide">{tab === "lifters" ? "Top lifters" : "Top crews"}</h3>
            </div>
            <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Verified only</span>
          </div>
          <div className="grid grid-cols-[2.4rem_minmax(0,1fr)_auto] gap-3 border-b border-border bg-surface px-3 py-2.5 text-[8px] font-black uppercase tracking-[0.18em] text-muted-foreground sm:grid-cols-[3rem_minmax(0,1fr)_7rem_6.5rem] sm:px-4">
            <span>Rank</span><span>{tab === "lifters" ? "Competitor" : "Crew"}</span><span className="hidden text-right sm:block">{tab === "lifters" ? "Best lift" : "Scoring"}</span><span className="text-right">{lift === "total" ? "Total" : lift}</span>
          </div>
          {currentRowsLoading ? loadingRows : currentRowsError ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold">Season rankings are temporarily unavailable.</p>
              <Button variant="line" className="mt-4" onClick={() => void (tab === "lifters" ? lifters.refetch() : crews.refetch())}>Retry</Button>
            </div>
          ) : tab === "crews" && !user ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold">Sign in to view Crew rankings.</p>
              <Button asChild variant="hero" className="mt-4"><Link to="/auth">Sign in</Link></Button>
            </div>
          ) : empty ? (
            <div className="p-10 text-center">
              <Trophy className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm font-bold uppercase tracking-wide">No results yet</p>
              <p className="mt-1 text-xs text-muted-foreground">Verified lifts will appear here as the season progresses.</p>
              {tab === "crews" && <Button asChild variant="hero" className="mt-4"><Link to="/crews">Explore Crews</Link></Button>}
            </div>
          ) : tab === "lifters" ? (
            <>
              {lifterRows.map((row) => <LeaderboardRow key={row.user_id} row={row} currentUserId={user?.id} />)}
              {lifters.hasNextPage && (
                <button type="button" disabled={lifters.isFetchingNextPage} onClick={() => void lifters.fetchNextPage()} className="min-h-11 w-full border-t border-border text-[10px] font-black uppercase tracking-[0.16em] text-primary hover:bg-elevated disabled:opacity-50">
                  {lifters.isFetchingNextPage ? "Loading…" : "Load more competitors"}
                </button>
              )}
            </>
          ) : (
            crewRows.map((row) => <CrewLeaderboardRow key={row.crew_id} row={row} currentUser={Boolean(row.is_mine)} />)
          )}
        </section>

        <aside className="space-y-4">
          <section className="relative overflow-hidden border border-gold/35 bg-card p-5">
            <div className="absolute right-0 top-0 h-24 w-24 translate-x-7 -translate-y-7 border border-gold/20" />
            <p className="relative flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-gold"><Award className="h-4 w-4" /> Season reward</p>
            <h3 className="font-stat relative mt-5 text-3xl font-black uppercase leading-none">The champion</h3>
            <p className="relative mt-2 text-xs leading-relaxed text-muted-foreground">Finish the season at #1 and claim the exclusive REPUNIT Season Champion title.</p>
            <div className="relative mt-5 flex items-center gap-3 border-t border-border pt-4">
              <div className="flex h-11 w-11 items-center justify-center border border-gold/40 bg-gold/10 text-gold"><Crown className="h-5 w-5" /></div>
              <div><p className="text-xs font-bold uppercase">Champion award</p><p className="mt-0.5 text-[9px] uppercase tracking-wider text-muted-foreground">Lifters + Crews</p></div>
            </div>
          </section>

          {tab === "lifters" && user && (
            <section className="border border-border bg-card p-5">
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-primary">Your season</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div>
                  <p className="font-stat text-5xl leading-none">{myRank.data?.rank ? `#${myRank.data.rank}` : "—"}</p>
                  <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Current position</p>
                </div>
                <Medal className="mb-1 h-7 w-7 text-muted-foreground" />
              </div>
              {myRank.data?.gap_kg != null && <p className="mt-3 text-xs text-muted-foreground">{myRank.data.gap_kg} kg to the next position</p>}
              <Button type="button" variant="hero" className="mt-4 w-full" disabled={!myRank.data?.rank} onClick={() => void shareRank()}>Share season rank</Button>
            </section>
          )}

          {tab === "crews" && (
            <section className="border border-border bg-card p-5">
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-primary">Crew competition</p>
              <div className="mt-3 flex items-center gap-3"><Shield className="h-7 w-7 text-primary" /><p className="text-xs leading-relaxed text-muted-foreground">The five strongest eligible members contribute to their Crew's seasonal total.</p></div>
            </section>
          )}

          {tab === "lifters" && user && (
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 border border-border bg-card px-4 py-3">
              <span className="text-xs font-semibold">Hide me from public TOP</span>
              <input type="checkbox" checked={privacy.data ?? false} disabled={privacy.isLoading || privacy.isError} onChange={(event) => void changePrivacy(event.target.checked)} className="h-5 w-5 accent-primary" />
            </label>
          )}

          <LiveBattleCard compact />
          <Link to="/battles" className="flex min-h-11 items-center justify-between border border-border bg-card px-4 text-[10px] font-black uppercase tracking-[0.16em] transition hover:border-primary/50 hover:bg-elevated">
            <span className="flex items-center gap-2"><Users className="h-4 w-4 text-primary" /> Weekly Crew Battles</span><ChevronRight className="h-4 w-4 text-primary" />
          </Link>
        </aside>
      </div>
    </div>
  );
}
