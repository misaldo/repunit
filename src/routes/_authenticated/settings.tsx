import { createFileRoute, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { UserRound, BellRing, BellOff, LogOut, Languages, Mail, Image, Lock, Palette, ChevronLeft, ChevronRight, Shield, LifeBuoy, Info, Trash2 } from "lucide-react";
import { deleteMyAccount } from "@/lib/account.functions";

import { supabase } from "@/integrations/supabase/client";
import { PageShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMyProfile } from "@/hooks/use-session";
import { USERNAME_RE } from "@/lib/lifts";
import { COUNTRY_OPTIONS } from "@/lib/countries";
import { useI18n, LANGUAGES, LANGUAGE_LABELS } from "@/i18n/i18n-provider";
import { LiftReviewPanel } from "@/components/lift-review-panel";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ property: "og:title", content: "Settings — REPUNIT" }, { property: "og:description", content: "Edit your REPUNIT profile and profile settings." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }, { title: "Settings — REPUNIT" }, { name: "description", content: "Edit your REPUNIT profile and profile settings." }] }),
  component: Settings,
});

function vapidKeyBytes(base64: string): Uint8Array {
  const padding = "=".repeat((4 - base64.length % 4) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

function Settings() {
  const section = useRouterState({ select: state => state.location.hash });
  const { user } = Route.useRouteContext();
  const { data: p, isLoading: profileLoading, isError: profileError, refetch: refetchProfile } = useMyProfile(user.id);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { language, setLanguage, t } = useI18n();
  async function signOut() {
    try {
      await qc.cancelQueries();
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      qc.clear();
      await navigate({ to: "/auth", replace: true });
    } catch {
      toast.error("Could not sign out. Please try again.");
    }
  }
  const [avatar, setAvatar] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!avatar) { setAvatarPreview(null); return; }
    const previewUrl = URL.createObjectURL(avatar);
    setAvatarPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [avatar]);
  const [pushBusy, setPushBusy] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const competitionMetricsQuery = useQuery({
    queryKey: ["profile-competition-metrics", user.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("profile_competition_metrics")
        .select("bodyweight_kg").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      return data as { bodyweight_kg: number } | null;
    },
  });
  const [theme, setTheme] = useState("dark");
  useEffect(() => { setTheme(localStorage.getItem("repunit-theme") || "dark"); }, []);
  function changeTheme(value: string) {
    localStorage.setItem("repunit-theme", value);
    document.documentElement.dataset["theme"] = value;
    setTheme(value);
  }
  async function saveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = String(form.get(section === "email" ? "email" : "password") ?? "").trim();
    const { error } = await supabase.auth.updateUser(section === "email" ? { email: value } : { password: value });
    if (error) toast.error("Could not update your account.");
    else toast.success(section === "email" ? "Check your email to confirm the change." : "Password updated.");
  }
  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (new FormData(event.currentTarget).get("confirmation") !== "DELETE") return;
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) { toast.error("Sign in again to delete your account."); return; }
    try {
      const result = await deleteMyAccount({ headers: { Authorization: `Bearer ${token}` } });
      if (!result.deleted) {
        toast.error(result.reason === "crew_owner"
          ? "Transfer ownership of your Crew or leave it before deleting your account."
          : result.reason === "shared_photo"
            ? "A Crew uses a photo you uploaded. Change its photo before deleting your account."
          : result.reason === "database_update"
            ? "Account deletion needs a database update. Please try again after it is deployed."
          : result.reason === "database"
            ? "Account deletion is blocked by a database reference. Contact support."
            : "Account deletion is temporarily unavailable. Please try again.");
        return;
      }
      await supabase.auth.signOut({ scope: "local" });
      qc.clear();
      await navigate({ to: "/auth", replace: true });
    } catch { toast.error("Could not delete your account. Please contact support."); }
  }
  const pushQuery = useQuery({
    queryKey: ["push-subscriptions", user.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("push_subscriptions").select("id,endpoint").eq("user_id", user.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const pushEnabled = (pushQuery.data?.length ?? 0) > 0;
  const pushSupported = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const pushConfigured = Boolean(import.meta.env["VITE_VAPID_PUBLIC_KEY"]);
  async function enablePush() {
    if (!pushSupported) { toast.error("Web push is not supported in this browser."); return; }
    const publicKey = import.meta.env["VITE_VAPID_PUBLIC_KEY"];
    if (!publicKey) { toast.error("Push notifications are not configured on this deployment yet."); return; }
    setPushBusy(true);
    try {
      if (Notification.permission === "denied") throw new Error("Notifications are blocked in your browser settings.");
      const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Allow notifications to enable push.");
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: vapidKeyBytes(publicKey) as unknown as BufferSource,
        });
      }
      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.["p256dh"] || !json.keys?.["auth"]) throw new Error("The browser returned an incomplete push subscription.");
      const { error: subscriptionError } = await (supabase as any).from("push_subscriptions").upsert({
        user_id: user.id, endpoint: json.endpoint, p256dh: json.keys["p256dh"], auth: json.keys["auth"],
      }, { onConflict: "user_id,endpoint" });
      if (subscriptionError) throw subscriptionError;
      const { error: preferenceError } = await (supabase as any).from("notification_preferences").upsert({
        user_id: user.id, push_enabled: true,
      }, { onConflict: "user_id" });
      if (preferenceError) throw preferenceError;
      await pushQuery.refetch();
      toast.success("Push notifications enabled.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not enable push notifications.");
    } finally {
      setPushBusy(false);
    }
  }

  async function disablePush() {
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration("/sw.js");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        const endpoint = subscription.endpoint;
        await subscription.unsubscribe();
        const { error } = await (supabase as any).from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", endpoint);
        if (error) throw error;
      }
      const { error: preferenceError } = await (supabase as any).from("notification_preferences").upsert({
        user_id: user.id, push_enabled: false,
      }, { onConflict: "user_id" });
      if (preferenceError) throw preferenceError;
      await pushQuery.refetch();
      toast.success("Push notifications disabled.");
    } catch {
      toast.error("Could not disable push notifications. Please try again.");
    } finally {
      setPushBusy(false);
    }
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingProfile) return;
    if (section === "name" && (competitionMetricsQuery.isLoading || competitionMetricsQuery.isError)) {
      toast.error("Competition settings are still loading. Please retry in a moment.");
      return;
    }
    const f = new FormData(e.currentTarget);
    const username = String(f.get("username") ?? p?.username ?? "").trim().toLowerCase();
    if (!USERNAME_RE.test(username)) { toast.error("Username: 3–20 lowercase letters, numbers or _."); return; }
    const profileUpdate: Record<string, unknown> = {
      username, display_name: String(f.get("display_name") ?? p?.display_name ?? "").slice(0, 40) || null, bio: String(f.get("bio") ?? p?.bio ?? "").slice(0, 280) || null,
      country_code: String(f.get("country_code") ?? (p as typeof p & { country_code?: string | null })?.country_code ?? "").toUpperCase() || null,
    };
    const bodyweightValue = String(f.get("bodyweight_kg") ?? "").trim();
    const bodyweight = bodyweightValue ? Number(bodyweightValue) : null;
    if (bodyweight !== null && (!Number.isFinite(bodyweight) || bodyweight < 25 || bodyweight > 350)) {
      toast.error("Bodyweight must be between 25 and 350 kg.");
      return;
    }
    if (avatar && (!["image/jpeg", "image/png", "image/webp"].includes(avatar.type) || avatar.size > 5 * 1024 * 1024)) {
      toast.error("Choose a JPG, PNG or WebP image under 5 MB.");
      return;
    }
    setSavingProfile(true);
    try {
      if (avatar) {
        const extension = avatar.type === "image/png" ? "png" : avatar.type === "image/webp" ? "webp" : "jpg";
        const avatarPath = `${user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("avatars").upload(avatarPath, avatar, {
          cacheControl: "3600", upsert: true, contentType: avatar.type,
        });
        if (uploadError) throw uploadError;
        profileUpdate["avatar_url"] = supabase.storage.from("avatars").getPublicUrl(avatarPath).data.publicUrl;
      }
      const { error } = await (supabase as any).from("profiles").update(profileUpdate).eq("id", user.id);
      if (error) throw error;
      if (section === "name") {
        if (bodyweight !== null) {
          const { error: metricsError } = await (supabase as any).from("profile_competition_metrics")
            .upsert({ user_id: user.id, bodyweight_kg: bodyweight }, { onConflict: "user_id" });
          if (metricsError) throw metricsError;
        } else {
          const { error: metricsError } = await (supabase as any).from("profile_competition_metrics")
            .delete().eq("user_id", user.id);
          if (metricsError) throw metricsError;
        }
      }
      setAvatar(null);
      await qc.invalidateQueries({ queryKey: ["profile"] });
      await refetchProfile();
      toast.success("Profile saved");
    } catch (error) {
      console.error("Profile photo save failed:", error);
      const message = error instanceof Error ? error.message : "";
      toast.error(message.toLowerCase().includes("bucket")
        ? "Photo storage is not ready yet. Please try again in a moment."
        : "Could not save your profile. Your selected photo is still here — try again.");
    } finally {
      setSavingProfile(false);
    }
  }
  if (profileLoading) return <PageShell><p className="text-muted-foreground">Loading your settings…</p></PageShell>;
  if (!p) return <PageShell><div className="py-10 text-center"><p className="font-semibold">Your settings could not be loaded.</p><p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p><Button className="mt-4" variant="line" onClick={() => void refetchProfile()}>Try again</Button></div></PageShell>;
  return (
    <PageShell>
      <button type="button" aria-label="Back" onClick={() => section ? void navigate({ to: "/settings", hash: "" }) : void navigate({ to: "/u/$username", params: { username: p.username } })} className="mb-5 flex h-10 w-10 items-center justify-center rounded-full hover:bg-elevated"><ChevronLeft className="h-6 w-6" /></button>
      <h1 className="text-3xl font-extrabold tracking-tight">{section ? ({ email: "Email", picture: "Profile picture", name: "Name", password: "Password", language: "Language", theme: "Theme", push: "Push notifications", blocked: "Blocked accounts", help: "Help & feedback", about: "About", delete: "Delete account" } as Record<string, string>)[section] || "Settings" : "Settings"}</h1>
      {!section && <section className="mt-6 max-w-xl">
        <h2 className="mb-3 text-lg font-bold">Profile</h2>
        <nav className="divide-y divide-border">
          {([
            ["email", Mail, "Email"], ["picture", UserRound, "Profile picture"], ["name", Image, "Name"],
            ["password", Lock, "Password"],
          ] as const).map(([hash, Icon, label]) => <Link key={hash} to="/settings" hash={hash} className="flex items-center gap-4 py-4 font-semibold hover:text-primary">
            <Icon className="h-5 w-5" /><span className="flex-1">{label}</span><ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>)}
        </nav>
        <h2 className="mb-3 mt-8 text-lg font-bold">Appearance</h2>
        <nav className="divide-y divide-border">
          {([
            ["language", Languages, "Language"], ["theme", Palette, "Theme"],
          ] as const).map(([hash, Icon, label]) => <Link key={hash} to="/settings" hash={hash} className="flex items-center gap-4 py-4 font-semibold hover:text-primary">
            <Icon className="h-5 w-5" /><span className="flex-1">{label}</span><ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>)}
        </nav>
        {([
          ["Communications", [["push", BellRing, "Push notifications"]]],
          ["Privacy", [["blocked", Shield, "Blocked accounts"]]],
          ["Support", [["help", LifeBuoy, "Help & feedback"], ["about", Info, "About"]]],
          ["Account", [["signout", LogOut, "Sign out"], ["delete", Trash2, "Delete account"]]],
        ] as const).map(([group, items]) => <section key={group} className="mt-8">
          <h2 className="mb-3 text-lg font-bold">{group}</h2>
          <div className="divide-y divide-border">{items.map(([hash, Icon, label]) => {
            const content = <><Icon className="h-5 w-5" /><span className="flex-1">{label}</span><ChevronRight className="h-4 w-4 text-muted-foreground" /></>;
            const className = "flex w-full items-center gap-4 py-4 text-left font-semibold hover:text-primary";
            return hash === "signout"
              ? <button key={hash} type="button" className={className} onClick={() => void signOut()}>{content}</button>
              : <Link key={hash} to="/settings" hash={hash} className={className}>{content}</Link>;
          })}</div>
        </section>)}
      </section>}
      {profileError && <div className="mt-4 rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground">Showing your last saved settings. <button type="button" onClick={() => void refetchProfile()} className="font-semibold text-primary underline">Refresh</button></div>}
      {section === "language" && <section className="mt-6 max-w-xl rounded-2xl border border-border bg-card p-5">
        <div className="mb-3 flex items-center gap-2"><Languages className="h-5 w-5 text-primary" /><h2 className="font-bold">{t("language")}</h2></div>
        <select aria-label={t("language")} value={language} onChange={(event) => setLanguage(event.target.value as (typeof LANGUAGES)[number])} className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground">
          {LANGUAGES.map((code) => <option key={code} value={code}>{t(LANGUAGE_LABELS[code])}</option>)}
        </select>
      </section>}
      {section === "theme" && <section className="mt-6 max-w-xl space-y-3">
        {["dark", "light"].map(value => <button key={value} type="button" onClick={() => changeTheme(value)} className={`block w-full rounded-xl border p-4 text-left capitalize ${theme === value ? "border-primary text-primary" : "border-border"}`}>{value}</button>)}
      </section>}
      {(section === "email" || section === "password") && <form onSubmit={saveAccount} className="mt-6 max-w-xl space-y-4">
        <Label htmlFor="account-value">{section === "email" ? "New email" : "New password"}</Label>
        <Input id="account-value" name={section} type={section === "email" ? "email" : "password"} minLength={section === "password" ? 8 : undefined} required />
        <Button variant="hero">Save changes</Button>
      </form>}
      {(section === "picture" || section === "name") && <form key={section} onSubmit={save} className="mt-6 max-w-xl space-y-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="font-stat text-2xl uppercase">Edit profile</h2>
        {section === "picture" && <div className="flex items-center gap-4 rounded-xl border border-border bg-background p-3">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-primary">{avatarPreview || p.avatar_url ? <img src={avatarPreview || p.avatar_url || undefined} alt="Current profile" className="h-full w-full object-cover" /> : <UserRound className="h-7 w-7" />}</div>
          <div className="min-w-0 flex-1"><Label htmlFor="avatar" className="cursor-pointer">Profile photo</Label><Input id="avatar" type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0] ?? null; if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) { toast.error("Choose a JPG, PNG or WebP image under 5 MB."); event.target.value = ""; return; } setAvatar(file); }} className="mt-1 min-h-10 text-xs" /><p className="mt-1 truncate text-[10px] text-muted-foreground">{avatar ? "Selected — ready to save" : "JPG, PNG or WebP · max 5 MB"}</p></div>
        </div>}
        {section === "name" && <>
        <div className="space-y-1.5"><Label htmlFor="username">Username</Label><Input id="username" name="username" defaultValue={p.username} required /></div>
        <div className="space-y-1.5"><Label htmlFor="display_name">Display name</Label><Input id="display_name" name="display_name" defaultValue={p.display_name ?? ""} maxLength={40} /></div>
        <div className="space-y-1.5"><Label htmlFor="bio">Bio</Label><Textarea id="bio" name="bio" defaultValue={p.bio ?? ""} maxLength={280} /></div>
        <div className="space-y-1.5"><Label htmlFor="bodyweight_kg">Bodyweight (kg)</Label><Input id="bodyweight_kg" name="bodyweight_kg" type="number" min="25" max="350" step="0.1" defaultValue={competitionMetricsQuery.data?.bodyweight_kg ?? ""} placeholder="e.g. 82.5" /><p className="text-xs text-muted-foreground">Used privately to balance Crew Battles. Not shown on your public profile.</p></div>
                <div className="space-y-1.5"><Label htmlFor="country_code">Country</Label><select id="country_code" name="country_code" defaultValue={(p as typeof p & { country_code?: string | null }).country_code ?? ""} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="">Prefer not to say</option>{COUNTRY_OPTIONS.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}</select></div>

        </>}
        <Button variant="hero" disabled={savingProfile || (section === "name" && competitionMetricsQuery.isLoading)}>{savingProfile ? "Saving…" : "Save profile"}</Button>
      </form>}
      {section === "push" && <section className="mt-5 flex max-w-xl items-center gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">{pushEnabled ? <BellRing className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}</div>
        <div className="min-w-0 flex-1"><h2 className="font-bold">Push notifications</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">{!pushSupported ? "This browser does not support web push. On iPhone, install REPUNIT to your Home Screen first." : !pushConfigured ? "Push is not configured on this deployment yet." : pushQuery.isError ? "Push status could not be loaded." : pushEnabled ? "You'll receive REPUNIT updates even when the app is closed." : "Get notified about friend PRs, challenges and Crew Battles."}</p></div>
        {pushQuery.isError
          ? <Button type="button" size="sm" variant="line" onClick={() => void pushQuery.refetch()}>Retry</Button>
          : <Button type="button" size="sm" variant={pushEnabled ? "line" : "hero"} disabled={pushBusy || pushQuery.isLoading || !pushSupported || !pushConfigured} onClick={() => void (pushEnabled ? disablePush() : enablePush())}>{pushBusy ? "Saving…" : pushEnabled ? "Disable" : "Enable"}</Button>}
      </section>}
      {section === "blocked" && <p className="mt-5 text-sm text-muted-foreground">Account blocking is not available yet.</p>}
      {section === "about" && <section className="mt-5"><h2 className="text-xl font-bold">REPUNIT</h2><p className="mt-2 text-muted-foreground">Strength is social.</p></section>}
      {section === "help" && <section className="mt-5 max-w-xl space-y-4">
        <p>Manage your profile in Settings. Use Crew to find your team and ADD to submit a lift.</p>
        <Label htmlFor="feedback">Feedback</Label>
        <Textarea id="feedback" placeholder="Describe your feedback" />
        <Button variant="line" onClick={() => {
          const value = (document.getElementById("feedback") as HTMLTextAreaElement | null)?.value;
          if (value) void navigator.clipboard.writeText(value).then(() => toast.success("Feedback copied.")).catch(() => toast.error("Could not copy feedback."));
        }}>Copy feedback</Button>
      </section>}
      {section === "delete" && <form onSubmit={deleteAccount} className="mt-5 max-w-xl space-y-4">
        <p>Deleting your account is permanent. Type DELETE to confirm.</p>
        <Input name="confirmation" placeholder="DELETE" required pattern="DELETE" />
        <Button variant="destructive">Delete account</Button>
      </form>}
      {!section && <LiftReviewPanel userId={user.id} />}
    </PageShell>
  );
}
