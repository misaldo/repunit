import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowUpRight, Plus, Users, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/crews/")({
  head: () => ({ meta: [{ title: "Crews — REPUNIT" }, { name: "description", content: "Your training squad." }] }),
  component: Crews,
});

function Crews() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["my-crews", user.id],
    queryFn: async () => {
      const { data: memberships, error } = await (supabase as any).from("crew_members")
        .select("crew_id, role, joined_at").eq("user_id", user.id);
      if (error) throw error;
      const crewIds = (memberships ?? []).map((membership: any) => membership.crew_id);
      if (!crewIds.length) return [];
      const { data: crews, error: crewsError } = await (supabase as any).from("crews")
        .select("id, name, description, is_public").in("id", crewIds);
      if (crewsError) throw crewsError;
      const crewById = new Map((crews ?? []).map((crew: any) => [crew.id, crew]));
      return (memberships ?? []).map((membership: any) => ({
        ...membership,
        crew: crewById.get(membership.crew_id) ?? null,
      })).filter((membership: any) => membership.crew);
    },
  });

  useEffect(() => {
    if (!isLoading && !isError && data.length > 0) {
      navigate({
        to: "/crews/$id",
        params: { id: data[0].crew.id },
        replace: true,
      });
    }
  }, [data, isError, isLoading, navigate]);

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

  if (!isLoading && !isError && data.length > 0) {
    return (
      <PageShell>
        <div className="flex min-h-[45vh] items-center justify-center">
          <p className="text-sm text-muted-foreground">Opening your Crew…</p>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <header className="flex items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="eyebrow text-primary">REPUNIT</p>
          <h1 className="font-stat mt-1 text-4xl uppercase tracking-tight">Crews</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your team. Your strength.</p>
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
        {!isLoading && !isError && data.length === 0 && (
          <div className="rounded-xl border border-dashed border-border px-5 py-10 text-center">
            <Users className="mx-auto h-7 w-7 text-muted-foreground" />
            <h3 className="mt-3 font-bold">No Crew yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Create a team or join with an invite code.</p>
            <Button asChild variant="hero" className="mt-4"><Link to="/crews/new"><Plus className="mr-1.5 h-4 w-4" />Create your Crew</Link></Button>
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
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground">
                  <Users className="h-5 w-5" />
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
