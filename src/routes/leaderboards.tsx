import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/app-shell";
import { SeasonalLeaderboard } from "@/components/seasonal-leaderboard";

export const Route = createFileRoute("/leaderboards")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "TOP — REPUNIT" },
      { name: "description", content: "Seasonal strength rankings for lifters and Crews." },
      { property: "og:title", content: "TOP — REPUNIT" },
      { property: "og:description", content: "Four seasons. One champion." },
    ],
  }),
  component: Boards,
});

function Boards() {
  return (
    <PageShell>
      <SeasonalLeaderboard />
    </PageShell>
  );
}
