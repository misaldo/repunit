import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Search, Users } from "lucide-react";
import { PageShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/crews/choose-rival")({
  validateSearch: (search: Record<string, unknown>) => ({
    ownCrewId: typeof search["ownCrewId"] === "string" ? search["ownCrewId"] : "",
    returnTo: typeof search["returnTo"] === "string" ? search["returnTo"] : "/battles",
  }),
  head: () => ({ meta: [{ title: "Choose a Crew — REPUNIT" }] }),
  component: ChooseRivalCrew,
});

function ChooseRivalCrew() {
  const { user } = Route.useRouteContext();
  const { ownCrewId, returnTo: requestedReturnTo } = Route.useSearch();
  const returnTo = requestedReturnTo.startsWith("/") && !requestedReturnTo.startsWith("//")
    ? requestedReturnTo
    : "/battles";
  const [search, setSearch] = useState("");

  const { data: crews = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["crew-battle-rival-picker", user.id, ownCrewId],
    queryFn: async () => {
      const { data: memberships, error: membershipError } = await (supabase as any)
        .from("crew_members").select("crew_id").eq("user_id", user.id);
      if (membershipError) throw membershipError;
      const ownIds = new Set((memberships ?? []).map((item: any) => item.crew_id));
      const { data, error } = await (supabase as any)
        .from("crews").select("id,name,description,logo_url").neq("id", ownCrewId).order("name");
      if (error) throw error;
      return (data ?? []).filter((crew: any) => !ownIds.has(crew.id));
    },
  });

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return crews.filter((crew: any) => String(crew.name ?? "").toLocaleLowerCase().includes(term));
  }, [crews, search]);

  function selectCrew(id: string) {
    const destination = new URL(returnTo, window.location.origin);
    if (destination.origin !== window.location.origin) return;
    destination.searchParams.set("selectedCrew", id);
    window.location.assign(`${destination.pathname}${destination.search}${destination.hash}`);
  }

  return <PageShell>
    <div className="mx-auto max-w-2xl">
      <Button variant="ghost" size="sm" onClick={() => window.location.assign(returnTo)}>
        <ArrowLeft className="mr-2 h-4 w-4" />Back
      </Button>
      <header className="mt-5 border-b border-border pb-5">
        <p className="eyebrow text-primary">CREW BATTLE</p>
        <h1 className="font-stat mt-1 text-4xl uppercase tracking-tight">Choose a Crew</h1>
        <p className="mt-2 text-sm text-muted-foreground">Find a rival Crew by name.</p>
      </header>
      <div className="relative mt-5">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search Crews by name" className="h-12 pl-10" />
      </div>
      <div className="mt-4">
        {isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading Crews…</p>
          : isError ? <div className="rounded-xl border border-border p-4"><p className="text-sm">Crews could not be loaded.</p><Button size="sm" variant="line" className="mt-3" onClick={() => void refetch()}>Retry</Button></div>
          : filtered.length ? <div className="divide-y divide-border border-y border-border">
            {filtered.map((crew: any) => <button key={crew.id} type="button" onClick={() => selectCrew(crew.id)} className="flex w-full items-center gap-3 py-4 text-left transition hover:text-primary">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-card">{crew.logo_url ? <img src={crew.logo_url} alt="" className="h-full w-full object-cover" /> : <Users className="h-5 w-5 text-muted-foreground" />}</div>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-black uppercase">{crew.name}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{crew.description || "REPUNIT Crew"}</span></span>
            </button>)}
          </div>
          : <div className="rounded-xl border border-dashed border-border p-6 text-center"><Users className="mx-auto h-7 w-7 text-muted-foreground" /><p className="mt-2 text-sm font-semibold">{search ? "No Crews match your search." : "No rival Crews available."}</p></div>}
      </div>
    </div>
  </PageShell>;
}
