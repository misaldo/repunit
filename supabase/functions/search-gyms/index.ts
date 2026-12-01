import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isFitnessPlace(properties: any): boolean {
  const key = String(properties.osm_key ?? "").toLowerCase();
  const value = String(properties.osm_value ?? "").toLowerCase();
  const sport = String(properties.sport ?? "").toLowerCase();
  return (
    (key === "leisure" && value === "fitness_centre") ||
    (key === "amenity" && value === "gym") ||
    (key === "leisure" && value === "sports_centre" &&
      ["fitness", "weightlifting", "powerlifting", "bodybuilding"].includes(sport))
  );
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!req.headers.get("Authorization")?.startsWith("Bearer ")) {
    return json({ error: "Sign in to search gyms." }, 401);
  }

  try {
    const { name, city } = await req.json();
    const gymName = String(name ?? "").trim().replace(/\s+/g, " ");
    const gymCity = String(city ?? "").trim().replace(/\s+/g, " ");
    if (gymName.length < 2 || gymName.length > 100 || gymCity.length < 2 || gymCity.length > 100) {
      return json({ error: "Enter the gym name and city." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) return json({ error: "Gym search is not configured." }, 500);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const queryKey = [gymName, gymCity]
      .map((part) => part.toLocaleLowerCase().replace(/\s+/g, " ").trim())
      .join("|");

    const { data: cached, error: cacheError } = await admin
      .from("gym_search_cache").select("results,fetched_at").eq("query_key", queryKey).maybeSingle();
    if (cacheError) throw cacheError;
    if (cached && Date.now() - new Date(cached.fetched_at).getTime() < CACHE_TTL_MS) {
      return json({ results: cached.results, cached: true });
    }

    const { data: allowed, error: throttleError } = await admin.rpc("reserve_nominatim_search_slot");
    if (throttleError) throw throttleError;
    if (!allowed) return json({ error: "Global map search is busy. Please wait a second and try again." }, 429);

    // Photon is used instead of the public Nominatim endpoint, which returned HTTP 403
    // for requests originating from the Supabase Edge Function.
    const providerUrl = Deno.env.get("GYM_SEARCH_PROVIDER_URL") ?? "https://photon.komoot.io/api/";
    const url = new URL(providerUrl);
    url.searchParams.set("q", `${gymName}, ${gymCity}`);
    url.searchParams.set("lang", "en");
    url.searchParams.set("limit", "20");

    const response = await fetch(url, {
      headers: {
        "User-Agent": "REPUNIT Gym Directory/1.0 (https://github.com/misaldo/repunit)",
        "Accept": "application/geo+json, application/json",
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error(`Global gym provider failed (${response.status})`);
    const raw = await response.json();
    const results = (Array.isArray(raw?.features) ? raw.features : [])
      .filter((feature: any) => isFitnessPlace(feature.properties ?? {}))
      .map((feature: any) => {
        const p = feature.properties ?? {};
        const [longitude, latitude] = feature.geometry?.coordinates ?? [];
        const cityName = p.city ?? p.town ?? p.village ?? p.locality ?? p.county ?? gymCity;
        const country = p.country ?? null;
        const osmType = p.osm_type ?? null;
        const osmId = p.osm_id ?? null;
        return {
          name: p.name ?? "",
          city: cityName,
          country,
          country_code: String(p.countrycode ?? "").toUpperCase() || null,
          address: [p.street, p.housenumber, cityName, country].filter(Boolean).join(", "),
          latitude: Number(latitude),
          longitude: Number(longitude),
          source_ref: osmType && osmId ? `${osmType}/${osmId}` : null,
        };
      })
      .filter((item: any) => item.name && item.source_ref);

    const { error: saveError } = await admin
      .from("gym_search_cache")
      .upsert({ query_key: queryKey, results, fetched_at: new Date().toISOString() });
    if (saveError) throw saveError;
    return json({ results, cached: false });
  } catch (error) {
    console.error("search-gyms failed:", error);
    return json({ error: "Global gym search is temporarily unavailable. You can still add the gym manually." }, 503);
  }
});
