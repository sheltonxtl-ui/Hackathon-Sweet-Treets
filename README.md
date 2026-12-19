# Samsora

A frontend for exploring sweet treats through sound, visuals, or both. Run it from the repository root with Python 3.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [the homepage](http://127.0.0.1:4173/) or [the scanner](http://127.0.0.1:4173/scanner.html). No package installation or build step is needed. For phone testing, serve the files over HTTPS so browsers can ask for camera permission.

[Desktop preview](previews/desktop.png) · [Mobile preview](previews/mobile.png)

## Site structure

- `index.html` lets visitors type a name, try a quick pick or open any sample without leaving the homepage.
- `scanner.html` provides mode selection, name entry, camera and upload. Both pages use `app.js` for results, `treat-player.js` for captions and playback, and `samsora-sound.js` for flavor interpretation and synthesis.
- `experiences.html` compares the three modes and passes the selected mode to the scanner. `about.html` describes the project mission.
- `contact.html` and `contact.js` prepare a draft in the visitor’s email app. A visible email link also works without the form. There is no form backend.
- `privacy.html` and `terms.html` describe this preview. Review the policy drafts before a public launch, especially if photo processing, hosting, analytics, or contact handling changes.
- `site.js` shares navigation, the footer and icons. `accessibility.js` manages accessibility settings. All pages use `style.css` and relative URLs.

## What works

- Choose an experience directly or use an optional accessibility preset. Display settings include large text, high contrast, and reduced motion.
- Take, retake, or upload a photo. The camera stops after capture and when the preview closes. The preview doesn't send or save photos.
- Enter a name or select a sample. For photos, enter the name at review time. Automatic photo recognition requires a separate service.
- Open **Sound library** on the homepage or scanner to browse the seven original arrangements. Search local names and phrases, then choose a match to open the player. **Back to library** restores the search. In Visuals mode the same control is called **Treat library**.
- If synthesis or playback fails for an illustrated sample, the player offers its original six-second WAV with matching captions and transcript. These recordings are fixed and do not reflect flavor edits.
- Choose **Hear it**, then press play. The browser renders nine seconds of stereo audio on demand. Native controls support pause, seeking and replay. Captions follow playback and a transcript stays available. Visuals mode skips sound generation.
- Try **Dark chocolate** for Afterimage, **Licorice** for stretching pulses and **Pepsi** for carbonation. The seven original arrangements are preserved. Other treats use combinations of sweet, tart, bitter, rich, crunchy, creamy, fizzy and chewy. Identical custom profiles share a sound.
- **Adjust flavors** changes the eight yes/no values. Corrections persist only if a visitor selects Save flavors on this device. Enter the same name and select Forget saved flavors to clear a correction. Storage keys start with `samsora:treat:1:`. Accessibility preferences use `samsora-settings`.

## Interpreting unfamiliar treats

The default site runs on a static host such as GitHub Pages. It uses local aliases and descriptions, plus a browser language model when already available. It never requests a model download. If the name gives no clues, visitors can select traits or try a description like “sour chewy ribbons”. Sound synthesis always runs locally. No audio library or API key is required.

For optional server inference, deploy `api/flavor.js` as a Node 20+ handler with the shared engine one directory above it. Set `OPENAI_API_KEY` only on the server. Optionally set `OPENAI_MODEL`. Set `window.samsora.flavorEndpoint` to `/api/flavor` on both pages before `app.js` runs, preserving any recognition hook. The client sends only the normalized name when local exact matches and device inference have not resolved it. The handler sends that name to OpenAI and caches up to 256 profiles in memory. Review the privacy text and add deployment-level request limits before enabling it in public. The included demo limit is per server process.

## Connecting recognition and media

Define an async function at `window.samsora.getExperience` before `app.js` runs. For example, include a deferred script before the deferred app script. The frontend calls the function only after a user presses **Scan treat** on a reviewed photo or selects a sample.

| Input | Meaning |
| --- | --- |
| `photo` | Browser File for a reviewed photo. Absent for samples. |
| `sampleId` | One of `cookie`, `ice-cream`, `cupcake`, or `macaron`. Absent for photos. |
| `mode` | `sound`, `visual`, or `both` |
| `signal` | AbortSignal for cancelling requests when the dialog closes. Pass it to fetch. |

Return an object with a `name` string and the relevant media fields below. Return null for an unrecognized treat. Throw on request failures to show the retry button.

- `audioUrl` and `audioDescription` for audio and a text alternative
- `visualUrl`, `visualType` (image or video), and `visualDescription` for the visual and its text alternative

Use static images or user-controlled video for visuals. The UI uses native media controls without autoplay. Return only a name to use the built-in generator. A provided media URL takes precedence for that channel. Closing the result stops playback, cancels work and releases temporary media URLs.

## Checks

Run `node tests/sound.test.js` for the offline engine suite, including all 256 boolean combinations, carbonation checks, original arrangements, and simulated device and server AI.

Test with keyboard navigation, enlarged text, and high contrast. Check camera denial, invalid uploads, photo review and retake, and each sample in all three experience modes. After connecting a service, check no-match, missing media, retry, and cancellation.

Bundled [Fraunces](assets/fonts/Fraunces-OFL.txt) and [Nunito](assets/fonts/Nunito-OFL.txt) licenses are in the fonts folder.
