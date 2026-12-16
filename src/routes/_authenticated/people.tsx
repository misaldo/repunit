import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, UserPlus, UserCheck, Users, Swords } from "lucide-react";
import { PageShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { AvatarChip } from "@/components/avatar-chip";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/hooks/use-session";
import { toast } from "sonner";
import { EXERCISES } from "@/lib/lifts";
import { FriendNetworkPanel } from "@/components/friend-network-panel";

export const Route = createFileRoute("/_authenticated/people")({
  head: () => ({ meta: [{ title: "Find lifters — REPUNIT" }, { name: "description", content: "Discover lifters and grow your REPUNIT community." }] }),
  component: PeoplePage,
});

type Person = { id: string; username: string; display_name: string | null; bio: string | null; avatar_url: string | null };
type Friend = { id: string; username: string; display_name: string | null; avatar_url: string | null };

function PeoplePage() {
  const { user } = useUser();
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [requestBusyId, setRequestBusyId] = useState<string | null>(null);
  const [challengeTargetId, setChallengeTargetId] = useState<string | null>(null);
  const [challengeExercise, setChallengeExercise] = useState("bench");
  const [challengeWeight, setChallengeWeight] = useState("100");
  const [challengeBusyId, setChallengeBusyId] = useState<string | null>(null);
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["people-discovery", user?.id, search.trim()],
    enabled: !!user,
    queryFn: async () => {
      const term = search.trim();
      let peopleQuery = supabase.from("profiles").select("id, username, display_name, bio, avatar_url");
      if (term.length >= 2) {
        const safeTerm = term.replace(/[,%()]/g, " ").trim();
        peopleQuery = peopleQuery.or(`username.ilike.%${safeTerm}%,display_name.ilike.%${safeTerm}%`);
      } else {
        peopleQuery = peopleQuery.order("created_at", { ascending: false });
      }
      const [{ data: people, error: peopleError }, { data: follows, error: followsError }] = await Promise.all([
        peopleQuery.limit(term.length >= 2 ? 50 : 20),
        supabase.from("follows").select("following_id").eq("follower_id", user!.id),
      ]);
      if (peopleError) throw peopleError;
      if (followsError) throw followsError;
      return { people: (people ?? []) as Person[], following: new Set((follows ?? []).map((f) => f.following_id)) };
    },
  });

  const relationshipsQuery = useQuery({
    queryKey: ["friend-relationships", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data: rows, error } = await (supabase as any).from("friend_requests")
        .select("id,requester_id,recipient_id,status,created_at")
        .or(`requester_id.eq.${user!.id},recipient_id.eq.${user!.id}`);
      if (error) throw error;
      return rows ?? [];
    },
  });

  const friendsQuery = useQuery({
    queryKey: ["friends-list", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data: links, error } = await (supabase as any).from("friend_requests")
        .select("requester_id,recipient_id").eq("status", "accepted")
        .or(`requester_id.eq.${user!.id},recipient_id.eq.${user!.id}`);
      if (error) throw error;
      const friendIds = Array.from(new Set<string>((links ?? []).map((link: { requester_id: string; recipient_id: string }) =>
        link.requester_id === user!.id ? link.recipient_id : link.requester_id
      )));
      if (!friendIds.length) return [] as Friend[];
      const { data: profiles, error: profilesError } = await supabase.from("profiles")
        .select("id,username,display_name,avatar_url").in("id", friendIds).order("username");
      if (profilesError) throw profilesError;
      return (profiles ?? []) as Friend[];
    },
  });

  const requestsQuery = useQuery({
    queryKey: ["friend-requests-inbox", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data: requests, error } = await (supabase as any).from("friend_requests")
        .select("id,requester_id,created_at").eq("recipient_id", user!.id).eq("status", "pending")
        .order("created_at", { ascending: false });
      if (error) {
        if (error.code === "42P01" || error.code === "PGRST205") return [];
        throw error;
      }
      if (!requests?.length) return [];
      const { data: senders, error: sendersError } = await supabase.from("profiles")
        .select("id,username,display_name,avatar_url").in("id", requests.map((request: any) => request.requester_id));
      if (sendersError) throw sendersError;
      const byId = new Map((senders ?? []).map((sender) => [sender.id, sender]));
      return requests.map((request: any) => ({ ...request, sender: byId.get(request.requester_id) ?? null }));
    },
  });

  const relationshipByPerson = new Map((relationshipsQuery.data ?? []).map((row: any) => [
    row.requester_id === user?.id ? row.recipient_id : row.requester_id,
    { ...row, direction: row.requester_id === user?.id ? "outgoing" : "incoming" },
  ]));
  const filtered = (data?.people ?? []).filter((person) => person.id !== user?.id);

  async function respondToRequest(requestId: string, accept: boolean) {
    if (!user || requestBusyId) return;
    setRequestBusyId(requestId);
    try {
      const { error } = await (supabase as any).rpc("respond_friend_request", { _request: requestId, _accept: accept });
      if (error) throw error;
      toast.success(accept ? "Friend request accepted." : "Friend request ignored.");
      await Promise.all([requestsQuery.refetch(), relationshipsQuery.refetch(), friendsQuery.refetch()]);
    } catch {
      toast.error("Could not update this friend request. Please try again.");
    } finally {
      setRequestBusyId(null);
    }
  }

  async function sendChallenge(friend: Friend) {
    if (!user || challengeBusyId) return;
    const target = Number(challengeWeight);
    if (!Number.isFinite(target) || target < 0.5 || target > 600) {
      toast.error("Enter a target between 0.5 and 600 kg.");
      return;
    }
    setChallengeBusyId(friend.id);
    try {
      const { error } = await (supabase as any).from("lifter_challenges").insert({
        challenger_id: user.id,
        challenged_id: friend.id,
        exercise: challengeExercise,
        target_weight_kg: target,
        due_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      });
      if (error) throw error;
      toast.success(`Challenge sent to @${friend.username}.`);
      setChallengeTargetId(null);
      setChallengeWeight("100");
      await qc.invalidateQueries({ queryKey: ["lifter-challenges", user.id] });
    } catch {
      toast.error("Could not send this challenge. Check your connection and try again.");
    } finally {
      setChallengeBusyId(null);
    }
  }

  async function sendFriendRequest(person: Person) {
    if (!user || busyId) return;
    setBusyId(person.id);
    try {
      const { error } = await (supabase as any).rpc("send_friend_request", { _recipient: person.id });
      if (error) {
        toast.error(error.message?.includes("already sent") ? "They already sent you a request. Accept it above." : "Could not send friend request. Please try again.");
      } else {
        toast.success(`Friend request sent to @${person.username}.`);
      }
      await Promise.all([relationshipsQuery.refetch(), requestsQuery.refetch(), friendsQuery.refetch()]);
    } catch {
      toast.error("Could not send friend request. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  if (!user?.id) {
    return (
      <PageShell>
        <div className="mx-auto max-w-3xl py-20 text-center">
          <p className="text-sm text-muted-foreground">Loading your account…</p>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <FriendNetworkPanel userId={user.id}>
      <div className="mx-auto max-w-3xl">
        <p className="eyebrow">YOUR PEOPLE</p>
        <div className="mt-2 flex items-center gap-3">
          <Users className="h-7 w-7 text-primary" />
          <h1 className="font-stat text-5xl uppercase sm:text-6xl">Friends<span className="text-primary">.</span></h1>
          <div className="ml-auto flex items-center gap-2">
            <Button asChild variant="line" size="sm"><Link to="/challenges"><Swords className="mr-1.5 h-4 w-4"/>Challenges</Link></Button>
            <Button asChild variant="hero" size="sm"><a href="#find-friends"><UserPlus className="mr-1.5 h-4 w-4"/>Find friends</a></Button>
          </div>
        </div>
        

        {requestsQuery.data && requestsQuery.data.length > 0 && <section className="mt-6 rounded-2xl border border-primary/25 bg-primary/[0.04] p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-black uppercase tracking-wide">Friend requests</h2><span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary">{requestsQuery.data.length} waiting</span></div>
          <div className="space-y-2">{requestsQuery.data.map((request: any) => <div key={request.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
            <Link to="/u/$username" params={{ username: request.sender?.username ?? "" }} className="shrink-0"><AvatarChip name={request.sender?.username ?? "lifter"} url={request.sender?.avatar_url} className="h-10 w-10"/></Link>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{request.sender?.display_name || request.sender?.username || "A lifter"}</p><p className="text-xs text-muted-foreground">@{request.sender?.username ?? "lifter"}</p></div>
            <Button size="sm" variant="hero" disabled={requestBusyId !== null} onClick={() => void respondToRequest(request.id, true)}>Accept</Button>
            <Button size="sm" variant="line" disabled={requestBusyId !== null} onClick={() => void respondToRequest(request.id, false)}>Ignore</Button>
          </div>)}</div>
        </section>}
        {requestsQuery.isError && <p className="mt-4 text-xs text-muted-foreground">Friend requests could not be loaded. <button type="button" className="font-semibold text-primary underline" onClick={() => void requestsQuery.refetch()}>Retry</button></p>}

        <section className="mt-7">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-stat text-2xl uppercase">Your friends</h2>
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{friendsQuery.data?.length ?? 0} FRIENDS</span>
          </div>
          {friendsQuery.isLoading ? <p className="py-5 text-sm text-muted-foreground">Loading friends…</p>
            : friendsQuery.isError ? <div className="border border-border/70 p-4 text-sm"><p>Friends could not be loaded.</p><Button size="sm" variant="line" className="mt-3" onClick={() => void friendsQuery.refetch()}>Retry</Button></div>
            : !friendsQuery.data?.length ? <div className="border border-dashed border-border/70 p-6 text-sm text-muted-foreground">No friends yet. Find lifters below and add them to your circle.</div>
            : <div className="divide-y divide-border/70">
              {friendsQuery.data.map((friend) => <div key={friend.id} className="py-3">
                <div className="flex items-center gap-3">
                  <Link to="/u/$username" params={{ username: friend.username }} className="shrink-0"><AvatarChip name={friend.username} url={friend.avatar_url} className="h-11 w-11"/></Link>
                  <div className="min-w-0 flex-1">
                    <Link to="/u/$username" params={{ username: friend.username }} className="block truncate text-sm font-bold hover:text-primary">@{friend.username}</Link>
                    <p className="text-[10px] text-muted-foreground">{friend.display_name || "REPUNIT friend"}</p>
                  </div>
                  <Button size="sm" variant={challengeTargetId === friend.id ? "line" : "hero"} onClick={() => setChallengeTargetId((current) => current === friend.id ? null : friend.id)}>
                    <Swords className="mr-1.5 h-4 w-4"/>{challengeTargetId === friend.id ? "Close" : "Challenge"}
                  </Button>
                </div>
                {challengeTargetId === friend.id && <form onSubmit={(event) => { event.preventDefault(); void sendChallenge(friend); }} className="mt-3 grid gap-2 border border-primary/25 bg-primary/[0.04] p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-muted-foreground">Lift</span><select value={challengeExercise} onChange={(event) => setChallengeExercise(event.target.value)} className="h-10 w-full border border-border bg-background px-3 text-sm">{EXERCISES.filter((exercise) => exercise.id !== "pullup").map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.label}</option>)}</select></label>
                  <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-muted-foreground">Target · KG</span><input value={challengeWeight} onChange={(event) => setChallengeWeight(event.target.value)} type="number" min="0.5" max="600" step="0.5" required className="h-10 w-full border border-border bg-background px-3 text-sm"/></label>
                  <Button type="submit" disabled={challengeBusyId !== null}><Swords className="mr-1.5 h-4 w-4"/>{challengeBusyId === friend.id ? "Sending…" : "Send challenge"}</Button>
                  <p className="text-[10px] text-muted-foreground sm:col-span-3">Your friend has 7 days to hit the target with a verified lift.</p>
                </form>}
              </div>)}
            </div>}
        </section>

        <div id="find-friends" className="mt-10 mb-3 flex items-center gap-2 scroll-mt-24"><Search className="h-5 w-5 text-primary"/><h2 className="font-stat text-2xl uppercase">Find friends</h2></div>
        <p className="mb-3 text-sm text-muted-foreground">Search by username or name, then send a friend request.</p>
        <label className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 focus-within:border-primary">
          <Search className="h-5 w-5 text-muted-foreground" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search username or name..." className="w-full bg-transparent text-sm outline-none" />
        </label>

        {isLoading && !data ? <p className="py-12 text-center text-sm text-muted-foreground">Loading lifters...</p>
          : isError && !data ? <div className="py-12 text-center"><p className="text-sm text-muted-foreground">Lifters could not be loaded right now.</p><Button className="mt-3" size="sm" variant="line" onClick={() => void refetch()}>Retry</Button></div>
          : filtered.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-border p-10 text-center"><Users className="mx-auto mb-3 h-8 w-8 text-muted-foreground" /><p className="font-semibold">No lifters found</p></div>
          : <div className="mt-6 divide-y divide-border">
            {filtered.map((person) => {
              const relationship: any = relationshipByPerson.get(person.id);
              const isFriend = relationship?.status === "accepted";
              const outgoing = relationship?.status === "pending" && relationship?.direction === "outgoing";
              const incoming = relationship?.status === "pending" && relationship?.direction === "incoming";
              return <div key={person.id} className="flex items-center gap-3 py-3">
                <Link to="/u/$username" params={{ username: person.username }} className="shrink-0"><AvatarChip name={person.username} url={person.avatar_url} className="h-12 w-12" /></Link>
                <div className="min-w-0 flex-1">
                  <Link to="/u/$username" params={{ username: person.username }} className="block truncate text-sm font-bold hover:text-primary">{person.display_name || person.username}</Link>
                  <p className="text-xs text-muted-foreground">@{person.username}</p>
                  {person.bio && <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{person.bio}</p>}
                </div>
                {isFriend ? <Button size="sm" variant="line" disabled><UserCheck className="mr-1.5 h-4 w-4"/>Friends</Button>
                  : incoming ? <Button size="sm" variant="hero" disabled={requestBusyId !== null} onClick={() => void respondToRequest(relationship.id, true)}>Accept</Button>
                  : outgoing ? <Button size="sm" variant="line" disabled>Requested</Button>
                  : <Button size="sm" variant="hero" disabled={busyId !== null} onClick={() => void sendFriendRequest(person)}><UserPlus className="mr-1.5 h-4 w-4"/>{busyId === person.id ? "Sending…" : "Add friend"}</Button>}
              </div>;
            })}
          </div>}
      </div>
      </FriendNetworkPanel>
    </PageShell>
  );
}
