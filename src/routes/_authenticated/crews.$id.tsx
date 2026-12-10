// @ts-nocheck -- references backend features not yet set up; typed once their tables exist
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, LogOut, Users, ShieldCheck, RefreshCw, UserMinus, Crown, Trophy, Settings, ChevronDown, ChevronUp, ShieldPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { useLeaderboard, Podium, RankList } from "@/components/leaderboard-list";
import type { Exercise } from "@/lib/lifts";
import { AvatarChip } from "@/components/avatar-chip";
import { getLevel } from "@/lib/progression";
import { Zap, Medal, Swords } from "lucide-react";
import { FunStatsCard } from "@/components/fun-stats";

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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [crewLogo, setCrewLogo] = useState<File | null>(null);
  const [ex, setEx] = useState<Exercise | "total">("total");
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["crew", id],
    queryFn: async () => {
      const { data: c, error } = await (supabase as any).from("crews").select("id, name, description, logo_url, owner_id, max_members, is_public, gym_id").eq("id", id).maybeSingle();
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
      let gym = null;
      if (c?.gym_id) {
        const { data: gymRow, error: gymError } = await (supabase as any)
          .from("gyms").select("id,name,city,country").eq("id", c.gym_id).maybeSingle();
        if (gymError) throw gymError;
        gym = gymRow;
      }
      return { c, code, members, crewScore, gym };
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
  const crewLevel = getLevel(Number((data?.c as any)?.total_xp ?? 0));
  async function joinPublicCrew() { setSaving(true); try { const { error } = await (supabase as any).rpc("join_public_crew", { _crew: id }); if (error) throw error; toast.success("You joined the crew"); await refreshCrew(); } catch { toast.error("Could not join this crew. Please try again."); } finally { setSaving(false); } }
  async function toggleVisibility() { setSaving(true); try { const { error } = await (supabase as any).rpc("set_crew_visibility", { _crew: id, _public: !data?.c?.is_public }); if (error) throw error; toast.success(data?.c?.is_public ? "Crew is now private" : "Crew is now public"); await refreshCrew(); } catch { toast.error("Could not update crew visibility. Please try again."); } finally { setSaving(false); } }
  async function sendCrewChallenge() { if (!challengeCrew || challenging) return; setChallenging(true); try { const { error } = await (supabase as any).rpc("challenge_crew", { _challenger: challengeCrew, _opponent: id, _category: challengeCategory }); if (error) throw error; toast.success("Challenge sent"); } catch { toast.error("Could not send this crew challenge. Please try again."); } finally { setChallenging(false); } }
  async function refreshCrew() { await qc.invalidateQueries({ queryKey: ["crew", id] }); await qc.invalidateQueries({ queryKey: ["my-crews", user.id] }); }
  async function saveCrewIdentity(event: any) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get("crew_name") ?? "").trim();
    const description = String(form.get("crew_description") ?? "").trim().slice(0, 240);
    if (name.length < 2 || name.length > 40) { toast.error("Crew name must be between 2 and 40 characters."); return; }
    if (crewLogo && (!crewLogo.type.startsWith("image/") || crewLogo.size > 5 * 1024 * 1024)) { toast.error("Choose an image under 5 MB."); return; }
    setSaving(true);
    try {
      let logoUrl: string | null = data.c.logo_url ?? null;
      if (crewLogo) {
        const extension = crewLogo.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const path = `${user.id}/crews/${id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("avatars").upload(path, crewLogo, { cacheControl: "3600", upsert: true, contentType: crewLogo.type });
        if (uploadError) throw uploadError;
        logoUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }
      const { error } = await (supabase as any).from("crews").update({ name, description: description || null, logo_url: logoUrl }).eq("id", id);
      if (error) throw error;
      setCrewLogo(null);
      toast.success("Crew settings saved");
      await refreshCrew();
    } catch (error) {
      console.error("Crew identity update failed:", error);
      toast.error(error instanceof Error ? error.message : "Could not save Crew settings. Please try again.");
    } finally { setSaving(false); }
  }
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
      <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 md:p-8">
        <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full bg-primary/15 blur-3xl"/>
        <div className="relative"><div className="flex items-center justify-end">{isAdmin && <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-[10px] font-black uppercase text-primary"><ShieldCheck className="h-3.5 w-3.5"/>Admin</span>}</div>
                <div className="mt-3 flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-background text-primary">
            {data.c.logo_url ? <img src={data.c.logo_url} alt={`${data.c.name} crew`} className="h-full w-full object-cover" /> : <Users className="h-7 w-7" />}
          </div>
          <h1 className="font-stat break-words text-5xl uppercase md:text-7xl">{data.c.name}</h1>
        </div>
        {data.c.description && <p className="mt-3 max-w-2xl text-sm text-muted-foreground">{data.c.description}</p>}
        {data.gym && <p className="mt-3 inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-background/70 px-3 py-1.5 text-xs font-semibold text-muted-foreground"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" /><span className="truncate">{data.gym.name} · {data.gym.city}{data.gym.country ? `, ${data.gym.country}` : ""}</span></p>}
        <div className="mt-6"><p className="font-stat text-3xl">{count}</p><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Members</p></div></div>
      </div>
      <div className="mt-4 grid max-w-xl grid-cols-2 gap-3">
        <div className="rounded-xl border border-primary/25 bg-primary/[0.06] p-3"><p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Crew total</p><p className="font-stat mt-1 text-2xl">{Math.round(data.crewScore?.total ?? 0).toLocaleString()} kg</p><p className="text-[10px] text-muted-foreground">Logged PR volume</p></div>
        <div className="rounded-xl border border-border bg-card p-3"><p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Weekly wins</p><p className="font-stat mt-1 text-2xl">{data.crewScore?.wins ?? 0}</p><p className="text-[10px] text-muted-foreground">Crew battles won</p></div>
      </div>
      {/* eslint-disable-next-line no-constant-binary-expression */}
      {false && <>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-3"><div className="flex items-center gap-1.5 text-primary"><Zap className="h-4 w-4"/><span className="text-[9px] font-black uppercase tracking-widest">Crew level</span></div><p className="font-stat mt-1 text-2xl">{crewLevel.icon} {crewLevel.name}</p><p className="text-[10px] text-muted-foreground">{Number((data.c as any).total_xp ?? 0).toLocaleString()} XP</p></div>
        <div className="rounded-xl border border-border bg-card p-3"><div className="flex items-center gap-1.5 text-primary"><Trophy className="h-4 w-4"/><span className="text-[9px] font-black uppercase tracking-widest">Total tonnage</span></div><p className="font-stat mt-1 text-2xl">{Math.round(data.tonnage).toLocaleString()} kg</p><p className="text-[10px] text-muted-foreground">Logged volume</p></div>
        <div className="rounded-xl border border-border bg-card p-3"><div className="flex items-center gap-1.5 text-primary"><Swords className="h-4 w-4"/><span className="text-[9px] font-black uppercase tracking-widest">Battle wins</span></div><p className="font-stat mt-1 text-2xl">{data.battleWins}</p><p className="text-[10px] text-muted-foreground">Completed weekly battles</p></div>
        <div className="rounded-xl border border-border bg-card p-3"><div className="flex items-center gap-1.5 text-primary"><Medal className="h-4 w-4"/><span className="text-[9px] font-black uppercase tracking-widest">Crew badges</span></div><p className="font-stat mt-1 text-2xl">{data.badges.length}</p><p className="text-[10px] text-muted-foreground">Achievements earned</p></div>
      </div>
      <FunStatsCard kg={data.monthTonnage} headline="THIS MONTH · CREW POWER" prefix={`${data.c.name} lifted`} />\n      {data.badges.length > 0 && <section className="mt-5 rounded-2xl border border-border bg-card p-4"><p className="eyebrow">CREW COLLECTION</p><h2 className="font-stat mt-1 text-2xl uppercase">Badges</h2><div className="mt-3 flex flex-wrap gap-2">{data.badges.map((badge:any)=><span key={badge.id} className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-primary">{badge.achievement_key.startsWith("crew_battle_winner:")?"⚔️ Battle winner":badge.achievement_key.replace(/_/g," ")}</span>)}</div></section>}
      </>}
      {/* eslint-disable-next-line no-constant-binary-expression */}
      {false && myAdminCrews.length > 0 && <section className="mt-5 rounded-2xl border border-primary/25 bg-primary/[0.06] p-4"><div className="flex items-center gap-2"><Swords className="h-4 w-4 text-primary"/><h2 className="font-bold">Challenge this crew</h2></div><p className="mt-1 text-xs text-muted-foreground">Send a seven-day battle from one of your crews.</p><div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><select value={challengeCrew} onChange={e=>setChallengeCrew(e.target.value)} className="h-10 min-w-0 rounded-lg border border-border bg-background px-3 text-sm"><option value="">Choose your crew</option>{myAdminCrews.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select value={challengeCategory} onChange={e=>setChallengeCategory(e.target.value as any)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm"><option value="bench">Bench</option><option value="squat">Squat</option><option value="deadlift">Deadlift</option><option value="volume">Total volume</option></select><Button variant="hero" disabled={!challengeCrew||challenging} onClick={sendCrewChallenge}>{challenging?"Sending…":"Challenge"}</Button></div></section>}
      {!isMember && data.c.is_public && <Button className="mt-4" variant="hero" disabled={saving} onClick={joinPublicCrew}><Users className="mr-1 h-4 w-4"/>{saving ? "Joining…" : "Join this crew"}</Button>}

      {!isMember && !data.c.is_public && <p className="mt-4 text-xs text-muted-foreground">This crew is private. Ask a crew admin for an invite link.</p>}
      {isMember && <section className="mt-5 overflow-hidden rounded-2xl border border-border bg-card">
        <Button variant="ghost" className="flex h-14 w-full items-center justify-between rounded-none px-4" onClick={() => setSettingsOpen(v => !v)} aria-expanded={settingsOpen}>
          <span className="flex items-center gap-2 font-bold"><Settings className="h-4 w-4 text-primary"/>Settings</span>
          {settingsOpen ? <ChevronUp className="h-4 w-4"/> : <ChevronDown className="h-4 w-4"/>}
        </Button>
        {settingsOpen && <div className="space-y-6 border-t border-border p-4">
          <div>
            <h3 className="text-sm font-bold">Crew profile</h3>
            <p className="mt-1 text-xs text-muted-foreground">Update the Crew name, description and photo.</p>
            <form onSubmit={saveCrewIdentity} className="mt-4 space-y-4">
              <div className="space-y-1.5"><label htmlFor="crew-name" className="text-xs font-bold uppercase tracking-wider">Crew name</label><input id="crew-name" name="crew_name" defaultValue={data.c.name} minLength={2} maxLength={40} required className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"/></div>
              <div className="space-y-1.5"><label htmlFor="crew-description" className="text-xs font-bold uppercase tracking-wider">Description</label><textarea id="crew-description" name="crew_description" defaultValue={data.c.description ?? ""} maxLength={240} rows={3} placeholder="What is this Crew about?" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"/></div>
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background text-primary">{data.c.logo_url ? <img src={data.c.logo_url} alt="Current Crew profile" className="h-full w-full object-cover"/> : <Users className="h-6 w-6"/>}</div>
                <div className="min-w-0 flex-1"><label htmlFor="crew-logo" className="text-xs font-bold uppercase tracking-wider">Crew photo</label><input id="crew-logo" type="file" accept="image/*" onChange={(event) => setCrewLogo(event.target.files?.[0] ?? null)} className="mt-1 block w-full min-w-0 text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-elevated file:px-3 file:py-2 file:text-xs file:font-semibold file:text-foreground"/><p className="mt-1 text-[10px] text-muted-foreground">{crewLogo ? crewLogo.name : "JPG, PNG or WebP · max 5 MB"}</p></div>
              </div>
              <div className="flex justify-end"><Button type="submit" variant="hero" size="sm" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button></div>
            </form>
          </div>
          <div className="border-t border-border pt-5">
            <h3 className="text-sm font-bold">Invites</h3>
            <p className="mt-1 text-xs text-muted-foreground">Share this code or link to bring people into your Crew.</p>
            {data.code ? <div className="mt-3 flex flex-wrap items-center gap-2"><span className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 font-mono text-sm font-bold tracking-widest">{data.code}</span><Button size="sm" variant="line" onClick={copyCode}><Copy className="mr-1 h-4 w-4"/>Copy code</Button><Button size="sm" variant="line" onClick={copyInvite}><Copy className="mr-1 h-4 w-4"/>Copy invite link</Button></div> : <p className="mt-2 text-xs text-muted-foreground">Invite code is not available right now.</p>}
          </div>
          {isAdmin && <div className="space-y-5 border-t border-border pt-5">
            <div>
              <h3 className="text-sm font-bold">Crew access</h3>
              <p className="mt-1 text-xs text-muted-foreground">Choose who can discover and join this Crew.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2"><span className="text-xs font-semibold">{data.c.is_public ? "Public Crew" : "Private Crew"}</span><Button size="sm" variant="line" disabled={saving} onClick={toggleVisibility}>{data.c.is_public ? "Make private" : "Make public"}</Button></div>
            </div>
            <div className="border-t border-border pt-5">
              <h3 className="text-sm font-bold">Member limit</h3>
              <p className="mt-1 text-xs text-muted-foreground">Choose the maximum number of Crew members.</p>
              <div className="mt-3 flex flex-wrap gap-2">{[5,10,20,30,40,50,75,100].filter(n=>n>=count).map(n=><Button key={n} size="sm" variant={cap===n?"hero":"line"} disabled={saving||cap===n} onClick={()=>changeCapacity(n)}>{n}</Button>)}</div>
            </div>
            <div className="border-t border-border pt-5">
              <h3 className="text-sm font-bold">Invite code</h3>
              <p className="mt-1 text-xs text-muted-foreground">Create a new code to invalidate old invite links.</p>
              <Button size="sm" variant="line" className="mt-3" disabled={saving} onClick={rotateInvite}><RefreshCw className="mr-1 h-4 w-4"/>Refresh invite code</Button>
            </div>
            <div className="border-t border-border pt-5">
              <h3 className="text-sm font-bold">Member management</h3>
              <p className="mt-1 text-xs text-muted-foreground">The Crew owner controls admin roles. Admins can remove regular members.</p>
              <div className="mt-3 space-y-3">{data.members.filter((m:any)=>m.user_id!==data.c.owner_id).map((member:any)=><div key={member.user_id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3"><div><p className="text-sm font-semibold">{member.profiles?.display_name || member.profiles?.username || "Member"}</p><p className="text-[10px] uppercase tracking-wider text-muted-foreground">{member.role==="admin"?"Admin":"Member"}</p></div><div className="flex flex-wrap gap-1">{user.id===data.c.owner_id && <Button size="sm" variant="line" disabled={saving} onClick={()=>manageMember(member.user_id,member.profiles?.username ?? "member",member.role==="admin"?"remove_admin":"make_admin")}>{member.role==="admin"?"Remove admin":"Make admin"}</Button>}{member.role!=="admin" && <Button size="sm" variant="ghost" disabled={saving} onClick={()=>manageMember(member.user_id,member.profiles?.username ?? "member","kick")}><UserMinus className="mr-1 h-3.5 w-3.5"/>Remove</Button>}</div></div>)}</div>
            </div>
          </div>}
          <div className="border-t border-border pt-5">
            <h3 className="text-sm font-bold">Leave Crew</h3>
            <p className="mt-1 text-xs text-muted-foreground">{data.c.owner_id === user.id ? "If you are the owner, you will need to transfer ownership before leaving." : "You can rejoin later if the Crew is public or you receive a new invite."}</p>
            <Button variant="line" className="mt-3" disabled={leaving} onClick={leave}><LogOut className="mr-2 h-4 w-4"/>{leaving ? "Leaving…" : "Leave Crew"}</Button>
          </div>
        </div>}
      </section>}
<div className="mt-10 flex items-end justify-between"><div><p className="eyebrow">THE LINEUP</p><h2 className="font-stat mt-1 text-3xl uppercase">Members ({count})</h2></div><Users className="h-6 w-6 text-primary"/></div>
      <ul className="mt-3 divide-y divide-border">
        {data.members.map((member) => <li key={member.user_id} className="flex items-center justify-between py-3">
          <div className="flex min-w-0 items-center gap-3">{member.profiles && <><Link to="/u/$username" params={{username:member.profiles.username}} className="shrink-0 rounded-full transition hover:scale-105 hover:ring-2 hover:ring-primary"><AvatarChip name={member.profiles.username} url={member.profiles.avatar_url} className="h-10 w-10 shrink-0"/></Link><div className="min-w-0"><Link to="/u/$username" params={{ username: member.profiles.username }} className="font-semibold transition hover:text-primary">{member.profiles.display_name || member.profiles.username}</Link><p className="text-xs text-muted-foreground">@{member.profiles.username}</p></div></>}</div>
          <div className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[9px] font-black uppercase tracking-widest ${member.role === "admin" ? "bg-primary/10 text-primary" : "bg-elevated text-muted-foreground"}`}>{member.role === "admin" ? "Admin" : "Member"}</span>{isAdmin && member.role !== "admin" && <Button size="icon" variant="ghost" disabled={saving} onClick={() => manageMember(member.user_id, member.profiles?.username ?? "member","kick")}><UserMinus className="h-4 w-4"/></Button>}</div>
        </li>)}
      </ul>
      {isMember && <Button variant="line" className="mt-6" disabled={leaving} onClick={leave}><LogOut />{leaving ? "Leaving…" : "Leave crew"}</Button>}
    </PageShell>
  );
}
