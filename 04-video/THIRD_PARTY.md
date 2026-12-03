# Third-party software

This folder ships only its own code. Everything below is downloaded by `install.sh` onto your machine,
under its own license. Read each license yourself before you rely on it: this page is a summary, not legal
advice.

## Remotion (renders the video)

- Packages: `remotion` and `@remotion/cli`, pinned to 4.0.507 in `render/package.json`.
- License: the Remotion License (`render/node_modules/remotion/LICENSE.md` after install). It is not an open
  source license.
- **Free License.** You may use Remotion for free, including commercially, to create videos if you are an
  individual, a for-profit organization with up to 3 employees, a non-profit or not-for-profit organization,
  or evaluating whether Remotion fits and not yet using it commercially.
- **Company License.** Any other organization needs a Company License before using it. Pricing:
  https://www.remotion.pro/license
- The license does not allow copying or modifying Remotion to sell, rent, license or sublicense your own
  derivative of Remotion.
- The license text says it will change slightly in Remotion 5.0. This folder pins 4.0.507.
- Remotion downloads Chrome Headless Shell to render frames, and ships its own ffmpeg and ffprobe, which this
  pipeline uses through `npx remotion ffmpeg` and `npx remotion ffprobe`.

## Kokoro (the voice)

- Model: Kokoro-82M v1.0 by hexgrad, https://huggingface.co/hexgrad/Kokoro-82M
- License: Apache-2.0. The model's weights may be used commercially, so voices made with it can go on
  monetised channels.
- Files: `kokoro-v1.0.onnx` and `voices-v1.0.bin`, downloaded from the kokoro-onnx GitHub releases, tag
  `model-files-v1.0`: https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0

## kokoro-onnx (runs Kokoro locally)

- Package: `kokoro-onnx` 0.4.7 from PyPI, https://github.com/thewh1teagle/kokoro-onnx
- License: MIT.
- Its dependencies, installed by pip into `.venv`:
  - `onnxruntime` (MIT).
  - `phonemizer-fork` 3.3.1, GPL-3.0-or-later.
  - `espeakng-loader`, which ships the eSpeak NG library and its data. eSpeak NG is GPL-3.0-or-later.
    The package states no license of its own in its metadata.
  - `numpy` (BSD-3-Clause) and `colorlog` (MIT).
- These run as separate installed packages on your machine. This folder does not include or modify them.

## Other packages

- `soundfile` 0.14.0 (BSD-3-Clause): writes the voice WAV.
- `react` and `react-dom` 19.2.3 (MIT): Remotion compositions are React components.
- `@fontsource/inter` 5.2.8: the Inter typeface, SIL Open Font License 1.1. Bundled into each render so a
  render needs no network.
- `typescript` (Apache-2.0) and `@types/react` (MIT): development only.

## Sources quoted in the example

`examples/cold-battery/claims.md` quotes short passages from Apple Support, Apple's battery page and
Battery University, with links, to back the example script's claims. Those pages belong to their owners.
