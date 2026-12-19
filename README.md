# Samsora

[Try Samsora](https://hackathon-sweet-treets.vercel.app/) · [Open the scanner](https://hackathon-sweet-treets.vercel.app/scanner.html) · [Play the cookie demo](https://hackathon-sweet-treets.vercel.app/scanner.html?mode=both&sample=cookie)

What does dark chocolate sound like? What would a chewy candy look like in motion? Type a treat name, choose a sample or scan a photo. Samsora uses the same flavor profile to generate a soundscape and an animated illustration in your browser.

![The dark chocolate player pairs a burst of cocoa-colored shards with the Afterimage soundscape, captions and playback controls.](previews/chocolate.png)

## Quick demo

1. On the [homepage](https://hackathon-sweet-treets.vercel.app/), select **Both**, then **Dark chocolate**. Press play and watch the shards burst as the chocolate snaps.
2. Choose **Visuals** and try **Mango mochi** followed by **Strawberry mochi**. Compare the colors and the movement.
3. Open the [scanner](https://hackathon-sweet-treets.vercel.app/scanner.html). Put one treat in the frame and choose **Scan treat**. The first scan downloads about 52 MB. If time or bandwidth is limited, choose a sample instead.

| Mode | Experience |
| --- | --- |
| Sound | A nine-second stereo soundscape with native playback controls, timed captions and a transcript |
| Visuals | A silent 12-second animation with pause, seek and replay |
| Both | One player keeps the animation in sync with the sound, including after a seek |

**Reduce motion** displays a still image. A text description explains the color and shapes, and **Read description aloud** uses the browser's speech service when available.

## Run locally

From the repository root, start a static server with Python 3.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [the homepage](http://127.0.0.1:4173/) or [the scanner](http://127.0.0.1:4173/scanner.html). No package installation or build step is needed. For phone testing, serve the files over HTTPS so browsers can ask for camera permission.

[Desktop preview](previews/desktop.png) · [Mobile preview](previews/mobile.png)

## How the treat gets its color

The input engine returns eight yes/no traits and a separate color. Mango mochi and strawberry mochi can both be sweet and chewy while looking different. The illustration uses the color of the food itself. If you type a color, as in **blue raspberry**, it takes priority over a typical ingredient color. Assorted candy such as Skittles gets a rainbow of accents. **Lime Skittles** gets a green palette.

Open **Adjust flavors and color** to preview a different shade or **Reset color** to recover the estimate. Changing just the color preserves the sound. To keep the correction, select **Save flavors on this device** and then **Apply flavors**.

```js
const treat = await SamsoraSound.analyze('Mango mochi')
// treat.profile contains the eight booleans
// treat.color is '#f2a31d' and treat.colorName is 'mango gold'
const scene = FlavorEngine.create(canvas, {
  ...treat.profile, color: treat.color, seed: treat.seed
}, { accents: treat.accents })
scene.play({ loop: false })
```

## Site structure

- `index.html` lets visitors type a name, try a quick pick or open any sample without leaving the homepage.
- `scanner.html` provides mode selection, name entry, camera and upload. Both pages use `app.js` for results, `treat-player.js` for captions and playback, and `samsora-sound.js` for flavor interpretation, color and synthesis.
- `flavor-engine.js` draws the animation on a 2D canvas. `visual-player.js` handles timing, color previews, reduced motion, descriptions and cleanup.
- `experiences.html` compares the three modes and passes the selected mode to the scanner. `about.html` describes the project mission.
- `contact.html` and `contact.js` prepare a draft in the visitor’s email app. A visible email link also works without the form. There is no form backend.
- `privacy.html` and `terms.html` describe this preview. Review the policy drafts before a public launch, especially if photo processing, hosting, analytics, or contact handling changes.
- `site.js` shares navigation, the footer and icons. `accessibility.js` manages accessibility settings. All pages use `style.css` and relative URLs.

## What works

- Choose an experience directly or use an optional accessibility preset. Display settings include large text, high contrast, and reduced motion.
- Take, retake, or upload a photo. The camera stops after capture and when the preview closes. The preview doesn't send or save photos.
- Select **Scan treat** on the photo preview. Clear matches open the same sound and color effects as the library entry. For uncertain treats the scanner automatically compares your photo against public web photos. Uncheck **Compare with web photos if unsure** on the preview to skip this step. Use **Change treat** to review alternatives or **Enter name instead** to skip recognition.
- Open **Treat library** on the homepage or scanner to browse the seven original arrangements. Search local names and phrases, then choose a match to open the player. **Back to library** restores the search. In Sound mode the same control is called **Sound library**.
- If synthesis or playback fails for an illustrated sample, the player offers its original six-second WAV with matching captions and transcript. These recordings are fixed and do not reflect flavor edits.
- Choose **Hear it**, **See it** or **Explore** to open the player. Playback starts only when you press play. Visuals mode skips sound generation.
- Try **Dark chocolate** for Afterimage, **Licorice** for stretching pulses and **Pepsi** for carbonation. The seven original arrangements are preserved. Other treats use combinations of sweet, tart, bitter, rich, crunchy, creamy, fizzy and chewy. Identical custom profiles share a sound.
- **Adjust flavors** changes the eight yes/no values. Corrections persist only if a visitor selects Save flavors on this device. Enter the same name and select Forget saved flavors to clear a correction. Storage keys start with `samsora:treat:1:`. Accessibility preferences use `samsora-settings`.

## Interpreting unfamiliar treats

The live demo runs on Vercel. The frontend also works on a static host. Name entry uses local aliases and descriptions, plus a browser language model when already available. Typing a name never requests a model download. If the name gives no clues, visitors can select traits or try a description like “sour chewy ribbons”. Sound synthesis and animation always run locally. No audio library or API key is required.

The optional device and server models return `identified`, eight boolean traits and a six-digit `#RRGGBB` color. The server handler returns `{ profile, color }` for a match. The client validates colors and falls back to a local estimate if necessary. An estimate may differ from a particular recipe or brand.

For optional server inference, deploy `api/flavor.js` as a Node 20+ handler with the shared engine one directory above it. Set `OPENAI_API_KEY` only on the server. Optionally set `OPENAI_MODEL`. Set `window.samsora.flavorEndpoint` to `/api/flavor` on both pages before `app.js` runs, preserving any recognition hook. The client sends only the normalized name when local exact matches and device inference have not resolved it. The handler sends that name to OpenAI and caches up to 256 profiles in memory. Review the privacy text and add deployment-level request limits before enabling it in public. The included demo limit is per server process.

## Photo recognition and automatic web search

Center one treat in the square. Only **Scan treat** loads the recognition files (about 52 MB on a cold cache). Serve the entire `assets/vision/` directory from the same site, with JavaScript MIME types for `.mjs` files. This works on a static host with module workers and WebAssembly SIMD. If the browser cannot run the scanner, the visitor can still search the library or type a name.

`scan.mjs` takes a 224 × 224 center crop. A temporary worker compares it with [85 library names](assets/vision/names.json) and unrelated subjects. The score and margins are heuristics, not calibrated probabilities. Mixed plates, small subjects, unusual packaging and treats outside the list can produce wrong matches. Closing or replacing the photo cancels the scan. Your photo and its image vector stay on your device.

For uncertain scans with evidence of a treat, [web-match.mjs](assets/vision/web-match.mjs) queries English Wikipedia’s [search API](https://www.mediawiki.org/wiki/API:Search) using visual descriptions and candidate titles from the model. Results can include article names outside the bundled [search terms](assets/vision/search-terms.json). The worker downloads up to ten Wikimedia thumbnails and compares their image vectors directly with the scan using the same TinyCLIP encoder. Text alone cannot win. A strong visual match opens the result with a link to its source. Close matches appear as choices. Coverage depends on Wikipedia articles and accessible reference photos. No server key or photo upload is needed.

The sound engine receives the matched name first, just like a typed name. This preserves saved flavors and original arrangements. If the name gives no clues, the engine tries the short article description, then the photo traits. The scanner does not fetch article HTML or send the original photo to Wikipedia. Only generated keywords and article titles are used for lookup. The browser needs HTTPS access to `en.wikipedia.org`, `thumb.wikimedia.org` and `upload.wikimedia.org`. Closing the dialog terminates the worker.

When comparison is disabled, unavailable or inconclusive, the scanner tries an already available [multimodal Prompt API](https://developer.chrome.com/docs/ai/prompt-api) session on a 512 × 512 crop. It can suggest names outside the library. If unavailable, the scanner combines independent [form and appearance cues](assets/vision/features.json) from the same TinyCLIP pass to describe the treat and estimate its sensory traits. Saved profiles and exact library entries take priority. Weak evidence leaves the name open for correction. **Search Google Images** opens a text search in a new tab only on request. Only the displayed search terms go into the URL.

The bundled classifier uses [TinyCLIP ViT-40M/32](https://huggingface.co/wkcn/TinyCLIP-ViT-40M-32-Text-19M-LAION400M) and the WASM build of [ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0). See the [model license](assets/vision/TinyCLIP-LICENSE.txt), [runtime license](assets/vision/ort-license.txt) and [notices](assets/vision/ThirdPartyNotices.txt).

To change the label set, edit `tools/build-scanner.py`. Download [the pinned ONNX export](https://huggingface.co/onnx-community/TinyCLIP-ViT-40M-32-Text-19M-LAION400M-ONNX/tree/737108a175dc6c043d9e64cf738baa91a272f7cb) files `onnx/model_int8.onnx` (save as `model.onnx`) and `tokenizer.json` into one temporary directory. In a Python 3.12 environment with numpy, onnx, onnxruntime and tokenizers 1.0.0, run `python tools/build-scanner.py /path/to/directory`. It embeds the text vectors into the image model so the browser can skip the text encoder. Deploy the new model, names, features and search terms together.

## Optional recognition and media override

Define an async function at `window.samsora.getExperience` before `app.js` runs to replace the local scanner. The frontend calls the function only after a user presses **Scan treat** on a reviewed photo or selects a sample. Update the privacy text before using a service that receives photos.

| Input | Meaning |
| --- | --- |
| `photo` | Browser File for a reviewed photo. Absent for samples. |
| `sampleId` | One of `cookie`, `ice-cream`, `cupcake`, or `macaron`. Absent for photos. |
| `mode` | `sound`, `visual`, or `both` |
| `signal` | AbortSignal for cancelling requests when the dialog closes. Pass it to fetch. |

Return an object with a `name` string and, optionally, a six-digit `color` such as `#de4367` to set the base color. A locally saved correction takes precedence. Return null for an unrecognized treat. Throw on request failures to show the retry button.

- `audioUrl` and `audioDescription` for audio and a text alternative
- `visualUrl`, `visualType` (image or video), and `visualDescription` for the visual and its text alternative

Use static images or user-controlled video for visuals. The UI uses native media controls without autoplay. Return only a name to use the built-in generator. A provided media URL takes precedence for that channel. Closing the result stops playback, cancels work and releases temporary media URLs.

## Checks

Run `node tests/scanner.test.mjs` to check recognition labels, photo ranking and rejection of uncertain images.

Run `node tests/sound.test.js` for the offline engine suite. It checks all 256 boolean combinations, the local vocabulary, representative ingredient colors, overrides, saved corrections, carbonation, the original arrangements and simulated device and server AI.

With the local server running, Chrome installed and Playwright available to Node, run the browser tests in a second terminal.

```sh
node tests/site.browser.cjs
node tests/scanner.browser.cjs
```

The site suite checks all seven pages, internal links, keyboard navigation, contact validation, each sample in all three modes, reduced motion, playback and saved color changes. The scanner suite uses a simulated camera, the bundled illustrations and controlled Wikipedia responses to exercise recognition, corrections, opt-out, cancellation and offline fallback. Use `SITE_URL` for a different site root and `SCANNER_URL` for a different scanner page.

Bundled fonts include [Fraunces](assets/fonts/Fraunces-OFL.txt), [Nunito](assets/fonts/Nunito-OFL.txt) and [OpenDyslexic](assets/fonts/OpenDyslexic-LICENSE.txt).
