# Compact navigation and camera translation repair

Local preview: http://127.0.0.1:5173/camera

## What failed

The reported screenshot explicitly shows a pre-translation rejection: OCR had grouped the menu as one area and CameraTranslation rejected it above 500 characters. No translated text existed for the renderer to draw in that case. Two-column menu lines were also joined horizontally, making bad paragraph geometry. Separately, the previous renderer shrank translated text until it fit, which could make the output illegible.

Retry investigation also found that a failed area retry retained its old translation and hid the new error; full-photo Translate again could skip all completed areas. Both are fixed.

## Current behaviour

- Desktop conversation language/mode controls share one 64px row. Phones retain compact wrapping so language names remain readable.
- Header contents and the main desktop frame share the fluid 1700px maximum width and 32–48px internal side spacing; the white header background remains edge to edge.
- OCR word geometry separates wide column gaps; dense menus and oversized paragraphs use positioned line areas. Short wrapped prose stays grouped. Long remaining text is processed in <=500-character chunks, with Unicode boundaries, cancellation and warning/provenance aggregation.
- Original and translated photos sit side by side from 1280px. Smaller views switch original/output; Readable text provides an original-plus-bilingual-results alternative.
- Overlays render only while legible at the displayed scale. Otherwise matching numbered markers link to full readable results. Number markers sit away from the original words. Failed translations are labelled explicitly and missing model resources have an in-app Packs action that preserves the photo.
- Select area performs OCR only on a selected rectangle and maps the resulting boxes back to full-photo coordinates. Crop changes the working photo; Restore returns to the uploaded image. Pointer dragging and editable numeric bounds are supported. Rotate/zoom/re-recognize remain in More, which closes after choosing a tool.
- PNG downloads include numbered bilingual notes so constrained overlays do not hide or truncate the available text.

## Evidence and limits

All **82 app tests**, TypeScript and the production build passed. Added regressions cover oversized menus, surrogate-safe chunks, cancellation, empty model responses, menu columns and selection offsets.

An actual Tesseract browser-worker run recognized the generated two-column menu fixture as **23 areas**, all below the per-call limit. Camera interaction checks passed at 1440px, 1920px and 390px: inline short overlays, readable long-output fallbacks, explicit failed retries, crop/restore, pointer area selection preserving the full photo, PNG download and zero page exceptions. Controlled translation callbacks were used for these rendering/interaction checks; they are not evidence of model translation accuracy.

A separate actual-app check with no model installed proved that an old oversized area now reaches the translation stage and reports a missing-model error instead of the 500-character rejection. Navigating to Packs and back preserved the image.

Navigation checks passed at 1280px, 1440px, 1920px and 390px with no page overflow; desktop header/frame bounds match and conversation style changes work. Screenshots and JSON results are alongside this file. No private user photos or history were used. Physical touch devices, Safari and model quality on the user's exact menu still require user evaluation.

This patch is scoped against the working files as found; unrelated pre-existing changes remain unstaged. No public deployment is claimed.
