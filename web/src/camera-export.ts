import {
  fitOverlayText,
  photoOverlayColors,
  type OcrRegion,
} from "./camera-overlay";
export type ExportRegion = OcrRegion & {
  translation?: { text: string };
  error?: string;
};
export async function renderTranslatedPhoto(
  image: string,
  size: { width: number; height: number },
  regions: readonly ExportRegion[],
  palette: {
    panel: string;
    ink: string;
    accent: string;
    highlight: string;
    font: string;
    direction?: "ltr" | "rtl";
  },
) {
  const original = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not prepare the image."));
    img.src = image;
  });
  const canvas = document.createElement("canvas"),
    context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the image.");
  const fontSize = Math.max(18, Math.min(40, size.width / 35)),
    padding = Math.max(20, size.width * 0.025),
    lineHeight = fontSize * 1.45;
  const measure = (text: string, size: number) => {
    context.font = `${size}px ${palette.font}`;
    return context.measureText(text).width;
  };
  const notes = regions.map((region, index) => {
    const source = fitOverlayText(
      `${index + 1}. ${region.text}`,
      { x0: 0, y0: 0, x1: size.width - padding * 2, y1: 100000 },
      measure,
      [{ x0: 0, y0: 0, x1: size.width, y1: fontSize / 0.9 }],
    ).lines;
    const translated = fitOverlayText(
      region.translation?.text ?? region.error ?? "Not translated yet.",
      { x0: 0, y0: 0, x1: size.width - padding * 2, y1: 100000 },
      measure,
      [{ x0: 0, y0: 0, x1: size.width, y1: fontSize / 0.9 }],
    ).lines;
    return {
      region,
      index,
      source,
      translated,
      height: (source.length + translated.length) * lineHeight + padding * 1.4,
    };
  });
  const legendHeight =
    padding * 2 + lineHeight + notes.reduce((n, r) => n + r.height, 0);
  if (size.height + legendHeight > 30000)
    throw new Error(
      "This download is too tall. Copy the translation text or crop a smaller area.",
    );
  canvas.width = size.width;
  canvas.height = Math.ceil(size.height + legendHeight);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(original, 0, 0, size.width, size.height);
  const colors = await photoOverlayColors(image, regions);
  for (let index = 0; index < regions.length; index++) {
    const r = regions[index],
      b = r.box;
    if (r.translation) {
      const fit = fitOverlayText(r.translation.text, b, measure, r.lines);
      if (fit.size >= 14) {
        context.fillStyle = colors[r.id]?.background ?? "#ffffff";
        context.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        context.save();
        context.beginPath();
        context.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        context.clip();
        context.direction = palette.direction ?? "ltr";
        context.textAlign = palette.direction === "rtl" ? "right" : "left";
        context.fillStyle = colors[r.id]?.foreground ?? "#171717";
        context.font = `${fit.size}px ${palette.font}`;
        fit.lines.forEach((line, i) =>
          context.fillText(
            line,
            palette.direction === "rtl" ? b.x1 - 4 : b.x0 + 4,
            b.y0 + fit.paddingY + fit.size + i * fit.lineHeight,
          ),
        );
        context.restore();
      }
    } else {
      context.strokeStyle = "#a76a17";
      context.lineWidth = 2;
      context.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    }
    const radius = Math.max(10, size.width / 100),
      x = Math.max(radius, Math.min(size.width - radius, b.x0)),
      y = Math.max(radius, Math.min(size.height - radius, b.y0));
    context.fillStyle = r.error ? "#8b5916" : "#8224b5";
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.font = `${radius * 1.1}px ${palette.font}`;
    context.textAlign = "center";
    context.fillStyle = "#ffffff";
    context.fillText(String(index + 1), x, y + radius * 0.36);
  }
  let y = size.height + padding + fontSize;
  context.textAlign = "left";
  context.direction = "ltr";
  context.fillStyle = "#8224b5";
  context.font = `600 ${fontSize}px ${palette.font}`;
  context.fillText("Text & translation", padding, y);
  y += lineHeight + padding * 0.5;
  for (const note of notes) {
    context.fillStyle = "#65566e";
    context.font = `${fontSize}px ${palette.font}`;
    for (const line of note.source) {
      context.fillText(line, padding, y);
      y += lineHeight;
    }
    context.fillStyle = note.region.translation ? "#30223d" : "#9d322b";
    context.font = `600 ${fontSize}px ${palette.font}`;
    context.direction = palette.direction ?? "ltr";
    context.textAlign = palette.direction === "rtl" ? "right" : "left";
    for (const line of note.translated) {
      context.fillText(
        line,
        palette.direction === "rtl" ? size.width - padding : padding,
        y,
      );
      y += lineHeight;
    }
    context.direction = "ltr";
    context.textAlign = "left";
    y += padding * 1.4;
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Could not prepare the image.")),
      "image/png",
    ),
  );
}
