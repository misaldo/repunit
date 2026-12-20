import { createFileRoute, redirect } from "@tanstack/react-router";
import { toast } from "sonner";
import { Mark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async (): Promise<void> => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/leaderboards", replace: true });
  },
  head: () => ({ meta: [
    { title: "Welcome to REPUNIT" },
    { name: "description", content: "Join REPUNIT and compete with your strength Crew." },
  ] }),
  component: Welcome,
});

async function signInWithGoogle() {
  sessionStorage.setItem("post_auth", "/leaderboards");
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/auth` },
  });
  if (error) toast.error("Could not continue with Google. Please try again.");
}

function Welcome() {
  return <main className="flex min-h-[100dvh] flex-col bg-[#080808] px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-8 text-white">
    <div className="flex flex-1 flex-col items-center justify-center gap-8 pb-8 text-center">
      <Mark className="h-32 w-32 rounded-3xl sm:h-40 sm:w-40" />
      <h1 className="text-3xl tracking-tight sm:text-5xl">Welcome to <strong className="font-extrabold">REPUNIT</strong></h1>
    </div>
    <div className="mx-auto w-full max-w-sm space-y-3">
      <Button type="button" variant="hero" className="h-14 w-full rounded-full text-base normal-case tracking-normal" onClick={() => void signInWithGoogle()}>
        Sign in with Google
      </Button>
      <Button asChild variant="outline" className="h-14 w-full rounded-full text-base">
        <a href="/auth?mode=up">Create account</a>
      </Button>
      <Button asChild variant="ghost" className="h-12 w-full rounded-full text-base">
        <a href="/auth">Sign in with email</a>
      </Button>
      <p className="pt-3 text-center text-xs leading-5 text-zinc-400">
        By continuing, you agree to our <a href="/terms" className="text-primary underline">Terms of Service</a> and <a href="/privacy" className="text-primary underline">Privacy Policy</a>.
      </p>
    </div>
  </main>;
}
