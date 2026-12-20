import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Users, UserPlus, ArrowRight, Dumbbell, Pencil, UserRound, Search, Check, Globe } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMyProfile, useUser } from "@/hooks/use-session";
import { USERNAME_RE } from "@/lib/lifts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COUNTRY_OPTIONS } from "@/lib/countries";
import "flag-icons/css/flag-icons.min.css";

export function FirstRunSetup() {
  const { user } = useUser();
  const { data: profile } = useMyProfile(user?.id);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [step, setStep] = useState<"profile" | "country" | "community">("profile");
  const [country, setCountry] = useState("");
  const [countrySearch, setCountrySearch] = useState("");
  const [username, setUsername] = useState("");
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [locallyCompleted, setLocallyCompleted] = useState(false);

  useEffect(() => {
    if (!avatar) { setAvatarPreview(null); return; }
    const url = URL.createObjectURL(avatar);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatar]);

  useEffect(() => {
    if (!user?.id) return;
    try { setLocallyCompleted(window.localStorage.getItem("repunit-onboarding-done:" + user.id) === "1"); } catch { setLocallyCompleted(false); }
  }, [user?.id]);

  useEffect(() => {
    if (!profile) return;
    setUsername(profile.username ?? "");
    setNickname(profile.display_name || profile.username || "");
    setCountry((profile as typeof profile & { country_code?: string | null }).country_code ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, profile?.username, profile?.display_name]);

  const open = Boolean(user?.id && profile && user.user_metadata?.["repunit_onboarding_required"] === true && (profile as any).onboarding_completed !== true && !locallyCompleted);
  if (!open || !profile || !user) return null;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanUsername = username.trim().toLowerCase();
    const cleanNickname = nickname.trim().slice(0, 40);
    if (!USERNAME_RE.test(cleanUsername)) {
      toast.error("Username must be 3–20 lowercase letters, numbers or underscores.");
      return;
    }
    setSaving(true);
    try {
      let avatarUrl: string | undefined;
      if (avatar) {
        if (!avatar.type.startsWith("image/") || avatar.size > 5 * 1024 * 1024) {
          throw new Error("Choose an image under 5 MB.");
        }
        const extension = avatar.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        const path = user!.id + "/" + crypto.randomUUID() + "." + extension;
        const { error: uploadError } = await supabase.storage.from("avatars").upload(path, avatar, {
          cacheControl: "3600", upsert: true, contentType: avatar.type,
        });
        if (uploadError) throw new Error("Could not upload your profile picture.");
        avatarUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }
      const update: Record<string, unknown> = {
        username: cleanUsername,
        display_name: cleanNickname || null,
      };
      if (avatarUrl) update["avatar_url"] = avatarUrl;
      const { data: updated, error } = await (supabase as any).from("profiles")
        .update(update).eq("id", user!.id).select("*").single();
      if (error) {
        if (error.code === "23505") throw new Error("That username is already taken. Choose another one.");
        throw error;
      }
      queryClient.setQueryData(["profile", user!.id], updated);
      await queryClient.invalidateQueries({ queryKey: ["public-profile"] });
      setStep("country");
    } catch (error) {
      toast.error(error instanceof Error && error.message.includes("already taken")
        ? error.message
        : error instanceof Error && error.message.includes("under 5 MB")
          ? error.message
          : "Could not save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function saveCountry(skip = false) {
    if (!user || saving) return;
    setSaving(true);
    try {
      if (!skip && country) {
        const { error } = await supabase.from("profiles").update({ country_code: country }).eq("id", user.id);
        if (error) throw error;
        await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      }
      setStep("community");
    } catch { toast.error("Could not save your country. Please try again."); }
    finally { setSaving(false); }
  }

  async function finish(destination: "/leaderboards" | "/crews/new" | "/people") {
    setSaving(true);
    // Clear the registration-only flag so future logins never reopen setup.
    const { error: metadataError } = await supabase.auth.updateUser({
      data: { ...user!.user_metadata, repunit_onboarding_required: false },
    });
    const { error: profileError } = await (supabase as any).from("profiles")
      .update({ onboarding_completed: true }).eq("id", user!.id);
    // Local fallback also protects this browser if either backend update is unavailable.
    if (metadataError || profileError) {
      try { window.localStorage.setItem("repunit-onboarding-done:" + user!.id, "1"); } catch { /* storage may be disabled */ }
    }
    setLocallyCompleted(true);
    await queryClient.invalidateQueries({ queryKey: ["profile", user!.id] });
    setSaving(false);
    void navigate({ to: destination });
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Set up your profile" className="fixed inset-0 z-[100] overflow-y-auto bg-[#080808] px-5 pb-10 pt-[max(3rem,env(safe-area-inset-top))] text-white">
      <div className="mx-auto w-full max-w-md">
        {step === "profile" ? (
          <>
            <header className="pt-6 text-center">
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Set up your profile</h2>
              <p className="mt-3 text-base text-zinc-300">Add a photo and a name to complete your profile.</p>
            </header>
            <form onSubmit={saveProfile} className="mt-8 space-y-5">
              <label className="relative mx-auto flex h-36 w-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-full bg-[#202122] text-sm">
                <span className="absolute inset-0 overflow-hidden rounded-full">
                  {avatarPreview || profile.avatar_url ? <img src={avatarPreview || profile.avatar_url || undefined} alt="Profile preview" className="h-full w-full object-cover" /> : <span className="flex h-full flex-col items-center justify-center gap-2"><UserRound className="h-10 w-10" />Add photo</span>}
                </span>
                <span className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-primary text-white"><Pencil className="h-4 w-4" /></span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)) {
                    toast.error("Choose a JPG, PNG or WebP image under 5 MB."); return;
                  }
                  setAvatar(file ?? null);
                }} />
              </label>
              <div className="space-y-2">
                <Input aria-label="Name" value={nickname} onChange={(event) => setNickname(event.target.value)} maxLength={40} required placeholder="Your name" className="h-12 rounded-xl border-zinc-700 bg-[#202122] text-white" />
                <p className="text-sm text-zinc-400">This is how you’ll be recognized across the app.</p>
              </div>
              <Button type="submit" variant="hero" className="h-12 w-full rounded-full text-base normal-case tracking-normal" disabled={saving}>{saving ? "Saving…" : "Continue"}</Button>
            </form>
          </>
        ) : step === "country" ? (
          <section className="space-y-5 pt-6">
            <header className="text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary"><Globe className="h-8 w-8" /></span>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight">Choose your country</h2>
              <p className="mt-2 text-zinc-300">Show your flag on REPUNIT rankings.</p>
            </header>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
              <Input value={countrySearch} onChange={event => setCountrySearch(event.target.value)} placeholder="Search countries" aria-label="Search countries" className="h-12 rounded-xl border-zinc-700 bg-[#202122] pl-10 text-white" />
            </div>
            <div className="max-h-[45dvh] divide-y divide-zinc-800 overflow-y-auto rounded-2xl border border-zinc-800 bg-[#151515]">
              {COUNTRY_OPTIONS.filter(option => option.name.toLowerCase().includes(countrySearch.trim().toLowerCase()) || option.code.toLowerCase() === countrySearch.trim().toLowerCase()).map(option =>
                <button key={option.code} type="button" aria-pressed={country === option.code} onClick={() => setCountry(option.code)} className={`flex w-full items-center gap-3 px-4 py-3 text-left ${country === option.code ? "bg-primary/15 text-primary" : "hover:bg-white/5"}`}>
                  <span className={`fi fi-${option.code.toLowerCase()} shrink-0 rounded-sm text-2xl`} aria-hidden="true" />
                  <span className="flex-1 font-medium">{option.name}</span>
                  {country === option.code && <Check className="h-5 w-5" />}
                </button>
              )}
              {!COUNTRY_OPTIONS.some(option => option.name.toLowerCase().includes(countrySearch.trim().toLowerCase()) || option.code.toLowerCase() === countrySearch.trim().toLowerCase()) && <p className="p-4 text-sm text-zinc-400">No countries found.</p>}
            </div>
            <Button type="button" variant="hero" className="h-12 w-full rounded-full normal-case" disabled={!country || saving} onClick={() => void saveCountry()}>{saving ? "Saving…" : "Continue"}</Button>
            <button type="button" className="w-full py-2 text-sm text-zinc-400 hover:text-white" disabled={saving} onClick={() => void saveCountry(true)}>Skip for now</button>
          </section>
        ) : (
          <>
            <header>
              <p className="eyebrow text-primary">YOUR PEOPLE. YOUR PROGRESS.</p>
              <h2 className="font-stat text-3xl uppercase">Build your circle<span className="text-primary">.</span></h2>
              
            </header>
            <div className="grid gap-3 pt-2">
              <button type="button" onClick={() => void finish("/crews/new")} disabled={saving} className="flex min-h-20 items-center gap-4 rounded-xl border border-border bg-background p-4 text-left transition hover:border-primary/60 hover:bg-primary/5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Users className="h-6 w-6"/></span>
                <span className="min-w-0 flex-1"><b className="block">Create your CREW</b></span><ArrowRight className="h-5 w-5"/>
              </button>
              <button type="button" onClick={() => void finish("/people")} disabled={saving} className="flex min-h-20 items-center gap-4 rounded-xl border border-border bg-background p-4 text-left transition hover:border-primary/60 hover:bg-primary/5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><UserPlus className="h-6 w-6"/></span>
                <span className="min-w-0 flex-1"><b className="block">Find friends</b></span><ArrowRight className="h-5 w-5"/>
              </button>
              <Button type="button" variant="line" className="w-full" disabled={saving} onClick={() => void finish("/leaderboards")}><Dumbbell className="mr-2 h-4 w-4"/>Explore TOP first</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
