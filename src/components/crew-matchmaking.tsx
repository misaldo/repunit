import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Search, Swords, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

type QueueRow = {
  battle_rating: number | null;
  roster_user_ids: string[];
  queued_at: string;
};

function matchmakingErrorMessage(error: unknown) {
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String(error.message)
      : String(error ?? "");

  if (message.includes("Only Crew admins")) return "Only a Crew admin can start matchmaking.";
  if (message.includes("already has a pending or active Battle")) return "Your Crew already has a Battle in progress.";
  if (message.includes("already has an active Crew search")) return "Your account is already searching with another Crew.";
  if (message.includes("at least one member")) return "Your Crew needs at least one member to enter a Battle.";
  if (message.includes("Sign in")) return "Please sign in again to start matchmaking.";
  return "Could not start matchmaking. Please try again.";
}

export function CrewMatchmaking({ crewId, isAdmin }: { crewId: string; isAdmin: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const { data: queue, isLoading, isError, refetch } = useQuery({
    queryKey: ["crew-battle-matchmaking", crewId],
    enabled: isAdmin,
    refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("crew_battle_matchmaking_queue")
        .select("battle_rating,roster_user_ids,queued_at")
        .eq("crew_id", crewId)
        .maybeSingle();
      if (error) throw error;
      return data as QueueRow | null;
    },
  });

  async function findMatch() {
    if (busy) return;
    setBusy(true);
    try {
      const { data, error } = await (supabase as any)
        .rpc("join_crew_battle_matchmaking", { _crew: crewId });
      if (error) throw error;
      if (data?.status === "matched" && data?.battle_id) {
        toast.success("Match found. Confirm the Battle to start.");
        await queryClient.invalidateQueries({ queryKey: ["crew-battles"] });
        navigate({ to: "/battles/$id", params: { id: data.battle_id } });
      } else {
        toast.success("Searching for the best available Crew");
        await refetch();
      }
    } catch (error) {
      toast.error(matchmakingErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function cancelSearch() {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await (supabase as any)
        .rpc("cancel_crew_battle_matchmaking", { _crew: crewId });
      if (error) throw error;
      await refetch();
      toast.success("Matchmaking cancelled");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not cancel matchmaking.");
    } finally {
      setBusy(false);
    }
  }

  if (!isAdmin) return null;

  return (
    <section className="mt-5 overflow-hidden rounded-2xl border border-primary/30 bg-card p-4 shadow-[0_0_32px_-22px_hsl(var(--primary)/.55)] sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow text-primary">COMPETITIVE MATCHMAKING</p>
          <h3 className="font-stat mt-1 text-2xl uppercase">Find your rival</h3>
        </div>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
          <Swords className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        No PRs or bodyweight are required to enter. REPUNIT prefers similar Crew size and known strength, then matches with the best available opponent. Verified Bench, Squat and Deadlift lifts logged during the Battle count toward the score.
      </p>
      {isLoading ? (
        <p className="mt-4 text-xs text-muted-foreground">Checking matchmaking…</p>
      ) : isError ? (
        <div className="mt-4">
          <p className="text-xs text-muted-foreground">Matchmaking status unavailable.</p>
          <Button size="sm" variant="line" className="mt-2" onClick={() => void refetch()}>Retry</Button>
        </div>
      ) : queue ? (
        <div className="mt-4 rounded-xl border border-primary/25 bg-background/70 p-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-primary">
            <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
            Searching for opponent
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {queue.roster_user_ids.length} lifters · {queue.battle_rating == null ? "Strength unknown" : `Strength rating ${Number(queue.battle_rating).toFixed(2)}`}
          </p>
          <Button size="sm" variant="line" className="mt-3 w-full" disabled={busy} onClick={() => void cancelSearch()}>
            <X className="mr-2 h-4 w-4" /> Cancel search
          </Button>
        </div>
      ) : (
        <Button variant="hero" className="mt-4 h-12 w-full font-black uppercase tracking-wider" disabled={busy} onClick={() => void findMatch()}>
          <Search className="mr-2 h-4 w-4" /> {busy ? "Finding match…" : "Find match"}
        </Button>
      )}
    </section>
  );
}
