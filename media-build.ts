import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { frameGroups } from "./src/lib/frame-groups";

// Content-addressed files can stay in the browser cache across unrelated releases.
export function mediaManifest() {
  const root = fileURLToPath(new URL("./public/media/", import.meta.url));
  mkdirSync(join(root, "optimized"), { recursive: true });
  function publish(name: string, bytes: Buffer, ext: string) {
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
    const file = `${name}-${hash}.${ext}`;
    writeFileSync(join(root, "optimized", file), bytes);
    return "/media/optimized/" + file;
  }
  const hero = Object.fromEntries(
    ["hero", "hero-phone"].map((name) => [
      `/media/${name}.mp4`,
      publish(name, readFileSync(join(root, name + ".mp4")), "mp4"),
    ]),
  );
  hero["/media/hero-poster.webp"] = publish(
    "hero-poster",
    readFileSync(join(root, "hero-poster.webp")),
    "webp",
  );
  const packs = frameGroups().map((indices, group) => {
    const frames = indices.map((i) =>
      readFileSync(join(root, "story-frames", String(i + 1).padStart(3, "0") + ".webp")),
    );
    return publish("story-" + group, Buffer.concat(frames), "bin");
  });
  return { hero, packs };
}
