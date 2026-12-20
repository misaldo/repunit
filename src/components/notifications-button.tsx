import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Dumbbell, Flame, Heart, MessageCircle, Swords, Trophy, UserPlus, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/hooks/use-session";

type Notification = {
  id: string;
  actor_id?: string | null;
  kind: string;
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string;
};

function notificationIcon(kind: string) {
  switch (kind) {
    case "battle": return Swords;
    case "challenge": return Trophy;
    case "system": return UserPlus;
    case "lift":
    case "pr": return Dumbbell;
    case "like": return Heart;
    case "comment": return MessageCircle;
    case "streak": return Flame;
    default: return Bell;
  }
}

function timeAgo(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(value).toLocaleDateString();
}

export function NotificationsButton({ crewMemberIds, plain = false }: { crewMemberIds?: string[]; plain?: boolean } = {}) {
  const { user } = useUser();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const notificationsQuery = useQuery({
    queryKey: ["header-notifications", user?.id, crewMemberIds ?? null],
    enabled: !!user?.id,
    queryFn: async () => {
      if (crewMemberIds && !crewMemberIds.length) return [];
      let query = (supabase as any)
        .from("notifications")
        .select("id,actor_id,kind,title,body,href,read_at,created_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(30);
      if (crewMemberIds) query = query.in("actor_id", crewMemberIds).in("kind", ["lift", "pr", "rank"]);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Notification[];
    },
  });

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`header-notifications:${user.id}:${crypto.randomUUID()}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${user.id}`,
      }, () => {
        void queryClient.invalidateQueries({ queryKey: ["header-notifications", user.id] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [queryClient, user?.id]);

  const notifications = (notificationsQuery.data ?? []).filter(item => !crewMemberIds ||
    (Boolean(item.actor_id && crewMemberIds.includes(item.actor_id)) && ["lift", "pr", "rank"].includes(item.kind)));
  const unreadCount = notifications.filter((item) => !item.read_at).length;

  async function markRead(id: string) {
    if (!user?.id) return;
    const { error } = await (supabase as any)
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", user.id)
      .is("read_at", null);
    if (!error) {
      await queryClient.invalidateQueries({ queryKey: ["header-notifications", user.id] });
    }
  }

  async function markAllRead() {
    if (!user?.id || unreadCount === 0) return;
    let update = (supabase as any)
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null);
    if (crewMemberIds) update = update.in("id", notifications.filter(item => !item.read_at).map(item => item.id));
    const { error } = await update;
    if (!error) {
      await queryClient.invalidateQueries({ queryKey: ["header-notifications", user.id] });
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        title="Notifications"
        onClick={() => setOpen((value) => !value)}
        className={plain ? "relative flex h-12 w-12 items-center justify-center rounded-full text-foreground transition hover:bg-elevated" : "relative flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-elevated hover:text-foreground"}
      >
        <Bell className={plain ? "h-7 w-7" : "h-5 w-5"} />
        {unreadCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-background bg-primary px-1 text-[9px] font-black text-primary-foreground">{unreadCount > 9 ? "9+" : unreadCount}</span>}
      </button>

      {open && (
        <>
          <button type="button" aria-label="Close notifications" onClick={() => setOpen(false)} className="fixed inset-0 z-[59] cursor-default" />
          <section role="dialog" aria-label="Notifications" className="absolute right-0 top-[calc(100%+12px)] z-[60] flex max-h-[min(72vh,620px)] w-[min(390px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
            <header className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[.2em] text-primary">REPUNIT</p>
                <h2 className="font-stat text-2xl uppercase tracking-tight">Notifications</h2>
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && <button type="button" onClick={() => void markAllRead()} title="Mark all as read" aria-label="Mark all as read" className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-elevated hover:text-foreground"><CheckCheck className="h-4 w-4" /></button>}
                <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-elevated hover:text-foreground"><X className="h-5 w-5" /></button>
              </div>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {notificationsQuery.isLoading ? (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">Loading notifications…</p>
              ) : notificationsQuery.isError ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-sm text-muted-foreground">Could not load notifications.</p>
                  <button type="button" onClick={() => void notificationsQuery.refetch()} className="mt-2 text-xs font-bold text-primary">Retry</button>
                </div>
              ) : notifications.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <Bell className="mx-auto h-8 w-8 text-muted-foreground/50" />
                  <p className="mt-3 text-sm font-semibold">You’re all caught up</p>
                  <p className="mt-1 text-xs text-muted-foreground">Battle invites, challenges and friend requests will appear here.</p>
                </div>
              ) : notifications.map((item) => {
                const Icon = notificationIcon(item.kind);
                const destination = item.href || "/leaderboards";
                return (
                  <Link key={item.id} to={destination as any} onClick={() => { setOpen(false); if (!item.read_at) void markRead(item.id); }} className={`flex gap-3 border-b border-border/70 px-4 py-3 transition hover:bg-elevated ${item.read_at ? "opacity-70" : "bg-primary/[0.045]"}`}>
                    <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${item.read_at ? "border-border bg-background text-muted-foreground" : "border-primary/30 bg-primary/10 text-primary"}`}><Icon className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2"><span className="text-sm font-bold leading-snug">{item.title}</span>{!item.read_at && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{item.body}</span>
                      <span className="mt-1.5 block text-[10px] font-semibold text-muted-foreground/70">{timeAgo(item.created_at)}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
