import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  fitOverlayText,
  type OcrRegion,
  type ImageBox,
  type OverlayColors,
} from "./camera-overlay";
import { cropBox } from "./camera-image";
import { languageCatalog, type Language } from "./languages";
import { t } from "./i18n";
export type PhotoRegion = OcrRegion & {
  translation?: { text: string; source: string; reviewWarning?: boolean };
  error?: string;
};
export function CameraPhoto({
  image,
  size,
  regions,
  translated,
  selected,
  onSelect,
  colors,
  to,
  selection,
  onSelection,
  selecting = false,
  zoom = false,
}: {
  image: string;
  size: { width: number; height: number };
  regions: PhotoRegion[];
  translated: boolean;
  selected?: string;
  onSelect: (id: string) => void;
  colors: Record<string, OverlayColors>;
  to: Language;
  selection?: ImageBox;
  onSelection?: (box: ImageBox | undefined) => void;
  selecting?: boolean;
  zoom?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null),
    start = useRef<{ x: number; y: number } | undefined>(undefined),
    [scale, setScale] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () =>
      setScale(
        Math.abs(
          el.getScreenCTM()?.a ??
            el.getBoundingClientRect().width / Math.max(1, size.width),
        ),
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [size.width, zoom]);
  const canvas = useRef<CanvasRenderingContext2D | null>(null);
  function measure(text: string, size: number) {
    canvas.current ??= document.createElement("canvas").getContext("2d");
    if (!canvas.current) return text.length * size * 0.6;
    canvas.current.font = `${size}px system-ui,sans-serif`;
    return canvas.current.measureText(text).width;
  }
  function point(event: PointerEvent<SVGSVGElement>) {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse(),
    );
    return { x: p.x, y: p.y };
  }
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${size.width} ${size.height}`}
      className={"camera-photo " + (zoom ? "photo-zoom" : "")}
      role="group"
      aria-label={t(translated ? "Translated photo" : "Original photo")}
      style={
        selecting ? { touchAction: "none", cursor: "crosshair" } : undefined
      }
      onPointerDown={(e) => {
        if (!selecting) return;
        start.current = point(e);
        onSelection?.(undefined);
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!selecting || !start.current) return;
        const end = point(e);
        if (end) onSelection?.(cropBox(start.current, end, size));
      }}
      onPointerUp={() => {
        start.current = undefined;
      }}
      onPointerCancel={() => {
        start.current = undefined;
      }}
    >
      <image href={image} width={size.width} height={size.height} />
      {!selecting &&
        regions.map((r, index) => {
          const b = r.box,
            fit = r.translation
              ? fitOverlayText(r.translation.text, b, measure, r.lines)
              : undefined,
            canOverlay =
              translated &&
              r.translation &&
              fit &&
              fit.size * scale >= 11 &&
              fit.size >=
                Math.min(...r.lines.map((l) => l.y1 - l.y0), b.y1 - b.y0) * 0.5,
            color = colors[r.id] ?? {
              background: "#ffffff",
              foreground: "#171717",
            },
            radius = 8 / Math.max(0.05, scale),
            badgeX = Math.max(radius, Math.min(size.width - radius, b.x0 - radius * 1.5)),
            badgeY = Math.max(radius, Math.min(size.height - radius, b.y0 + Math.min(radius, (b.y1 - b.y0) / 2)));
          return (
            <g
              key={r.id}
              role="button"
              tabIndex={0}
              aria-label={t("Area {number}: {text}", {
                number: index + 1,
                text: r.text,
              })}
              onClick={() => onSelect(r.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(r.id);
                }
              }}
              style={{ cursor: "pointer" }}
            >
              <title>{r.translation?.text ?? r.error ?? r.text}</title>
              {canOverlay ? (
                <g>
                  <rect
                    x={b.x0}
                    y={b.y0}
                    width={b.x1 - b.x0}
                    height={b.y1 - b.y0}
                    fill={color.background}
                  />
                  <text
                    x={
                      languageCatalog[to].direction === "rtl"
                        ? b.x1 - 4
                        : b.x0 + 4
                    }
                    y={b.y0 + fit!.paddingY + fit!.size}
                    direction={languageCatalog[to].direction}
                    textAnchor="start"
                    fontSize={fit!.size}
                    fill={color.foreground}
                    fontFamily="system-ui,sans-serif"
                    lang={to}
                  >
                    {fit!.lines.map((line, i) => (
                      <tspan
                        key={i}
                        x={
                          languageCatalog[to].direction === "rtl"
                            ? b.x1 - 4
                            : b.x0 + 4
                        }
                        dy={i ? fit!.lineHeight : 0}
                      >
                        {line}
                      </tspan>
                    ))}
                  </text>
                </g>
              ) : (
                <rect
                  x={b.x0}
                  y={b.y0}
                  width={b.x1 - b.x0}
                  height={b.y1 - b.y0}
                  fill={r.error ? "#ff8a0022" : "#8224b515"}
                  stroke={r.error ? "#a76a17" : "#8224b5"}
                  strokeWidth={1 / Math.max(0.05, scale)}
                />
              )}
              {selected === r.id && (
                <rect
                  x={b.x0}
                  y={b.y0}
                  width={b.x1 - b.x0}
                  height={b.y1 - b.y0}
                  fill="none"
                  stroke="#8224b5"
                  strokeWidth={2 / Math.max(0.05, scale)}
                />
              )}
              <circle
                cx={badgeX}
                cy={badgeY}
                r={radius}
                fill={r.error ? "#8b5916" : "#8224b5"}
                opacity={0.94}
              />
              <text
                x={badgeX}
                y={badgeY + radius * 0.36}
                textAnchor="middle"
                fill="white"
                fontSize={radius * 1.1}
                fontFamily="system-ui,sans-serif"
              >
                {index + 1}
              </text>
            </g>
          );
        })}
      {selecting && selection && (
        <>
          <path
            d={`M0 0H${size.width}V${size.height}H0Z M${selection.x0} ${selection.y0}V${selection.y1}H${selection.x1}V${selection.y0}Z`}
            fill="black"
            fillOpacity={0.4}
            fillRule="evenodd"
            pointerEvents="none"
          />
          <rect
            x={selection.x0}
            y={selection.y0}
            width={selection.x1 - selection.x0}
            height={selection.y1 - selection.y0}
            fill="none"
            stroke="#ff8a00"
            strokeWidth={2 / Math.max(0.05, scale)}
            pointerEvents="none"
          />
        </>
      )}
    </svg>
  );
}
