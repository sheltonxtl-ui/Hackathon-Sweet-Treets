# Samsora

A frontend for exploring sweet treats through sound, visuals, or both. Run it from the repository root with Python 3.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [the homepage](http://127.0.0.1:4173/) or [the scanner](http://127.0.0.1:4173/scanner.html). No package installation or build step is needed. For phone testing, serve the files over HTTPS so browsers can ask for camera permission.

[Desktop preview](previews/desktop.png) · [Mobile preview](previews/mobile.png)

## Site structure

- `index.html` introduces the project, explains the three steps, and links directly to sample previews.
- `scanner.html` and `app.js` contain the camera, upload, sample review, and result flows.
- `experiences.html` compares the three modes and passes the selected mode to the scanner. `about.html` describes the project mission.
- `contact.html` and `contact.js` prepare a draft in the visitor’s email app. A visible email link also works without the form. There is no form backend.
- `privacy.html` and `terms.html` describe this preview. Review the policy drafts before a public launch, especially if photo processing, hosting, analytics, or contact handling changes.
- `site.js` shares navigation, the footer, icons, and accessibility preferences across pages. All pages use `style.css` and relative URLs.

## What works

- Choose an experience directly or use an optional accessibility preset. Display settings include large text, high contrast, and reduced motion.
- Take, retake, or upload a photo. The camera stops after capture and when the preview closes. The preview doesn't send or save photos.
- Try the four illustrated samples without a camera. The result view shows the selected channels until the team connects its service. The illustrations are UI assets.
- Preferences are saved in local storage under `samsora-settings`. The stored fields are `mode`, `large`, `contrast`, and `still`.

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

Use static images or user-controlled video for visuals. The UI uses native media controls without autoplay. No recognition model, datasets, or generated sensory effects are included.

## Checks

Test with keyboard navigation, enlarged text, and high contrast. Check camera denial, invalid uploads, photo review and retake, and each sample in all three experience modes. After connecting a service, check no-match, missing media, retry, and cancellation.

Bundled [Fraunces](assets/fonts/Fraunces-OFL.txt) and [Nunito](assets/fonts/Nunito-OFL.txt) licenses are in the fonts folder.
