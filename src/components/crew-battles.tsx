// @ts-nocheck -- references backend features not yet set up; typed once their tables exist
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Swords, Trophy, Clock3, ShieldCheck, Zap, Check, X, Share2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

type Category = "bench" | "squat" | "deadlift" | "volume";
type Battle = {
  id: string; challenger_crew_id: string; opponent_crew_id: string; category: Category;
  starts_at: string; ends_at: string; status: string; winner_crew_id: string | null;
  is_weekly: boolean; week_start: string | null;
  matchmaking?: boolean; challenger_accepted_at?: string | null; opponent_accepted_at?: string | null;
};
type Crew = { id: string; name: string; logo_url?: string | null; emblem?: string | null; accent_color?: string | null };
type Contributor = { user_id: string; username: string; display_name: string | null; weight: number };

const categoryName: Record<Category, string> = { bench: "Bench press", squat: "Squat", deadlift: "Deadlift", volume: "Total strength" };

function timeLeft(target: number, now: number) {
  const seconds = Math.max(0, Math.floor((target - now) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return days ? `${days}d ${hours}h ${minutes}m` : `${hours.toString().padStart(2,"0")}:${minutes.toString().padStart(2,"0")}:${secs.toString().padStart(2,"0")}`;
}

async function scoreBattleLegacy(battle: Battle) {
  const { data: competitive, error: competitiveError } = await (supabase as any)
    .rpc("crew_battle_competitive_score", { _battle: battle.id });
  if (!competitiveError && competitive) {
    return {
      leftScore: competitive.left ?? { total: 0, contributors: [] },
      rightScore: competitive.right ?? { total: 0, contributors: [] },
    };
  }
  const [leftMembersResult, rightMembersResult] = await Promise.all([
    (supabase as any).from("crew_members").select("user_id").eq("crew_id", battle.challenger_crew_id),
    (supabase as any).from("crew_members").select("user_id").eq("crew_id", battle.opponent_crew_id),
  ]);
  if (leftMembersResult.error) throw leftMembersResult.error;
  if (rightMembersResult.error) throw rightMembersResult.error;
  const leftMembers = leftMembersResult.data ?? [];
  const rightMembers = rightMembersResult.data ?? [];
  const memberIds = [...new Set([...leftMembers, ...rightMembers].map((member: any) => member.user_id))];
  const { data: profiles, error: profileError } = memberIds.length
    ? await (supabase as any).from("profiles").select("id,username,display_name").in("id", memberIds)
    : { data: [], error: null };
  if (profileError) throw profileError;
  const profileById = new Map((profiles ?? []).map((profile: any) => [profile.id, profile]));
  const from = battle.starts_at.slice(0, 10);
  const to = battle.ends_at.slice(0, 10);
  let query = (supabase as any).from("lifts").select("user_id,weight_kg,reps,exercise")
    .in("user_id", memberIds.length ? memberIds : ["00000000-0000-0000-0000-000000000000"])
    .eq("status", "VERIFIED").gte("lifted_on", from).lt("lifted_on", to);
  if (battle.category !== "volume") query = query.eq("exercise", battle.category);
  const { data: lifts, error: liftError } = await query;
  if (liftError) throw liftError;
  const scores = new Map<string, number>();
  for (const lift of lifts ?? []) {
    const value = battle.category === "volume" ? Number(lift.weight_kg) * Number(lift.reps ?? 1) : Number(lift.weight_kg);
    scores.set(lift.user_id, battle.category === "volume" ? (scores.get(lift.user_id) ?? 0) + value : Math.max(scores.get(lift.user_id) ?? 0, value));
  }
  const makeSide = (members: any[]) => {
    const contributors: Contributor[] = members.map((member: any) => {
      const profile = profileById.get(member.user_id) as any;
      return { user_id: member.user_id, username: profile?.username ?? "lifter", display_name: profile?.display_name ?? null, weight: scores.get(member.user_id) ?? 0 };
    }).filter((member: Contributor) => member.weight > 0).sort((a: Contributor, b: Contributor) => b.weight - a.weight);
    return { total: contributors.reduce((sum, member) => sum + member.weight, 0), contributors: contributors.slice(0, 3) };
  };
  return { leftScore: makeSide(leftMembers), rightScore: makeSide(rightMembers) };
}

export function CrewBattles({ crewId, userId, isAdmin, focusBattleId, historyOnly = false }: { crewId: string; userId: string; isAdmin: boolean; focusBattleId?: string; historyOnly?: boolean }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [now, setNow] = useState(0);
  const [opponent, setOpponent] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setNow(Date.now());
    const selectedCrew = new URLSearchParams(window.location.search).get("selectedCrew");
    if (selectedCrew) setOpponent(selectedCrew);
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["crew-battles", crewId, userId, focusBattleId ?? null],
    refetchInterval: 15000,
    queryFn: async () => {
      const fetchBattles = () => {
        let query = (supabase as any).from("crew_battles")
          .select("id,challenger_crew_id,opponent_crew_id,category,starts_at,ends_at,status,winner_crew_id,is_weekly,week_start,matchmaking,challenger_accepted_at,opponent_accepted_at")
          .or(`challenger_crew_id.eq.${crewId},opponent_crew_id.eq.${crewId}`)
          .order("starts_at", { ascending: false }).limit(20);
        if (focusBattleId) query = query.eq("id", focusBattleId);
        else query = query.eq("is_weekly", false);
        return query;
      };
      const initial = await fetchBattles();
      let battles = initial.data;
      if (initial.error) throw initial.error;
      const expired = (battles ?? []).filter((b:Battle)=>!["pending","cancelled","completed"].includes(b.status)&&Date.now()>=new Date(b.ends_at).getTime());
      if (expired.length) {
        await Promise.all(expired.map((b:Battle)=>(supabase as any).rpc("complete_crew_battle",{_battle:b.id})));
        const refreshed = await fetchBattles();
        if (refreshed.error) throw refreshed.error;
        battles = refreshed.data;
      }
      const ids = [...new Set((battles ?? []).flatMap((b: Battle) => [b.challenger_crew_id,b.opponent_crew_id]))];
      const [{ data: crews, error: crewError }, { data: rivalCrews, error: rivalError }, { data: ownMemberships, error: ownMembershipError }] = await Promise.all([
        (supabase as any).from("crews").select("id,name,logo_url").in("id", ids),
        isAdmin && !historyOnly
          ? (supabase as any).from("crews").select("id,name,logo_url").neq("id",crewId).order("name")
          : Promise.resolve({ data: [], error: null }),
        (supabase as any).from("crew_members").select("crew_id").eq("user_id",userId),
      ]);
      if (crewError) throw crewError;
      if (rivalError) throw rivalError;
      if (ownMembershipError) throw ownMembershipError;
      const crewMap = new Map((crews ?? []).map((c: Crew) => [c.id,c]));
      const ownCrewIds = new Set((ownMemberships ?? []).map((membership:any) => membership.crew_id));
      const adminCrews = ((rivalCrews ?? []) as Crew[]).filter((crew) => !ownCrewIds.has(crew.id));
      const battleDetails = await Promise.all((battles ?? []).map(async (battle: Battle) => {
        // The deployed API may not expose crew_battle_score. Use the existing
        // read-only fallback for display; final results remain server-controlled.
        const { leftScore, rightScore } = await scoreBattleLegacy(battle);
        const emptySide = { total: 0, contributors: [] as Contributor[] };
        return {
          battle,
          left: crewMap.get(battle.challenger_crew_id),
          right: crewMap.get(battle.opponent_crew_id),
          leftScore: leftScore ?? emptySide,
          rightScore: rightScore ?? emptySide,
        };
      }));
      return { battles:battleDetails, adminCrews };
    },
  });

  const visibleBattles = data?.battles.filter(({battle}) => !focusBattleId || battle.id === focusBattleId) ?? [];
  const current = visibleBattles.filter(({battle}) => battle.status === "pending" || (battle.status !== "cancelled" && battle.status !== "completed" && now < new Date(battle.ends_at).getTime()));
  const history = visibleBattles.filter(({battle}) => battle.status === "completed" || battle.status === "cancelled" || now >= new Date(battle.ends_at).getTime());

  async function refresh() {
    await qc.invalidateQueries({ queryKey:["crew-battles",crewId,userId] });
    await qc.invalidateQueries({ queryKey:["crew",crewId] });
  }
  async function challenge() {
    if (!opponent || busy) return;
    setBusy(true);
    try {
      const { error } = await (supabase as any).rpc("challenge_crew_competitive",{_challenger:crewId,_opponent:opponent});
      if (error) throw error;
      toast.success("Crew challenge sent");
      setOpponent("");
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("selectedCrew");
      window.history.replaceState({}, "", cleanUrl);
      await refresh();
    } catch { toast.error("Could not send this crew challenge. Check your permissions and try again."); }
    finally { setBusy(false); }
  }
  function chooseRivalCrew() {
    const returnTo = window.location.pathname;
    window.location.assign(`/crews/choose-rival?ownCrewId=${encodeURIComponent(crewId)}&returnTo=${encodeURIComponent(returnTo)}`);
  }

  async function forfeit(id: string) {
    if (busy || !window.confirm("Leave this Battle? Your Crew will immediately lose and the rival Crew will be declared the winner.")) return;
    setBusy(true);
    try {
      const { error } = await (supabase as any).rpc("forfeit_crew_battle", { _battle: id });
      if (error) throw error;
      toast.success("Battle forfeited — your Crew loses.");
      await refresh();
    } catch {
      toast.error("Could not leave this Battle. It may have already ended.");
    } finally {
      setBusy(false);
    }
  }

  async function shareResult(item: NonNullable<typeof data>["battles"][number]) {
    const { battle, left, right, leftScore, rightScore } = item;
    const winner = battle.winner_crew_id === left?.id ? left?.name
      : battle.winner_crew_id === right?.id ? right?.name
      : leftScore.total === rightScore.total ? "Draw"
      : leftScore.total > rightScore.total ? left?.name : right?.name;
    const summary = `REPUNIT CREW BATTLE · ${categoryName[battle.category]}\n${left?.name ?? "Crew"} ${leftScore.total.toLocaleString()} — ${rightScore.total.toLocaleString()} ${right?.name ?? "Crew"}\n${winner === "Draw" ? "It's a draw." : `${winner ?? "A Crew"} wins.`}`;
    const url = `${window.location.origin}/battles/${battle.id}`;
    try {
      if (navigator.share) await navigator.share({ title: "REPUNIT Battle result", text: summary, url });
      else {
        await navigator.clipboard.writeText(`${summary}\n${url}`);
        toast.success("Battle result copied");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error("Could not share this result.");
    }
  }

  async function respond(id:string, accept:boolean) {
    setBusy(true);
    try {
      const { data: roster, error: rosterError } = await (supabase as any)
        .from("crew_battle_roster").select("user_id").eq("battle_id", id).limit(1);
      if (rosterError) throw rosterError;
      const rpcName = roster?.length ? "respond_competitive_crew_battle" : "respond_crew_battle";
      const { error } = await (supabase as any).rpc(rpcName,{_battle:id,_accept:accept});
      if (error) throw error;
      toast.success(accept ? "Battle accepted — let's go!" : "Challenge declined");
      await refresh();
    } catch { toast.error("Could not update this battle. Please try again."); }
    finally { setBusy(false); }
  }

  const card = (item: NonNullable<typeof data>["battles"][number], past=false) => {
    const {battle,left,right,leftScore,rightScore}=item;
    const leftTotal=leftScore.total, rightTotal=rightScore.total, max=Math.max(leftTotal,rightTotal,1);
    const leftWon=battle.winner_crew_id ? battle.winner_crew_id===battle.challenger_crew_id : past && leftTotal>rightTotal;
    const rightWon=battle.winner_crew_id ? battle.winner_crew_id===battle.opponent_crew_id : past && rightTotal>leftTotal;
    const isPending=battle.status==="pending";
    const isActive=battle.status==="active";
    const isEnded=past;
    const hasResult=battle.status==="completed" || Boolean(battle.winner_crew_id);
    const target=new Date(battle.ends_at).getTime();
    return <article key={battle.id} role="link" tabIndex={0} onClick={()=>navigate({to:"/battles/$id",params:{id:battle.id}})} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();navigate({to:"/battles/$id",params:{id:battle.id}});}}} className={`battle-enter group relative cursor-pointer overflow-hidden rounded-2xl border transition-all duration-300 hover:-translate-y-1 hover:border-primary/70 hover:shadow-[0_18px_55px_-24px_hsl(var(--primary)/.55)] active:scale-[.995] ${isEnded?"border-border bg-card/70":"border-primary/30 bg-card shadow-[0_0_35px_-18px_hsl(var(--primary)/.35)]"} p-4 md:p-5`}>
      <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-primary/10 blur-3xl transition-all duration-700 group-hover:bg-primary/25 group-hover:scale-125"/>
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[.18em] text-primary"><Swords className="h-3.5 w-3.5"/>{battle.is_weekly?"Weekly battle":"Crew challenge"}<span className="text-muted-foreground">· {categoryName[battle.category]}</span></div>
        <span className="rounded-full border border-border px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-muted-foreground">{isPending?"Awaiting response":isEnded?"Finished":"Live"}</span>
      </div>
      <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 md:gap-5">
        {[{crew:left,total:leftTotal,won:leftWon},{crew:right,total:rightTotal,won:rightWon}].map((side,i)=><div key={i} className={`min-w-0 text-center ${side.won?"text-primary":""}`}>
          <Link to="/crews/$id" params={{id:side.crew?.id??""}} onClick={e=>e.stopPropagation()} className="group/crew inline-flex max-w-full flex-col items-center rounded-xl p-1 transition hover:bg-elevated active:scale-95"><div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl border border-border bg-elevated text-2xl transition group-hover/crew:border-primary/50">{side.crew?.logo_url ? <img src={side.crew.logo_url} alt={`${side.crew.name} profile`} className="h-full w-full object-cover"/> : side.crew?.emblem||"🏋️"}</div><p className="mt-2 max-w-full truncate text-xs font-black uppercase tracking-wide transition group-hover/crew:text-primary md:text-sm">{side.crew?.name??"Crew"}</p></Link>
          <p className="font-stat mt-1 text-3xl md:text-4xl">{side.total.toLocaleString("en-US")}<span className="ml-1 text-xs text-muted-foreground">{battle.category==="volume"?"kg vol":"kg"}</span></p>
          {side.won&&<span className="mt-1 inline-flex items-center gap-1 text-[9px] font-black uppercase text-primary"><Trophy className="h-3 w-3"/>Winner</span>}
        </div>)}
        <div className="col-start-2 row-start-1 text-center"><span className="battle-vs inline-flex h-10 w-10 items-center justify-center rounded-full border border-primary/30 bg-background font-stat text-sm text-primary shadow-[0_0_22px_-8px_hsl(var(--primary)/.8)]">VS</span></div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-red transition-all duration-1000 ease-out" style={{width:`${leftTotal/max*100}%`}}/></div>
        <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all duration-700" style={{width:`${rightTotal/max*100}%`}}/></div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4">
        {[leftScore.contributors,rightScore.contributors].map((list,i)=><div key={i}><p className="mb-2 text-[9px] font-black uppercase tracking-widest text-muted-foreground">Top contributors</p>{list.length?list.map((p,n)=><Link key={p.user_id} to="/u/$username" params={{username:p.username}} onClick={e=>e.stopPropagation()} className="flex items-center justify-between gap-2 rounded-md py-1 text-xs transition hover:bg-elevated hover:text-primary"><span className="truncate"><span className="mr-1 text-primary">{n+1}.</span>{p.display_name||p.username}</span><b className="shrink-0 tabular-nums">{p.weight.toLocaleString("en-US")} {battle.category==="volume"?"kg vol":"kg"}</b></Link>):null}</div>)}
      </div>
      {isPending && isAdmin && ((battle.matchmaking && (battle.challenger_crew_id===crewId ? !battle.challenger_accepted_at : !battle.opponent_accepted_at)) || (!battle.matchmaking && battle.opponent_crew_id===crewId)) && <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3"><Button size="sm" variant="hero" disabled={busy} onClick={e=>{e.stopPropagation();respond(battle.id,true)}}><Check className="mr-1 h-3.5 w-3.5"/>Confirm battle</Button><Button size="sm" variant="line" disabled={busy} onClick={e=>{e.stopPropagation();respond(battle.id,false)}}><X className="mr-1 h-3.5 w-3.5"/>Decline</Button></div>}
      {isActive && !isEnded && isAdmin && <div className="mt-4 border-t border-border pt-3"><Button size="sm" variant="line" disabled={busy} onClick={e=>{e.stopPropagation();void forfeit(battle.id)}}>Leave battle</Button><p className="mt-1 text-[10px] text-muted-foreground">Leaving counts as a forfeit and gives the win to the rival Crew.</p></div>}
      <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        <span>{isEnded ? (leftWon||rightWon?"Victory secured":"Battle ended in a draw") : isPending?"Waiting for the rival crew":"Time remaining"}</span>
        {!isEnded&&!isPending&&<span className="inline-flex items-center gap-1.5 text-primary tabular-nums"><Clock3 className="h-3 w-3"/>{timeLeft(target,now)}</span>}
        {isEnded&&(leftWon||rightWon)&&<span className="inline-flex items-center gap-1 text-primary"><ShieldCheck className="h-3.5 w-3.5"/>Crew badge earned</span>}
      </div>
      {isEnded&&hasResult&&(leftWon||rightWon)&&<div className={`battle-winner mt-4 flex items-center justify-center gap-2 rounded-xl border px-3 py-4 text-2xl font-black uppercase tracking-widest ${battle.winner_crew_id===crewId || (!battle.winner_crew_id && ((crewId===battle.challenger_crew_id && leftWon)||(crewId===battle.opponent_crew_id && rightWon))) ? "border-green-500/40 bg-green-500/10 text-green-500" : "border-red-500/40 bg-red-500/10 text-red-500"}`}><Trophy className="h-6 w-6"/> {battle.winner_crew_id===crewId || (!battle.winner_crew_id && ((crewId===battle.challenger_crew_id && leftWon)||(crewId===battle.opponent_crew_id && rightWon))) ? "YOU WON" : "YOU LOST"}</div>}
      {isEnded && <button type="button" onClick={(event) => { event.stopPropagation(); void shareResult(item); }} className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-xs font-black uppercase tracking-wider text-muted-foreground transition hover:border-primary/50 hover:text-primary"><Share2 className="h-4 w-4"/>Share result</button>}
    </article>;
  };

  return <section className="mt-10">
    <div className="flex items-end justify-between gap-3"><div><p className="eyebrow text-primary">{historyOnly ? "YOUR RESULTS" : "THE WEEKLY SHOWDOWN"}</p><h2 className="font-stat mt-1 text-3xl uppercase">{historyOnly ? "Battle history" : "Crew battles"}</h2></div><Swords className="mb-1 h-6 w-6 text-primary"/></div>
    {!historyOnly&&isAdmin&&data?.adminCrews.length>0&&<div className="mt-4 rounded-2xl border border-primary/25 bg-card p-4">
      <p className="text-xs font-black uppercase tracking-widest">Challenge a crew</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
        <Button type="button" variant="line" className="h-11 justify-between" onClick={chooseRivalCrew}>
          <span className="flex min-w-0 items-center gap-3 text-left"><span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-elevated">{data.adminCrews.find((c:Crew)=>c.id===opponent)?.logo_url ? <img src={data.adminCrews.find((c:Crew)=>c.id===opponent)?.logo_url ?? ""} alt="" className="h-full w-full object-cover" /> : <Swords className="h-4 w-4 text-primary" />}</span><span className="truncate">{data.adminCrews.find((c:Crew)=>c.id===opponent)?.name ?? "Choose crew"}</span></span>
          <span className="ml-2 shrink-0 text-xs font-black uppercase text-primary">{opponent ? "Change" : "Choose"}</span>
        </Button>
        <Button variant="hero" disabled={!opponent||busy} onClick={challenge}><Zap className="mr-1 h-4 w-4"/>Challenge</Button>
      </div>
      <p className="mt-2 text-[10px] text-muted-foreground">7-day strength battle · no PR or bodyweight required to join. Verified Bench Press, Squat and Deadlift lifts logged during the Battle count.</p>
    </div>}
    {isLoading&&!data?<p className="mt-5 text-sm text-muted-foreground">Loading battles…</p>:isError&&!data?<div className="mt-5 rounded-xl border border-border p-4"><p className="text-sm text-muted-foreground">Battle information is temporarily unavailable.</p><Button className="mt-3" size="sm" variant="line" onClick={() => void refetch()}>Retry</Button></div>:<>
      {!historyOnly&&<div className="mt-5 space-y-4">{current.length?current.map(x=>card(x)): <div className="rounded-2xl border border-dashed border-border p-6 text-center"><Swords className="mx-auto h-7 w-7 text-muted-foreground"/><p className="mt-2 text-sm font-bold">No active battles yet</p></div>}</div>}
      {historyOnly&&<div className="mt-5 space-y-3">{history.length?history.map(x=>card(x,true)):<div className="rounded-2xl border border-dashed border-border p-8 text-center"><Trophy className="mx-auto h-7 w-7 text-muted-foreground"/><p className="mt-2 text-sm font-bold">No battles in your history yet</p></div>}</div>}
    </>}
  </section>;
}
