import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wordmark } from "@/components/brand";
import { USERNAME_RE } from "@/lib/lifts";
import { safeAuthPath } from "@/lib/auth-redirect";
import { COUNTRY_OPTIONS } from "@/lib/countries";

const search = z.object({ redirect: z.string().optional(), mode: z.enum(["in", "up"]).optional() });

export const Route = createFileRoute("/auth")({
  validateSearch: search,
  head: () => ({
    meta: [{ property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }, 
      { title: "Sign in — REPUNIT" },
      { name: "description", content: "Sign in or create your REPUNIT account." },
      { property: "og:title", content: "Sign in — REPUNIT" },
      { property: "og:description", content: "Join your crew on REPUNIT." },
    ],
  }),
  component: AuthPage,
});

function safePath(p?: string) {
  return safeAuthPath(p, window.location.origin);
}

function AuthPage() {
  const { redirect, mode: initialMode } = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up" | "reset">(initialMode ?? "in");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [signupCountry, setSignupCountry] = useState("");
  const redirected = useRef(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!active || error || !data.session || redirected.current) return;
      const signedInUser = data.session.user;
      const createdRecently = Date.now() - new Date(signedInUser.created_at).getTime() < 5 * 60_000;
      if (signedInUser.app_metadata?.["provider"] === "google" && createdRecently &&
          signedInUser.user_metadata?.["repunit_onboarding_required"] === undefined) {
        await supabase.auth.updateUser({ data: { repunit_onboarding_required: true } });
      }
      const pendingCountry = sessionStorage.getItem("pending_signup_country");
      if (pendingCountry && /^[A-Z]{2}$/.test(pendingCountry)) {
        const { error: countryError } = await supabase.from("profiles").update({ country_code: pendingCountry }).eq("id", data.session.user.id);
        if (!countryError) sessionStorage.removeItem("pending_signup_country");
      }
      if (!active) return;
      redirected.current = true;
      const destination = safePath(sessionStorage.getItem("post_auth") ?? redirect);
      sessionStorage.removeItem("post_auth");
      navigate({ to: destination, replace: true });
    });
    return () => { active = false; };
  }, [redirect, navigate]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    setBusy(true);
    try {
      if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        setSent("Check your inbox for a reset link.");
      } else if (mode === "up") {
        const username = String(f.get("username") ?? "").trim().toLowerCase();
        if (!USERNAME_RE.test(username)) throw new Error("Username: 3–20 lowercase letters, numbers or _.");
        if (password.length < 8) throw new Error("Password must be at least 8 characters.");
        const { data: taken, error: lookupError } = await supabase.from("profiles").select("id").eq("username", username).maybeSingle();
        if (lookupError) throw lookupError;
        if (taken) throw new Error("That username is taken.");
        sessionStorage.setItem("post_auth", safePath(redirect));
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/auth", data: { username, country_code: String(f.get("country_code") ?? "") || null, repunit_onboarding_required: true } },
        });
        if (error) throw error;
        setSent("Confirm your email to activate your account.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: safePath(redirect) });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      const safeMessages = ["Username: 3–20 lowercase letters, numbers or _.", "Password must be at least 8 characters.", "That username is taken."];
      toast.error(safeMessages.includes(message) ? message : mode === "reset" ? "Could not send a password reset email. Check your address and try again." : mode === "up" ? "Could not create your account. Check your details and try again." : "Could not sign in. Check your email and password and try again.");
    } finally {
      setBusy(false);
    }
  }

async function google() {
  sessionStorage.setItem("post_auth", safeAuthPath(redirect, window.location.origin));
  if (mode === "up" && signupCountry) sessionStorage.setItem("pending_signup_country", signupCountry);
  else sessionStorage.removeItem("pending_signup_country");

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth`,
    },
  });

  if (error) {
    toast.error("Could not continue with Google sign-in. Please try again.");
  }
}
  return (
    <div className="grid-lines flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Wordmark className="mb-10 justify-center" />
        <div className="rounded-2xl border border-border bg-card p-6">
          <h1 className="text-2xl font-bold">{mode === "up" ? "Join REPUNIT" : mode === "reset" ? "Reset password" : "Welcome back"}</h1>
          {sent ? (
            <p className="mt-4 text-sm text-muted-foreground">{sent}</p>
          ) : (
            <>
              <form onSubmit={submit} className="mt-6 space-y-4">
                {mode === "up" && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="username">Username</Label>
                      <Input id="username" name="username" required autoComplete="username" placeholder="ironjoe" />
                      <p className="text-xs text-muted-foreground">Public. Don't use your legal name.</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="country_code">Country</Label>
                      <select id="country_code" name="country_code" value={signupCountry} onChange={(event) => setSignupCountry(event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <option value="">Prefer not to say</option>
                        {COUNTRY_OPTIONS.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
                      </select>
                    </div>
                  </>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" name="email" type="email" required autoComplete="email" />
                </div>
                {mode !== "reset" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="password">Password</Label>
                    <Input id="password" name="password" type="password" required minLength={mode === "up" ? 8 : undefined} autoComplete={mode === "up" ? "new-password" : "current-password"} />
                  </div>
                )}
                <Button type="submit" variant="hero" className="h-11 w-full" disabled={busy}>
                  {mode === "up" ? "Create account" : mode === "reset" ? "Send link" : "Sign in"}
                </Button>
              </form>
              {mode !== "reset" && (
                <>
                  <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
                  <Button variant="outline" className="h-11 w-full" onClick={google}>Continue with Google</Button>
                  {mode === "in" && (
                    <>
                      <Button type="button" variant="ghost" className="mt-2 h-11 w-full" onClick={() => navigate({ to: "/leaderboards" })}>
                        Continue as guest
                      </Button>
                      <p className="mt-2 text-center text-xs text-muted-foreground">
                        Browse public leaderboards without an account. Create an account to join crews and submit lifts.
                      </p>
                    </>
                  )}
                </>
              )}
            </>
          )}
          <div className="mt-6 flex justify-between text-sm text-muted-foreground">
            {mode === "in" ? (
              <>
                <button className="hover:text-foreground" onClick={() => { setMode("up"); setSent(null); }}>Create account</button>
                <button className="hover:text-foreground" onClick={() => { setMode("reset"); setSent(null); }}>Forgot password?</button>
              </>
            ) : (
              <button className="hover:text-foreground" onClick={() => { setMode("in"); setSent(null); }}>← Back to sign in</button>
            )}
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          By continuing you agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy policy</Link>.
        </p>
      </div>
    </div>
  );
}
