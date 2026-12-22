import { useWorkspaceSession } from "./workspace-session";
import { languageCatalog, type Language } from "./languages";
import { useEffect, useRef, useState } from "react";
import { type Engine } from "./model-options";
import { LanguagePicker } from "./LanguagePicker";
import { recognizeImage, releaseOcr } from "./ocr-engine";
import { renderTranslatedPhoto } from "./camera-export";
import {
  photoOverlayColors,
  type OverlayColors,
  type OcrRegion,
} from "./camera-overlay";
import { cropBox, transformPhoto } from "./camera-image";
import type { ImageBox } from "./camera-overlay";
import { CameraPhoto } from "./CameraPhoto";
import {
  translateCameraText,
  offsetRegions,
  intersectsArea,
} from "./camera-regions";
import { ReadAloud } from "./ReadAloud";
import { t, languageName } from "./i18n";
import { logOcr } from "./ocr-log";
const control =
  "min-h-11 rounded-xl border border-line bg-paper px-3 py-2 text-sm disabled:opacity-50";
const action =
  "min-h-11 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-on-accent disabled:opacity-50";
function PhotoToolIcon({
  kind,
}: {
  kind: "copy" | "download" | "camera" | "image";
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === "camera" ? (
        <>
          <path d="M3 7h5l2-3h4l2 3h5v13H3z" />
          <circle cx="12" cy="13" r="3" />
        </>
      ) : kind === "image" ? (
        <>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="8" cy="8" r="1" />
          <path d="m3 17 6-6 4 4 3-3 5 5" />
        </>
      ) : kind === "copy" ? (
        <>
          <rect x="8" y="7" width="12" height="14" rx="1" />
          <path d="M16 3H4v14" />
        </>
      ) : (
        <>
          <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
        </>
      )}
    </svg>
  );
}
function SelectionNumber({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number | undefined;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value)),
    ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (document.activeElement !== ref.current)
      setDraft(value === undefined ? "" : String(value));
  }, [value]);
  return (
    <input
      ref={ref}
      type="number"
      min={min}
      max={max}
      aria-label={label}
      value={draft}
      placeholder="—"
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        const number = Number(text);
        if (text && Number.isFinite(number) && number >= min && number <= max)
          onChange(number);
      }}
      onBlur={() => setDraft(value === undefined ? "" : String(value))}
    />
  );
}
type Result = {
  text: string;
  source: string;
  personal?: boolean;
  reviewWarning?: boolean;
};
type Region = OcrRegion & { translation?: Result; error?: string };
export function CameraTranslation({
  onTranslate,
  engine,
  initialPair,
  onPairChange,
  onOpenPacks,
}: {
  onOpenPacks?: () => void;
  initialPair: { from: Language; to: Language };
  onPairChange: (from: Language, to: Language) => void;
  engine: Engine;
  onTranslate: (
    text: string,
    from: Language,
    to: Language,
    engine: Engine,
    signal: AbortSignal,
    report: (status: string) => void,
  ) => Promise<Result>;
}) {
  const [from, setFrom] = useWorkspaceSession<Language>(
      "camera:from",
      initialPair.from,
    ),
    [to, setTo] = useWorkspaceSession<Language>("camera:to", initialPair.to);
  useEffect(() => {
    if (from !== initialPair.from || to !== initialPair.to) {
      request.current?.abort();
      run.current++;
      setBusy(false);
      setProgress(undefined);
      setStatus("");
    }
    if (from !== initialPair.from) {
      setRegions([]);
      setPlainText("");
      setSelected(undefined);
    } else if (to !== initialPair.to) {
      setRegions((previous) =>
        previous.map(
          ({ translation: _translation, error: _error, ...region }) => region,
        ),
      );
    }
    setFrom(initialPair.from);
    setTo(initialPair.to);
  }, [initialPair.from, initialPair.to]);
  const model = engine;
  const [overlayEngine, setOverlayEngine] = useWorkspaceSession<Engine>(
    "camera:overlay-engine",
    engine,
  );
  const [image, setImage] = useWorkspaceSession("camera:image", ""),
    [size, setSize] = useWorkspaceSession("camera:size", {
      width: 0,
      height: 0,
    }),
    [regions, setRegions] = useWorkspaceSession<Region[]>("camera:regions", []),
    [, setPlainText] = useWorkspaceSession("camera:text", ""),
    [status, setStatus] = useState("");
  const [exporting, setExporting] = useState(false);
  const [overlayColors, setOverlayColors] = useState<
    Record<string, OverlayColors>
  >({});
  useEffect(() => {
    let canceled = false;
    setOverlayColors({});
    if (image && regions.length)
      void photoOverlayColors(image, regions)
        .then((colors) => {
          if (!canceled) setOverlayColors(colors);
        })
        .catch(() => {});
    return () => {
      canceled = true;
    };
  }, [image, regions.map((region) => region.id).join(",")]);
  const [setupOpen, setSetupOpen] = useState(false);
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState<number>(),
    [view, setView] = useWorkspaceSession<
      "original" | "recognized" | "translated"
    >("camera:view", "recognized"),
    [zoom, setZoom] = useState(false),
    [selected, setSelected] = useState<string>();
  const [cropping, setCropping] = useState(false),
    [crop, setCrop] = useState<ImageBox>(),
    [autoTranslate, setAutoTranslate] = useWorkspaceSession(
      "camera:auto",
      true,
    );
  const [selectionIntent, setSelectionIntent] = useState<"crop" | "area">(
      "crop",
    ),
    [reading, setReading] = useWorkspaceSession<"photo" | "text">(
      "camera:reading",
      "photo",
    );
  const [originalPhoto, setOriginalPhoto] = useWorkspaceSession<
    { image: string; size: { width: number; height: number } } | undefined
  >("camera:original", undefined);
  const request = useRef<AbortController | null>(null),
    input = useRef<HTMLInputElement>(null),
    photo = useRef<HTMLInputElement>(null),
    run = useRef(0);
  useEffect(
    () => () => {
      run.current++;
      request.current?.abort();
      void releaseOcr();
    },
    [],
  );
  const translated = regions.filter((region) => region.translation).length;
  function clearTranslations() {
    setStatus("Language or model changed. Translate the image again.");
    setRegions((previous) =>
      previous.map(
        ({ translation: _translation, error: _error, ...region }) => region,
      ),
    );
    setView("recognized");
  }
  useEffect(() => {
    if (overlayEngine !== engine) {
      request.current?.abort();
      run.current++;
      setBusy(false);
      clearTranslations();
      setOverlayEngine(engine);
    }
  }, [engine]);
  async function recognize(value = image, area?: ImageBox) {
    request.current?.abort();
    const id = ++run.current,
      controller = new AbortController();
    request.current = controller;
    setBusy(true);
    if (!area) {
      setRegions([]);
      setPlainText("");
    }
    setSelected(undefined);
    setView("recognized");
    setStatus("Preparing camera recognition…");
    setProgress(undefined);
    const timer = window.setTimeout(() => controller.abort(), 180000);
    try {
      const result = await recognizeImage(
        value,
        from,
        controller.signal,
        (message, percent) => {
          if (run.current === id) {
            setStatus(message);
            setProgress(percent);
          }
        },
      );
      if (run.current !== id) return;
      const found = area
        ? offsetRegions(result.regions, area, crypto.randomUUID())
        : result.regions;
      setRegions((previous) =>
        area
          ? [...previous.filter((r) => !intersectsArea(r.box, area)), ...found]
          : found,
      );
      setPlainText(result.text);
      setStatus(
        result.regions.length
          ? autoTranslate
            ? "Text highlighted. Translating on the photo…"
            : "Text highlighted. Tap an area or translate the image."
          : "Could not locate text on the photo. Try a clearer image.",
      );
      logOcr({
        from,
        text: result.text,
        confidence: result.confidence,
        preparationMs: result.preparationMs,
        inferenceMs: result.inferenceMs,
      });
      if (result.regions.length && autoTranslate) {
        clearTimeout(timer);
        // Paint recognition highlights before progressive translation overlays start.
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
        if (run.current !== id || controller.signal.aborted) return;
        await translate(undefined, found);
      }
    } catch (error) {
      if (run.current === id) {
        setStatus(
          controller.signal.aborted
            ? "Camera recognition canceled."
            : "Recognition failed: " +
                (error instanceof Error ? error.message : String(error)),
        );
        logOcr({ from, error: String(error) });
      }
    } finally {
      clearTimeout(timer);
      if (run.current === id) {
        request.current = null;
        setBusy(false);
        setProgress(undefined);
      }
    }
  }
  async function choose(file?: File) {
    if (!file) return;
    if (!/^image\//.test(file.type) || file.size > 20 * 1024 * 1024) {
      setStatus("Choose an image smaller than 20 MB.");
      return;
    }
    request.current?.abort();
    const id = ++run.current;
    setBusy(true);
    setImage("");
    setRegions([]);
    setPlainText("");
    setSelected(undefined);
    setStatus("Preparing image…");
    setSetupOpen(false);
    setZoom(false);
    setCropping(false);
    setCrop(undefined);
    const url = URL.createObjectURL(file);
    try {
      const bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () =>
          reject(new Error("Could not read this image. Try JPG or PNG."));
        img.src = url;
      });
      if (run.current !== id) return;
      const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height)),
        canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not prepare the image.");
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const value = canvas.toDataURL("image/png");
      setImage(value);
      setSize({ width: canvas.width, height: canvas.height });
      setOriginalPhoto({
        image: value,
        size: { width: canvas.width, height: canvas.height },
      });
      await recognize(value);
    } catch (error) {
      if (run.current === id) {
        setStatus(String(error));
        setBusy(false);
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function translate(only?: string, snapshot = regions, repeat = false) {
    request.current?.abort();
    const id = ++run.current,
      controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setView("translated");
    setProgress(undefined);
    const pending = snapshot.filter((region) =>
      only ? region.id === only : repeat || !region.translation,
    );
    let failures = 0;
    try {
      for (let index = 0; index < pending.length; index++) {
        controller.signal.throwIfAborted();
        const region = pending[index];
        setStatus(
          t("Translating area {current} of {total}", {
            current: index + 1,
            total: pending.length,
          }),
        );
        try {
          if (!region.text.trim())
            throw new Error(t("Enter text for this area before translating."));
          const result = await translateCameraText(
            region.text,
            controller.signal,
            (part) =>
              onTranslate(
                part,
                from,
                to,
                model,
                controller.signal,
                (message) => {
                  if (run.current === id) setStatus(message);
                },
              ),
            (part, total) => {
              if (run.current === id)
                setStatus(
                  t("Translating area {current} of {total}", {
                    current: index + 1,
                    total: pending.length,
                  }) + (total > 1 ? " · " + part + "/" + total : ""),
                );
            },
          );
          if (run.current !== id) return;
          controller.signal.throwIfAborted();
          setRegions((previous) =>
            previous.map((item) =>
              item.id === region.id
                ? { ...item, translation: result, error: undefined }
                : item,
            ),
          );
        } catch (error) {
          if (controller.signal.aborted) throw error;
          failures++;
          if (run.current === id)
            setRegions((previous) =>
              previous.map((item) =>
                item.id === region.id
                  ? {
                      ...item,
                      translation: undefined,
                      error:
                        "Translation failed: " +
                        (error instanceof Error
                          ? error.message
                          : String(error)),
                    }
                  : item,
              ),
            );
        }
      }
      if (run.current === id)
        setStatus(
          failures
            ? "Some areas could not be translated. Tap a highlighted area to inspect or retry."
            : "Tap an area to edit.",
        );
    } catch (error) {
      if (run.current === id)
        setStatus(
          controller.signal.aborted
            ? "Translation canceled. Completed areas are kept."
            : String(error),
        );
    } finally {
      if (run.current === id) {
        request.current = null;
        setBusy(false);
        setProgress(undefined);
      }
    }
  }
  function closeImage() {
    run.current++;
    request.current?.abort();
    request.current = null;
    void releaseOcr();
    setImage("");
    setRegions([]);
    setPlainText("");
    setSelected(undefined);
    setStatus("");
    setBusy(false);
    setProgress(undefined);
    setZoom(false);
    setExporting(false);
    setCropping(false);
    setCrop(undefined);
    setOriginalPhoto(undefined);
  }
  async function editPhoto(kind: "rotate" | "crop" | "restore") {
    if (kind === "crop" && !crop) return;
    request.current?.abort();
    const id = ++run.current;
    setBusy(true);
    setStatus("Preparing image…");
    try {
      const result =
        kind === "restore"
          ? originalPhoto
          : await transformPhoto(
              image,
              size,
              kind === "crop" ? crop : undefined,
            );
      if (!result || run.current !== id) return;
      setImage(result.image);
      setSize(result.size);
      setCropping(false);
      setCrop(undefined);
      setZoom(false);
      await recognize(result.image);
    } catch (error) {
      if (run.current === id) {
        setStatus(String(error));
        setBusy(false);
      }
    }
  }
  async function readSelection() {
    if (!crop) return;
    const area = { ...crop };
    setCropping(false);
    setCrop(undefined);
    setBusy(true);
    request.current?.abort();
    const id = ++run.current;
    try {
      const value = await transformPhoto(image, size, area);
      if (run.current !== id) return;
      await recognize(value.image, area);
    } catch (error) {
      if (run.current === id) {
        setBusy(false);
        setStatus(String(error));
      }
    }
  }
  function beginSelection(intent: "crop" | "area") {
    setSelectionIntent(intent);
    setCropping(true);
    setCrop(undefined);
    setZoom(false);
    setSelected(undefined);
  }
  function changeSelection(
    field: "x" | "y" | "width" | "height",
    value: number,
  ) {
    const b = crop ?? { x0: 0, y0: 0, x1: size.width, y1: size.height };
    const x = field === "x" ? value : b.x0,
      y = field === "y" ? value : b.y0,
      width = field === "width" ? value : b.x1 - b.x0,
      height = field === "height" ? value : b.y1 - b.y0;
    setCrop(cropBox({ x, y }, { x: x + width, y: y + height }, size));
  }
  async function copyText() {
    const value = regions
      .filter((region) => region.translation)
      .map((region) => region.translation!.text)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(value);
      setStatus(
        view === "translated" && translated < regions.length
          ? "Copied completed translations. Some areas are not translated yet."
          : "Text copied.",
      );
    } catch {
      setStatus(
        "Could not copy text. Check clipboard permission and try again.",
      );
    }
  }
  async function downloadTranslation() {
    const id = run.current;
    setExporting(true);
    try {
      const style = getComputedStyle(document.documentElement),
        font = getComputedStyle(document.body).fontFamily;
      const blob = await renderTranslatedPhoto(image, size, regions, {
        panel: style.getPropertyValue("--panel").trim(),
        ink: style.getPropertyValue("--ink").trim(),
        accent: style.getPropertyValue("--accent").trim(),
        highlight: style.getPropertyValue("--secondary").trim(),
        font,
        direction: languageCatalog[to].direction,
      });
      if (run.current !== id) return;
      const url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = `translated-photo-${from}-${to}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(
        translated < regions.length
          ? "Downloaded a partial translation. Highlighted areas are not translated yet."
          : "Translated photo downloaded.",
      );
    } catch {
      if (run.current === id)
        setStatus("Could not download the translated photo. Please try again.");
    } finally {
      setExporting(false);
    }
  }
  const failures = regions.filter((r) => r.error).length;
  const missingModel = regions.some(
    (r) =>
      r.error &&
      /download|model.*support|not.*installed|not.*saved|missing.*model/i.test(
        r.error,
      ),
  );
  function selectRegion(id: string) {
    setSelected(id);
    requestAnimationFrame(() =>
      document
        .getElementById("camera-area-" + id)
        ?.scrollIntoView({
          block: "nearest",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        }),
    );
  }
  return (
    <section
      data-image={Boolean(image)}
      className={
        "camera-workspace camera-studio " +
        (cropping ? "is-selecting " : "") +
        (reading === "text" ? "reading-text " : "") +
        (view === "original" ? "mobile-original" : "")
      }
      aria-label={t("Camera translation")}
    >
      <div className="camera-controls">
        <details
          open={!image || setupOpen}
          onToggle={(e) => {
            if (image) setSetupOpen(e.currentTarget.open);
          }}
        >
          <summary className={image ? "camera-setup-summary" : "hidden"}>
            {t("Photo & languages")} · {languageName(from)} → {languageName(to)}
          </summary>
          <div className="camera-setup-content">
            <div className="camera-language-pair">
              <LanguagePicker
                label="Translate from"
                value={from}
                disabled={busy}
                onChange={(value) =>
                  onPairChange(value, value === to ? from : to)
                }
              />
              <span aria-hidden="true">→</span>
              <LanguagePicker
                label="Translate to"
                value={to}
                disabled={busy}
                onChange={(value) =>
                  onPairChange(value === from ? to : from, value)
                }
              />
            </div>
            <input
              ref={input}
              hidden
              tabIndex={-1}
              type="file"
              accept="image/*"
              aria-label={t("Choose photo")}
              onChange={(e) => {
                void choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <input
              ref={photo}
              hidden
              tabIndex={-1}
              type="file"
              accept="image/*"
              capture="environment"
              aria-label={t("Take photo")}
              onChange={(e) => {
                void choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div className="camera-actions">
              <button
                className={action + " inline-flex items-center gap-2"}
                disabled={busy}
                onClick={() => photo.current?.click()}
              >
                <PhotoToolIcon kind="camera" />
                {t("Take photo")}
              </button>
              <button
                className={control + " inline-flex items-center gap-2"}
                disabled={busy}
                onClick={() => input.current?.click()}
              >
                <PhotoToolIcon kind="image" />
                {t("Choose photo")}
              </button>
              <details>
                <summary className="min-h-11 cursor-pointer py-3 text-sm text-muted">
                  ⓘ {t("About camera translation")}
                </summary>
                <p className="max-w-lg text-xs text-muted">
                  {t(
                    "Images stay on this device. Download the camera language once while online.",
                  )}{" "}
                  {t(
                    "Recognition and translation use separate language resources.",
                  )}
                </p>
              </details>
            </div>
          </div>
        </details>
      </div>
      {image && (
        <>
          <div
            className="camera-toolbar"
            role="toolbar"
            aria-label={t("Photo translation tools")}
          >
            <div
              className="camera-view-tabs"
              role="tablist"
              aria-label={t("Translation view")}
            >
              <button
                role="tab"
                aria-selected={reading === "photo"}
                onClick={() => setReading("photo")}
              >
                {t("Photos")}
              </button>
              <button
                role="tab"
                aria-selected={reading === "text"}
                onClick={() => setReading("text")}
              >
                {t("Readable text")}
              </button>
            </div>
            <button
              className={control + " camera-mobile-original"}
              aria-pressed={view === "original"}
              onClick={() =>
                setView(view === "original" ? "translated" : "original")
              }
            >
              {t(view === "original" ? "Show translation" : "Show original")}
            </button>
            <button
              className={control}
              disabled={busy}
              aria-pressed={cropping && selectionIntent === "area"}
              onClick={() => beginSelection("area")}
            >
              {t("Select area")}
            </button>
            <button
              className={control}
              disabled={busy}
              aria-pressed={cropping && selectionIntent === "crop"}
              onClick={() => beginSelection("crop")}
            >
              {t("Crop")}
            </button>
            <details className="camera-more">
              <summary>{t("More")} ⌄</summary>
              <div onClick={event=>{if((event.target as HTMLElement).closest('button'))event.currentTarget.closest('details')?.removeAttribute('open')}}>
                <button
                  className={control}
                  aria-pressed={zoom}
                  onClick={() => setZoom(!zoom)}
                >
                  {t(zoom ? "Fit photo" : "Zoom photo")}
                </button>
                <button
                  className={control}
                  disabled={busy || cropping}
                  onClick={() => void editPhoto("rotate")}
                >
                  {t("Rotate photo")}
                </button>
                <button
                  className={control}
                  disabled={busy || cropping || !originalPhoto}
                  onClick={() => void editPhoto("restore")}
                >
                  {t("Restore photo")}
                </button>
                <button
                  className={control}
                  disabled={busy || cropping}
                  onClick={() => void recognize()}
                >
                  {t("Read text again")}
                </button>
              </div>
            </details>
            <span className="camera-toolbar-spacer" />
            <button
              className={control + " inline-flex items-center gap-2"}
              disabled={!translated}
              onClick={() => void copyText()}
              aria-label={t("Copy translation")}
            >
              <PhotoToolIcon kind="copy" />
              <span className="camera-tool-label">{t("Copy")}</span>
            </button>
            <button
              className={control + " inline-flex items-center gap-2"}
              disabled={busy || exporting || !translated}
              onClick={() => void downloadTranslation()}
              aria-label={t("Download translation")}
            >
              <PhotoToolIcon kind="download" />
              <span className="camera-tool-label">
                {t(exporting ? "Preparing download…" : "Download")}
              </span>
            </button>
            <button
              aria-label={t("Close photo")}
              className={control}
              onClick={closeImage}
            >
              ×
            </button>
          </div>
          {cropping && (
            <section
              className="camera-selection-controls"
              aria-label={t("Image selection")}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">
                  {t(
                    selectionIntent === "crop"
                      ? "Drag to crop the photo."
                      : "Drag over the area to translate. The full photo is kept.",
                  )}
                </p>
                <button
                  className={control}
                  onClick={() => {
                    setCropping(false);
                    setCrop(undefined);
                  }}
                >
                  {t("Cancel")}
                </button>
              </div>
              <div className="camera-selection-fields">
                {(["x", "y", "width", "height"] as const).map((field) => (
                  <label key={field}>
                    {t(
                      { x: "Left", y: "Top", width: "Width", height: "Height" }[
                        field
                      ],
                    )}
                    <SelectionNumber
                      min={field === "width" || field === "height" ? 16 : 0}
                      max={
                        field === "x" || field === "width"
                          ? size.width
                          : size.height
                      }
                      label={t("Selection " + field)}
                      value={
                        crop
                          ? field === "x"
                            ? crop.x0
                            : field === "y"
                              ? crop.y0
                              : field === "width"
                                ? crop.x1 - crop.x0
                                : crop.y1 - crop.y0
                          : undefined
                      }
                      onChange={(value) => changeSelection(field, value)}
                    />
                  </label>
                ))}
                <button
                  className={action}
                  disabled={!crop || busy}
                  onClick={() =>
                    void (selectionIntent === "crop"
                      ? editPhoto("crop")
                      : readSelection())
                  }
                >
                  {t(
                    selectionIntent === "crop"
                      ? "Apply crop"
                      : "Translate selection",
                  )}
                </button>
              </div>
            </section>
          )}
        </>
      )}
      <div className="camera-progress-row" aria-live="polite">
        <div>
          {!!regions.length && (
            <span className="text-xs text-muted">
              {t("Recognized")}: {regions.length} · {t("Translated")}:{" "}
              {translated}
              {failures > 0 ? " · " + t("Failed") + ": " + failures : ""}
            </span>
          )}
          {status && (
            <p role="status" className="text-xs text-muted">
              {t(status)}
              {progress !== undefined ? " " + progress + "%" : ""}
            </p>
          )}
        </div>
        <div className="camera-actions">
          {image && !regions.length && !busy && (
            <button className={action} onClick={() => void recognize()}>
              {t("Read text again")}
            </button>
          )}
          {busy ? (
            <button
              className={control}
              onClick={() => request.current?.abort()}
            >
              {t("Cancel")}
            </button>
          ) : (
            image &&
            !!regions.length && (
              <button
                className={action}
                onClick={() =>
                  void translate(
                    undefined,
                    regions,
                    translated === regions.length,
                  )
                }
              >
                {t(
                  translated === regions.length
                    ? "Translate again"
                    : translated
                      ? "Translate remaining areas"
                      : "Translate image",
                )}
              </button>
            )
          )}
          {missingModel && onOpenPacks && (
            <button className={control} onClick={onOpenPacks}>
              {t("Get translation resources")}
            </button>
          )}
        </div>
      </div>
      {image && (
        <div className="camera-board">
          <figure className="camera-original-pane">
            <figcaption>
              {t("Original")}{" "}
              <span>
                {t(
                  cropping ? "Select on this photo" : "Tap a number to inspect",
                )}
              </span>
            </figcaption>
            <div className="camera-photo-scroll">
              <CameraPhoto
                image={image}
                size={size}
                regions={regions}
                translated={false}
                selected={selected}
                onSelect={selectRegion}
                colors={overlayColors}
                to={to}
                selecting={cropping}
                selection={crop}
                onSelection={setCrop}
                zoom={zoom}
              />
            </div>
          </figure>
          {!cropping && reading === "photo" && (
            <figure className="camera-translated-pane">
              <figcaption>
                {t("Translation")}{" "}
                <span>{t("Small text uses numbered notes below.")}</span>
              </figcaption>
              <div className="camera-photo-scroll">
                <CameraPhoto
                  image={image}
                  size={size}
                  regions={regions}
                  translated={true}
                  selected={selected}
                  onSelect={selectRegion}
                  colors={overlayColors}
                  to={to}
                  zoom={zoom}
                />
              </div>
            </figure>
          )}
          {!cropping && !!regions.length && (
            <section
              className="camera-text-list"
              aria-label={t("Recognized areas and translations")}
            >
              <h3 className="text-sm font-semibold">
                {t("Text & translation")}
              </h3>
              {regions.map((region, index) => (
                <article
                  id={"camera-area-" + region.id}
                  key={region.id}
                  className={
                    "camera-text-row " +
                    (selected === region.id ? "selected" : "")
                  }
                >
                  <button
                    className="camera-area-number"
                    aria-label={t("Select area {number}", {
                      number: index + 1,
                    })}
                    onClick={() =>
                      setSelected(
                        selected === region.id ? undefined : region.id,
                      )
                    }
                  >
                    {index + 1}
                  </button>
                  <div className="camera-area-source">
                    <span className="camera-area-label">
                      {languageCatalog[from].flag} {languageName(from)}
                    </span>
                    {selected === region.id ? (
                      <textarea
                        aria-label={t("Recognized text")}
                        lang={from}
                        dir={languageCatalog[from].direction}
                        disabled={busy}
                        value={region.text}
                        onChange={(e) => {
                          const text = e.target.value;
                          setRegions((previous) =>
                            previous.map((r) =>
                              r.id === region.id
                                ? {
                                    ...r,
                                    text,
                                    translation: undefined,
                                    error: undefined,
                                  }
                                : r,
                            ),
                          );
                          setStatus("Text changed. Translate this area again.");
                        }}
                      />
                    ) : (
                      <p lang={from} dir={languageCatalog[from].direction}>
                        {region.text}
                      </p>
                    )}
                    {region.confidence < 70 && (
                      <p className="text-xs text-warning">
                        {t("Recognition uncertain. Check the original.")}
                      </p>
                    )}
                  </div>
                  <div className="camera-area-translation">
                    <div className="flex items-center justify-between gap-2">
                      <span className="camera-area-label">
                        {languageCatalog[to].flag} {languageName(to)}
                      </span>
                      {region.translation && (
                        <ReadAloud
                          text={region.translation.text}
                          language={to}
                        />
                      )}
                    </div>
                    {region.translation ? (
                      <>
                        <p lang={to} dir={languageCatalog[to].direction}>
                          {region.translation.text}
                        </p>
                        <small className="text-muted">
                          {region.translation.source}
                        </small>
                        {region.translation.reviewWarning && (
                          <p className="text-xs text-warning">
                            {t("High risk · pending human review")}
                          </p>
                        )}
                      </>
                    ) : (
                      <p
                        className={
                          region.error
                            ? "text-sm text-danger"
                            : "text-sm text-muted"
                        }
                      >
                        {region.error ||
                          t(
                            busy
                              ? "Waiting for translation…"
                              : "Not translated yet.",
                          )}
                      </p>
                    )}
                  </div>
                  {selected === region.id && (
                    <div className="camera-area-actions">
                      <button
                        className={action}
                        disabled={busy || !region.text.trim()}
                        onClick={() => void translate(region.id)}
                      >
                        {t(
                          region.translation
                            ? "Translate again"
                            : "Translate area",
                        )}
                      </button>
                      <button
                        className={control}
                        disabled={busy}
                        onClick={() => {
                          setRegions((previous) =>
                            previous.filter((r) => r.id !== region.id),
                          );
                          setSelected(undefined);
                        }}
                      >
                        {t("Remove area")}
                      </button>
                      <button
                        className={control}
                        onClick={() => setSelected(undefined)}
                      >
                        {t("Close")}
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </section>
          )}
        </div>
      )}
      <label className="camera-auto-translate">
        <input
          type="checkbox"
          checked={autoTranslate}
          disabled={busy}
          onChange={(e) => setAutoTranslate(e.target.checked)}
        />
        {t("Translate automatically after recognition")}
      </label>
    </section>
  );
}
