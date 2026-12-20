import { createFileRoute, Link, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Users, UserPlus, Rss, Dumbbell, CalendarDays, Swords, Settings, Trophy, List, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { AvatarChip } from "@/components/avatar-chip";
import { StatusBadge } from "@/components/status-badge";
import { useUser } from "@/hooks/use-session";
import { EXERCISES, exerciseLabel } from "@/lib/lifts";
import type { Database } from "@/integrations/supabase/types";

export const Route = createFileRoute("/u/$username")({
  head: ({ params }) => ({ meta: [{ property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }, { title: `@${params.username} — REPUNIT` }, { name: "description", content: `Lifting records and training activity of @${params.username}.` }, { property: "og:title", content: `@${params.username} on REPUNIT` }, { property: "og:description", content: "Personal records, community and training activity." }] }),
  component: Profile,
});

function ShareIcon({ className, strokeWidth = 1.8 }: { className?: string; strokeWidth?: number }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 15V3m-4 4 4-4 4 4M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" />
  </svg>;
}

async function loadProfileLifts(userId: string) {
  const rows: Database["public"]["Tables"]["lifts"]["Row"][] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from("lifts").select("*").eq("user_id", userId)
      .order("lifted_on", { ascending: false }).order("id", { ascending: false }).range(offset, offset + 499);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

function ActivityCalendar({ lifts }: { lifts: Array<{ lifted_on: string; id: string }> }) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selected, setSelected] = useState<string | null>(null);
  const year = month.getFullYear();
  const index = month.getMonth();
  const count = new Date(year, index + 1, 0).getDate();
  const offset = (month.getDay() + 6) % 7;
  const dates = new Map<string, number>();
  for (const lift of lifts) dates.set(lift.lifted_on, (dates.get(lift.lifted_on) ?? 0) + 1);
  function move(delta: number) {
    setMonth(new Date(year, index + delta, 1));
    setSelected(null);
  }
  return <section className="mt-8" aria-label="Lift activity calendar">
    <div className="mb-4 flex items-center justify-between gap-2">
      <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft className="h-5 w-5" /></Button>
      <h2 className="text-center text-xl font-bold">{month.toLocaleDateString("en", { month: "long", year: "numeric" })}</h2>
      <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => move(1)}><ChevronRight className="h-5 w-5" /></Button>
    </div>
    <div className="grid grid-cols-7 gap-1 text-center">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span key={day} className="py-2 text-xs text-muted-foreground">{day}</span>)}
      {Array.from({ length: offset }, (_, i) => <span key={`empty-${i}`} />)}
      {Array.from({ length: count }, (_, i) => {
        const date = `${year}-${String(index + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
        const activity = dates.get(date) ?? 0;
        return <button key={date} type="button" aria-label={`${date}, ${activity} lifts`} aria-pressed={selected === date}
          onClick={() => setSelected(date)} className={`flex aspect-square min-h-9 flex-col items-center justify-center rounded-lg text-sm ${activity ? "bg-primary/20 font-bold text-primary" : "bg-card text-muted-foreground"} ${selected === date ? "ring-2 ring-primary" : ""}`}>
          {i + 1}{activity > 0 && <span className="mt-0.5 h-1 w-1 rounded-full bg-primary" />}
        </button>;
      })}
    </div>
    {selected && <p className="mt-3 text-center text-sm text-muted-foreground" aria-live="polite">{selected} · {dates.get(selected) ?? 0} lifts</p>}
  </section>;
}

function Profile() {
  const { username } = Route.useParams();
  const section = useRouterState({ select: (state) => state.location.hash });
  const { user } = useUser();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [friendBusy, setFriendBusy] = useState(false);
  const [copyBusyId, setCopyBusyId] = useState<string | null>(null);
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [challengeBusy, setChallengeBusy] = useState(false);
  const [challengeExercise, setChallengeExercise] = useState("bench");
  const [challengeWeight, setChallengeWeight] = useState("100");

  async function shareProfile() {
    const url = `${window.location.origin}/u/${encodeURIComponent(username)}`;
    try {
      if (navigator.share) await navigator.share({ title: `@${username} on REPUNIT`, url });
      else { await navigator.clipboard.writeText(url); toast.success("Profile link copied."); }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) toast.error("Could not share this profile.");
    }
  }

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["public-profile", username],
    queryFn: async () => {
      const { data: p, error } = await (supabase as any).from("profiles").select("id, username, display_name, bio, avatar_url, created_at").eq("username", username.toLowerCase()).maybeSingle();
      if (error) throw error;
      if (!p) return null;
      const [lifts, { data: posts, error: postsError }] = await Promise.all([
        loadProfileLifts(p.id),
        supabase.from("posts").select("id, content, created_at").eq("user_id", p.id).order("created_at", { ascending: false }).limit(20),
      ]);
      // Posts are an optional profile feature. A missing posts table or stricter
      // preview RLS must never prevent the public profile, lifts or SPLIT loading.
      return { p, lifts, posts: postsError ? [] : (posts ?? []) };
    },
  });

  useEffect(() => {
    if (isLoading || !data || window.location.hash !== "#training-split") return;
    document.getElementById("training-split")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [isLoading, data]);

  const { data: workoutPlans = [], isLoading: workoutPlansLoading, isError: workoutPlansError, refetch: refetchWorkoutPlans } = useQuery({
    queryKey: ["profile-workouts", data?.p.id, user?.id === data?.p.id],
    enabled: !!data?.p.id,
    queryFn: async () => {
      const { data: plans, error } = await (supabase as any).from("workout_plans")
        .select("id,title,workout_day,visibility,created_at")
        .eq("user_id", data!.p.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      let isFriend = false;
      if (user?.id && user.id !== data!.p.id) {
        const { data: friendStatus, error: friendStatusError } = await (supabase as any).rpc("friendship_status", { _other: data!.p.id });
        if (!friendStatusError) isFriend = Boolean(friendStatus?.is_friend);
        else if (friendStatusError.code === "42883" || friendStatusError.code === "PGRST202") {
          const [{ data: outgoing }, { data: incoming }] = await Promise.all([
            (supabase as any).from("follows").select("follower_id").eq("follower_id", user.id).eq("following_id", data!.p.id).maybeSingle(),
            (supabase as any).from("follows").select("follower_id").eq("follower_id", data!.p.id).eq("following_id", user.id).maybeSingle(),
          ]);
          isFriend = Boolean(outgoing && incoming);
        } else throw friendStatusError;
      }
      return (plans ?? []).filter((plan: { visibility: string }) => plan.visibility === "public" || (plan.visibility === "followers" && isFriend) || user?.id === data!.p.id);
    },
  });

  const workoutExercises = useQuery({
    queryKey: ["profile-workout-exercises", workoutPlans.map((plan: {id:string}) => plan.id)],
    enabled: workoutPlans.length > 0,
    queryFn: async () => {
      const { data: exercises, error } = await (supabase as any).from("workout_plan_exercises")
        .select("id,plan_id,exercise_name,sets,reps,rest_seconds,position")
        .in("plan_id", workoutPlans.map((plan: {id:string}) => plan.id))
        .order("position");
      if (error) throw error;
      return exercises ?? [];
    },
  });

  async function copyPlan(plan: { id: string; title: string; workout_day: string }) {
    if (!user || copyBusyId) return;
    if (workoutExercises.isLoading || workoutExercises.isError || !workoutExercises.data) {
      toast.error("The SPLIT exercises are not ready to copy. Try again in a moment.");
      return;
    }
    const items = workoutExercises.data.filter((exercise: any) => exercise.plan_id === plan.id);
    if (!items.length) {
      toast.error("This SPLIT has no exercises to copy yet.");
      return;
    }
    setCopyBusyId(plan.id);
    try {
      const { data: copied, error: planError } = await (supabase as any).from("workout_plans")
        .insert({ user_id: user.id, title: `${plan.title.slice(0, 70)} (copy)`, workout_day: plan.workout_day || "Monday", visibility: "private" })
        .select("id").single();
      if (planError) throw planError;
      const { error: exerciseError } = await (supabase as any).from("workout_plan_exercises").insert(
        items.map((exercise: any, index: number) => ({
          plan_id: copied.id, exercise_name: exercise.exercise_name, sets: exercise.sets,
          reps: exercise.reps, rest_seconds: exercise.rest_seconds, position: index,
        }))
      );
      if (exerciseError) {
        await (supabase as any).from("workout_plans").delete().eq("id", copied.id);
        throw exerciseError;
      }
      await qc.invalidateQueries({ queryKey: ["workout-plans", user.id] });
      toast.success("SPLIT copied to your library.");
    } catch {
      toast.error("Could not copy this SPLIT. Please try again.");
    } finally {
      setCopyBusyId(null);
    }
  }

  const { data: social, isError: socialError, refetch: refetchSocial } = useQuery({
    queryKey: ["profile-social", data?.p.id, user?.id],
    enabled: !!data?.p.id,
    queryFn: async () => {
      const profileId = data!.p.id;
      const [{ count: followers, error: followersError }, { count: following, error: followingError }, { data: relation, error: relationError }] = await Promise.all([
        supabase.from("follows").select("*", { count: "exact", head: true }).eq("following_id", profileId),
        supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", profileId),
        user && user.id !== profileId
          ? supabase.from("follows").select("follower_id").eq("follower_id", user.id).eq("following_id", profileId).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (followersError) throw followersError;
      if (followingError) throw followingError;
      if (relationError) throw relationError;

      let friendStatus: any = { is_friend: false, outgoing_request_id: null, incoming_request_id: null };
      if (user && user.id !== profileId) {
        const result = await (supabase as any).rpc("friendship_status", { _other: profileId });
        if (!result.error) friendStatus = result.data ?? friendStatus;
        else if (result.error.code === "42883" || result.error.code === "PGRST202") {
          const [{ data: outgoing }, { data: incoming }] = await Promise.all([
            supabase.from("follows").select("follower_id").eq("follower_id", user.id).eq("following_id", profileId).maybeSingle(),
            supabase.from("follows").select("follower_id").eq("follower_id", profileId).eq("following_id", user.id).maybeSingle(),
          ]);
          friendStatus.is_friend = Boolean(outgoing && incoming);
        } else throw result.error;
      }
      return {
        followers: followers ?? 0,
        following: following ?? 0,
        isFollowing: !!relation,
        isFriend: Boolean(friendStatus.is_friend),
        outgoingRequestId: friendStatus.outgoing_request_id ?? null,
        incomingRequestId: friendStatus.incoming_request_id ?? null,
      };
    },
  });

  async function toggleFollow() {
    if (!user || !data || busy) return;
    setBusy(true);
    const result = social?.isFollowing
      ? await supabase.from("follows").delete().eq("follower_id", user.id).eq("following_id", data.p.id)
      : await supabase.from("follows").insert({ follower_id: user.id, following_id: data.p.id });
    if (result.error) toast.error("Could not update this follow. Check your connection and try again.");
    else {
      await Promise.all([refetchSocial(), qc.invalidateQueries({ queryKey: ["profile-social"] })]);
      toast.success(social?.isFollowing ? "Unfollowed" : "Following");
    }
    setBusy(false);
  }

  async function sendFriendRequest() {
    if (!user || !data || friendBusy) return;
    setFriendBusy(true);
    const { error } = await (supabase as any).rpc("send_friend_request", { _recipient: data.p.id });
    if (error) toast.error(error.message?.includes("already sent") ? "This person already sent you a request. Accept it below." : "Could not send friend request. Please try again.");
    else toast.success("Friend request sent.");
    await refetchSocial();
    setFriendBusy(false);
  }

  async function respondFriendRequest(accept: boolean) {
    if (!user || !social?.incomingRequestId || friendBusy) return;
    setFriendBusy(true);
    const { error } = await (supabase as any).rpc("respond_friend_request", { _request: social.incomingRequestId, _accept: accept });
    if (error) toast.error("Could not update this friend request. Please try again.");
    else toast.success(accept ? "You're now friends." : "Friend request ignored.");
    await refetchSocial();
    setFriendBusy(false);
  }

  async function removeFriend() {
    if (!user || !data || friendBusy) return;
    setFriendBusy(true);
    const { error } = await (supabase as any).rpc("remove_friend", { _other: data.p.id });
    if (error) toast.error("Could not remove this friend. Please try again.");
    else toast.success("Friend removed.");
    await refetchSocial();
    setFriendBusy(false);
  }

  async function sendChallenge() {
    if (!user || !data || !social?.isFriend || challengeBusy) return;
    const target = Number(challengeWeight);
    if (!Number.isFinite(target) || target <= 0 || target > 600) { toast.error("Enter a target between 0.5 and 600 kg."); return; }
    setChallengeBusy(true);
    const { error } = await (supabase as any).from("lifter_challenges").insert({
      challenger_id: user.id, challenged_id: data.p.id, exercise: challengeExercise,
      target_weight_kg: target, due_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    });
    if (error) toast.error("Could not send this challenge. Check your connection and try again.");
    else { toast.success("Challenge sent. Let the rivalry begin."); setChallengeOpen(false); setChallengeWeight("100"); }
    setChallengeBusy(false);
  }

  if (isLoading) return <PageShell><p className="text-muted-foreground">Loading…</p></PageShell>;
  if (isError && !data) return <PageShell><p>Could not load this profile.</p><Button variant="line" className="mt-4" onClick={() => refetch()}>Try again</Button></PageShell>;
  if (!data) return <PageShell><p>Lifter not found.</p></PageShell>;
  const { p, lifts, posts } = data;
  const isOwnProfile = user?.id === p.id;
  const verifiedLifts = lifts.filter((lift: any) => lift.status === "VERIFIED");
  const recordCount = new Set(verifiedLifts.map((lift: any) => lift.exercise)).size;
  const volume = verifiedLifts.reduce((sum: number, lift: any) => sum + Number(lift.weight_kg) * Number(lift.reps), 0);

  return (
    <PageShell>
      {["split", "prs", "recent"].includes(section) && <div className="mb-5"><Button asChild variant="ghost"><Link to="/u/$username" params={{ username }} hash=""><ChevronLeft className="mr-2 h-5 w-5" />Back to profile</Link></Button></div>}
      {!["split", "prs", "recent"].includes(section) && <>
      <section className="profile-theme profile-theme-default">
        <div className="-mt-2 grid grid-cols-3 items-center">
          <Button variant="ghost" size="icon" className="h-12 w-12 justify-self-start rounded-full text-foreground [&_svg]:size-7" aria-label="Share profile" onClick={() => void shareProfile()}><ShareIcon strokeWidth={2.1} /></Button>
          <h1 className="text-center text-xl font-bold">Profile</h1>
          {isOwnProfile && <Button asChild variant="ghost" size="icon" className="h-12 w-12 justify-self-end rounded-full text-foreground [&_svg]:size-7" aria-label="Settings"><Link to="/settings"><Settings strokeWidth={2.1} /></Link></Button>}
        </div>
        <div className="mt-6 flex flex-col items-center text-center">
          <AvatarChip name={p.username} url={p.avatar_url} decorated={false} className="h-24 w-24 text-3xl sm:h-28 sm:w-28" />
          <h2 className="mt-2 text-2xl font-bold">{p.display_name?.trim() || p.username}</h2>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
          {isOwnProfile ? (
            <>
            </>
          ) : user ? (
            <>
              {social?.isFriend ? <Button variant="line" disabled={friendBusy} onClick={() => void removeFriend()}><Users className="mr-2 h-4 w-4"/>Remove friend</Button>
                : social?.incomingRequestId ? <><Button variant="hero" disabled={friendBusy} onClick={() => void respondFriendRequest(true)}>Accept request</Button><Button variant="line" disabled={friendBusy} onClick={() => void respondFriendRequest(false)}>Ignore</Button></>
                : social?.outgoingRequestId ? <Button variant="line" disabled>Request sent</Button>
                : <Button variant="hero" disabled={friendBusy || !social} onClick={() => void sendFriendRequest()}><UserPlus className="mr-2 h-4 w-4"/>Add friend</Button>}
            </>
          ) : (
            <Button asChild variant="hero"><Link to="/auth">Sign in to connect</Link></Button>
          )}
          {!isOwnProfile && user && social?.isFriend && <Button variant="hero" onClick={() => setChallengeOpen(v => !v)}><Swords className="mr-2 h-4 w-4"/>Challenge</Button>}
          </div>
        </div>
        {p.bio && <p className="mx-auto mt-4 max-w-2xl whitespace-pre-wrap text-center text-sm leading-6">{p.bio}</p>}
        {socialError && <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>Follow information could not be loaded.</span><button type="button" onClick={() => void refetchSocial()} className="font-semibold text-primary underline underline-offset-4">Try again</button></div>}
        {challengeOpen && <form onSubmit={e => { e.preventDefault(); void sendChallenge(); }} className="mt-5 grid gap-3 rounded-xl border border-primary/25 bg-primary/[0.05] p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div><label className="mb-1.5 block text-[10px] font-black uppercase tracking-widest text-muted-foreground">Lift</label><select value={challengeExercise} onChange={e=>setChallengeExercise(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm">{EXERCISES.filter((x) => x.id !== "pullup").map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></div>
          <div><label className="mb-1.5 block text-[10px] font-black uppercase tracking-widest text-muted-foreground">Target (kg)</label><input value={challengeWeight} onChange={e=>setChallengeWeight(e.target.value)} type="number" min="0.5" max="600" step="0.5" required className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"/></div>
          <Button type="submit" disabled={challengeBusy}>{challengeBusy ? "Sending…" : "Send challenge"}</Button>
          <p className="text-xs text-muted-foreground sm:col-span-3">They have 7 days to hit the target with a verified lift.</p>
        </form>}

        <div className="mt-1 grid grid-cols-3 gap-2 text-center">
          {[{ value: recordCount, label: "Verified PRs" }, { value: social?.followers ?? "—", label: "Followers" }, { value: `${Math.round(volume).toLocaleString("en")} kg`, label: "Verified volume" }].map((stat) => <div key={stat.label} className="min-w-0"><strong className="block text-xl font-bold sm:text-2xl">{stat.value}</strong><span className="text-xs text-muted-foreground sm:text-sm">{stat.label}</span></div>)}
        </div>
      </section>

      <div className="mt-5 grid grid-cols-3 gap-2">
        <Button asChild variant="line" className="rounded-full"><Link to="/u/$username" params={{ username }} hash="split"><Dumbbell className="mr-1 h-4 w-4" />SPLIT</Link></Button>
        <Button asChild variant="line" className="rounded-full"><Link to="/u/$username" params={{ username }} hash="prs"><Trophy className="mr-1 h-4 w-4" />PRs</Link></Button>
        <Button asChild variant="line" className="gap-1 rounded-full"><Link to="/u/$username" params={{ username }} hash="recent"><List className="h-4 w-4 shrink-0" /><span className="[word-spacing:-1px]">Recent Lifts</span></Link></Button>
      </div>
      <ActivityCalendar lifts={lifts} />
      </>}

      {section === "split" && <section id="training-split" className="mt-6 scroll-mt-24 rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2"><Dumbbell className="h-5 w-5 text-primary" /><h2 className="text-xl font-bold">SPLIT</h2></div>
        {workoutPlansLoading ? <p className="text-sm text-muted-foreground">Loading SPLIT…</p> : workoutPlansError && !workoutPlans.length ? <div className="rounded-xl border border-border p-4"><p className="text-sm text-muted-foreground">SPLIT could not be loaded.</p><Button className="mt-2" size="sm" variant="line" onClick={() => void refetchWorkoutPlans()}>Try again</Button></div> : workoutPlans.length === 0 ? <p className="text-sm text-muted-foreground">No public SPLIT shared yet.</p> : <div className="grid gap-3 sm:grid-cols-2">{workoutPlans.map((plan: {id:string;title:string;workout_day:string;visibility:string}) => { const items = (workoutExercises.data ?? []).filter((exercise: {plan_id:string}) => exercise.plan_id === plan.id); return <article key={plan.id} className="rounded-xl border border-border bg-background p-4"><div className="flex items-start justify-between gap-2"><h3 className="font-bold">{plan.title}</h3><span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{plan.workout_day || "—"}</span></div>{workoutExercises.isLoading ? <p className="mt-3 text-xs text-muted-foreground">Loading exercises…</p> : workoutExercises.isError && !workoutExercises.data ? <div className="mt-3"><p className="text-xs text-muted-foreground">Exercises could not be loaded.</p><Button className="mt-2" size="sm" variant="line" onClick={() => void workoutExercises.refetch()}>Try again</Button></div> : items.length === 0 ? <p className="mt-3 text-xs text-muted-foreground">No exercises in this workout.</p> : <ol className="mt-3 space-y-2">{items.map((exercise: {id:string;exercise_name:string;sets:number;reps:string;rest_seconds:number}, index:number) => <li key={exercise.id} className="flex items-center justify-between gap-2 border-t border-border pt-2 text-sm"><span><span className="mr-2 text-xs text-muted-foreground">{index + 1}.</span>{exercise.exercise_name}</span><span className="shrink-0 text-xs text-muted-foreground">{exercise.sets} × {exercise.reps}</span></li>)}</ol>}{user && user.id !== p.id && <Button className="mt-4 w-full" variant="line" disabled={copyBusyId !== null || workoutExercises.isLoading || workoutExercises.isError} onClick={() => void copyPlan(plan)}>{copyBusyId === plan.id ? "Copying…" : "Copy to my SPLIT"}</Button>}</article>; })}</div>}
      </section>}

      {section === "prs" && <div id="personal-records" className="mt-8 scroll-mt-24">
        <div className="mb-4 flex items-center gap-2"><Users className="h-5 w-5 text-primary" /><h2 className="text-xl font-bold">Personal records</h2></div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {EXERCISES.filter((e) => e.id !== "pullup").map((e) => {
            const best = lifts.filter((l) => l.exercise === e.id && l.status !== "REJECTED").sort((a, b) => Number(b.weight_kg) - Number(a.weight_kg))[0];
            return <div key={e.id} className="rounded-xl border border-border bg-card p-4">
              <p className="eyebrow">{e.short}</p>
              <p className="font-stat mt-2 text-4xl">{best ? Number(best.weight_kg) : "—"}<span className="text-sm text-muted-foreground">{best ? "kg" : ""}</span></p>
              {best && <StatusBadge status={best.status} className="mt-2" />}
            </div>;
          })}
        </div>
      </div>}

      {section === "recent" && <div className="mt-10 min-w-0">
        <section id="recent-lifts" className="min-w-0 scroll-mt-24">
          <h2 className="mb-3 text-xl font-bold">Recent lifts</h2>
          <ul className="overflow-hidden rounded-xl border border-border bg-card divide-y divide-border">
            {lifts.length === 0 && <li className="p-4 text-sm text-muted-foreground">No lifts yet.</li>}
            {lifts.slice(0, 10).map((l) => <li key={l.id}><Link to="/records/$id" params={{ id: l.id }} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 p-3 hover:bg-elevated sm:p-4">
              <span className="min-w-0 break-words"><span className="font-semibold">{exerciseLabel(l.exercise)}</span><span className="ml-2 text-xs text-muted-foreground">{l.lifted_on}</span></span>
              <span className="flex max-w-full flex-wrap items-center gap-2"><StatusBadge status={l.status} /><span className="font-stat text-xl">{Number(l.weight_kg)}×{l.reps}</span></span>
            </Link></li>)}
          </ul>
        </section>
        {/* eslint-disable-next-line no-constant-binary-expression */}
        {false && <section>
          <div className="mb-3 flex items-center gap-2"><Rss className="h-5 w-5 text-primary" /><h2 className="text-xl font-bold">Recent posts</h2></div>
          <div className="space-y-3">
            {posts.length === 0 && <div className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">No posts yet.</div>}
            {posts.map((post) => <article key={post.id} className="rounded-xl border border-border bg-card p-4">
              <p className="whitespace-pre-wrap text-sm leading-6">{post.content}</p>
              <p className="mt-3 text-xs text-muted-foreground">{new Date(post.created_at).toLocaleString()}</p>
            </article>)}
          </div>
        </section>}

      </div>}
      {!["split", "prs", "recent"].includes(section) && <div className="mt-8 flex justify-center"><Button variant="line" className="rounded-full" onClick={() => void shareProfile()}><ShareIcon className="mr-2 h-4 w-4" />Share</Button></div>}
    </PageShell>
  );
}
