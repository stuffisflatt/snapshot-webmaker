import { VIDEO_MOVES } from "./story-motion";

/** The story's scene ends at 85% of its pinned scroll; the rest holds the last frame. */
export const SCENE_END = 0.85;

/** Scene progress at which each step is fully shown and its frame is at rest (step buttons). */
export const STEP_REST = [0, 0.46, 0.8] as const;

/**
 * Where to glide once scrolling stops: if the frame was left halfway through one of its moves,
 * the nearer end of that move; otherwise null (stay put). Never pins: any new scroll wins.
 */
export function storySettle(p: number): number | null {
  for (const [a, b] of VIDEO_MOVES) {
    if (p > a + 0.004 && p < b - 0.004) return p - a < b - p ? a : b;
  }
  return null;
}

/** Scene progress at which steps 02 and 03 come to rest: the ends of the first two frame moves. */
const ARRIVE = VIDEO_MOVES.slice(0, STEP_REST.length - 1).map(([, b]) => b);

/**
 * Where the step bar's white pill sits, in steps (0 = on 01, 1 = on 02, 2 = on 03), from how far
 * the page has scrolled since the story's top reached mid-screen (`scrolled`, px). Linear in the
 * scroll, so it moves with every bit of scrolling: 01 → 02 between mid-screen and the moment step
 * 02 comes to rest, 02 → 03 until step 03 is at rest, then it stays on 03.
 */
export function stepGlide(scrolled: number, viewport: number, range: number): number {
  const lead = viewport * 0.5;
  const stops = [0, ...ARRIVE.map((p) => lead + p * SCENE_END * range)];
  const d = Math.max(0, scrolled);
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]!;
    const b = stops[i]!;
    if (d < b) return i - 1 + (d - a) / (b - a);
  }
  return stops.length - 1;
}

/** How full the step bar's line is (0 … 1): from the story's top at mid-screen to the scene's end. */
export function stepLine(scrolled: number, viewport: number, range: number): number {
  const total = viewport * 0.5 + SCENE_END * range;
  return Math.min(1, Math.max(0, scrolled / total));
}
