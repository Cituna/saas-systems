#!/usr/bin/env python3
"""Check a batch of social posts offline, then turn it into one PostWharf schedule_many call.

  python3 check_posts.py posts.json                       # check every version against its network
  python3 check_posts.py posts.json --payload channels.json   # also writes payload.json

Stdlib only. Exit code 1 when any post has an error, so Claude cannot skip a failure.
"""
import argparse
import json
import re
import sys
import unicodedata
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
NETWORKS = json.loads((HERE / "networks.json").read_text())["networks"]

URL_RE = re.compile(r"https?://\S+", re.I)
HASHTAG_RE = re.compile(r"(?<!\w)#\w+")


def x_length(text: str) -> int:
    """X counts a link as 23 and most emoji and CJK characters as 2."""
    n = 0
    for part in URL_RE.split(text):
        for ch in part:
            cp = ord(ch)
            light = (cp <= 4351 or 8192 <= cp <= 8205 or 8208 <= cp <= 8223 or 8242 <= cp <= 8247)
            # Variation selectors and joiners ride on the emoji before them.
            if unicodedata.category(ch) in ("Mn", "Me") or cp in (0x200D, 0xFE0F):
                continue
            n += 1 if light else 2
    return n + 23 * len(URL_RE.findall(text))


def length_for(network: str, text: str) -> int:
    return x_length(text) if network == "x" else len(text)


def check_post(i: int, post: dict, now: datetime) -> tuple[list[str], list[str], list[str]]:
    errors, warnings, rows = [], [], []
    versions = post.get("versions") or {}
    if not versions:
        errors.append(f"post {i}: no versions. Write one text per network under 'versions'.")
    media = post.get("media") or []
    images = sum(1 for m in media if m.get("kind", "image") == "image")
    videos = sum(1 for m in media if m.get("kind") == "video")

    when = post.get("publish_at")
    if not when:
        errors.append(f"post {i}: no publish_at.")
    else:
        try:
            t = datetime.fromisoformat(when.replace("Z", "+00:00"))
            if t.replace(tzinfo=None) < now:
                errors.append(f"post {i}: publish_at {when} is already past.")
        except ValueError:
            errors.append(f"post {i}: publish_at {when!r} is not an ISO date and time.")

    texts = {}
    for net, v in versions.items():
        spec = NETWORKS.get(net)
        if not spec:
            errors.append(f"post {i}: '{net}' is not a network PostWharf publishes to ({', '.join(NETWORKS)}).")
            continue
        text = v["text"] if isinstance(v, dict) else v
        texts[net] = text
        limit = spec.get("text_limit_with_file", spec["text_limit"]) if media else spec["text_limit"]
        used = length_for(net, text)
        status = "ok"
        if used > limit:
            errors.append(f"post {i} {net}: {used} characters, the limit is {limit}.")
            status = "TOO LONG"
        if spec["needs_media"] and not media:
            errors.append(f"post {i} {net}: this network needs a picture or a video.")
            status = "NEEDS FILE"
        if images > spec["images"] or videos > spec["videos"]:
            errors.append(f"post {i} {net}: takes {spec['images']} images and {spec['videos']} videos, this post has {images} and {videos}.")
        if images and videos and not spec["mix"]:
            errors.append(f"post {i} {net}: cannot mix pictures and video in one post.")
        if net == "youtube" and not videos:
            errors.append(f"post {i} youtube: needs a video.")
        ptype = v.get("post_type") if isinstance(v, dict) else None
        if ptype and ptype not in spec["post_types"]:
            errors.append(f"post {i} {net}: post_type '{ptype}' is not one of {spec['post_types']}.")
        title = v.get("title") if isinstance(v, dict) else None
        if title and len(title) > spec.get("title_limit", 10**9):
            errors.append(f"post {i} {net}: title is {len(title)} characters, the limit is {spec['title_limit']}.")
        if post.get("first_comment") and not spec["first_comment"]:
            warnings.append(f"post {i} {net}: takes no first comment, so it goes out without one.")
        if "\u2014" in text:
            warnings.append(f"post {i} {net}: has an em dash. Readers spot it as machine-written; use a comma or a full stop.")
        if len(HASHTAG_RE.findall(text)) > 5:
            warnings.append(f"post {i} {net}: more than 5 hashtags.")
        rows.append(f"  {i:>3}  {net:<10} {used:>5}/{limit:<6} {status}")

    # The point of the system: each network gets its own version, not one caption pasted ten times.
    seen = {}
    for net, text in texts.items():
        key = text.strip()
        if key in seen:
            warnings.append(f"post {i}: {net} has the same text as {seen[key]}. Give {net} a version of its own.")
        else:
            seen[key] = net
    return errors, warnings, rows


def to_payload(doc: dict, channels: dict) -> dict:
    """Map each network version onto a channel id: one default text, the rest as overrides."""
    out = []
    for i, post in enumerate(doc["posts"], 1):
        versions = post["versions"]
        missing = [n for n in versions if n not in channels]
        if missing:
            sys.exit(f"post {i}: no channel id for {missing} in the channels file. Use list_channels.")
        media_ids = []
        for m in post.get("media") or []:
            if not m.get("id"):
                sys.exit(f"post {i}: upload {m.get('file')} first (stage_upload or upload_media) and put its id in 'id'.")
            media_ids.append(m["id"])
        nets = list(versions)
        first = versions[nets[0]]
        entry = {
            "publish_at": post["publish_at"],
            "channels": [channels[n] for n in nets],
            "text": first["text"] if isinstance(first, dict) else first,
        }
        if media_ids:
            entry["media"] = media_ids
        if post.get("first_comment"):
            entry["first_comment"] = post["first_comment"]
        overrides = {}
        for n in nets:
            v = versions[n] if isinstance(versions[n], dict) else {"text": versions[n]}
            o = {"text": v["text"]}
            if v.get("post_type"):
                o["post_type"] = v["post_type"]
            if v.get("title"):
                o["options"] = {"title": v["title"]}
            overrides[channels[n]] = o
        entry["overrides"] = overrides
        if post.get("tags"):
            entry["tags"] = post["tags"]
        out.append(entry)
    return {"idempotency_prefix": doc.get("batch", "batch") + "-" + datetime.now().strftime("%Y%m%d%H%M"),
            "draft": bool(doc.get("draft", True)), "posts": out}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("posts")
    ap.add_argument("--payload", metavar="CHANNELS_JSON", help="network to channel id map; prints schedule_many arguments")
    ap.add_argument("--now", help="pretend it is this time (ISO), for tests")
    a = ap.parse_args()

    doc = json.loads(Path(a.posts).read_text())
    now = datetime.fromisoformat(a.now) if a.now else datetime.now()
    errors, warnings = [], []
    print("post  network     chars/limit  status")
    for i, post in enumerate(doc.get("posts", []), 1):
        e, w, rows = check_post(i, post, now)
        errors += e
        warnings += w
        print("\n".join(rows))
    for w in warnings:
        print("warning:", w)
    for e in errors:
        print("ERROR:", e)
    if errors:
        print(f"\n{len(errors)} error(s). Fix them before validate_post.")
        return 1
    print(f"\nOK: {len(doc['posts'])} post(s), {sum(len(p['versions']) for p in doc['posts'])} versions.")
    if a.payload:
        channels = json.loads(Path(a.payload).read_text())
        Path("payload.json").write_text(json.dumps(to_payload(doc, channels), indent=1, ensure_ascii=False))
        print("Wrote payload.json: the arguments for one schedule_many call (draft unless the batch says draft: false).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
