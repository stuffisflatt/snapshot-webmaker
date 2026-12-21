import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { frameGroups, FRAME_COUNT, unpack } from "./frame-groups";

it("keeps every original WebP intact and leaves the first frame separate", async () => {
  const groups = frameGroups();
  expect(groups.flat().sort((a, b) => a - b)).toEqual(
    Array.from({ length: FRAME_COUNT - 1 }, (_, i) => i + 1),
  );
  for (const group of groups) {
    const files = group.map((i) =>
      readFileSync("public/media/story-frames/" + String(i + 1).padStart(3, "0") + ".webp"),
    );
    const bytes = Uint8Array.from(Buffer.concat(files)).buffer;
    const blobs = unpack(bytes, group.length);
    for (const [i, blob] of blobs.entries()) {
      const data = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(blob);
      });
      expect(Buffer.from(data).equals(files[i]!)).toBe(true);
    }
    expect(() => unpack(bytes.slice(0, -1), group.length)).toThrow();
    expect(() => unpack(bytes, group.length + 1)).toThrow();
  }
});
