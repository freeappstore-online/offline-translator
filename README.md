# Offline Translator

A mobile-first FreeAppStore translator for English, Vietnamese and Simplified Chinese. The interface supports all three languages, with native language names and localized secondary labels. Purple controls, orange accents and reader-facing conversation panels follow the maintainer's design decisions.

## Current features

- **Translate:** editable text or progressive local multilingual voice input; approved complete card/word/pattern lookup runs before OPUS-MT or M2M100. Basic microphone input stays in the same screen. Grey provisional words appear while speaking and may be revised; stopping runs a final full-clip pass and commits normal dark text (light in dark mode). Check the final transcript, then translate.
- **Conversation:** a dedicated `/conversation` route in the bottom menu (short label **Talk**), with **Chat** and **Face to face** styles. Chat shows the original above a larger translation in alternating bubbles, local playback, and one microphone per language. Face to face rotates the upper reader panel and puts each translation on the opposite reader's side, with playback/copy and a microphone in each half. Long translations scroll within their panel. Both styles share the current session turns, progressive grey recognition, final-only automatic translation and speech-marked JSON logs. No reversed keyboard. Settings remains accessible from the top menu.
- **Camera:** choose/take a photo to recognize locally and highlight text on the image. Translation starts automatically and stays anchored on the photo, using card-first lookup and the chosen local model. The toolbar offers Show original, Copy text, Download translation as PNG and Close. Recognition highlights, zoom and optional inline area correction/playback/retry remain available. Camera results do not navigate to a raw-text screen. Translation attempts use the camera-marked JSON log; photos are not uploaded or stored in history. Tesseract.js 6.0.1 supplies paragraph/line geometry. Photo overlays use source-line typography limits, sampled local background colours and contrast-aware text; default translation borders are hidden and text is clipped to its region. PNG export follows the same rules. This is flat background masking, not perspective-aware inpainting; recognition errors and textured backgrounds remain limitations.
- **Cards:** one search and Add card action, with built-in scenarios and private custom collections like playlists. Shared and personal cards appear together; each can belong to several collections. Add from a collection preselects it, and a row’s + button opens assignment directly. Personal creation suggests structures while typing or preserves the full sentence, followed by AI draft/edit/save. Exact lookup remains an explicit opt-in; generated content stays unreviewed. See [PERSONAL_CARDS.md](PERSONAL_CARDS.md).
- **Packs:** searchable language fields, a one-tap recommended full package, and Customise checkboxes preselected from that recommendation on each opening. Total and additional storage update with every checkbox change, counting shared runtimes once and reusing saved resources. Info buttons explain packages, estimates and the provisional policy. Successful installation activates the displayed translation model/pair; custom alternatives and saved-resource management remain available. See [PACKAGE_RECOMMENDATIONS.md](PACKAGE_RECOMMENDATIONS.md): recommendations will be revised through further actual model-capability testing.
- **Settings:** interface language, theme and translation model choice. Both OPUS-MT directions and M2M100 remain available. No account/sign-in is required.

## Offline operation and preparation

Open the app online once and prepare the resources you need from Packs. The service worker caches the app shell. Translation and speech use separate revision-pinned browser caches; camera language data also uses Tesseract's IndexedDB cache. Camera runtime assets are served by this app and cached on demand, rather than added to every initial installation.

Speech prepares the model before opening the microphone; hiding the page during preparation cancels it. During recording, snapshots of up to 20 seconds are re-recognized, with Whisper token callbacks updating the grey draft. This is an incremental adapter around a clip-based model, not a native streaming recognizer. Only one inference runs at a time; snapshots do not queue up, and a final pass may revise earlier words. Slower devices show less frequent updates.

Reopening still creates a WASM runtime, reads/decompresses weights, allocates memory and prepares inference sessions. Saved files avoid the network download, not initialization. A shared live worker reuses its active session between attempts. Switching translation model/direction or OCR language can require another preparation. No large background model download or automatic architecture switch is performed.

Storage quota, memory and eviction depend on the browser/device. Saved status checks required files; OCR also needs a successfully prepared language. Clearing site data removes resources and local records. Cached English OCR passed a worker-network-blocked test; a full cold airplane-mode launch and physical Safari microphone/camera behavior still need device validation.

## Phrase library and approval

Production currently uses `VITE_USE_BUNDLED_DECK=true`: the bundled development deck has **1,024 cards**, including pending drafts. Pending high-risk translations carry a warning in Cards and translation results. The development deck remains usable for testing while review is pending; stored matching does not imply human approval. No automatic match is a guarantee of linguistic accuracy. Independent review remains required, especially medical/allergy content.

The public Hugging Face dataset is `van-nguyen/offline-translator-phrases`; it is separate from the bundled development deck and has not received these pending additions. Set `VITE_HF_DATASET_ID=owner/repository` to choose a public repository. With bundled mode disabled, loading prefers a saved phrase package, then the configured remote dataset, and reports a retryable error if that remote deck is unavailable. No token belongs in the client.

Lookup accepts normalized exact complete phrases, words and explicitly approved pattern variants. Patterns reference stable vocabulary IDs and materialize approved full sentences. Unknown slots, conflicting matches and extended sentences fall through to the selected model. Ranked suggestions are optional user choices and never silently treated as exact matches. See [DATASET_REVIEW.md](DATASET_REVIEW.md) for AI drafting, critic and human-review workflows; generated content does not acquire approval automatically.

## Models and local processing

- OPUS-MT: separate `Xenova/opus-mt-en-vi` and `Xenova/opus-mt-vi-en`, q8.
- M2M100: `Xenova/m2m100_418M`, q8; shared multilingual model.
- Voice: multilingual `Xenova/whisper-tiny`, q8, selected spoken source language, 20-second recording maximum. AudioWorklet captures mono PCM, resampled locally to 16 kHz; raw audio discarded. AudioWorklet support is required for this live input path.
- Camera: Tesseract LSTM with eng/vie/chi_sim trained data. Images up to 20 MB are resized to a maximum 2,400-pixel dimension before recognition.

Transformers.js 4.3.2 runs model inference in single-thread WASM workers. First preparation downloads public weights, not user inputs. Microphone/camera access follows a user action. Permission errors, cancellation, timeouts and interrupted work have recoverable states.

Whisper Tiny made Vietnamese and Chinese errors in synthetic fixture tests. Both translation families made meaning errors, including lost times and an incorrect bill/account translation. They remain experimental choices, not validated quality tiers. See [MODEL_EXPERIMENTS.md](MODEL_EXPERIMENTS.md) and [docs/experiments/2026-11-26.json](docs/experiments/2026-11-26.json).

## Records and evaluation

Packs exports **translation-history.json**, **speech-history.json** and **camera-history.json** separately. Records stay on this browser until explicitly exported; full translation history is not displayed in the product. Saved results are a separate user action.

Translation attempts include UTC timestamp, original/result or error, direction, exact model revision, input method, total time, lookup path, build fingerprint and developer-maintained changes-before-run note. Model preparation and inference timings are separate. Speech/OCR records include their own timings and outcomes; speech also records first-preview delay, preview passes/inference/errors and finalization time. No raw audio/images are logged. Automatic checks flag recognizable time/AM-PM, currency, identifier and negation changes. They are limited checks, not a semantic judge. Agent/native-speaker review of exported batches remains necessary for meaning accuracy.

Update `web/src/build-changes.ts` whenever the pipeline changes. The fingerprint hashes app source, build plugin/config and dependency lock; restart the dev server before comparing builds. Old entries retain their metadata. SDK automatic capture/upload is disabled by the existing SDK logger patch.

## Develop and verify

Use Node 22+ and the pinned pnpm 10.30.3:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm dev
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
fas check
```

`web/tests/` contains deterministic regression tests and opt-in browser smoke pages. Microphone harnesses feed public/synthetic audio and must not be mistaken for physical device recording tests. Test pages/fixtures are not production build inputs. Local review lives at `/review` in Vite development only, passphrase-gated; it is not a public route.

Output is `web/dist/`. Completed, validated updates are pushed to the existing main branch and deployed through the FreeAppStore reusable GitHub workflow, per maintainer preference. Credentials, environment files and user history are excluded from commits. A new-version notice lets the user reload after their current task.

Sources/licenses: [Transformers.js](https://github.com/huggingface/transformers.js) Apache-2.0, [Whisper conversion](https://huggingface.co/Xenova/whisper-tiny) Apache-2.0 model card, [upstream Whisper](https://github.com/openai/whisper) MIT, [Tesseract.js](https://github.com/naptha/tesseract.js) Apache-2.0. Model weights are downloaded from their public source rather than committed here. Platform setup follows [FreeAppStore](https://freeappstore.online/skills.md).

Camera photo adjustments: expand **Adjust photo** to crop a text area or rotate a sideways image. Each adjustment re-runs OCR on the prepared photo; **Restore photo** returns to the initially loaded image. Turn off **Translate automatically after recognition** in Translation settings to inspect OCR first or translate selected areas only. Uncertain OCR highlights are an inspection hint, not a measure of translation accuracy. Selected misread areas can be removed locally.

Multilingual translation: the shared M2M100 model now serves 12 translation languages. Source/target choices are searchable and persisted, with native names and localized language labels. Shared cards and templates retain their real EN/VI/ZH coverage, while personal cards support new languages. See [TRANSLATION_QUALITY.md](TRANSLATION_QUALITY.md) for the distinction between model coverage, runtime checks, AI assessment and human calibration. New language availability is not a claim of measured translation accuracy.

## Quality campaign (2026-12-14)

The scope stays at 12 languages and all 132 directed text pairs via the shared multilingual pack. Camera data now covers the same 12 languages. Voice input offers smaller and larger multilingual recognizers; download size and quality limitations are visible in Packs/Settings. The local workstation’s Evaluation page compares the same audio on both recognizers or OCR against corrected text, and queues a four-case calibration suite for all 132 text directions. See TRANSLATION_QUALITY.md for limitations and promotion gates. No new language is being added and no universal accuracy claim is made.

Language-pair setup: first entry to the app opens an accessible, dismissible dialog with searchable source/target fields. Its primary action opens the matching Packs page without downloading automatically; users can also start Translate directly. The choice is remembered on this browser and can be reopened from Settings → Change language pair. Translate, Talk, Camera, Packs and card creation share the pair. Cards show only built-in or personal translations actually available for that direction, including reverse directions; no unrelated fallback language is substituted. Workstation entry does not show onboarding.
