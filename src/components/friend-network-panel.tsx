import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Contact, Copy, QrCode, Users, UserPlus, ArrowUpRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AvatarChip } from "@/components/avatar-chip";

type MatchedContact = { id: string; username: string; display_name: string | null; avatar_url: string | null };
type Props = { userId: string; children: ReactNode; footer?: ReactNode };

export function FriendNetworkPanel({ userId, children, footer }: Props) {
  const [mainTab, setMainTab] = useState<"friends" | "crews">("friends");
  const [matchedContacts, setMatchedContacts] = useState<MatchedContact[]>([]);
  const [contactsBusy, setContactsBusy] = useState(false);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const qc = useQueryClient();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const token = new URLSearchParams(window.location.search).get("qr");
    if (!token) return;
    let active = true;
    void (async () => {
      try {
        const { error } = await (supabase as any).rpc("accept_friend_qr_invite", { _token: token });
        if (error) throw error;
        if (!active) return;
        toast.success("You are now friends on REPUNIT.");
        await qc.invalidateQueries({ queryKey: ["friends-list", userId] });
        await qc.invalidateQueries({ queryKey: ["friend-relationships", userId] });
      } catch (error: any) {
        if (active) toast.error(error?.message || "This friend QR code is no longer valid.");
      } finally {
        if (active) {
          const url = new URL(window.location.href);
          url.searchParams.delete("qr");
          window.history.replaceState({}, "", url.toString());
        }
      }
    })();
    return () => { active = false; };
  }, [qc, userId]);

  async function ensureInviteToken() {
    if (inviteToken) return inviteToken;
    const { data, error } = await (supabase as any).rpc("create_friend_qr_invite");
    if (error) throw error;
    if (!data) throw new Error("Could not create an invite.");
    setInviteToken(data as string);
    return data as string;
  }

  async function showQr() {
    if (qrBusy) return;
    setQrBusy(true);
    try { await ensureInviteToken(); }
    catch { toast.error("Could not create your QR code. Please try again."); }
    finally { setQrBusy(false); }
  }

  async function copyInvite() {
    if (inviteBusy) return;
    setInviteBusy(true);
    try {
      const token = await ensureInviteToken();
      await navigator.clipboard.writeText(`${window.location.origin}/people?qr=${token}`);
      toast.success("Friend invite link copied.");
    } catch { toast.error("Could not copy the invite link. Please try again."); }
    finally { setInviteBusy(false); }
  }

  async function connectContacts() {
    const contactsApi = (navigator as any).contacts;
    if (!contactsApi?.select) {
      toast.error("Contact matching is available on supported mobile browsers. Try REPUNIT on your phone.");
      return;
    }
    setContactsBusy(true);
    try {
      const selected = await contactsApi.select(["name", "tel"], { multiple: true });
      const phones = (selected as any[]).flatMap((contact) => contact.tel ?? []);
      if (!phones.length) { setMatchedContacts([]); toast.message("No phone numbers were selected."); return; }
      const { data, error } = await (supabase as any).rpc("match_repunit_contacts", { _phones: phones });
      if (error) throw error;
      setMatchedContacts((data ?? []) as MatchedContact[]);
      toast.success(`Found ${data?.length ?? 0} REPUNIT contacts.`);
    } catch (error: any) {
      if (error?.name !== "AbortError") toast.error("Could not match your contacts. Please try again.");
    } finally { setContactsBusy(false); }
  }

  async function addContact(person: MatchedContact) {
    if (addingId) return;
    setAddingId(person.id);
    try {
      const { error } = await (supabase as any).rpc("send_friend_request", { _recipient: person.id });
      if (error) throw error;
      toast.success(`Friend request sent to @${person.username}.`);
      await qc.invalidateQueries({ queryKey: ["friend-relationships", userId] });
    } catch { toast.error("Could not send friend request. Please try again."); }
    finally { setAddingId(null); }
  }

  const inviteUrl = inviteToken && typeof window !== "undefined" ? `${window.location.origin}/people?qr=${inviteToken}` : null;
  const qrImage = inviteUrl ? `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=12&data=${encodeURIComponent(inviteUrl)}` : null;

  return (
    <section className="mx-auto max-w-3xl">
      <div className="mb-5 grid grid-cols-2 rounded-2xl border border-border bg-card p-1.5">
        <button type="button" onClick={() => setMainTab("friends")} className={`rounded-xl px-4 py-3 text-sm font-black uppercase tracking-wider transition-all duration-300 ${mainTab === "friends" ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-elevated hover:text-foreground"}`}>Friends</button>
        <button type="button" onClick={() => setMainTab("crews")} className={`rounded-xl px-4 py-3 text-sm font-black uppercase tracking-wider transition-all duration-300 ${mainTab === "crews" ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-elevated hover:text-foreground"}`}>Crews</button>
      </div>

      {mainTab === "friends" ? (
        <div key="friends" className="animate-in fade-in slide-in-from-left-2 duration-300">
          {children}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
              <div className="flex items-center gap-2 text-primary"><Contact className="h-4 w-4" /><span className="text-[11px] font-black uppercase tracking-wider">Contacts</span></div>
              <p className="mt-1.5 text-xs text-muted-foreground">Find people from your phone.</p>
              <Button variant="line" size="sm" className="mt-3 w-full" disabled={contactsBusy} onClick={() => void connectContacts()}>
                {contactsBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Contact className="mr-1.5 h-3.5 w-3.5" />}
                {contactsBusy ? "Matching…" : "Connect"}
              </Button>
            </div>
            <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
              <div className="flex items-center gap-2 text-primary"><QrCode className="h-4 w-4" /><span className="text-[11px] font-black uppercase tracking-wider">QR code</span></div>
              <p className="mt-1.5 text-xs text-muted-foreground">Let someone scan to connect.</p>
              {!qrImage ? <Button variant="line" size="sm" className="mt-3 w-full" disabled={qrBusy} onClick={() => void showQr()}>{qrBusy ? "Creating…" : "Show QR"}</Button> : <div className="mt-3 rounded-lg bg-white p-2"><img src={qrImage} alt="Your REPUNIT friend QR code" className="mx-auto aspect-square w-full max-w-[130px]" /></div>}
            </div>
          </div>
          {matchedContacts.length > 0 && (
            <div className="mt-3 divide-y divide-border rounded-xl border border-border bg-card px-3">
              {matchedContacts.map((person) => <div key={person.id} className="flex items-center gap-3 py-3">
                <AvatarChip name={person.username} url={person.avatar_url} className="h-10 w-10" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{person.display_name || person.username}</p><p className="text-xs text-muted-foreground">@{person.username}</p></div>
                <Button size="sm" variant="hero" disabled={addingId !== null} onClick={() => void addContact(person)}><UserPlus className="mr-1 h-3.5 w-3.5" />{addingId === person.id ? "Sending…" : "Add"}</Button>
              </div>)}
            </div>
          )}
          <Button variant="hero" className="mt-3 w-full" disabled={inviteBusy} onClick={() => void copyInvite()}><Copy className="mr-2 h-4 w-4" />{inviteBusy ? "Copying…" : "Invite friends · Copy link"}</Button>
          {footer}
        </div>
      ) : (
        <div key="crews" className="animate-in fade-in slide-in-from-right-2 duration-300 rounded-2xl border border-border bg-card p-6 sm:p-8">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Users className="h-7 w-7" /></div>
          <p className="eyebrow">STRENGTH IS SOCIAL</p>
          <h2 className="font-stat mt-2 text-4xl uppercase">Find your crew<span className="text-primary">.</span></h2>
          <p className="mt-3 max-w-md text-sm text-muted-foreground">Build your squad, invite your training partners and compete together in weekly Crew Battles.</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="hero"><Link to="/crews">Open crews <ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild variant="line"><Link to="/crews/new">Create a crew</Link></Button>
          </div>
        </div>
      )}
    </section>
  );
}
