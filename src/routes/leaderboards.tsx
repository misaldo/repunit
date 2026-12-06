import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageShell } from "@/components/app-shell";
import { Podium, RankList } from "@/components/leaderboard-list";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/hooks/use-session";
import { Users, Trophy, Crown, Swords, Dumbbell } from "lucide-react";
import { LiveBattleCard } from "@/components/live-battle-card";
import { toast } from "sonner";

export const Route = createFileRoute("/leaderboards")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "TOP — REPUNIT" },
      { name: "description", content: "Global strength rankings for lifters and crews." },
      { property: "og:title", content: "TOP — REPUNIT" },
      { property: "og:description", content: "Who is the strongest?" },
    ],
  }),
  component: Boards,
});

type Lift = "total" | "bench" | "squat" | "deadlift";
type Period = "week" | "month" | "all";
type Scope = "global" | "crew";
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
  logo_url?: string | null;
  accent_color: string | null;
  member_count: number;
  score: number;
};
const DEMO_PROFILES = [
  { username: "iron_marek", total: 742.5, bench: 220, squat: 275, deadlift: 320 },
  { username: "alex_lifts", total: 710, bench: 205, squat: 265, deadlift: 305 },
  { username: "viktor_strength", total: 687.5, bench: 200, squat: 257.5, deadlift: 295 },
  { username: "tom_power", total: 665, bench: 190, squat: 250, deadlift: 285 },
  { username: "david_barbell", total: 650, bench: 185, squat: 245, deadlift: 280 },
  { username: "filip_gym", total: 632.5, bench: 180, squat: 237.5, deadlift: 275 },
  { username: "max_strong", total: 615, bench: 175, squat: 230, deadlift: 267.5 },
  { username: "adam_lifts", total: 600, bench: 170, squat: 225, deadlift: 260 },
  { username: "lukas_power", total: 585, bench: 165, squat: 220, deadlift: 252.5 },
  { username: "dan_strength", total: 570, bench: 160, squat: 215, deadlift: 245 },
] as const;

async function topRpc<T>(name: string, args: Record<string, unknown>) {
  const client = supabase as unknown as {
    rpc: (
      functionName: string,
      parameters: Record<string, unknown>,
    ) => Promise<{
      data: T | null;
      error: { message: string } | null;
    }>;
  };
  return client.rpc(name, args);
}

function Boards() {
  const [tab, setTab] = useState<"lifters" | "crews">("lifters");
  const [lift, setLift] = useState<Lift>("total");
  const period: Period = "all";
  const [scope, setScope] = useState<Scope>("global");
  const { user } = useUser();
  const sentinel = useRef<HTMLDivElement | null>(null);

  const lifters = useInfiniteQuery({
    queryKey: ["top-db-lifters-v2", lift, period, scope, user?.id],
    enabled: tab === "lifters" && (scope === "global" || !!user),
    initialPageParam: null as Record<string, string | number> | null,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 2,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await topRpc<LifterRow[]>("get_top_lifters", {
        _lift: lift,
        _period: period,
        _scope: scope,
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

  const rows = useMemo(() => lifters.data?.pages.flat() ?? [], [lifters.data]);
  const demoRows = useMemo(
    () =>
      DEMO_PROFILES.map((profile, index) => ({
        rank_position: index + 1,
        user_id: `demo-${profile.username}`,
        username: profile.username,
        display_name: profile.username,
        avatar_url: null,
        weight_kg: profile[lift],
        reps: 1,
        lift_id: null,
        lifted_on: "2026-11-30",
        has_video: false,
      })) as LifterRow[],
    [lift],
  );
  const isDemo = rows.length === 0 && !lifters.isLoading && !lifters.isError;
  const displayRows = isDemo ? demoRows : rows;
  const crewQuery = useQuery({
    queryKey: ["top-db-crews-v2", lift, period, user?.id],
    enabled: tab === "crews" && !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const [{ data, error }, { data: memberships, error: membershipError }] = await Promise.all([
        topRpc<CrewRow[]>("get_top_crews", { _lift: lift, _period: period, _limit: 100 }),
        supabase.from("crew_members").select("crew_id").eq("user_id", user!.id),
      ]);
      if (error) throw error;
      if (membershipError) throw membershipError;
      const crews = (data ?? []) as CrewRow[];
      const crewIds = crews.map((row) => row.crew_id);
      let logos = new Map<string, string>();
      if (crewIds.length) {
        const { data: logoRows, error: logoError } = await (supabase as any)
          .from("crews")
          .select("id, logo_url")
          .in("id", crewIds);
        if (!logoError) {
          logos = new Map(
            (logoRows ?? [])
              .filter((row: { id: string; logo_url: string | null }) => Boolean(row.logo_url))
              .map((row: { id: string; logo_url: string }) => [row.id, row.logo_url]),
          );
        } else {
          console.warn("Could not load Crew profile photos for TOP:", logoError);
        }
      }
      const mine = new Set((memberships ?? []).map((item) => item.crew_id));
      return crews.map((row) => ({
        ...row,
        logo_url: logos.get(row.crew_id) ?? null,
        is_mine: mine.has(row.crew_id),
      }));
    },
  });
  const crewRows = crewQuery.data ?? [];
  const ownCrew = crewRows.find((row) => row.is_mine);
  const myRankQuery = useQuery({
    queryKey: ["top-my-rank-v2", lift, period, scope, user?.id],
    enabled: tab === "lifters" && !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await topRpc<{
        rank: number | null;
        value: number | null;
        gap_kg: number | null;
      }>("get_my_rank", {
        _lift: lift,
        _period: period,
        _scope: scope,
      });
      if (error) throw error;
      return data as { rank: number | null; value: number | null; gap_kg: number | null };
    },
  });
  const queryClient = useQueryClient();
  const privacyQuery = useQuery({
    queryKey: ["top-privacy", user?.id],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return Boolean((data as unknown as { top_opt_out?: boolean } | null)?.top_opt_out);
    },
  });
  const changeTopPrivacy = async (hidden: boolean) => {
    const { error } = await topRpc<null>("set_top_opt_out", { _opt_out: hidden });
    if (error) {
      toast.error("Could not update TOP privacy");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["top-privacy", user?.id] });
    await queryClient.invalidateQueries({ queryKey: ["top-db-lifters-v2"] });
    await queryClient.invalidateQueries({ queryKey: ["top-my-rank-v2"] });
    toast.success(hidden ? "Hidden from public TOP" : "Visible on public TOP");
  };
  const shareRank = async () => {
    const rank = myRankQuery.data?.rank;
    if (!rank) return;
    const label = lift === "total" ? "Total" : lift.charAt(0).toUpperCase() + lift.slice(1);
    const message = `I'm #${rank} on REPUNIT TOP for ${label} (${"All time"}). Can you beat me?`;
    try {
      if (navigator.share)
        await navigator.share({
          title: "My REPUNIT rank",
          text: message,
          url: window.location.origin,
        });
      else {
        await navigator.clipboard.writeText(`${message} ${window.location.origin}`);
        toast.success("Rank copied to clipboard");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError")
        toast.error("Could not share your rank");
    }
  };

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = lifters;
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage || isFetchingNextPage || tab !== "lifters") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void fetchNextPage();
      },
      { rootMargin: "320px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, tab]);

  const chip = (active: boolean) =>
    cn(
      "min-h-11 shrink-0 rounded-xl border px-3 py-2 text-xs font-black uppercase tracking-wide transition-colors",
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground",
    );
  const tabs = (value: "lifters" | "crews", label: string, Icon: typeof Trophy) => (
    <button
      key={value}
      type="button"
      onClick={() => setTab(value)}
      aria-pressed={tab === value}
      className={cn(
        "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl text-xs font-black uppercase tracking-wide transition",
        tab === value
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-elevated hover:text-foreground",
      )}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
  const skeleton = (
    <div className="space-y-3" aria-label="Loading TOP">
      {[0, 1, 2, 3, 4].map((n) => (
        <div
          key={n}
          className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"
        >
          <div className="h-10 w-10 animate-pulse rounded-full bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/3 rounded bg-muted" />
            <div className="h-2 w-1/2 rounded bg-muted" />
          </div>
          <div className="h-6 w-16 rounded bg-muted" />
        </div>
      ))}
    </div>
  );

  return (
    <PageShell>
      <header className="mb-7 flex justify-center py-5 sm:py-7">
        <h1 className="font-stat text-6xl font-black uppercase leading-none tracking-[-0.06em] sm:text-7xl">
          TOP
        </h1>
      </header>

      <div className="mt-5 grid grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-1">
        {tabs("lifters", "Lifters", Trophy)}
        {tabs("crews", "Crews", Users)}
      </div>

      <div className="mt-5 grid grid-cols-4 gap-2">
        {(["total", "bench", "squat", "deadlift"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={lift === value}
            onClick={() => setLift(value)}
            className={chip(lift === value)}
          >
            {value === "total" ? "Total" : value.charAt(0).toUpperCase() + value.slice(1)}
          </button>
        ))}
      </div>



      {tab === "lifters" ? (
        <div className="mt-6 space-y-5">
          {!user && scope !== "global" ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-center">
              <p className="font-semibold">Sign in to use this ranking scope.</p>
              <Button asChild variant="hero" className="mt-4">
                <Link to="/auth">Sign in</Link>
              </Button>
            </div>
          ) : lifters.isLoading && rows.length === 0 ? (
            skeleton
          ) : lifters.isError && rows.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-center">
              <p className="font-semibold">TOP is temporarily unavailable.</p>
              <Button variant="line" className="mt-4" onClick={() => void lifters.refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <>
              {displayRows.length >= 3 && (
                <Podium
                  rows={displayRows.slice(0, 3) as unknown as ComponentProps<typeof Podium>["rows"]}
                  {...(user ? { currentUserId: user.id } : {})}
                />
              )}
              {displayRows.length > 0 && displayRows.length < 3 && (
                <RankList
                  rows={displayRows as unknown as ComponentProps<typeof RankList>["rows"]}
                  start={0}
                  {...(user ? { currentUserId: user.id } : {})}
                />
              )}
              {displayRows.length > 3 && (
                <RankList
                  rows={displayRows.slice(3) as unknown as ComponentProps<typeof RankList>["rows"]}
                  start={3}
                  {...(user ? { currentUserId: user.id } : {})}
                />
              )}
              {user && myRankQuery.data?.rank && (
                <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-primary/35 bg-primary/[0.08] p-4">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-primary">
                      Your position
                    </p>
                    <p className="font-stat mt-1 text-4xl">#{myRankQuery.data.rank}</p>
                    {myRankQuery.data.rank <= 10 ? (
                      <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-primary">
                        TOP 10 milestone
                      </p>
                    ) : myRankQuery.data.rank <= 100 ? (
                      <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-primary">
                        TOP 100 milestone
                      </p>
                    ) : null}
                    {myRankQuery.data.gap_kg !== null && (
                      <p className="text-xs text-muted-foreground">
                        {myRankQuery.data.gap_kg} kg to the next rank
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="hero"
                    className="min-h-11"
                    onClick={() => void shareRank()}
                  >
                    Share rank
                  </Button>
                </div>
              )}
              <div ref={sentinel} className="h-2" />
              {lifters.isFetchingNextPage && skeleton}
              {lifters.hasNextPage && !lifters.isFetchingNextPage && (
                <button
                  type="button"
                  onClick={() => void lifters.fetchNextPage()}
                  className="min-h-11 w-full rounded-xl border border-border bg-card text-xs font-bold uppercase tracking-wide text-muted-foreground hover:border-primary/50"
                >
                  Load more
                </button>
              )}
              {!lifters.hasNextPage && rows.length > 0 && (
                <p className="py-3 text-center text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  End of TOP
                </p>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {!user ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-center">
              <p className="font-semibold">Sign in to view Crew rankings.</p>
              <Button asChild variant="hero" className="mt-4">
                <Link to="/auth">Sign in</Link>
              </Button>
            </div>
          ) : crewQuery.isLoading ? (
            skeleton
          ) : crewQuery.isError ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-center">
              <p className="font-semibold">Crew rankings are temporarily unavailable.</p>
              <Button variant="line" className="mt-4" onClick={() => void crewQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : crewRows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center">
              <Users className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 font-bold">No Crew results yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Create or join a Crew to compete.
              </p>
              <Button asChild variant="hero" className="mt-4">
                <Link to="/crews">Explore Crews</Link>
              </Button>
            </div>
          ) : (
            <>
              {ownCrew && (
                <div className="flex items-center justify-between rounded-xl border border-primary/40 bg-primary/10 px-4 py-3">
                  <span className="text-xs font-black uppercase tracking-widest text-primary">
                    Your Crew · #{ownCrew.rank_position}
                  </span>
                  <Crown className="h-4 w-4 text-primary" />
                </div>
              )}
              {crewRows.length >= 3 && (
                <div className="grid grid-cols-3 items-end gap-2">
                  {[crewRows[1], crewRows[0], crewRows[2]].map((crew, index) => {
                    if (!crew) return null;
                    const place = index === 1 ? 1 : index === 0 ? 2 : 3;
                    return (
                      <Link
                        key={crew.crew_id}
                        to="/crews/$id"
                        params={{ id: crew.crew_id }}
                        className={cn(
                          "battle-enter relative flex min-w-0 flex-col items-center rounded-2xl border border-border bg-card p-3 text-center shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg sm:p-4",
                          place === 1 && "z-10 min-h-40 border-gold/55 bg-gold/[0.07] shadow-[0_14px_34px_-18px_color-mix(in_oklab,var(--gold)_55%,transparent)]",
                          place === 2 && "min-h-32 border-silver/45 bg-silver/[0.04]",
                          place === 3 && "min-h-32 border-bronze/45 bg-bronze/[0.04]",
                        )}
                      >
                        <span className={cn("font-stat text-2xl", place === 1 ? "text-gold" : place === 2 ? "text-silver" : "text-bronze")}>
                          {place === 1 ? (
                            <Crown className="mx-auto h-5 w-5 text-primary" />
                          ) : (
                            `#${place}`
                          )}
                        </span>
                        <span
                          className="mt-2 flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl border border-border bg-elevated shadow-inner"
                          style={{ borderColor: crew.accent_color ?? undefined }}
                        >
                          {crew.logo_url ? (
                            <img src={crew.logo_url} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <span className="font-stat text-3xl font-black uppercase leading-none tracking-tight text-foreground">
                              {crew.name.trim().charAt(0) || "C"}
                            </span>
                          )}
                        </span>
                        <b className="mt-2 w-full truncate text-[10px] font-black uppercase">
                          {crew.name}
                        </b>
                        <span className="font-stat mt-1 text-xl sm:text-2xl">
                          {Math.round(Number(crew.score)).toLocaleString()}
                        </span>
                        <span className="text-[9px] uppercase text-muted-foreground">kg total</span>
                      </Link>
                    );
                  })}
                </div>
              )}
              <div className="overflow-hidden rounded-2xl border border-border bg-card">
                {(crewRows.length >= 3 ? crewRows.slice(3) : crewRows).map((crew) => (
                  <Link
                    key={crew.crew_id}
                    to="/crews/$id"
                    params={{ id: crew.crew_id }}
                    className={cn(
                      "battle-enter grid grid-cols-[2rem_2.75rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-3 py-4 transition last:border-0 hover:bg-elevated sm:px-4",
                      crew.is_mine && "bg-primary/[0.08]",
                    )}
                  >
                    <span
                      className={cn(
                        "font-stat text-xl",
                        crew.is_mine ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {crew.rank_position}
                    </span>
                    <span
                      className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border border-border bg-elevated shadow-inner"
                      style={{ borderColor: crew.accent_color ?? undefined }}
                    >
                      {crew.logo_url ? (
                        <img src={crew.logo_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="font-stat text-2xl font-black uppercase leading-none tracking-tight text-foreground">
                          {crew.name.trim().charAt(0) || "C"}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0">
                      <b className="block truncate text-xs font-black uppercase">
                        {crew.name}
                        {crew.is_mine && (
                          <span className="ml-1.5 text-[8px] text-primary">YOU</span>
                        )}
                      </b>
                      <span className="mt-1 block text-[10px] text-muted-foreground">
                        {crew.member_count} members
                      </span>
                    </span>
                    <span className="text-right">
                      <b className="font-stat text-lg tabular-nums">
                        {Math.round(Number(crew.score)).toLocaleString()}
                      </b>
                      <span className="block text-[9px] text-muted-foreground">kg total</span>
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {tab === "lifters" && user && (
        <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <span>
            <span className="block text-xs font-bold">Hide me from public TOP</span>
            <span className="block text-[10px] text-muted-foreground">
              Your lifts stay saved and visible inside your Crews.
            </span>
          </span>
          <input
            type="checkbox"
            checked={privacyQuery.data ?? false}
            disabled={privacyQuery.isLoading || privacyQuery.isError}
            onChange={(event) => void changeTopPrivacy(event.target.checked)}
            className="h-5 w-5 accent-primary"
          />
        </label>
      )}
      <div className="mt-8 space-y-3">
        <LiveBattleCard compact />
        <Link
          to="/battles"
          className="flex min-h-12 items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm font-black uppercase tracking-wide text-foreground transition hover:border-primary/50 hover:bg-elevated"
        >
          <span className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-primary" />
            BATTLES
            <span className="text-xs font-medium normal-case tracking-normal text-muted-foreground">
              Live competition
            </span>
          </span>
          <span className="text-primary">→</span>
        </Link>
      </div>
    </PageShell>
  );
}
