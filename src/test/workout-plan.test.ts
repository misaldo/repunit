import { describe, expect, it } from "vitest";
import { validWorkoutDraft } from "@/lib/workout-plan";

const exercise = { exercise_name: "Bench press", sets: 3, reps: "8-12", rest_seconds: 90 };

describe("workout draft validation", () => {
  it("accepts a complete day", () => {
    expect(validWorkoutDraft("Push day", [exercise])).toBe(true);
  });
  it("rejects empty days and invalid exercise edits", () => {
    expect(validWorkoutDraft("Push day", [])).toBe(false);
    expect(validWorkoutDraft("Push day", [{ ...exercise, sets: 0 }])).toBe(false);
    expect(validWorkoutDraft("Push day", [{ ...exercise, reps: "" }])).toBe(false);
    expect(validWorkoutDraft(" ", [exercise])).toBe(false);
  });
});
