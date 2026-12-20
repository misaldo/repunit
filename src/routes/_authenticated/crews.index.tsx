import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowUpRight, Plus, Users, UserPlus, MapPin, Search } from "lucide-react";
import { GymPicker, type GymOption } from "@/components/gym-picker";
import { supabase } from "@/integrations/supabase/client";
import { PageShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/crews/")({
  beforeLoad: async ({ context, location }) => {
    if (location.hash === "discover") return;
    const { data: membership, error } = await supabase.from("crew_members")
      .select("crew_id").eq("user_id", context.user.id).limit(1).maybeSingle();
    if (!error && membership) {
      throw redirect({ to: "/crews/$id", params: { id: membership.crew_id }, replace: true });
    }
  },
  head: () => ({ meta: [{ title: "Crews — REPUNIT" }, { name: "description", content: "Your training squad." }] }),
  component: Crews,
});

function Crews() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const [busy, setBusy] = useState(false);
  const [selectedGym, setSelectedGym] = useState<GymOption | null>(null);
  const [gymCrews, setGymCrews] = useState<any[]>([]);
  const [gymCrewsLoading, setGymCrewsLoading] = useState(false);
  const [gymCrewsError, setGymCrewsError] = useState(false);
  const [joiningCrew, setJoiningCrew] = useState<string | null>(null);
  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["my-crews", user.id],
    queryFn: async () => {
      const { data: memberships, error } = await (supabase as any).from("crew_members")
        .select("crew_id, role, joined_at").eq("user_id", user.id);
      if (error) throw error;
      const crewIds = (memberships ?? []).map((membership: any) => membership.crew_id);
      if (!crewIds.length) return [];
      const { data: crews, error: crewsError } = await (supabase as any).from("crews")
        .select("id, name, description, logo_url, is_public").in("id", crewIds);
      if (crewsError) throw crewsError;
      const crewById = new Map((crews ?? []).map((crew: any) => [crew.id, crew]));
      return (memberships ?? []).map((membership: any) => ({
        ...membership,
        crew: crewById.get(membership.crew_id) ?? null,
      })).filter((membership: any) => membership.crew);
    },
  });

  const publicSearch = useQuery({
    queryKey: ["crew-search", searchTerm],
    enabled: searchTerm.length >= 2 && !selectedGym,
    queryFn: async () => {
      const { data: crews, error } = await (supabase as any).from("crews")
        .select("id,name,description,logo_url,max_members")
        .eq("is_public", true).ilike("name", `%${searchTerm.replace(/[\\%_]/g, "\\$&")}%`).limit(30);
      if (error) throw error;
      return crews ?? [];
    },
  });

  async function selectGym(gym: GymOption | null) {
    setSelectedGym(gym);
    setGymCrews([]);
    setGymCrewsError(false);
    if (!gym) return;
    setGymCrewsLoading(true);
    try {
      const { data: crews, error } = await (supabase as any)
        .from("crews")
        .select("id,name,description,logo_url,max_members")
        .eq("gym_id", gym.id)
        .eq("is_public", true)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      const ids = (crews ?? []).map((crew: any) => crew.id);
      let counts = new Map<string, number>();
      if (ids.length) {
        const { data: members, error: membersError } = await (supabase as any)
          .from("crew_members").select("crew_id").in("crew_id", ids);
        if (membersError) throw membersError;
        counts = (members ?? []).reduce((map: Map<string, number>, member: any) => {
          map.set(member.crew_id, (map.get(member.crew_id) ?? 0) + 1);
          return map;
        }, new Map<string, number>());
      }
      setGymCrews((crews ?? []).map((crew: any) => ({
        ...crew,
        memberCount: counts.get(crew.id) ?? 0,
      })));
    } catch (error) {
      console.error("Could not load gym Crews:", error);
      setGymCrewsError(true);
    } finally {
      setGymCrewsLoading(false);
    }
  }

  async function joinGymCrew(crewId: string) {
    if (joiningCrew) return;
    setJoiningCrew(crewId);
    try {
      const { error } = await (supabase as any).rpc("join_public_crew", { _crew: crewId });
      if (error) throw error;
      toast.success("You joined the Crew");
      navigate({ to: "/crews/$id", params: { id: crewId } });
    } catch (error) {
      console.error("Could not join gym Crew:", error);
      toast.error("Could not join this Crew. It may be full or no longer available.");
      if (selectedGym) void selectGym(selectedGym);
    } finally {
      setJoiningCrew(null);
    }
  }

  async function join(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const code = String(new FormData(form).get("code") ?? "").trim();
    if (!code) return;
    setBusy(true);
    try {
      const { data: id, error } = await supabase.rpc("join_crew", { _code: code });
      if (error) throw error;
      toast.success("You joined the Crew");
      navigate({ to: "/crews/$id", params: { id } });
    } catch {
      toast.error("Could not join this Crew. Check the invite code and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell>
      <header className="flex items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="eyebrow text-primary">REPUNIT</p>
          <h1 className="font-stat mt-1 text-4xl uppercase tracking-tight">Crews</h1>
          
        </div>
        <Button asChild variant="hero" className="shrink-0">
          <Link to="/crews/new"><Plus className="mr-1.5 h-4 w-4" />Create</Link>
        </Button>
      </header>

      <form onSubmit={join} className="mt-5 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <UserPlus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="code" aria-label="Crew invite code" placeholder="Enter invite code" required className="h-11 pl-9 font-mono uppercase tracking-wider" />
        </div>
        <Button type="submit" variant="line" disabled={busy} className="shrink-0">{busy ? "Joining…" : "Join"}</Button>
      </form>

      <section className="mt-8">
        <h2 className="mb-3 text-xl font-bold">Search Crew</h2>
        <form onSubmit={e => { e.preventDefault(); setSearchTerm(search.trim()); }} className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={e => { setSearch(e.target.value); if (selectedGym) void selectGym(null); }} placeholder="Search by Crew name" aria-label="Search by Crew name" className="h-11 pl-9" />
        </form>
        <GymPicker value={selectedGym} onChange={gym => { setSearch(""); void selectGym(gym); }} userId={user.id} />
        {!selectedGym && searchTerm.length >= 2 && <div className="mt-4">
          {publicSearch.isLoading ? <p>Searching…</p> : publicSearch.isError ? <Button variant="line" onClick={() => void publicSearch.refetch()}>Retry search</Button> : !publicSearch.data?.length ? <p className="text-sm text-muted-foreground">No public Crews found.</p> : <div className="divide-y divide-border">
            {publicSearch.data.map((crew: any) => <Link key={crew.id} to="/crews/$id" params={{ id: crew.id }} className="flex items-center justify-between gap-3 py-3"><span className="font-semibold">{crew.name}</span><ArrowUpRight className="h-4 w-4" /></Link>)}
          </div>}
        </div>}
      </section>
      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-[0.18em] text-muted-foreground">Your crews</h2>
          <span className="font-mono text-xs text-muted-foreground">{data.length}</span>
        </div>

        {isLoading && <p className="py-8 text-sm text-muted-foreground">Loading Crews…</p>}
        {isError && (
          <div className="rounded-xl border border-border p-4">
            <p className="text-sm">Your Crews could not be loaded.</p>
            <Button variant="line" size="sm" className="mt-3" onClick={() => void refetch()}>Retry</Button>
          </div>
        )}
        {!isLoading && !isError && (data.length === 0 || !!selectedGym) && (
          <div className="space-y-5 rounded-2xl border border-border bg-card p-4 md:p-6">
            <div>
              <p className="eyebrow text-primary">FIND YOUR PEOPLE</p>
              <h3 className="font-stat mt-1 text-3xl uppercase">Find a Crew at your gym</h3>
              
            </div>
            {selectedGym && (
              <div className="border-t border-border pt-4">
                <div className="flex items-center gap-2"><MapPin className="h-4 w-4 text-primary" /><h4 className="font-bold">{selectedGym.name}</h4></div>
                <p className="mt-0.5 text-xs text-muted-foreground">{selectedGym.city}{selectedGym.country ? `, ${selectedGym.country}` : ""}</p>
                {gymCrewsLoading && <p className="py-5 text-sm text-muted-foreground">Finding Crews at this gym…</p>}
                {gymCrewsError && <div className="mt-3 rounded-xl border border-border p-3"><p className="text-sm">Crews at this gym could not be loaded.</p><Button size="sm" variant="line" className="mt-2" onClick={() => void selectGym(selectedGym)}>Try again</Button></div>}
                {!gymCrewsLoading && !gymCrewsError && gymCrews.length === 0 && (
                  <div className="mt-3 rounded-xl border border-dashed border-border p-4 text-center">
                    <p className="text-sm font-semibold">No public Crews here yet.</p>
                    
                    <Button asChild variant="hero" size="sm" className="mt-3"><Link to="/crews/new"><Plus className="mr-1 h-4 w-4" />Create the first Crew</Link></Button>
                  </div>
                )}
                {gymCrews.length > 0 && (
                  <div className="mt-3 divide-y divide-border border-y border-border">
                    {gymCrews.map((crew: any) => {
                      const full = crew.memberCount >= Number(crew.max_members ?? 20);
                      return <div key={crew.id} className="flex items-center gap-3 py-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-background">{crew.logo_url ? <img src={crew.logo_url} alt="" className="h-full w-full object-cover" /> : <Users className="h-5 w-5 text-muted-foreground" />}</div>
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold uppercase">{crew.name}</p><p className="truncate text-xs text-muted-foreground">{crew.description || `${crew.memberCount} / ${crew.max_members} members`}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{crew.memberCount} / {crew.max_members} members</p></div>
                        <Button size="sm" variant="hero" disabled={full || joiningCrew !== null} onClick={() => void joinGymCrew(crew.id)}>{joiningCrew === crew.id ? "Joining…" : full ? "Full" : "Join"}</Button>
                      </div>;
                    })}
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              
              <Button asChild variant="line"><Link to="/crews/new"><Plus className="mr-1.5 h-4 w-4" />Create a Crew</Link></Button>
            </div>
          </div>
        )}

        {!isLoading && !isError && data.length > 0 && (
          <div className="divide-y divide-border border-y border-border">
            {data.map((membership: any) => (
              <Link
                key={membership.crew_id}
                to="/crews/$id"
                params={{ id: membership.crew.id }}
                className="group flex items-center gap-3 py-4 transition-colors hover:text-primary"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-card text-muted-foreground">
                  {membership.crew.logo_url ? <img src={membership.crew.logo_url} alt="" className="h-full w-full object-cover" /> : <Users className="h-5 w-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate font-bold uppercase tracking-wide">{membership.crew.name}</h3>
                    {membership.role === "admin" && <span className="rounded border border-primary/30 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">Admin</span>}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{membership.crew.description || (membership.crew.is_public ? "Public Crew" : "Private Crew")}</p>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            ))}
          </div>
        )}
      </section>
    </PageShell>
  );
}
