import { describe, expect, it } from "vitest";
import { STEP_REST, SCENE_END, storySettle, stepGlide, stepLine } from "./story-scroll";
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

describe("stepGlide", () => {
  const vh = 800;
  const range = 1600;
  const at = (p: number) => vh * 0.5 + p * SCENE_END * range;

  it("starts on 01 when the story's top is at mid-screen and is already moving at the pin", () => {
    expect(stepGlide(-50, vh, range)).toBe(0);
    expect(stepGlide(0, vh, range)).toBe(0);
    expect(stepGlide(vh * 0.5, vh, range)).toBeGreaterThan(0.2);
  });

  it("arrives on 02 and 03 as those steps come to rest, then stays on 03", () => {
    expect(stepGlide(at(VIDEO_MOVES[0][1]), vh, range)).toBeCloseTo(1, 6);
    expect(stepGlide(at(VIDEO_MOVES[1][1]), vh, range)).toBeCloseTo(2, 6);
    expect(stepGlide(at(1), vh, range)).toBe(2);
  });

  it("moves with every bit of scroll (strictly forward until 03)", () => {
    let prev = -1;
    for (let d = 1; d < at(VIDEO_MOVES[1][1]); d += 7) {
      const v = stepGlide(d, vh, range);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
  });
});

describe("stepLine", () => {
  it("fills from mid-screen to the scene's end", () => {
    expect(stepLine(0, 800, 1600)).toBe(0);
    expect(stepLine(400 + SCENE_END * 1600, 800, 1600)).toBe(1);
    expect(stepLine(9999, 800, 1600)).toBe(1);
  });
});
