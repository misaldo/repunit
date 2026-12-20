import { Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Crown, Dumbbell, Medal, Play, Shield, Trophy } from "lucide-react";
import { toast } from "sonner";
import { AvatarChip } from "@/components/avatar-chip";
import { Button } from "@/components/ui/button";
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
  country_code?: string | null;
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
type GymRow = { rank_position:number; gym_id:string; name:string; city:string; country:string; member_count:number; score:number; best_user_id:string|null; best_username:string|null; best_avatar_url:string|null; best_user_score:number|null };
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

function countryFlag(countryCode: string | null | undefined) {
  if (!countryCode || !/^[a-z]{2}$/i.test(countryCode)) return null;
  return String.fromCodePoint(...Array.from(countryCode.toUpperCase(), (letter) => 127397 + letter.charCodeAt(0)));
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
      style={{ animationDelay: `${Math.min(Math.max(row.rank_position - 4, 0) * 24, 240)}ms` }}
      className={cn(
        "repunit-rank-enter grid grid-cols-[1.8rem_minmax(0,1fr)_2rem_2rem_auto] items-center gap-2 border-b border-border/70 px-2.5 py-3.5 transition-colors last:border-0 sm:grid-cols-[3rem_minmax(0,1fr)_2.5rem_2.5rem_auto] sm:gap-3 sm:px-4",
        mine && "bg-primary/[0.07]",
        row.rank_position === 1 && "bg-gold/[0.045]",
      )}
    >
      <span className={cn("font-stat text-2xl tabular-nums sm:text-3xl", rankTone(row.rank_position))}>
        {String(row.rank_position).padStart(2, "0")}
      </span>
      <div className="flex min-w-0 items-center gap-2.5">
        <Link to="/u/$username" params={{ username: row.username }} className="shrink-0">
          <AvatarChip name={row.username} url={row.avatar_url} className="h-9 w-9 sm:h-11 sm:w-11" />
        </Link>
        <Link to="/u/$username" params={{ username: row.username }} className="min-w-0 truncate text-sm font-bold text-foreground hover:text-primary sm:text-base">
          {row.username}
        </Link>
      </div>
      <Link to="/u/$username" params={{ username: row.username }} hash="training-split" aria-label="View training split" title="Training" className="inline-flex h-8 w-8 items-center justify-center border border-border/80 text-muted-foreground transition hover:border-primary/50 hover:text-primary">
        <Dumbbell className="h-4 w-4" />
      </Link>
      {row.has_video && row.lift_id ? (
        <Link to="/records/$id" params={{ id: row.lift_id }} aria-label="Watch PR video" title="PR video" className="inline-flex h-8 w-8 items-center justify-center border border-primary/50 bg-primary text-primary-foreground transition hover:bg-primary/90">
          <Play className="h-4 w-4 fill-current" />
        </Link>
      ) : <span className="h-8 w-8" />}
      <div className="flex min-w-[3.4rem] items-baseline justify-end gap-1 text-right">
        <span className="font-stat text-xl leading-none tabular-nums sm:text-2xl">{Number(row.weight_kg).toLocaleString()}</span>
        <span className="text-[11px] font-bold uppercase text-muted-foreground">kg</span>
      </div>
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
      style={{ animationDelay: `${Math.min(Math.max(row.rank_position - 4, 0) * 24, 240)}ms` }}
      className={cn(
        "repunit-rank-enter grid grid-cols-[2.4rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-border/80 px-3 py-3.5 transition-colors last:border-0 hover:bg-elevated/70 sm:grid-cols-[3rem_minmax(0,1fr)_7rem_6.5rem] sm:px-4",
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
          <span className="block truncate text-base font-extrabold text-foreground sm:text-lg">
            {row.name}
            {currentUser && <span className="ml-2 text-[11px] font-black uppercase tracking-wider text-primary">Your crew</span>}
          </span>
          <span className="mt-1 block text-xs font-semibold text-muted-foreground sm:text-sm">{row.member_count} members</span>
        </span>
      </span>
      <span className="hidden text-right text-xs text-muted-foreground sm:block">TOP 5 LIFTERS</span>
      <span className="text-right">
        <span className="font-stat text-2xl leading-none tabular-nums sm:text-3xl">{Math.round(Number(row.score)).toLocaleString()}</span>
        <span className="ml-1 text-[11px] font-bold uppercase text-muted-foreground">kg</span>
      </span>
    </Link>
  );
}


const podiumTone = {
  1: { border: "border-gold/60", glow: "shadow-[0_0_38px_-18px_hsl(var(--gold))]", text: "text-gold", platform: "bg-gold/20 border-gold/45", label: "CHAMPION" },
  2: { border: "border-silver/50", glow: "", text: "text-silver", platform: "bg-silver/15 border-silver/35", label: "2ND PLACE" },
  3: { border: "border-bronze/50", glow: "", text: "text-bronze", platform: "bg-bronze/15 border-bronze/35", label: "3RD PLACE" },
} as const;


function LifterPodium({ rows, currentUserId }: { rows: LifterRow[]; currentUserId?: string | undefined }) {
  const ordered = [2, 1, 3].map((rank) => rows.find((row) => row.rank_position === rank)).filter((row): row is LifterRow => Boolean(row));
  if (!ordered.length) return null;
  return (
    <div className="overflow-hidden border-b border-border bg-[radial-gradient(ellipse_at_50%_0%,hsl(var(--primary)/0.13),transparent_68%)]">
      <div className="grid grid-cols-3 items-end gap-3 px-3 pb-0 pt-7 sm:gap-5 sm:px-8">
        {ordered.map((row) => {
          const rank = row.rank_position as 1 | 2 | 3;
          const tone = podiumTone[rank];
          const mine = currentUserId === row.user_id;
          return (
            <div key={row.user_id} style={{ animationDelay: `${(4 - rank) * 100}ms` }} className={cn("repunit-podium-rise flex min-w-0 flex-col items-center text-center", rank === 1 ? "pb-0" : rank === 2 ? "pb-0 pt-7" : "pb-0 pt-11")}>
              <div className={cn("relative flex w-full min-h-[15rem] flex-col items-center rounded-t-2xl border border-b-0 bg-card/95 px-2 pb-4 pt-5 sm:min-h-[17rem] sm:px-3 sm:pt-6", rank === 1 && "repunit-podium-champion", tone.border, tone.glow)}>
                {rank === 1 && <Crown className="absolute -top-4 h-7 w-7 fill-gold/20 text-gold drop-shadow-[0_0_12px_hsl(var(--gold)/0.5)]" />}
                <span className={cn("mb-3 text-[11px] font-extrabold uppercase tracking-[0.12em] sm:text-xs", tone.text)}>{tone.label}</span>
                <Link to="/u/$username" params={{ username: row.username }} className="flex min-w-0 flex-col items-center">
                  <span className={cn("rounded-full p-0.5", rank === 1 ? "bg-gold/25 ring-2 ring-gold/50" : rank === 2 ? "bg-silver/20 ring-1 ring-silver/40" : "bg-bronze/20 ring-1 ring-bronze/40")}>
                    <AvatarChip name={row.username} url={row.avatar_url} className={cn("rounded-full", rank === 1 ? "h-[4.5rem] w-[4.5rem] sm:h-20 sm:w-20" : "h-14 w-14 sm:h-16 sm:w-16")} />
                  </span>
                  <span className="mt-2 w-full truncate text-xs font-extrabold text-foreground sm:text-sm">@{row.username}</span>
                  {mine && <span className="mt-0.5 text-[11px] font-black uppercase tracking-wider text-primary">YOU</span>}
                </Link>
                <p className={cn("mt-1 font-stat font-black leading-none tabular-nums", rank === 1 ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl", tone.text)}>{Number(row.weight_kg).toLocaleString()}</p>
                <span className="mt-1 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground sm:text-xs">KG</span>
                <div className="mt-3 flex w-full flex-col items-center gap-1 sm:flex-row sm:justify-center sm:gap-2">
                  <span className="order-1 flex h-5 min-w-5 items-center justify-center text-sm sm:order-2 sm:h-7 sm:min-w-7 sm:text-base" aria-label={row.country_code ? `Country ${row.country_code.toUpperCase()}` : undefined} title={row.country_code?.toUpperCase()}>{countryFlag(row.country_code)}</span>
                  <div className="order-2 flex items-center justify-center gap-1.5 sm:contents">
                    <Link to="/u/$username" params={{ username: row.username }} hash="training-split" aria-label="View training split" title="Training" className="order-1 inline-flex h-9 w-9 items-center justify-center border border-border/80 text-muted-foreground transition hover:border-primary/50 hover:text-primary sm:h-11 sm:w-11"><Dumbbell className="h-4 w-4 sm:h-5 sm:w-5" /></Link>
                    {row.has_video && row.lift_id ? <Link to="/records/$id" params={{ id: row.lift_id }} aria-label="Watch PR video" title="Watch video" className="order-3 inline-flex h-9 w-9 items-center justify-center border border-primary/50 bg-primary text-primary-foreground transition hover:bg-primary/90 sm:h-11 sm:w-11"><Play className="h-4 w-4 sm:h-5 sm:w-5 fill-current" /></Link> : <span className="order-3 h-9 w-9 sm:h-11 sm:w-11" />}
                  </div>
                </div>
              </div>
              <div className={cn("flex w-full items-center justify-center border border-t-0 font-stat text-3xl font-black leading-none", tone.platform, rank === 1 ? "h-14 text-gold" : rank === 2 ? "h-11 text-silver" : "h-9 text-bronze")}>{rank}</div>
            </div>
          );
        })}
      </div>
      <div className="h-3 bg-gradient-to-b from-primary/10 to-transparent" />
    </div>
  );
}

function GymLeaderboardRow({ row }: { row: GymRow }) {
  return (
    <div className="grid grid-cols-[2.4rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-border/80 px-3 py-4 sm:grid-cols-[3rem_minmax(0,1fr)_8rem_8rem] sm:px-4">
      <span className={cn("font-stat text-2xl tabular-nums sm:text-3xl", rankTone(row.rank_position))}>
        {String(row.rank_position).padStart(2, "0")}
      </span>
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-elevated font-stat text-lg font-black sm:h-12 sm:w-12">
          GYM
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-black text-foreground sm:text-base">{row.name}</span>
          <span className="block truncate text-xs font-semibold text-muted-foreground sm:text-sm">
            {row.city}, {row.country} · {row.member_count} members
          </span>
          {row.best_username ? (
            <Link
              to="/u/$username"
              params={{ username: row.best_username }}
              className="mt-1 inline-flex max-w-full items-center gap-1.5 truncate text-xs font-extrabold uppercase tracking-wider text-gold hover:underline sm:text-sm"
            >
              <AvatarChip name={row.best_username} url={row.best_avatar_url} className="h-5 w-5" />
              <Crown className="h-3 w-3 shrink-0" />
              BEST · @{row.best_username}
            </Link>
          ) : (
            <span className="mt-1 block text-[11px] font-bold uppercase text-muted-foreground">
              No ranked lifter yet
            </span>
          )}
        </span>
      </div>
      <span className="hidden text-right text-xs text-muted-foreground sm:block">
        {row.best_user_score != null
          ? `${Math.round(Number(row.best_user_score)).toLocaleString()} KG BEST`
          : "—"}
      </span>
      <span className="text-right">
        <span className="font-stat text-2xl leading-none tabular-nums sm:text-3xl">
          {Math.round(Number(row.score)).toLocaleString()}
        </span>
        <span className="ml-1 text-[11px] font-bold uppercase text-muted-foreground">kg</span>
      </span>
    </div>
  );
}

function GymPodium({ rows }: { rows: GymRow[] }) {
  const ordered = [2, 1, 3]
    .map((rank) => rows.find((row) => row.rank_position === rank))
    .filter((row): row is GymRow => Boolean(row));

  if (!ordered.length) return null;

  return (
    <div className="overflow-hidden border-b border-border bg-[radial-gradient(ellipse_at_50%_0%,hsl(var(--primary)/0.13),transparent_68%)]">
      <div className="grid grid-cols-3 items-end gap-3 px-3 pb-0 pt-7 sm:gap-5 sm:px-8">
        {ordered.map((row) => {
          const rank = row.rank_position as 1 | 2 | 3;
          const tone = podiumTone[rank];

          return (
            <div
              key={row.gym_id}
              className={cn(
                "repunit-podium-rise flex min-w-0 flex-col items-center text-center",
                rank === 1 ? "pb-0" : rank === 2 ? "pb-0 pt-7" : "pb-0 pt-11",
              )}
            >
              <div
                className={cn(
                  "relative flex w-full min-h-[15rem] flex-col items-center rounded-t-2xl border border-b-0 bg-card/95 px-2 pb-4 pt-5 sm:min-h-[17rem] sm:px-3 sm:pt-6",
                  tone.border,
                  tone.glow,
                )}
              >
                {rank === 1 && (
                  <Crown className="absolute -top-4 h-7 w-7 fill-gold/20 text-gold" />
                )}
                <span className={cn("mb-3 text-[11px] font-extrabold uppercase tracking-[0.12em] sm:text-xs", tone.text)}>
                  {tone.label}
                </span>
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-elevated font-stat text-lg font-black sm:h-16 sm:w-16">
                  GYM
                </span>
                <span className="mt-2 w-full truncate text-xs font-extrabold text-foreground sm:text-sm">
                  {row.name}
                </span>
                <span className="mt-0.5 text-[11px] text-muted-foreground">
                  {row.member_count} MEMBERS
                </span>
                <p className={cn(
                  "mt-2 font-stat font-black leading-none tabular-nums",
                  rank === 1 ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl",
                  tone.text,
                )}>
                  {Math.round(Number(row.score)).toLocaleString()}
                </p>
                <span className="mt-1 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground sm:text-xs">
                  KG TOTAL
                </span>
                {row.best_username && (
                  <Link
                    to="/u/$username"
                    params={{ username: row.best_username }}
                    className="mt-2 max-w-full truncate text-[11px] font-black uppercase tracking-wider text-gold"
                  >
                    BEST · @{row.best_username}
                  </Link>
                )}
              </div>
              <div
                className={cn(
                  "flex w-full items-center justify-center border border-t-0 font-stat text-3xl font-black leading-none",
                  tone.platform,
                  rank === 1 ? "h-14 text-gold" : rank === 2 ? "h-11 text-silver" : "h-9 text-bronze",
                )}
              >
                {rank}
              </div>
            </div>
          );
        })}
      </div>
      <div className="h-3 bg-gradient-to-b from-primary/10 to-transparent" />
    </div>
  );
}

function CrewPodium({ rows }: { rows: CrewRow[] }) {
  const ordered = [2, 1, 3].map((rank) => rows.find((row) => row.rank_position === rank)).filter((row): row is CrewRow => Boolean(row));
  if (!ordered.length) return null;
  return (
    <div className="overflow-hidden border-b border-border bg-[radial-gradient(ellipse_at_50%_0%,hsl(var(--primary)/0.13),transparent_68%)]">
      <div className="grid grid-cols-3 items-end gap-3 px-3 pb-0 pt-7 sm:gap-5 sm:px-8">
        {ordered.map((row) => {
          const rank = row.rank_position as 1 | 2 | 3;
          const tone = podiumTone[rank];
          return (
            <div key={row.crew_id} style={{ animationDelay: `${(4 - rank) * 100}ms` }} className={cn("repunit-podium-rise flex min-w-0 flex-col items-center text-center", rank === 1 ? "pb-0" : rank === 2 ? "pb-0 pt-7" : "pb-0 pt-11")}>
              <div className={cn("relative flex w-full min-h-[15rem] flex-col items-center rounded-t-2xl border border-b-0 bg-card/95 px-2 pb-4 pt-5 sm:min-h-[17rem] sm:px-3 sm:pt-6", tone.border, tone.glow)}>
                {rank === 1 && <Crown className="absolute -top-4 h-7 w-7 fill-gold/20 text-gold drop-shadow-[0_0_12px_hsl(var(--gold)/0.5)]" />}
                <span className={cn("mb-3 text-[11px] font-extrabold uppercase tracking-[0.12em] sm:text-xs", tone.text)}>{tone.label}</span>
                <Link to="/crews/$id" params={{ id: row.crew_id }} className="flex w-full min-w-0 flex-col items-center">
                  <span className={cn("flex items-center justify-center overflow-hidden rounded-2xl border bg-elevated", tone.border, rank === 1 ? "h-[4.5rem] w-[4.5rem] sm:h-20 sm:w-20" : "h-14 w-14 sm:h-16 sm:w-16")} style={{ borderColor: row.accent_color ?? undefined }}>
                    {row.logo_url ? <img src={row.logo_url} alt="" className="h-full w-full object-cover" /> : <span className="font-stat text-2xl font-black">{row.emblem || row.name.trim().charAt(0) || "C"}</span>}
                  </span>
                  <span className="mt-2 w-full truncate text-xs font-extrabold text-foreground sm:text-sm">{row.name}</span>
                </Link>
                <p className={cn("mt-2 font-stat font-black leading-none tabular-nums", rank === 1 ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl", tone.text)}>{Math.round(Number(row.score)).toLocaleString()}</p>
                <span className="mt-1 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground sm:text-xs">KG TOTAL</span>
                <span className="mt-2 text-[11px] font-semibold text-muted-foreground">{row.member_count} MEMBERS</span>
              </div>
              <div className={cn("flex w-full items-center justify-center border border-t-0 font-stat text-3xl font-black leading-none", tone.platform, rank === 1 ? "h-14 text-gold" : rank === 2 ? "h-11 text-silver" : "h-9 text-bronze")}>{rank}</div>
            </div>
          );
        })}
      </div>
      <div className="h-3 bg-gradient-to-b from-primary/10 to-transparent" />
    </div>
  );
}

export function SeasonalLeaderboard() {
  const [season, setSeason] = useState(() => getSeasonWindow());
  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = getSeasonWindow();
      setSeason((previous) => previous.start === current.start ? previous : current);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const [tab, setTab] = useState<"lifters" | "crews" | "gyms">("lifters");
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
      const rows = (data ?? []) as LifterRow[];
      if (!rows.length) return rows;
      const { data: extras } = await topRpc<Array<{ user_id: string; country_code: string | null; video_lift_id: string | null }>>(
        "get_season_top_lifter_extras",
        { _lift: lift, _season_start: season.start, _season_end: season.end, _user_ids: rows.map((row) => row.user_id) },
      );
      const byUser = new Map((extras ?? []).map((item) => [item.user_id, item]));
      return rows.map((row) => {
        const extra = byUser.get(row.user_id);
        return {
          ...row,
          country_code: extra?.country_code ?? null,
          lift_id: extra?.video_lift_id ?? row.lift_id,
          has_video: extra ? Boolean(extra.video_lift_id) : Boolean(row.has_video),
        };
      });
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

  const gyms = useQuery({
    queryKey: ["season-top-gyms", lift, season.start, user?.id],
    enabled: tab === "gyms" && !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await topRpc<GymRow[]>("get_season_top_gyms", { _lift:lift, _season_start:season.start, _season_end:season.end, _limit:100 });
      if (error) throw error;
      return (data ?? []) as GymRow[];
    },
  });
  const gymRows = gyms.data ?? [];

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

  const tabs = (value: "lifters" | "crews" | "gyms", label: string) => (
    <button key={value} type="button" onClick={() => setTab(value)} aria-pressed={tab === value} className={cn("flex min-h-14 flex-1 items-center justify-center border-b-2 px-2 text-sm font-black uppercase tracking-[0.2em] transition sm:min-h-16 sm:text-xl sm:tracking-[0.24em]", tab === value ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}</button>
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

  const currentRowsLoading = tab === "lifters" ? lifters.isLoading : tab === "crews" ? crews.isLoading : gyms.isLoading;
  const currentRowsError = tab === "lifters" ? lifters.isError : tab === "crews" ? crews.isError : gyms.isError;
  const empty = tab === "lifters" ? lifterRows.length === 0 : tab === "crews" ? crewRows.length === 0 : gymRows.length === 0;

  return (
    <div className="space-y-6 pb-8">
      <header className="flex items-center justify-center border-b border-border pb-5 text-center">
        <h1 className="font-stat text-[clamp(3rem,11vw,4.75rem)] font-black uppercase leading-[0.9] tracking-[-0.06em] sm:text-7xl">TOP</h1>
      </header>

      <div className="flex border-b border-border">
        {tabs("lifters", "Lifters")}
        {tabs("crews", "Crews")}
        {tabs("gyms", "Gyms")}
      </div>

      <div className="grid w-full grid-cols-4 gap-1 border border-border bg-surface p-1.5">

          {(["total", "bench", "squat", "deadlift"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={lift === value}
              onClick={() => setLift(value)}
              className={cn(
                "min-h-12 w-full px-1 text-xs font-black uppercase tracking-[0.12em] transition sm:min-h-14 sm:text-base sm:tracking-[0.16em]",
                lift === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-elevated hover:text-foreground",
              )}
            >
              {value}
            </button>
          ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="min-w-0 overflow-hidden">
          {!currentRowsLoading && !currentRowsError && !empty && !(tab === "crews" && !user) && (
            tab === "lifters"
              ? <LifterPodium rows={lifterRows.slice(0, 50)} currentUserId={user?.id} />
              : tab === "crews" ? <CrewPodium rows={crewRows} /> : <GymPodium rows={gymRows} />
          )}
          {tab === "crews" ? (
            <div className="grid grid-cols-[2.4rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-border bg-surface px-3 py-2.5 text-[11px] font-black uppercase tracking-[0.16em] text-muted-foreground sm:grid-cols-[3rem_minmax(0,1fr)_7rem_6.5rem] sm:px-4"><span>Rank</span><span>Crew</span><span className="hidden text-right sm:block">Scoring</span><span className="text-right">KG</span></div>
          ) : tab === "gyms" ? (
            <div className="grid grid-cols-[2.4rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-border bg-surface px-3 py-2.5 text-[11px] font-black uppercase tracking-[0.16em] text-muted-foreground sm:grid-cols-[3rem_minmax(0,1fr)_8rem_8rem] sm:px-4"><span>Rank</span><span>Gym / Best lifter</span><span className="hidden text-right sm:block">Best user</span><span className="text-right">KG TOTAL</span></div>
          ) : null}
          {currentRowsLoading ? loadingRows : currentRowsError ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold">Season rankings are temporarily unavailable.</p>
              <Button variant="line" className="mt-4" onClick={() => void (tab === "lifters" ? lifters.refetch() : tab === "crews" ? crews.refetch() : gyms.refetch())}>Retry</Button>
            </div>
          ) : tab !== "lifters" && !user ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold">Sign in to view {tab === "crews" ? "Crew" : "Gym"} rankings.</p>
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
              {lifterRows.filter((row) => row.rank_position > 3).map((row) => <LeaderboardRow key={row.user_id} row={row} currentUserId={user?.id} />)}
              {lifters.hasNextPage && (
                <button type="button" disabled={lifters.isFetchingNextPage} onClick={() => void lifters.fetchNextPage()} className="min-h-11 w-full border-t border-border text-[11px] font-black uppercase tracking-[0.16em] text-primary hover:bg-elevated disabled:opacity-50">
                  {lifters.isFetchingNextPage ? "Loading…" : "Load more competitors"}
                </button>
              )}
            </>
          ) : (
            tab === "crews" ? crewRows.filter((row) => row.rank_position > 3).map((row) => <CrewLeaderboardRow key={row.crew_id} row={row} currentUser={Boolean(row.is_mine)} />) : gymRows.filter((row) => row.rank_position > 3).map((row) => <GymLeaderboardRow key={row.gym_id} row={row} />)
          )}
        </section>

        <aside className="space-y-4">

          {tab === "lifters" && user && (
            <section className="border border-border bg-card p-5">
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-primary">Your season</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div>
                  <p className="font-stat text-5xl leading-none">{myRank.data?.rank ? `#${myRank.data.rank}` : "—"}</p>
                  <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Current position</p>
                </div>
                <Medal className="mb-1 h-7 w-7 text-muted-foreground" />
              </div>
              {myRank.data?.gap_kg != null && <p className="mt-3 text-xs text-muted-foreground">{myRank.data.gap_kg} kg to the next position</p>}
              <Button type="button" variant="hero" className="mt-4 w-full" disabled={!myRank.data?.rank} onClick={() => void shareRank()}>Share season rank</Button>
            </section>
          )}

          {tab === "crews" && (
            <section className="border border-border bg-card p-5"><p className="text-[11px] font-black uppercase tracking-[0.2em] text-primary">Crew competition</p><div className="mt-3 flex items-center gap-3"><Shield className="h-7 w-7 text-primary" /><p className="text-xs leading-relaxed text-muted-foreground">The five strongest eligible members contribute to their Crew's seasonal total.</p></div></section>
          )}
          {tab === "gyms" && <section className="border border-border bg-card p-5"><p className="text-[11px] font-black uppercase tracking-[0.2em] text-primary">Gym competition</p><p className="mt-3 text-xs leading-relaxed text-muted-foreground">Every eligible member of a public Crew linked to the gym contributes their verified seasonal strength. BEST marks the strongest individual lifter in that gym.</p></section>}

          {tab === "lifters" && user && (
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 border border-border bg-card px-4 py-3">
              <span className="text-xs font-semibold">Hide me from public TOP</span>
              <input type="checkbox" checked={privacy.data ?? false} disabled={privacy.isLoading || privacy.isError} onChange={(event) => void changePrivacy(event.target.checked)} className="h-5 w-5 accent-primary" />
            </label>
          )}


        </aside>
      </div>
      <footer className="border-t border-border pt-5 text-center">
        <p className="font-stat text-sm font-black uppercase tracking-[0.22em] text-muted-foreground">{season.label} / {season.year}</p>
      </footer>
    </div>
  );
}
