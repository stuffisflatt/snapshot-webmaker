import { describe, expect, it } from "vitest";
import { STEP_REST, storySettle, stepTrack } from "./story-scroll";
import { VIDEO_MOVES } from "./story-motion";

describe("storySettle", () => {
  it("leaves the page alone while a step is at rest", () => {
    for (const p of [0, 0.1, 0.19, 0.48, 0.8, 1]) expect(storySettle(p)).toBeNull();
  });

  it("finishes a half-done frame move toward the nearer end", () => {
    expect(storySettle(0.25)).toBe(0.2);
    expect(storySettle(0.4)).toBe(0.44);
    expect(storySettle(0.9)).toBe(0.84);
  });

  it("never asks for another glide once it has landed on a move's end", () => {
    for (const [a, b] of VIDEO_MOVES) {
      expect(storySettle(a)).toBeNull();
      expect(storySettle(b)).toBeNull();
    }
  });

  it("puts every step button on a resting frame", () => {
    for (const p of STEP_REST) expect(storySettle(p)).toBeNull();
  });
});

describe("stepTrack", () => {
  it("rests on each step while its frame is at rest", () => {
    STEP_REST.forEach((p, i) => expect(stepTrack(p)).toBeCloseTo(i, 6));
  });

  it("travels only during the moves between steps and never past the last step", () => {
    expect(stepTrack(0.1)).toBe(0);
    expect(stepTrack(0.32)).toBeGreaterThan(0.4);
    expect(stepTrack(0.32)).toBeLessThan(0.6);
    expect(stepTrack(0.95)).toBe(2);
    expect(stepTrack(1)).toBe(2);
  });

  it("only moves forward as the scroll moves forward", () => {
    let prev = -1;
    for (let p = 0; p <= 1; p += 0.01) {
      const at = stepTrack(p);
      expect(at).toBeGreaterThanOrEqual(prev);
      prev = at;
    }
  });
});
