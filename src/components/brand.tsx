import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function Mark({ className }: { className?: string }) {
  return <img src="/repunit-logo.png" alt="REPUNIT emblem" className={cn("repunit-mark h-8 w-8 shrink-0 rounded-lg object-cover", className)} />;
}

export function Wordmark({ className }: { className?: string }) {
  return <Link to="/" className={cn("group flex items-center gap-2.5", className)} aria-label="REPUNIT home"><Mark className="h-9 w-9 transition-transform duration-300 group-hover:scale-110" /><span className="font-heading text-lg font-bold tracking-[0.18em]">REP<span className="text-primary">UNIT</span></span></Link>;
}
