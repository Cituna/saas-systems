# Short-video pipeline

Topic in, vertical 1080x1920 MP4 out: hook, script, claims check, storyboard, free local voice, render,
review. Claude writes; a small Python CLI gates every step against attention rules measured on 155 short
videos; Remotion renders; you pick the hook and approve the script.

## What you get

- **`RULES.md`**: eight rules for the first seconds, the middle and the ending, with the measured numbers
  behind them (155 videos measured, 97 labelled, Instagram, TikTok and YouTube, read 1 to 4 Nov 2026), plus
  what drives saves, comments and follows.
- **`video.py`**: the CLI. It refuses a hook without a stake, a question open by 3 s or a familiar first noun.
  It refuses a script that opens on a pronoun, points at a thing by its size, has no "because" or "so", or
  will not fit its length. It refuses any factual sentence without a source line. It refuses to render
  until all of that passes and you have approved. There is no override.
- **`render/`**: one Remotion composition, `Short`, driven entirely by a storyboard JSON: a big object,
  emoji, phone screen, counting number or list per scene, a motion effect per scene, word-timed captions,
  a progress bar, and the voice as Remotion audio. Frame 0 always shows the thing, never a title card.
- **`skill/short-video/SKILL.md`**: the Claude Code skill that walks Claude through the chain.
- **`examples/cold-battery/`**: a finished example, "why your phone battery dies faster in the cold", with
  sources.

## Cost

$0 plus your Claude plan. The voice (Kokoro) runs on your machine with no API key. Remotion is free for
individuals and companies of up to 3 people; larger companies need a Remotion company license (see
`THIRD_PARTY.md`).

## Install

Needs Node.js 18+, Python 3.10+ and curl. Tested on macOS (Apple Silicon) with Node 24 and Python 3.14.

```bash
./install.sh
```

It runs `npm ci` in `render/` and downloads Remotion's headless browser, makes `.venv` with `kokoro-onnx`
and `soundfile`, and downloads the two Kokoro model files (about 350 MB) into `${KOKORO_DIR:-~/.cache/kokoro}`
unless they are already there. Last, it installs the `short-video` skill into `~/.claude/skills` (or
`./.claude/skills` with `--project`), pointing at this folder, so you can ask for a video from any project.
Your videos are made in `projects/` here.

## Make the example video

```bash
python3 video.py example
```

It copies `examples/cold-battery` to `projects/cold-battery` and runs the whole chain. The video lands in
`projects/cold-battery/build/cold-battery.mp4` (about 21 s), with a frame strip at `build/strip.png`.

To prove the whole thing from nothing, `./selftest.sh` copies this folder into an empty temp folder, installs
it there and runs the example. Set `KOKORO_DIR` to a folder that already holds the models to skip their download.

## The chain

Ask Claude for a short ("make a short about why cats knock things off tables"). With the skill installed it
runs these; you can run them yourself too:

| Step | Who | Command |
| --- | --- | --- |
| Brief | Claude | `python3 video.py new <slug> --topic "..."` |
| 3 hooks | Claude writes `hooks.json` | `python3 video.py hooks <slug>` |
| Pick a hook | **you** | `python3 video.py pick <slug> <n>` |
| Script, claims, storyboard | Claude writes `script.txt`, `claims.md`, `storyboard.json` | `python3 video.py check <slug>` |
| Approve | **you** | `python3 video.py approve <slug>` |
| Voice | Kokoro, local | `python3 video.py voice <slug>` |
| Render | Remotion | `python3 video.py render <slug>` |
| Review | Claude reads the strip | `python3 video.py review <slug>` |

Posting is up to you; nothing here uploads anything.

## Honest limits

- **The checks stop known failures; they do not make a video good.** In the study, 9 of the 30 least viewed
  videos followed rules 1 to 3 and still flopped.
- **The claims check finds sentences that look factual** (numbers, comparisons, causes, names, always or
  never) and needs a source line or a reason for each. It cannot tell whether a source really says what the
  script claims. Read the `Says:` lines.
- **Word times are estimated.** Each line's start and end are measured from the voice; words inside a line
  are spread in proportion to their length, so a caption can be a few frames off.
- **Kokoro reads what is written.** It cannot act a feeling; punctuation carries the delivery. English voices
  are the strongest.
- **One look.** The template is drawn graphics, emoji and phone mocks, with no footage, music or sound
  effects. Emoji use the system's emoji font, so they look different on Linux and may be missing there.
- **eSpeak NG, which Kokoro uses for pronunciation, cannot read a data folder whose path is 160 characters or
  longer.** When the venv sits that deep, `video.py` copies that data (about 19 MB) to `~/.cache/kokoro` once.
- **Tested on macOS only** (Apple Silicon, Node 24, Python 3.14). `video.py` re-runs itself under
  `.venv/bin/python`, which is the macOS and Linux layout; on Windows, run it with the venv's Python yourself.
- **Review measures, then you look.** It checks the first sound by 0.5 s, that frame 0 is not empty and that
  something changes in the first second. Whether frame 0 shows the right thing is a judgement on the strip.

## Files

```
RULES.md            the attention rules and the numbers behind them
video.py            the CLI
lib/                opening card, script gate, claims check, Kokoro voice, probing
render/             the Remotion project (Short composition, motion primitives, safe zones)
skill/short-video/  the Claude Code skill
examples/           a finished example project
install.sh          installs Node packages, the venv and the voice model
selftest.sh         installs into an empty temp folder and makes the example video
THIRD_PARTY.md      licenses: Remotion, Kokoro, kokoro-onnx and the rest
```
