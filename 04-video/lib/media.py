"""Probing and frame grabs through the ffmpeg and ffprobe that Remotion ships (`npx remotion ffmpeg`),
so the system needs no ffmpeg on PATH. Remotion's build has few filters, so the strip is put
together here in Python and written as a PNG with zlib.
"""
import json
import struct
import subprocess
import tempfile
import wave
import zlib
from pathlib import Path

import numpy as np

STRIP_TIMES = (0, 0.5, 1, 2, 3)
TILE_W, TILE_H = 270, 480


def remotion(render_dir, tool, args):
    return subprocess.run(["npx", "--no-install", "remotion", tool, *map(str, args)], cwd=render_dir, capture_output=True, text=True)


def probe(render_dir, path):
    r = remotion(render_dir, "ffprobe", ["-v", "error", "-show_entries",
                                         "format=duration:stream=codec_type,codec_name,width,height,r_frame_rate,sample_rate",
                                         "-of", "json", path])
    if r.returncode:
        raise SystemExit(f"ffprobe failed on {path}: {r.stderr.strip()[-300:]}")
    info = json.loads(r.stdout or "{}")
    streams = info.get("streams") or []
    video = next((s for s in streams if s.get("codec_type") == "video"), {})
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    num, _, den = str(video.get("r_frame_rate", "30/1")).partition("/")
    return {
        "duration": float((info.get("format") or {}).get("duration") or 0),
        "width": video.get("width"),
        "height": video.get("height"),
        "fps": float(num) / float(den or 1),
        "video_codec": video.get("codec_name"),
        "audio": bool(audio),
        "audio_codec": (audio or {}).get("codec_name"),
    }


def audio_levels(render_dir, path, seconds=3.0):
    """dBFS per 10 ms over the first `seconds`, read from the render itself."""
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "head.wav"
        r = remotion(render_dir, "ffmpeg", ["-v", "error", "-y", "-i", path, "-t", seconds, "-vn", "-ac", "1", "-ar", 16000,
                                            "-c:a", "pcm_s16le", wav])
        if r.returncode or not wav.exists():
            return None
        with wave.open(str(wav)) as w:
            y = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float64) / 32768
    hop = 160
    n = len(y) // hop
    if not n:
        return np.array([])
    rms = np.sqrt(np.mean(y[:n * hop].reshape(n, hop) ** 2, axis=1)) + 1e-9
    return 20 * np.log10(rms)


def first_sound(levels, floor_db=-45):
    loud = np.nonzero(levels > floor_db)[0] if levels is not None and len(levels) else []
    return round(loud[0] / 100, 2) if len(loud) else None


def grab(render_dir, path, t, out_dir):
    """One frame at `t` seconds as a TILE_W x TILE_H RGB array."""
    out = Path(out_dir) / f"frame-{t:.2f}.rgb"
    r = remotion(render_dir, "ffmpeg", ["-v", "error", "-y", "-ss", f"{t:.3f}", "-i", path, "-frames:v", 1,
                                        "-vf", f"scale={TILE_W}:{TILE_H},format=rgb24", "-c:v", "rawvideo", "-f", "image2", out])
    if r.returncode or not out.exists():
        return None
    data = np.frombuffer(out.read_bytes(), np.uint8)
    if data.size != TILE_W * TILE_H * 3:
        return None
    return data.reshape(TILE_H, TILE_W, 3)


def luma(img):
    return img[..., 0] * 0.299 + img[..., 1] * 0.587 + img[..., 2] * 0.114


# A 3x5 pixel font for the time labels on the strip.
GLYPHS = {
    "0": "111101101101111", "1": "010110010010111", "2": "111001111100111", "3": "111001111001111",
    "4": "101101111001001", "5": "111100111001111", "6": "111100111101111", "7": "111001001001001",
    "8": "111101111101111", "9": "111101111001111", ".": "000000000000010", "s": "000111110011111",
}


def draw_label(img, text, x, y, scale=5):
    for i, ch in enumerate(text):
        bits = GLYPHS.get(ch)
        if not bits:
            continue
        for k, bit in enumerate(bits):
            if bit == "1":
                r, c = divmod(k, 3)
                yy, xx = y + r * scale, x + i * 4 * scale + c * scale
                img[yy:yy + scale, xx:xx + scale] = 255


def write_png(path, img):
    h, w, _ = img.shape
    raw = b"".join(b"\x00" + img[row].tobytes() for row in range(h))

    def chunk(tag, data):
        body = tag + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b"")
    Path(path).write_bytes(png)


def strip(render_dir, path, out_png, times=STRIP_TIMES):
    """Frames at `times` side by side, each labelled with its second. Returns {t: frame}."""
    gap, bar = 12, 50
    frames = {}
    with tempfile.TemporaryDirectory() as tmp:
        for t in times:
            img = grab(render_dir, path, t, tmp)
            if img is not None:
                frames[t] = img
    if not frames:
        return frames
    canvas = np.full((TILE_H + bar, len(times) * (TILE_W + gap) + gap, 3), 24, np.uint8)
    for i, t in enumerate(times):
        x = gap + i * (TILE_W + gap)
        if t in frames:
            canvas[bar:, x:x + TILE_W] = frames[t]
        draw_label(canvas, f"{t:g}s", x + 6, 12)
    write_png(out_png, canvas)
    return frames
