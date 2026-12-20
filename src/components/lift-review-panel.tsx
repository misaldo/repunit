import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { exerciseLabel } from "@/lib/lifts";
import { Button } from "@/components/ui/button";

export function LiftReviewPanel({ userId }: { userId: string }) {
  const role = useQuery({
    queryKey: ["lift-review-admin", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
      if (error) throw error;
      return data === true;
    },
  });
  return role.data ? <AdminLiftReviewPanel userId={userId} /> : null;
}

function AdminLiftReviewPanel({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const queue = useQuery({
    queryKey: ["lift-review-queue", userId],
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_pending_lifts");
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; exercise: Parameters<typeof exerciseLabel>[0]; weight_kg: number; reps: number; lifted_on: string; video_path: string | null }>;
    },
  });
  const lift = queue.data?.find((item) => item.id === selected);
  const video = useQuery({
    queryKey: ["lift-review-video", userId, selected, lift?.video_path],
    enabled: Boolean(lift?.video_path),
    staleTime: 30 * 60_000,
    queryFn: async () => {
      if (!lift?.video_path) throw new Error("Video unavailable");
      const { data, error } = await supabase.storage.from("lift-videos").createSignedUrl(lift.video_path, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });

  async function review(decision: "approve" | "reject") {
    if (!lift || busy || !video.data) return;
    if (!window.confirm(`${decision === "approve" ? "Approve" : "Reject"} this lift after reviewing its video?`)) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc("admin_review_lift", { _lift_id: lift.id, _decision: decision });
      if (error) throw error;
      setSelected(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["lift-review-queue"] }),
        queryClient.invalidateQueries({ queryKey: ["lift", lift.id] }),
        queryClient.invalidateQueries({ queryKey: ["season-top-lifters"] }),
        queryClient.invalidateQueries({ queryKey: ["season-top-crews"] }),
        queryClient.invalidateQueries({ queryKey: ["season-top-gyms"] }),
        queryClient.invalidateQueries({ queryKey: ["season-my-rank"] }),
      ]);
      toast.success("Review saved");
    } catch {
      toast.error("Review could not be saved. Refresh the queue and try again.");
    } finally { setBusy(false); }
  }

  if (queue.isLoading || (queue.error as { code?: string } | null)?.code === "42501") return null;
  return <section className="mt-5 max-w-xl rounded-2xl border border-border bg-card p-5">
    <h2 className="font-bold">Lift review</h2>
    {queue.isError ? <><p className="mt-2 text-sm text-muted-foreground">Review queue could not be loaded.</p><Button className="mt-3" variant="line" onClick={() => void queue.refetch()}>Retry</Button></> :
      !queue.data?.length ? <p className="mt-2 text-sm text-muted-foreground">No lifts awaiting review.</p> : <>
        <div className="mt-3 space-y-2">{queue.data.map((item) => <Button key={item.id} variant={selected === item.id ? "hero" : "line"} className="w-full justify-start" onClick={() => setSelected(item.id)}>{exerciseLabel(item.exercise)} · {item.weight_kg} kg × {item.reps} · {item.lifted_on}</Button>)}</div>
        {lift && <div className="mt-4 space-y-3">
          {video.data ? <video src={video.data} controls playsInline className="w-full rounded-lg" /> : <p className="text-sm text-muted-foreground">{video.isError ? "Video unavailable. Retry before reviewing." : "Loading video…"}</p>}
          {video.isError && <Button variant="line" onClick={() => void video.refetch()}>Retry video</Button>}
          <div className="flex gap-2"><Button disabled={busy || !video.data} onClick={() => void review("approve")}>Approve</Button><Button variant="destructive" disabled={busy || !video.data} onClick={() => void review("reject")}>Reject</Button></div>
        </div>}
      </>}
  </section>;
}
