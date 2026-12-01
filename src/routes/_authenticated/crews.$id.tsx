// @ts-nocheck -- references backend features not yet set up; typed once their tables exist
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, LogOut, Users, ShieldCheck, RefreshCw, UserMinus, Trophy, Settings } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { useLeaderboard, Podium, RankList } from "@/components/leaderboard-list";
import { EXERCISES, type Exercise } from "@/lib/lifts";
import { AvatarChip } from "@/components/avatar-chip";
import { Swords } from "lucide-react";
import { CrewBattles } from "@/components/crew-battles";

export const Route = createFileRoute("/_authenticated/crews/$id")({
  head: () => ({ meta: [{ property: "og:title", content: "Crew — REPUNIT" }, { property: "og:description", content: "Crew leaderboard." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }, { title: "Crew — REPUNIT" }, { name: "description", content: "Crew leaderboard." }] }),
  component: Crew,
});

function Crew() {
  const { id } = Route.useParams();
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"overview" | "members" | "leaderboard" | "battles" | "settings">("overview");
  const [ex, setEx] = useState<Exercise>("bench");
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["crew", id],
    queryFn: async () => {
      const { data: c, error } = await (supabase as any).from("crews").select("id, name, description, owner_id, max_members, is_public").eq("id", id).maybeSingle();
      if (error) throw error;
      // Keep the core crew page independent from optional invite/profile relations.
      let code: string | null = null;
      if (c) {
        const { data: inviteCode } = await (supabase as any).rpc("crew_invite_code", { _crew: id });
        code = inviteCode ?? null;
      }
      const { data: memberRows, error: membersError } = await (supabase as any)
        .from("crew_members").select("user_id, role").eq("crew_id", id);
      if (membersError) throw membersError;
      const memberIds = (memberRows ?? []).map((m: any) => m.user_id);
      let profiles: any[] = [];
      if (memberIds.length) {
        const { data: profileRows, error: profileRowsError } = await (supabase as any)
          .from("profiles").select("id, username, display_name, avatar_url").in("id", memberIds);
        if (profileRowsError) throw profileRowsError;
        profiles = profileRows ?? [];
      }
      const profileById = new Map(profiles.map((p: any) => [p.id, p]));
      const members = (memberRows ?? []).map((m: any) => ({ ...m, profiles: profileById.get(m.user_id) ?? null }));
      const { data: rankingRows, error: rankingError } = await (supabase as any).rpc("crew_leaderboard", {
        _exercise: "total", _from: null, _to: null,
      });
      let crewScore = !rankingError ? (rankingRows ?? []).find((row: any) => row.id === id) ?? null : null;
      if (rankingError && (rankingError.code === "42883" || rankingError.code === "PGRST202")) {
        const safeIds = memberIds.length ? memberIds : ["00000000-0000-0000-0000-000000000000"];
        const [{ data: lifts, error: liftsError }, { data: wins, error: winsError }] = await Promise.all([
          (supabase as any).from("lifts").select("weight_kg,reps").in("user_id", safeIds).eq("status", "VERIFIED"),
          (supabase as any).from("crew_battles").select("id").eq("winner_crew_id", id).eq("status", "completed").eq("is_weekly", true),
        ]);
        if (liftsError) throw liftsError;
        if (winsError) throw winsError;
        crewScore = {
          total: (lifts ?? []).reduce((sum: number, lift: any) => sum + Number(lift.weight_kg) * Number(lift.reps ?? 1), 0),
          wins: wins?.length ?? 0,
        };
      } else if (rankingError) {
        throw rankingError;
      }
      return { c, code, members, crewScore };
    },
  });
  const { data: rows = [], isLoading: ranksLoading, isError: ranksError, refetch: refetchRanks } = useLeaderboard(ex, id);
  const [saving, setSaving] = useState(false);
  const [challengeCrew, setChallengeCrew] = useState("");
  const [challengeCategory, setChallengeCategory] = useState<"bench"|"squat"|"deadlift"|"volume">("bench");
  const [challenging, setChallenging] = useState(false);
  const { data: myAdminCrews = [] } = useQuery({
    queryKey: ["my-admin-crews", user.id],
    queryFn: async () => {
      const { data: memberships, error } = await (supabase as any).from("crew_members")
        .select("crew_id").eq("user_id", user.id).eq("role", "admin");
      if (error) throw error;
      const ids = (memberships ?? []).map((m: any) => m.crew_id).filter((crewId: string) => crewId !== id);
      if (!ids.length) return [];
      const { data: crews, error: crewsError } = await (supabase as any).from("crews").select("id,name").in("id", ids);
      if (crewsError) throw crewsError;
      return crews ?? [];
    },
  });
  const isMember = data?.members?.some((m: any) => m.user_id === user.id) ?? false;
  const isAdmin = data?.members?.some((m: any) => m.user_id === user.id && m.role === "admin") ?? false;
  const count = data?.members?.length ?? 0;
  const cap = Number(data?.c?.max_members ?? 20);
  async function joinPublicCrew() { setSaving(true); try { const { error } = await (supabase as any).rpc("join_public_crew", { _crew: id }); if (error) throw error; toast.success("You joined the crew"); await refreshCrew(); } catch { toast.error("Could not join this crew. Please try again."); } finally { setSaving(false); } }
  async function toggleVisibility() { setSaving(true); try { const { error } = await (supabase as any).rpc("set_crew_visibility", { _crew: id, _public: !data?.c?.is_public }); if (error) throw error; toast.success(data?.c?.is_public ? "Crew is now private" : "Crew is now public"); await refreshCrew(); } catch { toast.error("Could not update crew visibility. Please try again."); } finally { setSaving(false); } }
  async function sendCrewChallenge() { if (!challengeCrew || challenging) return; setChallenging(true); try { const { error } = await (supabase as any).rpc("challenge_crew", { _challenger: challengeCrew, _opponent: id, _category: challengeCategory }); if (error) throw error; toast.success("Challenge sent"); } catch { toast.error("Could not send this crew challenge. Please try again."); } finally { setChallenging(false); } }
  async function refreshCrew() { await qc.invalidateQueries({ queryKey: ["crew", id] }); await qc.invalidateQueries({ queryKey: ["my-crews", user.id] }); }
  async function changeCapacity(value: number) { setSaving(true); try { const { error } = await supabase.rpc("update_crew_capacity" as any, { _crew: id, _max_members: value }); if (error) throw error; toast.success("Crew capacity updated"); await refreshCrew(); } catch { toast.error("Could not update crew capacity. Please try again."); } finally { setSaving(false); } }
  async function rotateInvite() { if (!window.confirm("Create a new invite code? The old link will stop working.")) return; setSaving(true); try { const { error } = await supabase.rpc("rotate_crew_invite" as any, { _crew: id }); if (error) throw error; toast.success("Invite code refreshed"); await refreshCrew(); } catch { toast.error("Could not refresh the invite code. Please try again."); } finally { setSaving(false); } }
  async function manageMember(memberId: string, username: string, action: "make_admin" | "remove_admin" | "kick") { const prompt = action === "kick" ? `Remove @${username} from this Crew?` : action === "make_admin" ? `Make @${username} an admin?` : `Remove admin rights from @${username}?`; if (!window.confirm(prompt)) return; setSaving(true); try { const { error } = await supabase.rpc("manage_crew_member" as any, { _crew: id, _member: memberId, _action: action }); if (error) throw error; toast.success(action === "kick" ? "Member removed" : action === "make_admin" ? "Admin added" : "Admin rights removed"); await refreshCrew(); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not update this member."); } finally { setSaving(false); } }
  async function copyCode() {
    if (!data?.code) return;
    try { await navigator.clipboard.writeText(String(data.code)); toast.success("Crew code copied"); }
    catch { toast.error("Could not copy the code."); }
  }
  async function copyInvite() {
    if (!data?.code) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/invite/${data.code}`);
      toast.success("Invite link copied");
    } catch { toast.error("Could not copy. Use the invite code instead."); }
  }
  async function leave() {
    if (leaving || !isMember) return;
    const isOwner = data?.c?.owner_id === user.id;
    let newOwner: string | null = null;

    if (isOwner && count > 1) {
      const choices = data.members
        .filter((member: any) => member.user_id !== user.id)
        .map((member: any) => `@${member.profiles?.username ?? member.user_id}`)
        .join(", ");
      const requestedUsername = window.prompt(
        `Choose the next Crew owner by username. Current members: ${choices}`,
      )?.trim().replace(/^@/, "").toLowerCase();
      if (!requestedUsername) return;
      const successor = data.members.find(
        (member: any) => member.user_id !== user.id &&
          member.profiles?.username?.toLowerCase() === requestedUsername,
      );
      if (!successor) {
        toast.error("Enter the username of a current Crew member.");
        return;
      }
      newOwner = successor.user_id;
      if (!window.confirm(`Transfer ownership to @${successor.profiles.username} and leave this Crew?`)) return;
    } else if (isOwner) {
      if (!window.confirm("You are the last member. Leaving will permanently delete this Crew. Continue?")) return;
    } else if (!window.confirm("Leave this Crew?")) {
      return;
    }

    setLeaving(true);
    try {
      const { error } = await supabase.rpc("leave_crew" as any, {
        _crew: id,
        _new_owner: newOwner,
      });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["my-crews", user.id] });
      await qc.invalidateQueries({ queryKey: ["crew", id] });
      toast.success(isOwner && count === 1 ? "Crew deleted" : "You left the Crew");
      navigate({ to: "/crews" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("Crew departure failed:", error);
      toast.error(`Could not leave this Crew: ${message}`);
    } finally {
      setLeaving(false);
    }
  }
  if (isLoading) return <PageShell><p className="text-muted-foreground">Loading…</p></PageShell>;
  if (isError && !data) return <PageShell><div className="py-10 text-center"><p className="font-semibold">This crew could not be loaded.</p><p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p><Button variant="line" className="mt-4" onClick={() => void refetch()}>Try again</Button></div></PageShell>;
  if (!data?.c) return <PageShell><p>Crew not found.</p></PageShell>;
  return (
    <PageShell>
      <header className="border-b border-border pb-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0"><p className="eyebrow text-primary">YOUR CREW</p><h1 className="font-stat mt-1 break-words text-4xl uppercase md:text-5xl">{data.c.name}</h1></div>
          {isAdmin && <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[10px] font-black uppercase text-primary"><ShieldCheck className="h-3.5 w-3.5"/>Admin</span>}
        </div>
        {data.c.description && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{data.c.description}</p>}
      </header>
      <nav aria-label="Crew sections" className="-mx-1 mt-4 flex gap-1 overflow-x-auto border-b border-border px-1 pb-2">
        {([{id:"overview",label:"Overview"},{id:"members",label:"Members"},{id:"leaderboard",label:"Leaderboard"},{id:"battles",label:"Battles"},...(isAdmin?[{id:"settings",label:"Settings"}]:[])] as const).map(tab=><Button key={tab.id} size="sm" variant={activeTab===tab.id?"hero":"ghost"} className="shrink-0" onClick={()=>setActiveTab(tab.id as typeof activeTab)}>{tab.label}</Button>)}
      </nav>
      {activeTab === "overview" && <section className="mt-5 space-y-5">
        <div className="grid max-w-xl grid-cols-2 gap-3">
          <div className="rounded-xl border border-primary/25 bg-primary/[0.06] p-4"><p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Crew strength</p><p className="font-stat mt-1 text-2xl">{Math.round(data.crewScore?.total ?? 0).toLocaleString()} kg</p></div>
          <div className="rounded-xl border border-border bg-card p-4"><p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Battle wins</p><p className="font-stat mt-1 text-2xl">{data.crewScore?.wins ?? 0}</p></div>
        </div>
        <button type="button" onClick={()=>setActiveTab("members")} className="flex w-full items-center justify-between rounded-xl border border-border bg-card p-4 text-left transition hover:border-primary/40"><span><span className="block font-bold">Your members</span><span className="text-xs text-muted-foreground">{count} member</span></span><Users className="h-5 w-5 text-primary"/></button>
        <button type="button" onClick={()=>setActiveTab("leaderboard")} className="flex w-full items-center justify-between rounded-xl border border-border bg-card p-4 text-left transition hover:border-primary/40"><span><span className="block font-bold">Crew leaderboard</span><span className="text-xs text-muted-foreground">See who's leading</span></span><Trophy className="h-5 w-5 text-primary"/></button>
        <button type="button" onClick={()=>setActiveTab("battles")} className="flex w-full items-center justify-between rounded-xl border border-border bg-card p-4 text-left transition hover:border-primary/40"><span><span className="block font-bold">Crew battles</span><span className="text-xs text-muted-foreground">Compete with other Crews</span></span><Swords className="h-5 w-5 text-primary"/></button>
      </section>}
      {!isMember && data.c.is_public && <Button className="mt-4" variant="hero" disabled={saving} onClick={joinPublicCrew}><Users className="mr-1 h-4 w-4"/>{saving ? "Joining…" : "Join this crew"}</Button>}

      {!isMember && !data.c.is_public && <p className="mt-4 text-xs text-muted-foreground">This crew is private. Ask a crew admin for an invite link.</p>}
      {activeTab === "settings" && isAdmin && <section className="mt-5 space-y-5">
        <div><h2 className="font-stat text-2xl uppercase">Crew settings</h2><p className="mt-1 text-sm text-muted-foreground">Manage your Crew and its members.</p></div>
              {data.code && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-y border-border py-4">
          <div className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2"><span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Crew code</span><b className="font-mono text-sm tracking-widest">{data.code}</b></div>
          <Button size="sm" variant="line" onClick={copyCode}><Copy />Copy code</Button>
          <Button size="sm" variant="line" onClick={copyInvite}><Copy />Copy invite link</Button>{isAdmin && <Button size="sm" variant="ghost" disabled={saving} onClick={rotateInvite}><RefreshCw className="mr-1 h-4 w-4"/>Refresh code</Button>}
        </div>
      )}

              {isAdmin && <section className="mt-5 space-y-5"><div><p className="text-xs font-bold uppercase tracking-wider">Visibility</p><p className="mt-1 text-xs text-muted-foreground">Choose who can discover this Crew.</p><Button size="sm" variant="line" className="mt-2" disabled={saving} onClick={toggleVisibility}>{data.c.is_public ? "Make private" : "Make public"}</Button></div><div><p className="text-xs font-bold uppercase tracking-wider">Member limit</p><div className="mt-2 flex flex-wrap gap-2">{[5,10,20,30,40,50,75,100].filter(n=>n>=count).map(n=><Button key={n} size="sm" variant={cap===n?"hero":"line"} disabled={saving||cap===n} onClick={()=>changeCapacity(n)}>{n}</Button>)}</div></div><div><p className="text-xs font-bold uppercase tracking-wider">Invite</p><p className="mt-1 text-xs text-muted-foreground">Refresh the code to invalidate old invite links.</p><Button size="sm" variant="line" className="mt-2" disabled={saving} onClick={rotateInvite}><RefreshCw className="mr-1 h-4 w-4"/>Refresh invite code</Button></div><div><p className="text-xs font-bold uppercase tracking-wider">Member roles</p><p className="mt-1 text-xs text-muted-foreground">Only the Crew owner can grant or remove admin rights. Admins can remove regular members.</p><div className="mt-3 space-y-2">{data.members.filter((m:any)=>m.user_id!==data.c.owner_id).map((member:any)=><div key={member.user_id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2"><span className="text-sm font-medium">{member.profiles?.display_name || member.profiles?.username || "Member"}</span><div className="flex flex-wrap gap-1">{user.id===data.c.owner_id && <Button size="sm" variant="line" disabled={saving} onClick={()=>manageMember(member.user_id,member.profiles?.username ?? "member",member.role==="admin"?"remove_admin":"make_admin")}>{member.role==="admin"?"Remove admin":"Make admin"}</Button>}{member.role!=="admin" && <Button size="sm" variant="ghost" disabled={saving} onClick={()=>manageMember(member.user_id,member.profiles?.username ?? "member","kick")}><UserMinus className="mr-1 h-3.5 w-3.5"/>Kick</Button>}</div></div>)}</div></div></section>}

      </section>}
      {activeTab === "leaderboard" && <section>
      <div className="mt-8 flex items-center justify-between"><div><p className="eyebrow">SQUAD PERFORMANCE</p><h2 className="font-stat mt-1 text-3xl uppercase">Crew leaderboard</h2></div><Trophy className="h-6 w-6 text-primary"/></div>
      <div className="mt-4 flex gap-2 overflow-x-auto">
        {EXERCISES.filter((e) => e.id !== "pullup").map((e) => <Button key={e.id} size="sm" variant={e.id === ex ? "hero" : "line"} onClick={() => setEx(e.id)}>{e.short}</Button>)}
      </div>
      <div className="mt-6 space-y-6">
        {ranksLoading && !rows.length ? <p>Loading leaderboard…</p> : ranksError && !rows.length ? <div className="rounded-xl border border-border p-4"><p className="text-sm text-muted-foreground">Crew rankings are temporarily unavailable.</p><Button className="mt-3" size="sm" variant="line" onClick={() => void refetchRanks()}>Retry</Button></div> : rows.length === 0 ? <p className="text-muted-foreground">No lifts from this crew yet.</p> : <><Podium rows={rows.slice(0, 3)} />{rows.length > 3 && <RankList rows={rows.slice(3)} start={3} />}</>}
      </div>
      </section>}
      {activeTab === "battles" && <section className="mt-5">{isMember ? <CrewBattles crewId={id} userId={user.id} isAdmin={isAdmin} /> : <p className="text-sm text-muted-foreground">Join the Crew to view its battle room.</p>}</section>}
      {activeTab === "members" && <section className="mt-5">
      <div className="mt-10 flex items-end justify-between"><div><p className="eyebrow">THE LINEUP</p><h2 className="font-stat mt-1 text-3xl uppercase">Members ({count})</h2></div><Users className="h-6 w-6 text-primary"/></div>
      <ul className="mt-3 divide-y divide-border">
        {data.members.map((member) => <li key={member.user_id} className="flex items-center justify-between py-3">
          <div className="flex min-w-0 items-center gap-3">{member.profiles && <><Link to="/u/$username" params={{username:member.profiles.username}} className="shrink-0 rounded-full transition hover:scale-105 hover:ring-2 hover:ring-primary"><AvatarChip name={member.profiles.username} url={member.profiles.avatar_url} className="h-10 w-10 shrink-0"/></Link><div className="min-w-0"><Link to="/u/$username" params={{ username: member.profiles.username }} className="font-semibold transition hover:text-primary">{member.profiles.display_name || member.profiles.username}</Link><p className="text-xs text-muted-foreground">@{member.profiles.username}</p></div></>}</div>
          <div className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[9px] font-black uppercase tracking-widest ${member.role === "admin" ? "bg-primary/10 text-primary" : "bg-elevated text-muted-foreground"}`}>{member.role === "admin" ? "Admin" : "Member"}</span>{isAdmin && member.role !== "admin" && <Button size="icon" variant="ghost" disabled={saving} onClick={() => manageMember(member.user_id, member.profiles?.username ?? "member","kick")}><UserMinus className="h-4 w-4"/></Button>}</div>
        </li>)}
      </ul>
      {isMember && <Button variant="line" className="mt-6" disabled={leaving} onClick={leave}><LogOut />{leaving ? "Leaving…" : "Leave crew"}</Button>}
      </section>}

    </PageShell>
  );
}
