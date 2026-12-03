"""The script gate: rule 8 (plain words) and the constructions that make a script sound written.

script.txt holds only the words that will be said, one line per scene. A script that fails here is
not ready to voice. Passing is grammar only: it cannot tell you the idea is any good.
"""
import re
import statistics

WPM = 150  # a natural speaking pace; never speed the voice up to fit

BANNED = [
    (r"\u2014", "em dash: nobody speaks a parenthesis; use a full stop or a comma"),
    (r"\bwhich is why\b", "'which is why' is a written connective; say 'so'"),
    (r"\bwhereas\b", "'whereas' is a written connective"),
    (r"\brather than\b", "'rather than' is a written connective; say 'instead of' or split the sentence"),
    (r"\bthe reason (?:is|for this is) that\b", "'the reason is that' is a written connective; say 'because'"),
    (r"\bin (?:this|today'?s) (?:episode|video|short)\b", "explains the video instead of starting it"),
    (r"\bwelcome (?:back )?to\b", "a welcome opens on the channel, not the story"),
    (r"\blet(?:'s| us) dive in\b", "'let's dive in'"),
    (r"\bgame[- ]?changer\b", "'game-changer'"),
    (r"\bunlock(?:s|ing)? the power\b", "'unlock the power'"),
]

# Words people write but rarely say. A warning, since a niche may really talk this way.
WRITTEN = ("utilize", "utilise", "leverage", "furthermore", "moreover", "thus", "hence", "whilst",
           "aforementioned", "respectively", "therefore", "in order to", "commence", "approximately")

NUM = r"(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|a few|few)"
UNIT = r"(?:words?|letters?|lines?|sentences?|characters?|syllables?|emojis?|paragraphs?)"
SIZE_POINT = re.compile(rf"\b{NUM}[\s-]+{UNIT}\b", re.I)

LEADIN = r"(?:and\s+|but\s+|so\s+|now\s+|then\s+|alright\s+|all right\s+)*"
BARE_OPENER = re.compile(rf"^\W*{LEADIN}(?:it|they|them)\b", re.I)
PRONOUN_FIRST = re.compile(r"^\W*(?:it|they|them|he|she|him|her|its|their|his)\b", re.I)
DEMONSTRATIVE_FIRST = re.compile(
    r"^\W*(?:(?:this|that|these|those)\s+(?:is|was|are|were|will|can|could|does|did|means|happens|one|ones)\b|(?:this|that)'s\b)", re.I)
CAUSAL = re.compile(
    r"\b(because|so (?!(?:much|many|far|good|long|bad|big|sorry|cool|close|what|great|nice|fast|tired|sure)\b)[a-z']+|"
    r"which means|that's why|since|until|unless|if|when|otherwise|then)\b", re.I)
MARKDOWN = re.compile(r"^\s*(#|\*|\||-\s|\d+\.\s|\[)", re.M)

# Floors for a narrated short. The narrated format's winners averaged about 7 to 8 words a line
# (10 winners against 8 weak, Instagram and TikTok, 1 to 5 Nov 2026); 6.5 is the floor we use.
MEAN_WORDS_MIN = 6.5
TINY_MAX_PCT = 40
SHOUT_MAX_PCT = 50
BARE_FAIL = 2


def beats(text):
    """One beat per non-empty line."""
    return [" ".join(line.split()) for line in str(text).splitlines() if line.strip()]


def sentences(text):
    flat = " ".join(str(text).split())
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", flat) if s.strip().split()]


def check_script(text, seconds=None):
    """(fails, warns, stats) for a spoken script."""
    fails, warns = [], []
    if MARKDOWN.search(text):
        fails.append("the script has markdown or stage directions in it: script.txt is the spoken words only, one line per scene")
    ss = sentences(text)
    if not ss:
        return ["the script is empty"], [], {}
    lens = [len(s.split()) for s in ss]
    words = sum(lens)
    mean = words / len(ss)
    tiny = [s for s, n in zip(ss, lens) if n <= 3]
    shout = [s for s in ss if s.endswith("!")]

    if mean < MEAN_WORDS_MIN:
        fails.append(f"clipped lines: {mean:.1f} words a sentence on average (floor {MEAN_WORDS_MIN}). Each sentence has to say who, "
                     "what and why on its own, heard once by a stranger.")
    if len(tiny) / len(ss) * 100 > TINY_MAX_PCT:
        fails.append(f"{len(tiny)} of {len(ss)} sentences are 3 words or fewer: " + "; ".join(tiny[:4]))
    if len(shout) / len(ss) * 100 > SHOUT_MAX_PCT:
        fails.append(f"{len(shout)} of {len(ss)} sentences end in '!': keep '!' for a line that is really shouted")
    if not CAUSAL.search(text):
        fails.append("nothing says why: no because, so, which means, if or when anywhere. One line has to join the problem to its cause or its fix.")

    first = ss[0]
    if PRONOUN_FIRST.match(first) or DEMONSTRATIVE_FIRST.match(first):
        fails.append(f"rule 8: the first sentence opens on a pronoun with no noun before it: \"{first}\". Name the thing first.")
    bare = [s for s in ss if BARE_OPENER.match(s)]
    if len(bare) > BARE_FAIL:
        fails.append(f"rule 8: {len(bare)} sentences open with a bare it or they; a listener loses track of the noun: " + "; ".join(s[:44] for s in bare[:3]))
    elif len(bare) == BARE_FAIL:
        warns.append(f"{len(bare)} sentences open with a bare it or they; check each noun is in the sentence before: " + "; ".join(s[:40] for s in bare))

    for beat in beats(text):
        for m in SIZE_POINT.finditer(beat):
            after = beat[m.end():]
            if re.search(r"[:\"“']", after):
                warns.append(f"rule 8: \"{m.group(0)}\" points at a thing by its size; the thing follows, so check it is a full sentence a stranger gets heard once")
            else:
                fails.append(f"rule 8: \"{m.group(0)}\" points at a thing by its size and never says it. Say the thing itself in plain words: \"{beat}\"")

    for pat, why in BANNED:
        for m in re.finditer(pat, text, re.I):
            context = " ".join(text[max(0, m.start() - 25):m.end() + 25].split())
            fails.append(f"banned: {why}: \"{context}\"")
    low = text.lower()
    for w in WRITTEN:
        if re.search(rf"\b{re.escape(w)}\b", low):
            warns.append(f"'{w}' is a written word; say it the way people talk")

    spoken = words / WPM * 60
    if seconds:
        if spoken > seconds * 1.15:
            fails.append(f"{words} words is about {spoken:.0f} s at {WPM} words a minute, target {seconds:.0f} s: cut {words - int(seconds / 60 * WPM)} words, never speed the voice up")
        elif spoken < seconds * 0.6:
            warns.append(f"about {spoken:.0f} s out loud against a {seconds:.0f} s target: thin")
    stats = {"sentences": len(ss), "words": words, "mean": round(mean, 1), "median": statistics.median(lens),
             "tiny": len(tiny), "shout": len(shout), "bare": len(bare), "seconds_at_150wpm": round(spoken, 1)}
    return fails, warns, stats


ONSCREEN_HARD = [
    (r"\u2014", "em dash"),
    (r";", "semicolon: written, not typed"),
    (r"\bnobody (?:sees|talks about|tells you)\b", "earnest aphorism opener"),
    (r"\beveryone (?:sees|wants|talks)\b.*\bnobody\b", "the 'everyone X, nobody Y' maxim"),
]


def check_onscreen(lines):
    """(fails, warns) for text shown on screen: labels, list items, UI text and the post caption.
    Each is (where, text, max_words)."""
    fails, warns = [], []
    for where, text, max_words in lines:
        s = str(text or "").strip()
        if not s:
            continue
        for pat, why in ONSCREEN_HARD:
            if re.search(pat, s, re.I):
                fails.append(f"{where}: {why}: \"{s}\"")
        if max_words and len(s.split()) > max_words:
            warns.append(f"{where}: {len(s.split())} words; on-screen text is read in a glance (aim for {max_words} or fewer): \"{s}\"")
        if len(re.findall(r"[^\w\s#@.,!?'\"%$&()+/:-]", s)) > 2:
            warns.append(f"{where}: more than two emoji or symbols: \"{s}\"")
    return fails, warns
