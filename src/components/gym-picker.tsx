// @ts-nocheck -- gyms are added by migration 0054/0056
import { useEffect, useState } from "react";
import { Check, ChevronDown, Dumbbell, Plus, Search, X, MapPin } from "lucide-react";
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
  country_code?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  source_ref?: string | null;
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
  const [adding, setAdding] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [osmResults, setOsmResults] = useState<any[]>([]);
  const [osmSearching, setOsmSearching] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2 || value) {
      setResults([]);
      setSearching(false);
      setSearchError(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(false);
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
        if (!cancelled) {
          setResults([]);
          setSearchError(true);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query, value]);

  async function searchOpenStreetMap() {
    if (query.trim().length < 2 || city.trim().length < 2 || osmSearching) {
      toast.error("Enter the gym name and city first.");
      return;
    }
    setOsmSearching(true);
    setOsmResults([]);
    try {
      const { data, error } = await supabase.functions.invoke("search-gyms", {
        body: { name: query.trim(), city: city.trim() },
      });
      if (error) {
        let detail = data?.error;
        if (!detail && error.context?.json) {
          try { detail = (await error.context.json())?.error; } catch { /* use fallback below */ }
        }
        throw new Error(detail || error.message || "Global gym search is unavailable.");
      }
      const matches = data?.results ?? [];
      setOsmResults(matches);
      if (!matches.length) toast.info("No matching gym found on the global map. You can still add it manually.");
    } catch (error) {
      console.error("Global gym search failed:", error);
      toast.error(error instanceof Error ? error.message : "Global gym search is unavailable. You can add the gym manually.");
    } finally {
      setOsmSearching(false);
    }
  }

  async function saveGym(gymData: any, fromMap = false) {
    if (adding) return;
    setAdding(true);
    try {
      const payload = {
        name: gymData.name,
        city: gymData.city,
        country: gymData.country || null,
        country_code: gymData.country_code || null,
        address: gymData.address || null,
        latitude: gymData.latitude ?? null,
        longitude: gymData.longitude ?? null,
        source: fromMap ? "openstreetmap" : "community",
        source_ref: gymData.source_ref || null,
        created_by: userId,
      };
      const { data, error } = await (supabase as any).from("gyms")
        .insert(payload)
        .select("id,name,city,country,address,country_code,latitude,longitude,source_ref")
        .single();
      let saved = data;
      if (error?.code === "23505") {
        let lookup = (supabase as any).from("gyms")
          .select("id,name,city,country,address,country_code,latitude,longitude,source_ref")
          .ilike("name", gymData.name).ilike("city", gymData.city);
        lookup = gymData.country
          ? lookup.ilike("country", gymData.country)
          : lookup.is("country", null);
        const { data: existing, error: lookupError } = await lookup.maybeSingle();
        if (lookupError || !existing) throw error;
        saved = existing;
      } else if (error) {
        throw error;
      }
      onChange(saved);
      setShowAdd(false);
      setQuery("");
      setCity("");
      setOsmResults([]);
      toast.success(fromMap ? "Gym added to REPUNIT." : "Gym added to REPUNIT for everyone.");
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
          onChange={(event) => { setQuery(event.target.value); setShowAdd(false); setOsmResults([]); }}
          placeholder="Search gym name…" autoComplete="off" className="h-12 pl-9" />
        {query && <button type="button" aria-label="Clear gym search" onClick={() => { setQuery(""); setResults([]); setShowAdd(false); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>}
      </div>
      <p className="text-xs text-muted-foreground">Choose a gym already in REPUNIT, or add yours for everyone to use.</p>
      {searching && <p className="px-1 py-2 text-xs text-muted-foreground">Searching REPUNIT gyms…</p>}
      {searchError && <p className="px-1 py-2 text-xs text-destructive">Gym directory is temporarily unavailable.</p>}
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
          <div><p className="text-sm font-bold">Add a new gym</p><p className="text-xs text-muted-foreground">Only the gym name and city are needed. It will be shared with everyone.</p></div>
          <div className="space-y-1"><Label htmlFor="new-gym-city">City</Label><Input id="new-gym-city" value={city} onChange={(event) => { setCity(event.target.value); setOsmResults([]); }} placeholder="e.g. Prague" maxLength={100} /></div>
          <Button type="button" variant="line" size="sm" disabled={osmSearching || adding || query.trim().length < 2 || city.trim().length < 2} onClick={() => void searchOpenStreetMap()}>
            <Search className="mr-1.5 h-4 w-4" />{osmSearching ? "Searching global map…" : "Search global gyms"}
          </Button>
          {osmResults.length > 0 && <div className="space-y-1 rounded-xl border border-border p-2">
            <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Global map matches</p>
            {osmResults.map((result) => <button key={result.source_ref} type="button" disabled={adding} onClick={() => void saveGym(result, true)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-elevated">
              <MapPin className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{result.name}</span><span className="block truncate text-xs text-muted-foreground">{result.city}{result.country ? `, ${result.country}` : ""}</span></span><span className="text-[10px] font-bold text-primary">USE</span>
            </button>)}
          </div>}
          <p className="text-[10px] text-muted-foreground">Map data © <a className="underline underline-offset-2" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>. Coverage varies by location.</p>
          <div className="flex gap-2">
            <Button type="button" variant="hero" size="sm" disabled={adding || query.trim().length < 2 || city.trim().length < 2}
              onClick={() => void saveGym({ name: query.trim().replace(/\s+/g, " "), city: city.trim().replace(/\s+/g, " ") })}>
              {adding ? "Adding…" : "Save gym"}
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={adding} onClick={() => { setShowAdd(false); setOsmResults([]); }}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}
