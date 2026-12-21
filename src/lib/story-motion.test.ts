import { describe, expect, it } from "vitest";
import {
  activeStep,
  barWeight,
  photoRise,
  railProgress,
  rise,
  textProgress,
  textSettled,
  TEXT_SWAP_SECONDS,
  sceneProgress,
  stepLine,
  videoFrame,
  VIDEO_FRAMES,
} from "./story-motion";

describe("scroll-driven video frame", () => {
  it("starts on step 01", () => {
    expect(videoFrame(0)).toEqual(VIDEO_FRAMES[0]);
    expect(stepLine(0, 0, 0).y).toBe(0);
  });
  it("rests on each pose between moves", () => {
    expect(videoFrame(0.48).scale).toBeCloseTo(VIDEO_FRAMES[1].scale);
    expect(videoFrame(0.8).aspect).toBeCloseTo(VIDEO_FRAMES[2].aspect);
    expect(videoFrame(1).scale).toBeCloseTo(VIDEO_FRAMES[3].scale);
  });
  it("has no jump between neighbouring scroll positions", () => {
    for (let p = 0; p < 1; p += 0.01)
      expect(Math.abs(videoFrame(p + 0.01).aspect - videoFrame(p).aspect)).toBeLessThan(0.03);
  });
  it("returns the same frame when scrolling back to a position", () => {
    const frame = videoFrame(0.375);
    videoFrame(0.9);
    expect(videoFrame(0.375)).toEqual(frame);
  });
  it("shows scenes 01, 02 and 03 at their corresponding positions", () => {
    expect([0.25, 0.5, 0.75].map((p) => activeStep(sceneProgress(p)))).toEqual([0, 1, 2]);
  });
});

describe("rise", () => {
  it("starts a full travel away and ends exactly at rest", () => {
    expect(rise(0).y).toBe(1);
    expect(rise(1)).toEqual({ y: 0, scaleX: 1, scaleY: 1, opacity: 1 });
  });

  it("stretches while moving and stays within a subtle ~3%", () => {
    const moving = rise(0.15);
    expect(moving.scaleY).toBeGreaterThan(1);
    expect(moving.scaleX).toBeLessThan(1);
    for (let t = 0; t <= 1; t += 0.02) expect(Math.abs(rise(t).scaleY - 1)).toBeLessThan(0.04);
  });

  it("overshoots a little and squashes as it settles", () => {
    const settling = rise(0.85);
    expect(settling.y).toBeLessThan(0);
    expect(settling.scaleY).toBeLessThan(1);
  });
});

describe("photos", () => {
  it("arrive one after another across the section", () => {
    expect(photoRise(0, 0.2).y).toBe(0);
    expect(photoRise(1, 0.2).y).toBe(1);
    expect(photoRise(2, 0.95).y).toBe(0);
  });
});

describe("step text", () => {
  it("shows one step at a time", () => {
    expect([0, 1, 2].map((s) => stepLine(s, 1, 0.5).y)).toEqual([expect.any(Number), 0, 1.6]);
    expect(stepLine(0, 1, 0.5).y).toBeLessThan(-1.2);
    expect(activeStep(0.1)).toBe(0);
    expect(activeStep(0.5)).toBe(1);
    expect(activeStep(0.9)).toBe(2);
  });

  it("lights one progress bar per step", () => {
    expect([0, 1, 2].map((s) => barWeight(s, 0.5))).toEqual([0, 1, 0]);
  });

  it("drops movement under reduced motion", () => {
    expect(stepLine(1, 0, 0.4, true).y).toBe(0);
    expect(rise(0.3, true)).toMatchObject({ y: 0, scaleY: 1 });
  });
});

describe("frame tabs", () => {
  it("grow from nothing to full in photo order, with a little overshoot on the way", async () => {
    const { frameTab } = await import("./story-motion");
    expect(frameTab(0, 0)).toBe(0);
    expect(frameTab(0, 0.3)).toBe(1);
    expect(frameTab(1, 0.2)).toBe(0);
    expect(Math.max(...Array.from({ length: 50 }, (_, i) => frameTab(0, i / 250)))).toBeGreaterThan(
      1,
    );
  });
});

describe("railProgress", () => {
  it("follows the scroll from empty to full", () => {
    expect(railProgress(0)).toBe(0);
    expect(railProgress(0.5)).toBeCloseTo(0.5);
    expect(railProgress(1)).toBe(1);
    expect(railProgress(1.2)).toBe(1);
  });
  it("moves in whole steps with reduced motion", () => {
    expect(railProgress(0.1, true)).toBeCloseTo(1 / 3);
    expect(railProgress(0.4, true)).toBeCloseTo(2 / 3);
    expect(railProgress(0.9, true)).toBe(1);
  });
});

describe("textProgress", () => {
  const counts = [5, 5, 5];
  it("stays put while the due step is showing", () => {
    expect(textProgress(0.1, 0, counts, 0.016)).toBe(0.1);
  });
  it("starts the hand-over at once and finishes it in about TEXT_SWAP_SECONDS", () => {
    let tp = 0,
      t = 0;
    tp = textProgress(tp, 1, counts, 0.016);
    expect(tp).toBeGreaterThanOrEqual(0.3);
    while (tp < textSettled(1, 5) && t < 5) {
      tp = textProgress(tp, 1, counts, 0.016);
      t += 0.016;
    }
    expect(t).toBeGreaterThan(TEXT_SWAP_SECONDS - 0.05);
    expect(t).toBeLessThan(TEXT_SWAP_SECONDS + 0.05);
  });
  it("plays backward to the earlier step", () => {
    let tp = textSettled(1, 5);
    for (let i = 0; i < 200; i++) tp = textProgress(tp, 0, counts, 0.016);
    expect(tp).toBeLessThan(0.3);
    expect(activeStep(tp)).toBe(0);
  });
  it("jumps straight there with reduced motion", () => {
    expect(textProgress(0, 2, counts, 0.016, true)).toBe(textSettled(2, 5));
  });
});
