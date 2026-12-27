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
