import test from "node:test";
import assert from "node:assert/strict";
import {
  splitCameraText,
  translateCameraText,
  offsetRegions,
  intersectsArea,
} from "../src/camera-regions";
import { extractOcrRegions } from "../src/camera-overlay";
test("a menu longer than 500 characters reaches translation as bounded chunks, without losing text", async () => {
  const text = Array.from(
    { length: 30 },
    (_, i) => `Dish ${i + 1}: grilled salmon with dill sauce and vegetables.`,
  ).join("\n");
  const calls: string[] = [];
  const result = await translateCameraText(
    text,
    new AbortController().signal,
    async (part) => {
      calls.push(part);
      return { text: "translated " + part, source: "test translator" };
    },
  );
  assert.ok(calls.length > 1);
  assert.ok(calls.every((c) => c.length <= 500));
  assert.equal(calls.join("").replace(/\s/g, ""), text.replace(/\s/g, ""));
  assert.ok(result.text.includes("Dish 30"));
  assert.equal(result.source, "test translator");
});
test("chunking supports scripts without spaces and keeps surrogate pairs intact", () => {
  for (const text of [
    "文".repeat(1300),
    "😀".repeat(620),
    "one ".repeat(450),
  ]) {
    const parts = splitCameraText(text);
    assert.ok(parts.every((p) => p.length <= 500));
    assert.equal(parts.join("").replace(/\s/g, ""), text.replace(/\s/g, ""));
    assert.ok(
      parts.every(
        (p) => !/[\uD800-\uDBFF]$/.test(p) && !/^[\uDC00-\uDFFF]/.test(p),
      ),
    );
  }
});
test("translation cancellation stops the next chunk and empty model responses are failures", async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(
    translateCameraText(
      "Word ".repeat(250),
      controller.signal,
      async (text) => {
        calls++;
        controller.abort();
        return { text, source: "test" };
      },
    ),
    { name: "AbortError" },
  );
  assert.equal(calls, 1);
  await assert.rejects(
    translateCameraText("Hello", new AbortController().signal, async () => ({
      text: "  ",
      source: "test",
    })),
    /returned no text/,
  );
});
test("two-column OCR menu lines become distinct source areas, not a single full-menu paragraph", () => {
  const b = (x: number, y: number, w = 150) => ({
    x0: x,
    y0: y,
    x1: x + w,
    y1: y + 25,
  });
  const regions = extractOcrRegions([
    {
      paragraphs: [
        {
          text: "STARTERS MAIN COURSE\nSpring Rolls Roast Beef\nFrench Onion Soup Grilled Salmon",
          confidence: 92,
          bbox: { x0: 10, y0: 10, x1: 900, y1: 115 },
          lines: [
            {
              text: "STARTERS MAIN COURSE",
              bbox: b(10, 10, 890),
              words: [
                { text: "STARTERS", bbox: b(10, 10) },
                { text: "MAIN COURSE", bbox: b(600, 10) },
              ],
            },
            {
              text: "Spring Rolls Roast Beef",
              bbox: b(10, 50, 890),
              words: [
                { text: "Spring Rolls", bbox: b(10, 50) },
                { text: "Roast Beef", bbox: b(600, 50) },
              ],
            },
            {
              text: "French Onion Soup Grilled Salmon",
              bbox: b(10, 90, 890),
              words: [
                { text: "French Onion Soup", bbox: b(10, 90) },
                { text: "Grilled Salmon", bbox: b(600, 90) },
              ],
            },
          ],
        },
      ],
    },
  ]);
  assert.equal(regions.length, 6);
  assert.deepEqual(
    regions.map((r) => r.text),
    [
      "STARTERS",
      "MAIN COURSE",
      "Spring Rolls",
      "Roast Beef",
      "French Onion Soup",
      "Grilled Salmon",
    ],
  );
  assert.equal(regions[1].box.x0, 600);
});
test("dense single-column menus split by line; long OCR without line metadata stays available for chunking", () => {
  const lines = Array.from({ length: 12 }, (_, i) => ({
    text: "Menu item " + i,
    bbox: { x0: 10, y0: 30 * i, x1: 300, y1: 30 * i + 20 },
  }));
  const regions = extractOcrRegions([
    {
      paragraphs: [
        {
          text: lines.map((l) => l.text).join("\n"),
          confidence: 90,
          bbox: { x0: 10, y0: 0, x1: 300, y1: 360 },
          lines,
        },
      ],
    },
  ]);
  assert.equal(regions.length, 12);
  const text = "A long paragraph. ".repeat(60);
  assert.equal(
    extractOcrRegions([
      {
        paragraphs: [
          { text, confidence: 80, bbox: { x0: 0, y0: 0, x1: 100, y1: 100 } },
        ],
      },
    ])[0].text,
    text.trim(),
  );
});
test("selected-area OCR maps back into the unchanged full photo coordinates", () => {
  const relative = {
    id: "a",
    text: "Hello",
    confidence: 90,
    box: { x0: 10, y0: 20, x1: 110, y1: 70 },
    lines: [{ x0: 10, y0: 20, x1: 110, y1: 70 }],
  };
  const area = { x0: 300, y0: 200, x1: 600, y1: 500 };
  const absolute = offsetRegions([relative], area, "selection")[0];
  assert.deepEqual(absolute.box, { x0: 310, y0: 220, x1: 410, y1: 270 });
  assert.deepEqual(absolute.lines, [absolute.box]);
  assert.equal(absolute.id, "selection-0");
  assert.ok(intersectsArea(absolute.box, area));
  assert.equal(
    intersectsArea(absolute.box, { x0: 0, y0: 0, x1: 100, y1: 100 }),
    false,
  );
});
