---
name: short-video
description: Make a vertical short video (Reels, TikTok, Shorts) from a topic with the local pipeline in this folder. Claude writes the hooks, script, claims and storyboard; video.py gates each step against the attention rules, voices it free with Kokoro, renders it with Remotion and reviews the first seconds. The human picks the hook and approves the script before anything renders. Use when the user says make a short, make a reel, short video about, turn this into a video, video for TikTok or Shorts, or run the video pipeline.
---

# Short video

You make one 15 to 30 second vertical video per run. You write four files; `video.py` checks them, and the
human makes two decisions. Every command below runs from the pipeline folder, `{{PIPELINE_DIR}}`
(install.sh writes the path there; if you still see braces, it is the folder that holds `video.py`).
`RULES.md`, `examples/` and `projects/` below are inside that folder.

Read `RULES.md` before you write anything. It holds the eight attention rules, the numbers behind them,
and the vocabulary for the opening card. Look at `examples/cold-battery/` for a finished set of files.

## Before the first run

- `.venv/` and `render/node_modules/` must exist. If not, run `./install.sh` (Node 18+, Python 3.10+).
- If the Kokoro models live somewhere other than `~/.cache/kokoro`, export `KOKORO_DIR` first.
- `python3 video.py example` makes the shipped example end to end. Run it once on a new machine.

## The chain

1. **Brief.** `python3 video.py new <slug> --topic "..." [--seconds 20]`. Ask the user who it is for if the
   topic does not say, and put it in `brief.json` as `audience`.

2. **Hooks.** Write `projects/<slug>/hooks.json` with exactly 3 hooks:
   ```json
   {"hooks": [{"id": 1, "line": "the first spoken sentence", "stake": "personal",
     "open_loop_by_3s": "yes", "open_question": "the question the viewer is left with",
     "first_noun_familiar": "yes", "frame_0": "what is on screen at frame 0"}, ...]}
   ```
   - Rule 1: a stake for the viewer. Rule 2: a question open by 3.0 s, heard in the line itself. Rule 3: the
     first thing named is something the viewer already knows. Mark a field "yes" only when it is true.
   - Run `python3 video.py hooks <slug>` and rewrite until all 3 pass. A failing hook is never shown.
   - Show the human the 3 lines. **They pick.** Then `python3 video.py pick <slug> <n>`.

3. **Script.** Write `projects/<slug>/script.txt`: only the words that will be said, one line per scene.
   - The first line opens with the picked hook, word for word.
   - Each scene makes the problem worse or lands one step of the answer. The first answer comes by about 20 s.
   - End on the story's own last beat: the answer, a twist, or a loop back to the first line. No follow or
     comment ask in the script; that goes in the post caption.
   - Plain words: a stranger hears each line once with no screen. Name the noun before any pronoun. Never
     point at a thing by its size ("three words") without saying the thing.
   - About 150 words a minute out loud; `check` fails a script that will not fit the brief's seconds.

4. **Claims.** Write `projects/<slug>/claims.md`. Every sentence that states a fact gets a heading that
   quotes the script's own words, a `Source:` line with a link, and a `Says:` line with the source's own
   words. A scene or an example gets `## Not a claim: "..."` with a `Why:` line.
   - Open each source and read it before you cite it. Never cite from memory, and never invent a number. If
     no source backs a sentence, change the sentence.

5. **Storyboard.** Write `projects/<slug>/storyboard.json`: one scene per script line, each with the exact
   line, a visual, an fx and a background, plus the `opening` block (rules 4 to 6) and the post `caption`.
   The reference is below and in `examples/cold-battery/storyboard.json`.

6. **Check.** `python3 video.py check <slug>` runs the script gate, the claims check, the storyboard check and
   the opening card. Fix every FAIL by changing the files. There is no override, and never edit `lib/` to
   make a check pass. Read the warnings and fix the ones that are true.

7. **Approval.** Show the human the script, one line per scene with its visual, and the claims with their
   sources. **They approve or ask for changes.** Only after a clear yes: `python3 video.py approve <slug>`.
   Any later edit to `script.txt` or `storyboard.json` needs a new approval.

8. **Voice.** `python3 video.py voice <slug>` reads each line with Kokoro (free, local) into
   `build/voice.wav` and `build/timeline.json`. `python3 video.py voices` lists voices; set `voice` and
   `speed` in `brief.json`.

9. **Render.** `python3 video.py render <slug>`. It refuses unless check passes, the approval is current and
   the voice matches the lines. A 20 s video takes about half a minute on a recent laptop.

10. **Review.** `python3 video.py review <slug>` measures the first sound, frame 0 and the first second, saves
    `build/strip.png` (frames at 0, 0.5, 1, 2 and 3 s) and prints the rules 1 to 8 checklist. Then **Read the
    strip image yourself** and check:
    - frame 0 shows the thing, never a title card;
    - captions are readable and sit inside the safe zones (nothing in the right 180 px or the bottom 320 px);
    - nothing is cut off, overlapping or empty.
    Fix what is ugly in the storyboard, get the change approved, then voice (if lines changed), render and
    review again. Tell the human where the MP4 is. Never post or upload it anywhere yourself.

## Storyboard reference

```json
{
  "style": {"accent": "#FFD84D", "captions": "karaoke"},
  "opening": {
    "frame_0": "what is on screen at frame 0",
    "on_screen_0_1s": "real-footage-of-the-thing",
    "opening": "everyday-object-or-situation",
    "first_answer_by_s": 6,
    "ending": "story-beat",
    "ending_line": "the last line",
    "value": "mechanism",
    "comment_trigger": "asks_viewer",
    "comment_line": "a question about the viewer's own life",
    "follow_promise": "what a viewer would come back for"
  },
  "caption": "the post caption; any follow or comment ask goes here",
  "scenes": [{"line": "...", "visual": {"kind": "ui", "screen": "lock", "battery": 40}, "fx": "push", "bg": "cold"}]
}
```

Visuals (`visual.kind`):
- `emoji`: `emoji`, optional `label`. One big object.
- `object`: `name` battery or thermometer, `from` and `to` (0 to 100), `at_word`, optional `label`.
- `number`: counts `from` to `to` at `at_word`; `prefix`, `suffix`, `decimals`, `label`. Never in scene 1.
- `list`: optional `title`, `items` as strings or `{"text", "icon", "at_word"}`. Never in scene 1.
- `ui`: a phone. `screen` lock (`battery`, `battery_to`, `off_at_word`, `time`, `title`), alert (`title`,
  `body`) or chat (`messages`: `[{"from": "me" | "them", "text"}]`); optional `label`.

`fx`: push, punch, snap, shake, whip, flash, pullout, none. `snap` and `shake` land on `fx_word`. Scene 1
cannot use whip or flash, because both leave frame 0 empty or white. Do not use the same fx twice in a row.

`bg`: dark, cold (with snow), warm, danger, calm.

`at_word`, `fx_word` and `off_at_word` must be words from that scene's line; `check` fails a cue that matches
nothing. Labels and list items are read in a glance: about 6 words at most.

`captions`: `karaoke` (bold, the spoken word lights up) or `premium` (quieter, on a soft scrim).

## Limits to tell the human

- Word times are estimated in proportion to each word's length inside a measured line, so a caption can
  run a few frames early or late. The line boundaries are measured.
- The checks catch known failures. They cannot tell whether the idea is interesting, and the claims check
  cannot tell whether a source really backs a claim: a person reads the `Says:` lines.
