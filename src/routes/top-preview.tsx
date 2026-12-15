import { createFileRoute } from "@tanstack/react-router";
import { REPUNITTOPLeaderboard } from "@/components/generated/repunit-top-leaderboard/REPUNITTOPLeaderboard";

export const Route = createFileRoute("/top-preview")({
  component: REPUNITTOPLeaderboard,
});
