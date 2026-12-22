import type { OcrRegion, ImageBox } from "./camera-overlay";
export function splitCameraText(text: string, limit = 500): string[] {
  if (!Number.isInteger(limit) || limit < 2)
    throw new Error("Invalid translation limit.");
  let remaining = text.trim();
  const chunks: string[] = [];
  while (remaining.length > limit) {
    let end = limit;
    // Never break a surrogate pair; prefer a line or sentence, then a word boundary.
    if (/[\uD800-\uDBFF]/.test(remaining[end - 1])) end--;
    const head = remaining.slice(0, end),
      line = head.lastIndexOf("\n"),
      sentence = Math.max(
        head.lastIndexOf(". "),
        head.lastIndexOf("。"),
        head.lastIndexOf("! "),
        head.lastIndexOf("? "),
      ),
      space = head.lastIndexOf(" ");
    const boundary =
      line > limit * 0.25
        ? line + 1
        : sentence > limit * 0.4
          ? sentence + 1
          : space > limit * 0.4
            ? space + 1
            : end;
    const chunk = remaining.slice(0, boundary).trim();
    if (chunk) chunks.push(chunk);
    remaining = remaining.slice(boundary).trimStart();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}
export async function translateCameraText<
  T extends {
    text: string;
    source: string;
    reviewWarning?: boolean;
    personal?: boolean;
  },
>(
  text: string,
  signal: AbortSignal,
  translate: (text: string) => Promise<T>,
  report?: (done: number, total: number) => void,
) {
  const chunks = splitCameraText(text);
  if (!chunks.length)
    throw new Error("Enter text for this area before translating.");
  const results: T[] = [];
  for (let i = 0; i < chunks.length; i++) {
    signal.throwIfAborted();
    report?.(i + 1, chunks.length);
    const result = await translate(chunks[i]);
    signal.throwIfAborted();
    if (!result.text.trim())
      throw new Error(
        "The translation model returned no text. Try this area again.",
      );
    results.push(result);
  }
  return {
    ...results[0],
    text: results.map((r) => r.text).join("\n"),
    source: [...new Set(results.map((r) => r.source))].join(" · "),
    reviewWarning: results.some((r) => r.reviewWarning),
    personal: results.some((r) => r.personal),
  };
}
export function offsetRegions(
  regions: readonly OcrRegion[],
  area: ImageBox,
  prefix: string,
) {
  return regions.map((r, i) => ({
    ...r,
    id: prefix + "-" + i,
    box: {
      x0: r.box.x0 + area.x0,
      y0: r.box.y0 + area.y0,
      x1: r.box.x1 + area.x0,
      y1: r.box.y1 + area.y0,
    },
    lines: r.lines.map((b) => ({
      x0: b.x0 + area.x0,
      y0: b.y0 + area.y0,
      x1: b.x1 + area.x0,
      y1: b.y1 + area.y0,
    })),
  }));
}
export function intersectsArea(a: ImageBox, b: ImageBox) {
  return (
    Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) &&
    Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0)
  );
}
