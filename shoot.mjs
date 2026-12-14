// Screenshots of the real REPUNIT UI. Backend is mocked with sample data.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = process.env.APP_URL || "http://localhost:8080";
const OUT = process.env.OUT || "shots";
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "demo@example.com", user_metadata: {}, app_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const profile = { id: user.id, username: "demo_lifter", display_name: "Demo Lifter", avatar_url: null, bio: "Sample profile", created_at: "2026-01-01T00:00:00Z", onboarding_completed: true, total_xp: 0 };
const SCREENS = [
  ["top", "TOP", "/leaderboards", true],
  ["battles", "BATTLES", "/battles", true],
  ["add", "ADD", "/records/new", true],
  ["crew", "CREW", "/crews", true],
  ["split", "SPLIT", "/workouts", true],
  ["profile", "Profil", "/u/demo_lifter", true],
  ["onboarding", "Onboarding", "/leaderboards", true, true],
  ["auth", "Přihlášení", "/auth", false],
];

// sample rows for the seasonal TOP screen (new design branch)
const lifters = [["sample_alex", 205], ["sample_nina", 192.5], ["sample_tom", 180], ["demo_lifter", 165], ["sample_eva", 150]].map(([username, weight_kg], i) => ({
  rank_position: i + 1, user_id: username === "demo_lifter" ? user.id : `00000000-0000-4000-8000-00000000001${i}`, username,
  display_name: username.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" "), avatar_url: null, weight_kg, reps: 1, lift_id: null, lifted_on: "2026-12-01", has_video: false,
}));
const crews = ["Sample Crew A", "Sample Crew B", "Sample Crew C"].map((name, i) => ({ rank_position: i + 1, crew_id: `00000000-0000-4000-8000-00000000002${i}`, name, emblem: null, accent_color: null, member_count: 5 - i, score: 900 - i * 80 }));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const out = [];
// warm up: the dev server optimises dependencies on first visit and reloads
{ const p = await browser.newPage(); for (const [, , path] of SCREENS) await p.goto(BASE + path, { timeout: 90000 }).catch(() => {}), await p.waitForTimeout(2500); await p.close(); }
for (const [id, label, path, signedIn, onboarding] of SCREENS) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: "block" });
  const me = onboarding ? { ...user, user_metadata: { repunit_onboarding_required: true } } : user;
  const prof = onboarding ? { ...profile, onboarding_completed: false } : profile;
  await ctx.route("https://mock.supabase.co/**", (route) => {
    const req = route.request(), url = new URL(req.url());
    const one = (req.headers().accept || "").includes("pgrst.object");
    let body = [];
    if (url.pathname.startsWith("/auth/v1/user")) body = me;
    else if (url.pathname === "/rest/v1/rpc/get_season_top_lifters") body = (req.postDataJSON() || {})._cursor ? [] : lifters;
    else if (url.pathname === "/rest/v1/rpc/get_season_top_crews") body = crews;
    else if (url.pathname === "/rest/v1/rpc/get_my_season_rank") body = { rank: 4, value: 165, gap_kg: 15 };
    else if (url.pathname === "/rest/v1/profiles") body = one ? prof : [prof];
    else if (one) body = null;
    route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: JSON.stringify(body) });
  });
  await ctx.addInitScript(([signedIn, session]) => {
    localStorage.setItem("repunit-install-dismissed", String(Date.now()));
    if (signedIn) localStorage.setItem("sb-mock-auth-token", session);
  }, [signedIn, JSON.stringify({ access_token: "mock", refresh_token: "mock", token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: me })]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  let ok = true;
  try {
    await page.goto(BASE + path, { waitUntil: "load", timeout: 45000 });
    await page.waitForTimeout(3500);
    const text = await page.locator("body").innerText();
    if (/This page didn't load|Page not found/i.test(text) || (signedIn && new URL(page.url()).pathname === "/auth")) ok = false;
    await page.screenshot({ path: `${OUT}/${id}.jpg`, type: "jpeg", quality: 72 });
  } catch (e) { ok = false; errors.push(String(e.message).slice(0, 200)); }
  out.push({ id, label, path, ok, errors, file: `${id}.jpg` });
  console.log(label, ok ? "OK" : "PROBLEM", errors[0] || "");
  await ctx.close();
}
await browser.close();
writeFileSync(`${OUT}/manifest.json`, JSON.stringify({ commit: process.env.APP_COMMIT || "?", taken: new Date().toISOString(), screens: out }, null, 1));
if (!out.some((s) => s.ok)) process.exit(1);
