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

function isFitnessPlace(item: any): boolean {
  const category = String(item.category ?? item.class ?? "").toLowerCase();
  const type = String(item.type ?? "").toLowerCase();
  const tags = item.extratags ?? {};
  const sports = String(tags.sport ?? "")
    .toLowerCase()
    .split(/[;,]/)
    .map((value: string) => value.trim());
  return (
    (category === "leisure" && type === "fitness_centre") ||
    (category === "amenity" && type === "gym") ||
    (category === "leisure" &&
      type === "sports_centre" &&
      sports.some((sport: string) =>
        ["fitness", "weightlifting", "powerlifting", "bodybuilding"].includes(sport)
      ))
  );
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!req.headers.get("Authorization")?.startsWith("Bearer ")) {
    return json({ error: "Sign in to search gyms." }, 401);
  }

  try {
    const { name, city, country } = await req.json();
    const gymName = String(name ?? "").trim().replace(/\s+/g, " ");
    const gymCity = String(city ?? "").trim().replace(/\s+/g, " ");
    const gymCountry = String(country ?? "").trim().replace(/\s+/g, " ");
    if (gymName.length < 2 || gymName.length > 100 ||
        gymCity.length < 2 || gymCity.length > 100 ||
        gymCountry.length < 2 || gymCountry.length > 100) {
      return json({ error: "Enter the gym name, city and country." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      return json({ error: "Gym search is not configured." }, 500);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const queryKey = [gymName, gymCity, gymCountry]
      .map((part) => part.toLocaleLowerCase().replace(/\s+/g, " ").trim())
      .join("|");

    const { data: cached, error: cacheError } = await admin
      .from("gym_search_cache")
      .select("results,fetched_at")
      .eq("query_key", queryKey)
      .maybeSingle();
    if (cacheError) throw cacheError;
    if (cached && Date.now() - new Date(cached.fetched_at).getTime() < CACHE_TTL_MS) {
      return json({ results: cached.results, cached: true });
    }

    const { data: allowed, error: throttleError } = await admin.rpc("reserve_nominatim_search_slot");
    if (throttleError) throw throttleError;
    if (!allowed) {
      return json({ error: "Global map search is busy. Please wait a second and try again." }, 429);
    }

    const providerUrl = Deno.env.get("GYM_SEARCH_PROVIDER_URL") ?? "https://nominatim.openstreetmap.org/search";
    const url = new URL(providerUrl);
    url.searchParams.set("q", `${gymName}, ${gymCity}, ${gymCountry}`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("extratags", "1");
    url.searchParams.set("namedetails", "1");
    url.searchParams.set("limit", "12");
    url.searchParams.set("dedupe", "1");

    const response = await fetch(url, {
      headers: {
        "User-Agent": "REPUNIT Gym Directory/1.0 (https://github.com/misaldo/repunit)",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`OpenStreetMap search failed (${response.status})`);
    const raw = await response.json();
    const results = (Array.isArray(raw) ? raw : [])
      .filter(isFitnessPlace)
      .map((item: any) => {
        const address = item.address ?? {};
        return {
          name: item.name ?? item.namedetails?.name ?? "",
          city: address.city ?? address.town ?? address.village ?? address.municipality ?? address.county ?? gymCity,
          country: address.country ?? gymCountry,
          country_code: String(address.country_code ?? "").toUpperCase() || null,
          address: item.display_name ?? null,
          latitude: Number(item.lat),
          longitude: Number(item.lon),
          source_ref: item.osm_type && item.osm_id ? `${item.osm_type}/${item.osm_id}` : null,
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
    return json({ error: "Could not search OpenStreetMap right now. Try again or add the gym manually." }, 500);
  }
});
