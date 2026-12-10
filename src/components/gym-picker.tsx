// @ts-nocheck -- gyms are added by migration 0054/0056
import { useEffect, useState } from "react";
import { Check, ChevronDown, Dumbbell, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type GymOption = {
  id: string;
  name: string;
  city: string;
  country?: string | null;
  address?: string | null;
};

type GymPickerProps = {
  value: GymOption | null;
  onChange: (gym: GymOption | null) => void;
  userId: string;
};

export function GymPicker({ value, onChange, userId }: GymPickerProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GymOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2 || value) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const pattern = `${term}%`;
        const searches = await Promise.all([
          (supabase as any).from("gyms").select("id,name,city,country,address").ilike("name", pattern).order("name").limit(8),
          (supabase as any).from("gyms").select("id,name,city,country,address").ilike("city", pattern).order("name").limit(8),
        ]);
        const failed = searches.find((result) => result.error);
        if (failed) throw failed.error;
        const unique = new Map<string, GymOption>();
        searches.forEach((result) => (result.data ?? []).forEach((gym: GymOption) => unique.set(gym.id, gym)));
        if (!cancelled) setResults(Array.from(unique.values()).slice(0, 10));
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query, value]);

  async function saveGym() {
    if (adding) return;
    const name = query.trim().replace(/\s+/g, " ");
    const cleanCity = city.trim().replace(/\s+/g, " ");
    const cleanCountry = country.trim().replace(/\s+/g, " ");
    if (name.length < 2 || cleanCity.length < 2 || cleanCountry.length < 2) {
      toast.error("Enter the gym name, city and country.");
      return;
    }
    setAdding(true);
    try {
      const payload = {
        name,
        city: cleanCity,
        country: cleanCountry,
        source: "community",
        created_by: userId,
      };
      const { data, error } = await (supabase as any).from("gyms")
        .insert(payload)
        .select("id,name,city,country,address")
        .single();
      let saved = data;
      if (error?.code === "23505") {
        const { data: existing, error: lookupError } = await (supabase as any).from("gyms")
          .select("id,name,city,country,address")
          .ilike("name", name)
          .ilike("city", cleanCity)
          .ilike("country", cleanCountry)
          .maybeSingle();
        if (lookupError || !existing) throw error;
        saved = existing;
      } else if (error) {
        throw error;
      }
      onChange(saved);
      setShowAdd(false);
      setQuery("");
      setCity("");
      setCountry("");
      toast.success("Gym added to REPUNIT for everyone.");
    } catch (error) {
      console.error("Could not save gym:", error);
      toast.error("Could not add this gym. Please try again.");
    } finally {
      setAdding(false);
    }
  }

  if (value) {
    return (
      <div className="rounded-xl border border-primary/30 bg-primary/[0.06] p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Dumbbell className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{value.name}</p>
            <p className="truncate text-xs text-muted-foreground">{value.city}{value.country ? `, ${value.country}` : ""}</p>
          </div>
          <Check className="h-5 w-5 shrink-0 text-primary" />
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>Change</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Label htmlFor="crew-gym-search">Your gym</Label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input id="crew-gym-search" value={query}
          onChange={(event) => { setQuery(event.target.value); setShowAdd(false); }}
          placeholder="Search gym name…" autoComplete="off" className="h-12 pl-9" />
        {query && <button type="button" aria-label="Clear gym search" onClick={() => { setQuery(""); setResults([]); setShowAdd(false); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>}
      </div>
      <p className="text-xs text-muted-foreground">Choose a gym already in REPUNIT, or add yours for everyone to use.</p>
      {searching && <p className="px-1 py-2 text-xs text-muted-foreground">Searching REPUNIT gyms…</p>}
      {results.length > 0 && <div className="overflow-hidden rounded-xl border border-border">
        {results.map((gym) => <button key={gym.id} type="button" onClick={() => { onChange(gym); setQuery(""); setResults([]); }} className="flex w-full items-center gap-3 border-b border-border px-3 py-3 text-left last:border-0 hover:bg-elevated">
          <Dumbbell className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{gym.name}</span><span className="block truncate text-xs text-muted-foreground">{gym.city}{gym.country ? `, ${gym.country}` : ""}</span></span>
          <ChevronDown className="h-4 w-4 -rotate-90 text-muted-foreground" />
        </button>)}
      </div>}
      {!showAdd ? (
        <Button type="button" variant="line" size="sm" onClick={() => setShowAdd(true)} disabled={query.trim().length < 2}>
          <Plus className="mr-1.5 h-4 w-4" />Can't find your gym? Add it
        </Button>
      ) : (
        <div className="space-y-3 rounded-xl border border-border bg-card p-3">
          <div><p className="text-sm font-bold">Add a new gym</p><p className="text-xs text-muted-foreground">Enter the gym name, city and country. It will be shared with everyone.</p></div>
          <div className="space-y-1"><Label htmlFor="new-gym-city">City</Label><Input id="new-gym-city" value={city} onChange={(event) => setCity(event.target.value)} placeholder="e.g. Prague" maxLength={100} /></div>
          <div className="space-y-1"><Label htmlFor="new-gym-country">Country</Label><Input id="new-gym-country" value={country} onChange={(event) => setCountry(event.target.value)} placeholder="e.g. Czechia" maxLength={100} /></div>
          <div className="flex gap-2">
            <Button type="button" variant="hero" size="sm" disabled={adding || query.trim().length < 2 || city.trim().length < 2 || country.trim().length < 2} onClick={() => void saveGym()}>
              {adding ? "Adding…" : "Save gym"}
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={adding} onClick={() => setShowAdd(false)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}
