import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ClipboardList, Circle, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/hooks/use-session";

type Friend = {
  id: string;
  username: string;
  display_name: string | null;
};

type FriendTask = {
  id: string;
  title: string;
  is_done: boolean;
  created_by: string;
  created_at: string;
};

export function FriendTasksButton() {
  const { user } = useUser();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selectedFriendId, setSelectedFriendId] = useState("");
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const friendsQuery = useQuery({
    queryKey: ["friend-tasks-friends", user?.id],
    enabled: open && !!user?.id,
    queryFn: async () => {
      const { data: links, error } = await (supabase as any)
        .from("friend_requests")
        .select("requester_id,recipient_id")
        .eq("status", "accepted")
        .or(`requester_id.eq.${user!.id},recipient_id.eq.${user!.id}`);
      if (error) throw error;

      const friendIds = Array.from(new Set<string>((links ?? []).map((link: { requester_id: string; recipient_id: string }) =>
        link.requester_id === user!.id ? link.recipient_id : link.requester_id
      )));
      if (!friendIds.length) return [] as Friend[];

      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id,username,display_name")
        .in("id", friendIds)
        .order("username");
      if (profilesError) throw profilesError;
      return (profiles ?? []) as Friend[];
    },
  });

  useEffect(() => {
    if (!friendsQuery.data?.length) {
      setSelectedFriendId("");
      return;
    }
    if (!friendsQuery.data.some((friend) => friend.id === selectedFriendId)) {
      setSelectedFriendId(friendsQuery.data[0]?.id ?? "");
    }
  }, [friendsQuery.data, selectedFriendId]);

  const pairIds = useMemo(() => {
    if (!user?.id || !selectedFriendId) return null;
    return [user.id, selectedFriendId].sort();
  }, [selectedFriendId, user?.id]);

  const tasksQuery = useQuery({
    queryKey: ["friend-tasks", user?.id, selectedFriendId],
    enabled: open && !!pairIds,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("friend_tasks")
        .select("id,title,is_done,created_by,created_at")
        .eq("user_a_id", pairIds![0])
        .eq("user_b_id", pairIds![1])
        .order("created_at", { ascending: true })
        .order("id", { ascending: true });
      if (error) throw error;
      return (data ?? []) as FriendTask[];
    },
  });

  useEffect(() => {
    if (!open || !user?.id) return;
    const channel = supabase
      .channel(`friend-tasks-live:${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "friend_tasks" }, () => {
        void queryClient.invalidateQueries({ queryKey: ["friend-tasks"] });
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [open, queryClient, user?.id]);

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.trim();
    if (!user?.id || !pairIds || !title || saving) return;
    setSaving(true);
    try {
      const { error } = await (supabase as any).from("friend_tasks").insert({
        user_a_id: pairIds[0],
        user_b_id: pairIds[1],
        title,
        created_by: user.id,
      });
      if (error) throw error;
      setDraft("");
      await queryClient.invalidateQueries({ queryKey: ["friend-tasks", user.id, selectedFriendId] });
    } catch {
      toast.error("Could not add the task. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleTask(task: FriendTask) {
    if (!pairIds || busyTaskId) return;
    setBusyTaskId(task.id);
    try {
      const { error } = await (supabase as any)
        .from("friend_tasks")
        .update({ is_done: !task.is_done, updated_at: new Date().toISOString() })
        .eq("id", task.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["friend-tasks", user?.id, selectedFriendId] });
    } catch {
      toast.error("Could not update the task. Please try again.");
    } finally {
      setBusyTaskId(null);
    }
  }

  async function deleteTask(task: FriendTask) {
    if (busyTaskId) return;
    setBusyTaskId(task.id);
    try {
      const { error } = await (supabase as any).from("friend_tasks").delete().eq("id", task.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["friend-tasks", user?.id, selectedFriendId] });
    } catch {
      toast.error("Could not delete the task. Please try again.");
    } finally {
      setBusyTaskId(null);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label="Shared tasks"
        title="Shared tasks"
        onClick={() => setOpen((value) => !value)}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-elevated hover:text-foreground"
      >
        <ClipboardList className="h-5 w-5" />
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close shared tasks"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[59] cursor-default bg-black/45"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Shared tasks"
            className="fixed right-3 top-[76px] z-[60] flex max-h-[min(72vh,600px)] w-[min(390px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[.2em] text-primary">REPUNIT</p>
                <h2 className="font-stat text-2xl uppercase tracking-tight">Shared tasks</h2>
              </div>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-elevated hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="border-b border-border px-4 py-3">
              <label htmlFor="friend-task-partner" className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Shared with</label>
              {friendsQuery.isLoading ? (
                <p className="text-sm text-muted-foreground">Loading friends…</p>
              ) : friendsQuery.isError ? (
                <div className="text-sm text-muted-foreground">
                  Could not load friends.{" "}
                  <button type="button" className="font-semibold text-primary underline" onClick={() => void friendsQuery.refetch()}>Retry</button>
                </div>
              ) : !friendsQuery.data?.length ? (
                <p className="text-sm text-muted-foreground">Add and accept a friend in REPUNIT to create a shared list.</p>
              ) : (
                <select
                  id="friend-task-partner"
                  value={selectedFriendId}
                  onChange={(event) => setSelectedFriendId(event.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary"
                >
                  {friendsQuery.data.map((friend) => (
                    <option key={friend.id} value={friend.id}>@{friend.username}</option>
                  ))}
                </select>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
              {!friendsQuery.isLoading && !friendsQuery.isError && (friendsQuery.data?.length ?? 0) > 0 && (
                tasksQuery.isLoading ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">Loading tasks…</p>
                ) : tasksQuery.isError ? (
                  <div className="py-6 text-center text-sm text-muted-foreground">
                    Tasks could not be loaded.{" "}
                    <button type="button" className="font-semibold text-primary underline" onClick={() => void tasksQuery.refetch()}>Retry</button>
                  </div>
                ) : !tasksQuery.data?.length ? (
                  <div className="py-8 text-center">
                    <ClipboardList className="mx-auto h-8 w-8 text-muted-foreground/50" />
                    <p className="mt-2 text-sm font-semibold">Nothing on the list yet</p>
                    <p className="mt-1 text-xs text-muted-foreground">Add your first task below. You both see updates live.</p>
                  </div>
                ) : (
                  <ol className="divide-y divide-border/70">
                    {tasksQuery.data.map((task, index) => (
                      <li key={task.id} className="flex items-center gap-3 py-3">
                        <span className="w-5 shrink-0 text-right font-stat text-xl text-muted-foreground">{index + 1}.</span>
                        <button
                          type="button"
                          aria-label={task.is_done ? "Mark as not done" : "Mark as done"}
                          aria-pressed={task.is_done}
                          disabled={busyTaskId === task.id}
                          onClick={() => void toggleTask(task)}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition ${task.is_done ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50 text-transparent hover:border-primary"}`}
                        >
                          {task.is_done ? <Check className="h-4 w-4" /> : <Circle className="h-4 w-4 text-muted-foreground/60" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className={`break-words text-sm font-semibold ${task.is_done ? "text-muted-foreground line-through" : "text-foreground"}`}>{task.title}</p>
                          <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">{task.created_by === user?.id ? "Added by you" : "Added by friend"}</p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete task: ${task.title}`}
                          disabled={busyTaskId === task.id}
                          onClick={() => void deleteTask(task)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground/60 transition hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ol>
                )
              )}
            </div>

            <form onSubmit={(event) => void addTask(event)} className="flex gap-2 border-t border-border bg-background/70 p-3">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={120}
                disabled={!friendsQuery.data?.length || saving}
                aria-label="New task"
                placeholder="Add a task…"
                className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary disabled:opacity-50"
              />
              <button
                type="submit"
                aria-label="Add task"
                disabled={!friendsQuery.data?.length || !draft.trim() || saving}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-5 w-5" />
              </button>
            </form>
          </section>
        </>
      )}
    </>
  );
}
