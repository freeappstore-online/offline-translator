export type ImageBox = { x0: number; y0: number; x1: number; y1: number };
export type OcrRegion = {
  id: string;
  text: string;
  confidence: number;
  box: ImageBox;
  lines: ImageBox[];
};
type Line = {
  bbox: ImageBox;
  text?: string;
  words?: { text: string; bbox: ImageBox }[];
};
type Paragraph = {
  text: string;
  confidence: number;
  bbox: ImageBox;
  lines?: Line[];
};
export function validBox(box?: ImageBox): box is ImageBox {
  return (
    !!box &&
    [box.x0, box.y0, box.x1, box.y1].every(Number.isFinite) &&
    box.x1 > box.x0 &&
    box.y1 > box.y0 &&
    box.x0 >= 0 &&
    box.y0 >= 0
  );
}
export function extractOcrRegions(
  blocks: { paragraphs: Paragraph[] }[] | null,
): OcrRegion[] {
  const result: OcrRegion[] = [];
  const add = (
    text: string,
    box: ImageBox,
    lines: ImageBox[],
    confidence: number,
  ) => {
    if (text.trim() && validBox(box))
      result.push({
        id: "region-" + result.length,
        text: text.trim(),
        box,
        lines,
        confidence,
      });
  };
  const bounds = (lines: Line[]) => ({
    x0: Math.min(...lines.map((l) => l.bbox.x0)),
    y0: Math.min(...lines.map((l) => l.bbox.y0)),
    x1: Math.max(...lines.map((l) => l.bbox.x1)),
    y1: Math.max(...lines.map((l) => l.bbox.y1)),
  });
  for (const paragraph of (blocks ?? []).flatMap((b) => b.paragraphs ?? [])) {
    if (!paragraph.text.trim() || !validBox(paragraph.bbox)) continue;
    let splitColumns = false;
    const source = (paragraph.lines ?? []).filter((l) => validBox(l.bbox));
    const lines = source.flatMap((line) => {
      const words = (line.words ?? []).filter(
          (w) => w.text.trim() && validBox(w.bbox),
        ),
        runs: (typeof words)[] = [];
      for (const word of words) {
        const run = runs.at(-1),
          previous = run?.at(-1);
        const gap = previous ? word.bbox.x0 - previous.bbox.x1 : 0;
        if (
          !previous ||
          gap > Math.max(24, (line.bbox.y1 - line.bbox.y0) * 2.4)
        )
          runs.push([word]);
        else run!.push(word);
      }
      if (runs.length > 1) {
        splitColumns = true;
        return runs.map((run) => ({
          text: run.map((w) => w.text).join(" "),
          bbox: bounds(run.map((w) => ({ bbox: w.bbox }))),
        }));
      }
      return [line];
    });
    // Dense menus and oversized OCR paragraphs become individual, positioned lines.
    // Ordinary short wrapped prose remains a paragraph so its meaning stays intact.
    if (
      (splitColumns || paragraph.text.length > 500 || lines.length >= 6) &&
      lines.length &&
      lines.every((l) => l.text?.trim())
    ) {
      for (const line of lines)
        add(line.text!, line.bbox, [line.bbox], paragraph.confidence);
      continue;
    }
    const groups: Line[][] = [];
    for (const line of lines) {
      const previous = groups.at(-1)?.at(-1);
      if (
        !previous ||
        line.bbox.y0 - previous.bbox.y1 >
          Math.max(
            line.bbox.y1 - line.bbox.y0,
            previous.bbox.y1 - previous.bbox.y0,
          ) *
            1.5
      )
        groups.push([line]);
      else groups.at(-1)!.push(line);
    }
    if (groups.length > 1 && lines.every((l) => l.text?.trim()))
      for (const group of groups)
        add(
          group.map((l) => l.text!.trim()).join(" "),
          bounds(group),
          group.map((l) => l.bbox),
          paragraph.confidence,
        );
    else
      add(
        paragraph.text,
        paragraph.bbox,
        lines.map((l) => l.bbox),
        paragraph.confidence,
      );
  }
  return result;
}
// Geometry uses the resized OCR image coordinates, never viewport coordinates.
export function fitOverlayText(
  text: string,
  box: ImageBox,
  measure: (text: string, size: number) => number,
  sourceLines: readonly ImageBox[] = [],
) {
  const width = Math.max(1, box.x1 - box.x0 - 8),
    height = Math.max(1, box.y1 - box.y0 - 6);
  function wrap(size: number) {
    const lines: string[] = [];
    let line = "";
    for (const word of text.trim().split(/\s+/u)) {
      if (line && measure(line + " " + word, size) > width) {
        lines.push(line);
        line = "";
      }
      if (measure(word, size) > width) {
        for (const character of [...word]) {
          if (line && measure(line + character, size) > width) {
            lines.push(line);
            line = "";
          }
          line += character;
        }
      } else line += (line ? " " : "") + word;
    }
    if (line) lines.push(line);
    return lines;
  }
  const sourceHeights = sourceLines
    .filter(validBox)
    .map((line) => line.y1 - line.y0)
    .sort((a, b) => a - b);
  const sourceHeight = sourceHeights.length
    ? sourceHeights[Math.floor(sourceHeights.length / 2)]
    : height;
  let size = Math.min(120, Math.max(1, sourceHeight * 0.9), height / 1.2),
    lines = wrap(size);
  for (let i = 0; i < 24 && lines.length * size * 1.2 > height; i++) {
    size *= 0.85;
    lines = wrap(size);
  }
  return {
    size,
    lines,
    lineHeight: size * 1.2,
    paddingX: 4,
    paddingY: Math.max(0, (box.y1 - box.y0 - lines.length * size * 1.2) / 2),
  };
}

export type OverlayColors = { background: string; foreground: string };
// Quantized dominant perimeter colour avoids sampling the original glyphs.
export function sampleOverlayColors(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  box: ImageBox,
): OverlayColors {
  const buckets = new Map<
    string,
    { count: number; r: number; g: number; b: number }
  >();
  const add = (x: number, y: number) => {
    x = Math.max(0, Math.min(width - 1, Math.round(x)));
    y = Math.max(0, Math.min(height - 1, Math.round(y)));
    const index = (y * width + x) * 4;
    if (pixels[index + 3] < 128) return;
    const r = pixels[index],
      g = pixels[index + 1],
      b = pixels[index + 2],
      key = [r >> 4, g >> 4, b >> 4].join(",");
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count++;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  };
  for (let i = 0; i <= 32; i++) {
    const f = i / 32;
    add(box.x0 + (box.x1 - box.x0) * f, box.y0 - 2);
    add(box.x0 + (box.x1 - box.x0) * f, box.y1 + 2);
    add(box.x0 - 2, box.y0 + (box.y1 - box.y0) * f);
    add(box.x1 + 2, box.y0 + (box.y1 - box.y0) * f);
  }
  const dominant = [...buckets.values()].sort((a, b) => b.count - a.count)[0];
  if (!dominant) return { background: "#ffffff", foreground: "#171717" };
  const rgb = [dominant.r, dominant.g, dominant.b].map((value) =>
    Math.round(value / dominant.count),
  );
  const luminance = rgb
    .map((value) => {
      const channel = value / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    })
    .reduce(
      (sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index],
      0,
    );
  return {
    background: `rgb(${rgb.join(",")})`,
    foreground: luminance > 0.2 ? "#171717" : "#ffffff",
  };
}
export async function photoOverlayColors(
  image: string,
  regions: readonly OcrRegion[],
): Promise<Record<string, OverlayColors>> {
  const original = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = image;
  });
  const canvas = document.createElement("canvas");
  canvas.width = original.naturalWidth;
  canvas.height = original.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return {};
  context.drawImage(original, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  return Object.fromEntries(
    regions.map((region) => [
      region.id,
      sampleOverlayColors(pixels, canvas.width, canvas.height, region.box),
    ]),
  );
}
