// @ts-nocheck -- references backend features not yet set up; typed once their tables exist
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, LogOut, Users, ShieldCheck, RefreshCw, UserMinus, Crown, Trophy, Settings, ChevronDown, ChevronUp, ShieldPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { useLeaderboard, Podium, RankList } from "@/components/leaderboard-list";
import type { Exercise } from "@/lib/lifts";
import { AvatarChip } from "@/components/avatar-chip";
import { getLevel } from "@/lib/progression";
import { Zap, Medal, Swords } from "lucide-react";
import { NotificationsButton } from "@/components/notifications-button";
import { Switch } from "@/components/ui/switch";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { MoreVertical, UserPlus } from "lucide-react";
import { Share2, Plus, QrCode, BookUser, Target, Bell, ArrowLeft, ChevronRight } from "lucide-react";
import { FunStatsCard } from "@/components/fun-stats";

export const Route = createFileRoute("/_authenticated/crews/$id")({
  head: () => ({ meta: [{ property: "og:title", content: "Crew — REPUNIT" }, { property: "og:description", content: "Crew leaderboard." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }, { title: "Crew — REPUNIT" }, { name: "description", content: "Crew leaderboard." }] }),
  component: Crew,
});

async function prepareBanner(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing unavailable.");
    context.fillStyle = "#101112";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error("Could not prepare banner.")),
      "image/jpeg", 0.88,
    ));
  } finally { bitmap.close(); }
}

function MemberActions({ member, canAssignAdmin, saving, onManage }: {
  member: { user_id: string; role: string; profiles?: { username?: string } };
  canAssignAdmin: boolean;
  saving: boolean;
  onManage: (id: string, username: string, action: "make_admin" | "remove_admin" | "kick") => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const status = useQuery({
    queryKey: ["member-friendship", member.user_id],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("friendship_status", { _other: member.user_id });
      if (error) throw error;
      return data as { is_friend: boolean; outgoing_request_id: string | null; incoming_request_id: string | null };
    },
  });
  async function addFriend() {
    setSending(true);
    try {
      const { error } = await supabase.rpc("send_friend_request", { _recipient: member.user_id });
      if (error) throw error;
      toast.success("Friend request sent.");
      await status.refetch();
    } catch { toast.error("Could not send friend request."); }
    finally { setSending(false); }
  }
  return <DropdownMenu open={open} onOpenChange={setOpen}>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="icon" aria-label={`Actions for ${member.profiles?.username ?? "member"}`}><MoreVertical className="h-5 w-5" /></Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="z-[70] min-w-48">
      {canAssignAdmin && <DropdownMenuItem disabled={saving} onSelect={() => void onManage(member.user_id, member.profiles?.username ?? "member", member.role === "admin" ? "remove_admin" : "make_admin")}>
        <ShieldCheck className="mr-2 h-4 w-4" />{member.role === "admin" ? "Remove admin" : "Make admin"}
      </DropdownMenuItem>}
      {(member.role !== "admin" || canAssignAdmin) && <DropdownMenuItem disabled={saving} className="text-destructive" onSelect={() => void onManage(member.user_id, member.profiles?.username ?? "member", "kick")}>
        <UserMinus className="mr-2 h-4 w-4" />Remove from Crew
      </DropdownMenuItem>}
      <DropdownMenuItem disabled={sending || status.isLoading || status.isError || !!status.data?.is_friend || !!status.data?.outgoing_request_id || !!status.data?.incoming_request_id} onSelect={() => void addFriend()}>
        <UserPlus className="mr-2 h-4 w-4" />{status.data?.is_friend ? "Already friends" : status.data?.outgoing_request_id ? "Request sent" : status.data?.incoming_request_id ? "Request received" : "Add friend"}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}

function Crew() {
  const { id } = Route.useParams();
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<"menu" | "details" | "members" | "goal" | "notifications">("menu");
  const [crewNotifications, setCrewNotifications] = useState(true);
  useEffect(() => {
    setCrewNotifications(localStorage.getItem(`repunit:crew-notifications:${user.id}:${id}`) !== "off");
  }, [user.id, id]);
  function changeCrewNotifications(enabled: boolean) {
    try {
      localStorage.setItem(`repunit:crew-notifications:${user.id}:${id}`, enabled ? "on" : "off");
      setCrewNotifications(enabled);
    } catch { toast.error("Could not save this preference on this device."); }
  }
  const [tab, setTab] = useState<"details" | "rankings" | "members">("rankings");
  const [showQr, setShowQr] = useState(false);
  async function shareInvite() {
    if (!data?.code) return;
    if (navigator.share) {
      try { await navigator.share({ title: "Crew invite", url: `${window.location.origin}/invite/${data.code}` }); }
      catch (error) { if (!(error instanceof Error && error.name === "AbortError")) await copyInvite(); }
    } else await copyInvite();
  }
  const [crewLogo, setCrewLogo] = useState<File | null>(null);
  const [crewLogoPreview, setCrewLogoPreview] = useState<string | null>(null);
  const [crewBanner, setCrewBanner] = useState<File | null>(null);
  const [crewBannerPreview, setCrewBannerPreview] = useState<string | null>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  function selectCrewImage(file: File | undefined, target: "logo" | "banner") {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      toast.error("Choose a JPG, PNG or WebP image under 5 MB.");
      return;
    }
    if (target === "logo") setCrewLogo(file);
    else setCrewBanner(file);
  }
  useEffect(() => {
    if (!crewBanner) { setCrewBannerPreview(null); return; }
    const previewUrl = URL.createObjectURL(crewBanner);
    setCrewBannerPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [crewBanner]);
  useEffect(() => {
    if (!crewLogo) { setCrewLogoPreview(null); return; }
    const previewUrl = URL.createObjectURL(crewLogo);
    setCrewLogoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [crewLogo]);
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
  const banner = useQuery({
    queryKey: ["crew-banner", data?.c?.owner_id, id],
    enabled: Boolean(data?.c?.owner_id),
    queryFn: async () => {
      const folder = `${data.c.owner_id}/crews/${id}`;
      const { data: files, error } = await supabase.storage.from("avatars").list(folder, { search: "banner.jpg" });
      if (error) throw error;
      const file = files?.find(item => item.name === "banner.jpg");
      if (!file) return null;
      const url = supabase.storage.from("avatars").getPublicUrl(`${folder}/banner.jpg`).data.publicUrl;
      return `${url}?v=${encodeURIComponent(file.updated_at ?? file.created_at ?? "")}`;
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
  const myMembership = useQuery({
    queryKey: ["my-crew-membership", user.id],
    queryFn: async () => {
      const { data: membership, error } = await (supabase as any).from("crew_members").select("crew_id").eq("user_id", user.id).limit(1).maybeSingle();
      if (error) throw error;
      return membership;
    },
  });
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
    if (name.length < 2 || name.length > 40) { toast.error("Crew name must be between 2 and 40 characters."); return; }
    if (crewLogo && (!["image/jpeg", "image/png", "image/webp"].includes(crewLogo.type) || crewLogo.size > 5 * 1024 * 1024)) { toast.error("Choose a JPG, PNG or WebP image under 5 MB."); return; }
    setSaving(true);
    try {
      let logoUrl: string | null = data.c.logo_url ?? null;
      if (crewLogo) {
        const extension = crewLogo.type === "image/png" ? "png" : crewLogo.type === "image/webp" ? "webp" : "jpg";
        const path = `${user.id}/crews/${id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("avatars").upload(path, crewLogo, { cacheControl: "3600", upsert: true, contentType: crewLogo.type });
        if (uploadError) throw uploadError;
        logoUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }
      const { error } = await (supabase as any).from("crews").update({ name, logo_url: logoUrl }).eq("id", id);
      if (error) throw error;
      if (crewBanner && data.c.owner_id === user.id) {
        const bannerImage = await prepareBanner(crewBanner);
        const { error: bannerError } = await supabase.storage.from("avatars")
          .upload(`${user.id}/crews/${id}/banner.jpg`, bannerImage, { upsert: true, cacheControl: "3600", contentType: "image/jpeg" });
        if (bannerError) throw bannerError;
        setCrewBanner(null);
        await banner.refetch();
      }
      setCrewLogo(null);
      toast.success("Crew settings saved");
      await refreshCrew();
    } catch (error) {
      console.error("Crew identity update failed:", error);
      const message = error instanceof Error ? error.message : String((error as any)?.message ?? "Unknown error");
      toast.error(`Could not save Crew settings: ${message}`);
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
  if (isMember && settingsOpen) return <PageShell>

        <section className="mx-auto w-full max-w-2xl">
        <button type="button" className="mb-5 flex h-10 w-10 items-center justify-center rounded-full hover:bg-elevated" aria-label="Back" onClick={() => settingsSection === "menu" ? setSettingsOpen(false) : setSettingsSection("menu")}><ArrowLeft className="h-6 w-6" /></button>
        <h2 className="mb-6 text-3xl font-extrabold tracking-tight sm:text-4xl">{settingsSection === "menu" ? "Crew settings" : settingsSection === "goal" ? "Group goal" : settingsSection.charAt(0).toUpperCase() + settingsSection.slice(1)}</h2>
        {settingsSection === "menu" && <nav aria-label="Crew settings sections" className="space-y-1">
          {([
            ["details", BookUser, "Basic details", "Edit Crew name, photo, description and access."],
            ["members", Users, "Members", "View members and manage their roles."],
            ["goal", Target, "Group goal", "Shared goals are not configured yet."],
            ["notifications", Bell, "Notifications", "Manage your notification preferences."],
          ] as const).map(([key, Icon, title, description]) => <button key={key} type="button" onClick={() => setSettingsSection(key)} className="flex w-full items-center gap-4 rounded-xl px-2 py-4 text-left transition hover:bg-elevated sm:gap-6 sm:px-3">
            <span className="flex w-10 shrink-0 justify-center"><Icon className="h-6 w-6" /></span>
            <span className="min-w-0 flex-1"><span className="block text-base font-bold sm:text-lg">{title}</span><span className="mt-1 block text-sm text-muted-foreground">{description}</span></span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>)}
        </nav>}
        <div className="space-y-6">
          {settingsSection === "details" && <>
          {isMember && <div>
            <h3 className="text-base font-extrabold uppercase tracking-wide">Crew profile</h3>
            <p className="mt-1 text-sm text-muted-foreground">Update the Crew name and photo.</p>
            <form onSubmit={saveCrewIdentity} className="mt-4 space-y-4">
              <div className="space-y-3">
                <p className="text-sm font-bold">Crew banner</p>
                <div className="relative flex aspect-[2.4/1] items-center justify-center overflow-hidden rounded-2xl bg-elevated text-sm font-semibold">
                  {(crewBannerPreview || banner.data) && <img src={crewBannerPreview || banner.data!} alt="Crew banner" className="absolute inset-0 h-full w-full object-cover" />}
                  <button type="button" className="relative rounded-full bg-black/70 px-4 py-2 text-white" onClick={() => {
                    if (data.c.owner_id !== user.id) { toast.info("Only the Crew owner can change the banner."); return; }
                    bannerInputRef.current?.click();
                  }}>Change banner</button>
                  <input ref={bannerInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={event => { selectCrewImage(event.target.files?.[0], "banner"); event.target.value = ""; }} />
                </div>
                {data.c.owner_id !== user.id && <p className="text-xs text-muted-foreground">Only the Crew owner can change the banner.</p>}
                <p className="text-sm font-bold">Crew photo</p>
                <label className="relative flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-elevated text-primary" aria-label="Change Crew photo">
                  {crewLogoPreview || data.c.logo_url ? <img src={crewLogoPreview || data.c.logo_url} alt="Crew photo" className="h-full w-full object-cover" /> : <Users className="h-8 w-8" />}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={event => { selectCrewImage(event.target.files?.[0], "logo"); event.target.value = ""; }} />
                </label>
              </div>
              <div className="space-y-1.5"><label htmlFor="crew-name" className="text-xs font-bold uppercase tracking-wider">Crew name</label><input id="crew-name" name="crew_name" defaultValue={data.c.name} minLength={2} maxLength={40} required className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"/></div>
              <div className="space-y-1.5"><label htmlFor="crew-description" className="text-xs font-bold uppercase tracking-wider">Description</label><textarea id="crew-description" name="crew_description" readOnly defaultValue={data.c.description ?? ""} maxLength={240} rows={3} placeholder="No description" title="Description editing is unavailable under current database permissions." className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"/></div>
              <p className="text-xs text-muted-foreground">Description editing requires a database permission update.</p>
              <div className="flex justify-end"><Button type="submit" variant="hero" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button></div>
            </form>
          </div>}
          <div className="border-t border-border pt-5">
            <h3 className="text-base font-extrabold uppercase tracking-wide">Invites</h3>
            {data.code ? <div className="mt-3 flex flex-wrap items-center gap-2"><span className="rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 font-mono text-sm font-bold tracking-widest">{data.code}</span><Button size="sm" variant="line" onClick={copyCode}><Copy className="mr-1 h-4 w-4"/>Copy code</Button><Button size="sm" variant="line" onClick={copyInvite}><Copy className="mr-1 h-4 w-4"/>Copy invite link</Button></div> : <p className="mt-2 text-xs text-muted-foreground">Invite code is not available right now.</p>}
          </div>
          {isAdmin && <div className="space-y-5 border-t border-border pt-5">
            <div>
              <h3 className="text-base font-extrabold uppercase tracking-wide">Crew access</h3>
              <div className="mt-3 flex flex-wrap items-center gap-2"><span className="text-xs font-semibold">{data.c.is_public ? "Public Crew" : "Private Crew"}</span><Button size="sm" variant="line" disabled={saving} onClick={toggleVisibility}>{data.c.is_public ? "Make private" : "Make public"}</Button></div>
            </div>
            <div className="border-t border-border pt-5">
              <h3 className="text-base font-extrabold uppercase tracking-wide">Member limit</h3>
              <div className="mt-3 flex flex-wrap gap-2">{[5,10,20,30,40,50,75,100].filter(n=>n>=count).map(n=><Button key={n} size="sm" variant={cap===n?"hero":"line"} disabled={saving||cap===n} onClick={()=>changeCapacity(n)}>{n}</Button>)}</div>
            </div>
            <div className="border-t border-border pt-5">
              <h3 className="text-base font-extrabold uppercase tracking-wide">Invite code</h3>
              <Button size="sm" variant="line" className="mt-3" disabled={saving} onClick={rotateInvite}><RefreshCw className="mr-1 h-4 w-4"/>Refresh invite code</Button>
            </div>
          </div>}
          </>}
          {settingsSection === "members" && <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{count} Crew members</p>
            <div className="divide-y divide-border rounded-2xl border border-border bg-card">
              {data.members.map((member:any) => <div key={member.user_id} className="flex flex-wrap items-center gap-3 p-4">
                {member.profiles ? <Link to="/u/$username" params={{ username: member.profiles.username }} className="shrink-0">
                  <AvatarChip decorated={false} name={member.profiles.username} url={member.profiles.avatar_url} className="h-14 w-14" />
                </Link> : <div className="flex h-14 w-14 items-center justify-center rounded-full bg-elevated"><Users className="h-6 w-6" /></div>}
                <div className="min-w-0 flex-1">
                  <p className="break-words text-base font-bold">{member.profiles?.display_name || member.profiles?.username || "Member"}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{member.user_id === data.c.owner_id ? "Owner" : member.role === "admin" ? "Admin" : "Member"}</p>
                </div>
                {member.user_id !== data.c.owner_id && member.user_id !== user.id && isAdmin &&
                  <MemberActions member={member} canAssignAdmin={user.id === data.c.owner_id} saving={saving} onManage={manageMember} />}
              </div>)}
            </div>
          </div>}
          {settingsSection === "goal" && <div><h3 className="text-xl font-bold">Group goal</h3><p className="mt-2 text-sm text-muted-foreground">A shared goal is not available in the current Crew data model.</p></div>}
          {settingsSection === "notifications" && <div className="flex items-center justify-between gap-4 py-3"><div><label htmlFor="crew-notifications" className="font-bold">Crew notifications</label><p className="mt-1 text-sm text-muted-foreground">Show notifications in this Crew on this device.</p></div><Switch id="crew-notifications" checked={crewNotifications} onCheckedChange={changeCrewNotifications} /></div>}
          {settingsSection === "menu" && <button type="button" disabled={leaving} onClick={leave} className="mt-3 flex w-full items-center gap-4 rounded-xl px-2 py-4 text-left hover:bg-elevated sm:gap-6 sm:px-3"><span className="flex w-10 shrink-0 justify-center"><LogOut className="h-6 w-6" /></span><span><span className="block font-bold">{leaving ? "Leaving…" : "Leave Crew"}</span><span className="mt-1 block text-sm text-muted-foreground">Remove yourself from this Crew.</span></span></button>}
        </div>
        </section>

  </PageShell>;
  return (
    <PageShell>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-elevated text-primary">
            {data.c.logo_url ? <img src={data.c.logo_url} alt="" className="h-full w-full object-cover" /> : <Users className="h-6 w-6" />}
          </div>
          <h1 className="min-w-0 break-words text-3xl font-extrabold tracking-tight sm:text-5xl">{data.c.name}</h1>
        </div>
        <div className="relative flex shrink-0 items-center gap-1">
          {isMember && crewNotifications && <NotificationsButton plain crewMemberIds={data.members.filter((m: any) => m.user_id !== user.id).map((m: any) => m.user_id)} />}
          {isMember && <Button variant="ghost" size="icon" className="h-12 w-12 rounded-full bg-transparent text-foreground hover:bg-elevated [&_svg]:size-7" aria-label="Crew settings" onClick={() => { setSettingsSection("menu"); setSettingsOpen(true); }}><Settings /></Button>}
        </div>
      </div>
      <div className="mt-5 flex aspect-[2.4/1] max-h-64 items-center justify-center overflow-hidden rounded-3xl bg-gradient-to-br from-zinc-900 via-zinc-800 to-black">
        {banner.data ? <img src={banner.data} alt={`${data.c.name} banner`} className="h-full w-full object-cover" /> : null}
      </div>
      <div className="mt-5 flex items-start gap-3 overflow-x-auto pb-2" aria-label="Crew members">
        {data.members.map((member: any) => member.profiles ? <Link key={member.user_id} to="/u/$username" params={{ username: member.profiles.username }} className="flex w-16 shrink-0 flex-col items-center gap-1" title={member.profiles.display_name || member.profiles.username}>
          <AvatarChip decorated={false} name={member.profiles.username} url={member.profiles.avatar_url} className="h-14 w-14" />
          <span className="w-full truncate text-center text-xs">{member.profiles.display_name || member.profiles.username}</span>
        </Link> : null)}
        {isMember && data.code && <div className="flex w-16 shrink-0 justify-center"><button type="button" aria-label="Invite member" onClick={() => void shareInvite()} className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-border text-primary"><Plus className="h-6 w-6" /></button></div>}
      </div>
      <div className="mt-3 flex gap-2 border-b border-border" role="tablist" aria-label="Crew sections">
        {(["rankings", "members", "details"] as const).map(item => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`border-b-2 px-4 py-3 text-sm font-bold capitalize ${tab === item ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{item}</button>)}
      </div>
      {tab === "rankings" && <section className="mt-5"><h2 className="mb-3 text-xl font-bold">Crew rankings</h2>
        <select aria-label="Ranking exercise" value={ex} onChange={e => setEx(e.target.value as Exercise | "total")} className="mb-4 rounded-lg border border-border bg-card px-3 py-2">
          {["total", "bench", "squat", "deadlift"].map(value => <option key={value} value={value}>{value.charAt(0).toUpperCase() + value.slice(1)}</option>)}
        </select>
        {ranksLoading ? <p>Loading rankings…</p> : ranksError ? <Button onClick={() => void refetchRanks()}>Retry rankings</Button> : rows.length ? <RankList rows={rows} currentUserId={user.id} crewView crewGymName={data.gym?.name} /> : <p className="text-muted-foreground">No ranked lifts yet.</p>}
      </section>}
      {tab === "details" && <>
      {data.c.description && <p className="mt-5 text-sm text-muted-foreground">{data.c.description}</p>}
      {data.gym && <p className="mt-2 text-sm text-muted-foreground">{data.gym.name} · {data.gym.city}</p>}
      {isMember && data.code && <section className="mt-5">
        {count <= 1 && <div className="mb-5 text-center"><h2 className="text-2xl font-bold">Build your Crew</h2><p className="mt-1 text-sm text-muted-foreground">Invite friends to get started.</p></div>}
        <Button variant="hero" className="h-12 w-full rounded-full" onClick={() => void shareInvite()}><Share2 className="h-5 w-5" />Share invite</Button>
        <div className="mt-4 rounded-2xl bg-card p-4">
          <p className="text-xs text-muted-foreground">Crew invite code</p><p className="mt-1 break-all font-mono text-xl font-bold tracking-widest">{data.code}</p>
          <div className="mt-3 flex flex-wrap gap-2"><Button variant="line" onClick={() => void copyInvite()}><Copy className="h-4 w-4" />Copy link</Button>
            <Button variant="line" aria-expanded={showQr} onClick={() => setShowQr(v => !v)}><QrCode className="h-4 w-4" />{showQr ? "Hide QR code" : "Show QR code"}</Button></div>
          {showQr && <img className="mt-3 h-40 w-40 rounded-lg" alt="Crew invite QR code" src={`https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=12&data=${encodeURIComponent(window.location.origin + "/invite/" + data.code)}`} />}
        </div>
      </section>}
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
      {!isMember && myMembership.data && <p className="mt-4 text-sm text-muted-foreground">Leave your current Crew before joining another.</p>}
      {!isMember && !myMembership.isLoading && !myMembership.isError && !myMembership.data && data.c.is_public && <Button className="mt-4" variant="hero" disabled={saving} onClick={joinPublicCrew}><Users className="mr-1 h-4 w-4"/>{saving ? "Joining…" : "Join this crew"}</Button>}

      {!isMember && !data.c.is_public && <p className="mt-4 text-xs text-muted-foreground">This crew is private. Ask a crew admin for an invite link.</p>}
      </>}
      {tab === "members" && <><div className="mt-10 flex items-end justify-between"><div><p className="eyebrow">THE LINEUP</p><h2 className="font-stat mt-1 text-3xl uppercase">Members ({count})</h2></div><Users className="h-6 w-6 text-primary"/></div>
      <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {data.members.map((member) => <li key={member.user_id} className="flex items-center justify-between gap-3 p-4">
          <div className="flex min-w-0 items-center gap-3">{member.profiles && <><Link to="/u/$username" params={{username:member.profiles.username}} className="shrink-0 rounded-full transition hover:ring-2 hover:ring-primary"><AvatarChip decorated={false} name={member.profiles.username} url={member.profiles.avatar_url} className="h-14 w-14 shrink-0"/></Link><div className="min-w-0"><Link to="/u/$username" params={{ username: member.profiles.username }} className="break-words text-base font-bold transition hover:text-primary">{member.profiles.display_name || member.profiles.username}</Link><p className="text-sm text-muted-foreground">@{member.profiles.username}</p></div></>}</div>
          <div className="flex shrink-0 items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${member.role === "admin" ? "bg-primary/10 text-primary" : "bg-elevated text-muted-foreground"}`}>{member.user_id === data.c.owner_id ? "Owner" : member.role === "admin" ? "Admin" : "Member"}</span></div>
        </li>)}
      </ul>
      </>}
    </PageShell>
  );
}
