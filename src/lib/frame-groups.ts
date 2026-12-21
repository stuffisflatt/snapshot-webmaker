export const FRAME_COUNT = 74;

// Frame zero is already the poster. Fill the largest gaps first for fast swipes.
export function frameGroups() {
  const order = [FRAME_COUNT - 1];
  for (let stride = 8; stride >= 1; stride /= 2) {
    for (let i = stride; i < FRAME_COUNT - 1; i += stride === 8 ? 8 : stride * 2) order.push(i);
  }
  const groups: number[][] = [order.splice(0, 10)];
  while (order.length) groups.push(order.splice(0, 13));
  return groups;
}

// Each WebP already carries its exact byte length in the RIFF header.
export function unpack(bytes: ArrayBuffer, count: number) {
  const view = new DataView(bytes);
  const blobs: Blob[] = [];
  let start = 0;
  while (start < bytes.byteLength) {
    if (view.getUint32(start) !== 0x52494646 || view.getUint32(start + 8) !== 0x57454250)
      throw new Error("Invalid WebP header");
    const end = start + 8 + view.getUint32(start + 4, true);
    if (end > bytes.byteLength || end < start + 12) throw new Error("Invalid WebP length");
    blobs.push(new Blob([new Uint8Array(bytes, start, end - start)], { type: "image/webp" }));
    start = end;
  }
  if (blobs.length !== count) throw new Error("Incomplete frame pack");
  return blobs;
}

declare const __MEDIA__: { hero: Record<string, string>; packs: string[] };
export const media: typeof __MEDIA__ =
  typeof __MEDIA__ === "undefined" ? { hero: {}, packs: [] } : __MEDIA__;
