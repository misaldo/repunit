import { describe, expect, it } from "vitest";
import { validateVideo, VIDEO_MAX_BYTES } from "@/lib/lifts";

describe("lift video validation", () => {
  it("accepts supported video formats", () => {
    expect(validateVideo(new File(["video"], "lift.mp4", { type: "video/mp4" }))).toBeNull();
  });

  it("rejects empty and unsupported files", () => {
    expect(validateVideo(new File([], "lift.mp4", { type: "video/mp4" }))).toBeTruthy();
    expect(validateVideo(new File(["image"], "lift.png", { type: "image/png" }))).toBeTruthy();
  });

  it("rejects files above the size limit", () => {
    const file = new File(["video"], "lift.mp4", { type: "video/mp4" });
    Object.defineProperty(file, "size", { value: VIDEO_MAX_BYTES + 1 });
    expect(validateVideo(file)).toBeTruthy();
  });
});
