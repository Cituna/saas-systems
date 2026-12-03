#!/usr/bin/env python3
"""The short-video pipeline: topic, hook, script, claims check, storyboard, free local voice, render, review.

    python3 video.py new <slug> --topic "..." [--seconds 20] [--voice af_heart]
    python3 video.py hooks <slug>          check the 3 hooks Claude wrote in hooks.json
    python3 video.py pick <slug> <n>       record the hook the human picked
    python3 video.py check <slug>          script gate, claims check, opening card, storyboard
    python3 video.py approve <slug>        record that the human approved script.txt and storyboard.json
    python3 video.py voice <slug>          Kokoro reads each line: build/voice.wav and build/timeline.json
    python3 video.py render <slug>         refuses unless check passes and the approval is current
    python3 video.py review <slug>         probe the MP4, first sound, frame strip, rules 1 to 8 checklist
    python3 video.py example [name]        run a shipped example from examples/ through the whole chain
    python3 video.py voices                list the Kokoro voices

The rules are in RULES.md. A failing opening never renders, and there is no override.
"""
import argparse
import datetime
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENV = ROOT / ".venv"
# the voice needs the venv install.sh made; re-run under it so `python3 video.py` always works
if (VENV / "bin" / "python").exists() and Path(sys.prefix).resolve() != VENV.resolve():
    os.execv(str(VENV / "bin" / "python"), [str(VENV / "bin" / "python"), str(Path(__file__).resolve()), *sys.argv[1:]])

sys.path.insert(0, str(ROOT))
from lib import claims, opening, script_gate  # noqa: E402

PROJECTS = ROOT / "projects"
RENDER = ROOT / "render"
EXAMPLES = ROOT / "examples"
INPUTS = ("brief.json", "hooks.json", "script.txt", "claims.md", "storyboard.json")
LINE_GAP = 0.12  # silence between lines, on top of the breath Kokoro's trim keeps at each edge
TAIL = 0.6       # matches TAIL_S in render/src/Short.tsx

KINDS = ("emoji", "object", "number", "list", "ui")
FX = ("push", "punch", "snap", "shake", "whip", "flash", "pullout", "none")
BGS = ("dark", "cold", "warm", "danger", "calm")


# ------------------------------------------------------------------ small helpers
def folder_of(slug):
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,60}", slug or ""):
        raise SystemExit(f"slug {slug!r}: use lowercase letters, digits and hyphens")
    return PROJECTS / slug


def read_json(path, what=None):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except ValueError as exc:
        raise SystemExit(f"{what or path}: not valid JSON ({exc})")


def write_json(path, data):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def sha(*parts):
    h = hashlib.sha256()
    for p in parts:
        h.update(p.encode("utf-8") if isinstance(p, str) else p)
        h.update(b"\0")
    return h.hexdigest()[:16]


def report(title, fails, warns=()):
    print(f"\n{title}: {'FAIL' if fails else 'pass'}")
    for f in fails:
        print(f"  FAIL  {f}")
    for w in warns:
        print(f"  warn  {w}")


def picked_hook(doc):
    if not doc:
        return None
    return next((h for h in doc.get("hooks") or [] if isinstance(h, dict) and h.get("id") == doc.get("picked")), None)


# ------------------------------------------------------------------ hooks
REQUIRED_HOOK = ("id", "line", "stake", "open_loop_by_3s", "open_question", "first_noun_familiar")


def hook_problems(doc):
    """(general problems, {id: [fails]})."""
    if doc is None:
        return ["no hooks.json: Claude writes 3 hooks there (see SKILL.md and examples/)"], {}
    hooks = doc.get("hooks")
    if not isinstance(hooks, list) or len(hooks) != 3:
        return [f"hooks.json needs exactly 3 hooks, has {len(hooks) if isinstance(hooks, list) else 0}"], {}
    general, per = [], {}
    ids = [h.get("id") for h in hooks if isinstance(h, dict)]
    if sorted(ids) != [1, 2, 3]:
        general.append(f"hook ids must be 1, 2 and 3, got {ids}")
    for h in hooks:
        fails = [f"missing field {k}" for k in REQUIRED_HOOK if k not in h]
        fails += opening.hook_fails(h)
        line = str(h.get("line") or "")
        if script_gate.PRONOUN_FIRST.match(line) or script_gate.DEMONSTRATIVE_FIRST.match(line):
            fails.append("rule 8: the line opens on a pronoun with no noun before it")
        if script_gate.SIZE_POINT.search(line):
            fails.append("rule 8: the line points at a thing by its size; say the thing")
        if "\u2014" in line:
            fails.append("em dash in a spoken line")
        per[h.get("id")] = fails
    return general, per


def cmd_hooks(a):
    folder = folder_of(a.slug)
    doc = read_json(folder / "hooks.json", "hooks.json")
    general, per = hook_problems(doc)
    for g in general:
        print(f"FAIL  {g}")
    for h in (doc or {}).get("hooks") or []:
        fails = per.get(h.get("id"), [])
        print(f"\n[{h.get('id')}] {'FAIL' if fails else 'pass'}  \"{h.get('line')}\"")
        print(f"     stake {h.get('stake')}, open question by 3 s: {h.get('open_loop_by_3s')} ({h.get('open_question')}), "
              f"familiar first noun: {h.get('first_noun_familiar')}")
        for f in fails:
            print(f"     FAIL  {f}")
    bad = general or any(per.values())
    print("\nA failing hook is never offered. Rewrite it and run hooks again." if bad else
          f"\nAll 3 hooks pass. Show them to the human, then: python3 video.py pick {a.slug} <n>")
    return 1 if bad else 0


def cmd_pick(a):
    folder = folder_of(a.slug)
    doc = read_json(folder / "hooks.json", "hooks.json")
    general, per = hook_problems(doc)
    if general or any(per.values()):
        print("refused: every hook must pass before one is picked (python3 video.py hooks shows why).")
        return 1
    if a.n not in (1, 2, 3):
        raise SystemExit("pick 1, 2 or 3")
    doc["picked"] = a.n
    doc["picked_at"] = datetime.datetime.now().isoformat(timespec="seconds")
    write_json(folder / "hooks.json", doc)
    hook = picked_hook(doc)
    print(f"picked hook {a.n}: \"{hook['line']}\"\nscript.txt must open with that line, word for word.")
    return 0


# ------------------------------------------------------------------ storyboard
def scene_words(line):
    return set(re.findall(r"[a-z0-9%']+", line.lower()))


def storyboard_problems(sb, beats):
    fails, onscreen = [], []
    if not isinstance(sb, dict):
        return ["storyboard.json is missing or not an object"], []
    scenes = sb.get("scenes")
    if not isinstance(scenes, list) or not scenes:
        return ["storyboard.json has no scenes"], []
    lines = [str(s.get("line") or "") for s in scenes]
    if [opening.words(x) for x in lines] != [opening.words(b) for b in beats]:
        fails.append(f"the storyboard's lines must be script.txt's lines, in order ({len(lines)} scenes, {len(beats)} script lines); "
                     "edit the script first, then copy each line into its scene")
    for i, s in enumerate(scenes, 1):
        v = s.get("visual") or {}
        kind = v.get("kind")
        where = f"scene {i}"
        words = scene_words(str(s.get("line") or ""))
        if kind not in KINDS:
            fails.append(f"{where}: visual.kind {kind!r} is not one of {', '.join(KINDS)}")
        elif kind == "emoji" and not v.get("emoji"):
            fails.append(f"{where}: an emoji visual needs emoji")
        elif kind == "object" and v.get("name") not in ("battery", "thermometer"):
            fails.append(f"{where}: object name {v.get('name')!r} is not battery or thermometer (use emoji for anything else)")
        elif kind == "number" and not isinstance(v.get("to"), (int, float)):
            fails.append(f"{where}: a number visual needs a numeric to")
        elif kind == "list" and not v.get("items"):
            fails.append(f"{where}: a list visual needs items")
        elif kind == "ui" and v.get("screen") not in ("lock", "alert", "chat"):
            fails.append(f"{where}: ui screen {v.get('screen')!r} is not lock, alert or chat")
        if s.get("fx") not in (None, *FX):
            fails.append(f"{where}: fx {s.get('fx')!r} is not one of {', '.join(FX)}")
        if s.get("bg") not in (None, *BGS):
            fails.append(f"{where}: bg {s.get('bg')!r} is not one of {', '.join(BGS)}")
        cues = [("fx_word", s.get("fx_word")), ("at_word", v.get("at_word")), ("off_at_word", v.get("off_at_word"))]
        cues += [("list at_word", it.get("at_word")) for it in v.get("items") or [] if isinstance(it, dict)]
        for name, cue in cues:
            if cue and not any(w.startswith(cue.lower()) for w in words):
                fails.append(f"{where}: {name} {cue!r} is not a word in this scene's line, so nothing would land on it")
        for key, cap in (("label", 6), ("title", 6 if kind == "list" else 8), ("body", 12)):
            if v.get(key):
                onscreen.append((f"{where} {key}", v[key], cap))
        for it in v.get("items") or []:
            onscreen.append((f"{where} list item", it if isinstance(it, str) else it.get("text"), 6))
        for m in v.get("messages") or []:
            onscreen.append((f"{where} message", m.get("text"), 14))
    if sb.get("caption"):
        onscreen.append(("post caption", sb["caption"], 0))
    fails += opening.storyboard_fails(sb)
    return fails, onscreen


# ------------------------------------------------------------------ check
def run_check(slug, quiet=False):
    """(fails, warns). Prints each section unless quiet."""
    folder = folder_of(slug)
    out = (lambda *x: None) if quiet else report
    allf, allw = [], []

    def section(title, fails, warns=()):
        out(title, fails, warns)
        allf.extend(f"{title}: {f}" for f in fails)
        allw.extend(f"{title}: {w}" for w in warns)

    brief = read_json(folder / "brief.json", "brief.json")
    if brief is None:
        section("brief", [f"no projects/{slug}/brief.json: run python3 video.py new {slug} --topic \"...\""])
        return allf, allw
    doc = read_json(folder / "hooks.json", "hooks.json")
    general, per = hook_problems(doc)
    hook = picked_hook(doc)
    hook_fails = general + [f"hook {k}: {f}" for k, fs in per.items() for f in fs]
    if not hook_fails and not hook:
        hook_fails.append(f"no hook picked yet: the human picks one, then python3 video.py pick {slug} <n>")
    section("hooks", hook_fails)

    script_path = folder / "script.txt"
    script = script_path.read_text(encoding="utf-8") if script_path.exists() else ""
    if not script.strip():
        section("script", ["no script.txt: Claude writes the spoken words there, one line per scene"])
        return allf, allw
    fails, warns, stats = script_gate.check_script(script, brief.get("seconds"))
    if not quiet:
        print(f"\nscript: {stats.get('sentences')} sentences, {stats.get('words')} words, {stats.get('mean')} words a sentence, "
              f"about {stats.get('seconds_at_150wpm')} s at 150 words a minute")
    section("script gate (rule 8 and plain words)", fails, warns)

    md_path = folder / "claims.md"
    if not md_path.exists():
        section("claims", ["no claims.md: every factual sentence needs a source line there"])
    else:
        fails, warns, _ = claims.check_claims(script, md_path.read_text(encoding="utf-8"))
        section("claims", fails, warns)

    sb = read_json(folder / "storyboard.json", "storyboard.json")
    beats = script_gate.beats(script)
    sb_fails, onscreen = storyboard_problems(sb, beats) if sb is not None else (["no storyboard.json"], [])
    section("storyboard", sb_fails)
    if onscreen:
        f, w = script_gate.check_onscreen(onscreen)
        section("on-screen text", f, w)

    card = {**(hook or {}), **((sb or {}).get("opening") or {})}
    card_f = opening.card_fails(card) if sb is not None else []
    if not hook:
        card_f = [f for f in card_f if not f.startswith(("rule 1", "rule 2", "rule 3", "the hook"))]
        card_f.insert(0, "no picked hook, so rules 1 to 3 cannot be read yet")
    if hook:
        said, opens = opening.words(script), opening.words(hook.get("line"))
        if said[:len(opens)] != opens:
            card_f.append(f"script.txt must open with the picked hook, word for word: \"{hook.get('line')}\" "
                          f"(it opens \"{opening.first_sentence(script)}\")")
    if sb is not None and not (sb.get("opening") or {}):
        card_f.append("storyboard.json has no opening block (frame_0, on_screen_0_1s, opening, ending, ...)")
    section("opening card (rules 1 to 6)", card_f, opening.card_warns(card) if sb is not None else [])
    return allf, allw


def cmd_check(a):
    fails, warns = run_check(a.slug)
    print(f"\n{len(fails)} failure(s), {len(warns)} warning(s).")
    if fails:
        print("Not ready. Fix the failures; there is no override.")
        return 1
    print(f"Ready for the human to approve: show them script.txt and the storyboard, then python3 video.py approve {a.slug}")
    return 0


# ------------------------------------------------------------------ approve
def approval_key(folder):
    return sha((folder / "script.txt").read_text(encoding="utf-8"), (folder / "storyboard.json").read_text(encoding="utf-8"))


def cmd_approve(a, by="human"):
    folder = folder_of(a.slug)
    fails, _ = run_check(a.slug, quiet=True)
    if fails:
        print("refused: check fails, so there is nothing to approve yet:\n  " + "\n  ".join(fails))
        return 1
    hook = picked_hook(read_json(folder / "hooks.json"))
    write_json(folder / "approved.json", {"key": approval_key(folder), "hook": hook.get("line"), "by": by,
                                          "at": datetime.datetime.now().isoformat(timespec="seconds")})
    print(f"approved by {by}. Any edit to script.txt or storyboard.json needs a new approval.")
    return 0


# ------------------------------------------------------------------ voice
def lines_key(lines, voice, speed):
    return sha(json.dumps(lines, ensure_ascii=False), voice, str(speed))


def cmd_voice(a):
    import numpy as np
    import soundfile
    from lib import kokoro
    folder = folder_of(a.slug)
    brief = read_json(folder / "brief.json") or {}
    sb = read_json(folder / "storyboard.json", "storyboard.json")
    if not sb or not sb.get("scenes"):
        raise SystemExit("no storyboard.json with scenes: the voice reads each scene's line")
    lines = [str(s.get("line") or "").strip() for s in sb["scenes"]]
    voice = a.voice or brief.get("voice") or "af_heart"
    speed = float(a.speed or brief.get("speed") or 1.0)
    print(f"Kokoro {voice} at speed {speed}, {len(lines)} lines (local, free)")
    gap = np.zeros(int(LINE_GAP * kokoro.RATE), np.float32)
    pieces, out, t = [], [], 0.0
    for i, text in enumerate(lines):
        samples = kokoro.speak(text, voice, speed)
        start, end = t, t + len(samples) / kokoro.RATE
        s0, s1 = kokoro.speech_span(samples)
        out.append({"i": i, "text": text, "start": round(start + s0, 3), "end": round(start + s1, 3),
                    "words": kokoro.estimate_words(text, start + s0, start + s1)})
        print(f"  {i + 1}. {start + s0:6.2f} to {start + s1:6.2f} s  {text}")
        pieces += [samples, gap]
        t = end + LINE_GAP
    audio = np.concatenate(pieces[:-1])
    build = folder / "build"
    build.mkdir(parents=True, exist_ok=True)
    soundfile.write(str(build / "voice.wav"), audio, kokoro.RATE, subtype="PCM_16")
    duration = round(len(audio) / kokoro.RATE, 3)
    write_json(build / "timeline.json", {"duration": duration, "audio": "voice.wav", "voice": voice, "speed": speed,
                                         "sample_rate": kokoro.RATE, "words_estimated": True,
                                         "key": lines_key(lines, voice, speed), "lines": out})
    print(f"build/voice.wav: {duration:.1f} s. Word times are a proportional estimate inside each line.")
    target = brief.get("seconds")
    if target and duration > target * 1.15:
        print(f"warn  {duration:.0f} s against a {target} s target: cut words, never speed the voice past a natural pace")
    return 0


# ------------------------------------------------------------------ render
def render_refusals(slug):
    folder = folder_of(slug)
    fails, _ = run_check(slug, quiet=True)
    if fails:
        return ["check fails (no override):", *fails]
    approved = read_json(folder / "approved.json")
    if not approved:
        return [f"the human has not approved this script and storyboard: show them, then python3 video.py approve {slug}"]
    if approved.get("key") != approval_key(folder):
        return [f"script.txt or storyboard.json changed after approval: show the human again, then python3 video.py approve {slug}"]
    tl = read_json(folder / "build" / "timeline.json")
    sb = read_json(folder / "storyboard.json")
    lines = [str(s.get("line") or "").strip() for s in sb["scenes"]]
    if not tl:
        return [f"no voice yet: python3 video.py voice {slug}"]
    if tl.get("key") != lines_key(lines, tl.get("voice"), tl.get("speed")):
        return [f"the voice is older than the storyboard's lines: python3 video.py voice {slug}"]
    if not (RENDER / "node_modules" / "remotion").exists():
        return ["Remotion is not installed: run ./install.sh"]
    return []


def cmd_render(a):
    folder = folder_of(a.slug)
    refusals = render_refusals(a.slug)
    if refusals:
        print("refused:\n  " + "\n  ".join(refusals))
        return 1
    build = folder / "build"
    props = build / "props.json"
    write_json(props, {"storyboard": read_json(folder / "storyboard.json"), "timeline": read_json(build / "timeline.json")})
    out = build / f"{a.slug}.mp4"
    cmd = ["npx", "--no-install", "remotion", "render", "src/index.ts", "Short", str(out), f"--props={props}",
           f"--public-dir={build}", "--timeout=120000"]
    # Fewer render tabs on a slow or busy machine: VIDEO_CONCURRENCY=2 (or 50%).
    if os.environ.get("VIDEO_CONCURRENCY"):
        cmd.append(f"--concurrency={os.environ['VIDEO_CONCURRENCY']}")
    print("rendering:", " ".join(cmd[3:5]), "...")
    r = subprocess.run(cmd, cwd=RENDER)
    if r.returncode or not out.exists():
        print("render failed")
        return 1
    print(f"\n{out}\nNext: python3 video.py review {a.slug}")
    return 0


# ------------------------------------------------------------------ review
def cmd_review(a):
    from lib import media
    folder = folder_of(a.slug)
    build = folder / "build"
    mp4 = build / f"{a.slug}.mp4"
    if not mp4.exists():
        raise SystemExit(f"no render at {mp4}: python3 video.py render {a.slug}")
    tl = read_json(build / "timeline.json") or {}
    sb = read_json(folder / "storyboard.json") or {}
    hook = picked_hook(read_json(folder / "hooks.json")) or {}
    card = {**hook, **(sb.get("opening") or {})}
    info = media.probe(RENDER, mp4)
    levels = media.audio_levels(RENDER, mp4)
    onset = media.first_sound(levels)
    strip_png = build / "strip.png"
    frames = media.strip(RENDER, mp4, strip_png)
    fails, warns = [], []

    if (info["width"], info["height"]) != (1080, 1920) or round(info["fps"]) != 30:
        fails.append(f"format is {info['width']}x{info['height']} at {info['fps']:g} fps, not 1080x1920 at 30")
    if not info["audio"]:
        fails.append("the render has no audio stream")
    if onset is None or onset > 0.5:
        fails.append(f"first sound at {onset} s; the first word should land within 0.5 s (in the study, first words landed at about 0.07 s)")
    expected = (tl.get("duration") or 0) + TAIL
    if expected and abs(info["duration"] - expected) > 1.0:
        warns.append(f"duration {info['duration']:.1f} s, but the voice timeline says about {expected:.1f} s")
    f0, f05, f1 = frames.get(0), frames.get(0.5), frames.get(1)
    spread = float(media.luma(f0).std()) if f0 is not None else 0.0
    change = max(float(abs(media.luma(f).astype(float) - media.luma(f0)).mean()) for f in (f05, f1) if f is not None) if f0 is not None and (f05 is not None or f1 is not None) else 0.0
    if f0 is None:
        fails.append("could not read frame 0")
    elif spread < 8:
        fails.append(f"frame 0 is flat or empty (brightness spread {spread:.1f}); it must show the thing")
    if f0 is not None and change < 1.0:
        fails.append(f"nothing changes on screen in the first second (mean change {change:.2f})")

    lines = tl.get("lines") or []
    first_words = lines[0]["words"] if lines else []
    first_sentence = opening.first_sentence(lines[0]["text"]) if lines else ""
    n = len(first_sentence.split())
    sentence_end = first_words[n - 1]["end"] if first_words and n <= len(first_words) else None
    scene_starts = [0.0] + [ln["start"] for ln in lines[1:]]
    longest = max((b - a for a, b in zip(scene_starts, scene_starts[1:] + [tl.get("duration", 0)])), default=0)

    print(f"{mp4}\n  {info['duration']:.2f} s, {info['width']}x{info['height']}, {info['fps']:g} fps, video {info['video_codec']}, "
          f"audio {info['audio_codec']}")
    print(f"  first sound {onset} s (measured), first word about {first_words[0]['start'] if first_words else None} s (timeline)")
    print(f"  frame 0 brightness spread {spread:.1f}, change in the first second {change:.2f}")
    print(f"  strip: {strip_png}  (left to right: 0, 0.5, 1, 2, 3 s)")

    def row(n, status, text):
        print(f"  {n}. [{status}] {text}")

    print("\nRules 1 to 8 (RULES.md). CHECKED is measured or gated; LOOK means read the strip and the script as a stranger.")
    row(1, "CHECKED" if hook.get("stake") not in opening.NO_STAKE else "FAIL", f"stake in the first sentence: {hook.get('stake')}. LOOK: is it the viewer's own thing?")
    if sentence_end is None:
        row(2, "LOOK", "open question by 3.0 s: no word times to measure")
    else:
        status = "CHECKED" if sentence_end <= 3.0 else "WARN"
        if status == "WARN":
            warns.append(f"rule 2: the first sentence ends at about {sentence_end:.1f} s; the open question should be heard by 3.0 s")
        row(2, status, f"the first sentence ends at about {sentence_end:.1f} s; open question: {hook.get('open_question')}")
    row(3, "LOOK", f"familiar first noun (card says {hook.get('first_noun_familiar')}): would a stranger know the first thing named?")
    row(4, "FAIL" if (f0 is None or spread < 8) else "LOOK", f"frame 0 shows the thing: {card.get('frame_0')}. LOOK at the 0 s tile: a thing, never a title card")
    row(5, "LOOK", f"open in a situation (card: {card.get('opening')})")
    row(6, "CHECKED", f"ends on the story's own beat, no ask in the last line: \"{lines[-1]['text'] if lines else ''}\"")
    row(7, "LOOK", f"escalation: the longest scene runs {longest:.1f} s; first answer by about {card.get('first_answer_by_s')} s (aim for about 20). "
                   "Does each scene make the problem worse or land one step of the answer?")
    row(8, "CHECKED", "plain words: the script gate passed before render. LOOK: does every caption make sense heard once?")
    print("\nAlso LOOK: captions readable and inside the safe zones, nothing important in the right 180 px or bottom 320 px.")

    for f in fails:
        print(f"FAIL  {f}")
    for w in warns:
        print(f"warn  {w}")
    write_json(build / "review.json", {"file": mp4.name, **info, "first_sound_s": onset, "frame0_spread": round(spread, 1),
                                       "change_first_1s": round(change, 2), "first_sentence_end_s": sentence_end,
                                       "longest_scene_s": round(longest, 2), "fails": fails, "warns": warns})
    print(f"\n{'review FAILED' if fails else 'review passed the measurable checks'}. Read {strip_png} before calling it done.")
    return 1 if fails else 0


# ------------------------------------------------------------------ example, voices, new
def cmd_example(a):
    src = EXAMPLES / a.name
    if not src.is_dir():
        raise SystemExit(f"no example {a.name!r} in examples/ ({', '.join(p.name for p in EXAMPLES.iterdir() if p.is_dir())})")
    dest = folder_of(a.name)
    dest.mkdir(parents=True, exist_ok=True)
    for name in INPUTS:
        shutil.copyfile(src / name, dest / name)
    print(f"copied examples/{a.name} to projects/{a.name}")
    ns = argparse.Namespace(slug=a.name, n=1, voice=None, speed=None)
    steps = [("hooks", cmd_hooks), ("pick", cmd_pick), ("check", cmd_check), ("approve", lambda x: cmd_approve(x, by="shipped example")),
             ("voice", cmd_voice), ("render", cmd_render), ("review", cmd_review)]
    for name, fn in steps:
        print(f"\n===== {name} =====")
        if fn(ns):
            print(f"\nexample stopped at {name}")
            return 1
    return 0


def cmd_voices(a):
    from lib import kokoro
    vs = kokoro.voices()
    print("English voices (a = American, b = British; f = female, m = male):")
    print("  " + ", ".join(v for v in vs if v[:1] in "ab"))
    print(f"{len(vs)} voices in all. Set one in brief.json (\"voice\") or pass --voice to video.py voice.")
    return 0


def cmd_new(a):
    folder = folder_of(a.slug)
    if (folder / "brief.json").exists():
        raise SystemExit(f"projects/{a.slug} already exists")
    folder.mkdir(parents=True, exist_ok=True)
    write_json(folder / "brief.json", {"slug": a.slug, "topic": a.topic, "audience": a.audience or "", "seconds": a.seconds,
                                       "voice": a.voice, "speed": 1.0, "created": datetime.date.today().isoformat()})
    print(f"projects/{a.slug}/brief.json\nNext: Claude writes projects/{a.slug}/hooks.json (3 hooks with the rule fields), "
          f"then python3 video.py hooks {a.slug}. examples/cold-battery shows every file.")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("new")
    s.add_argument("slug")
    s.add_argument("--topic", required=True)
    s.add_argument("--audience")
    s.add_argument("--seconds", type=int, default=20)
    s.add_argument("--voice", default="af_heart")
    for name in ("hooks", "check", "approve", "render", "review"):
        sub.add_parser(name).add_argument("slug")
    s = sub.add_parser("pick")
    s.add_argument("slug")
    s.add_argument("n", type=int)
    s = sub.add_parser("voice")
    s.add_argument("slug")
    s.add_argument("--voice")
    s.add_argument("--speed", type=float)
    s = sub.add_parser("example")
    s.add_argument("name", nargs="?", default="cold-battery")
    sub.add_parser("voices")
    a = ap.parse_args()
    fn = {"new": cmd_new, "hooks": cmd_hooks, "pick": cmd_pick, "check": cmd_check, "approve": cmd_approve, "voice": cmd_voice,
          "render": cmd_render, "review": cmd_review, "example": cmd_example, "voices": cmd_voices}[a.cmd]
    return fn(a)


if __name__ == "__main__":
    sys.exit(main())
