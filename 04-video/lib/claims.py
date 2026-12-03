"""The claims check: every sentence in script.txt that states a fact has a source line in claims.md.

claims.md format (see examples/cold-battery/claims.md):

    ## "words quoted exactly from script.txt"
    Source: who says so, with a link
    Says: the source's own words that back it

    ## Not a claim: "words quoted exactly from script.txt"
    Why: a scene, an example or a question, not a fact about the world

It finds sentences that look factual (numbers, comparisons, causes, names, always or never) and needs each
one covered. It cannot tell whether a source really backs a claim: a person reads the Says lines.
"""
import re

from .script_gate import sentences

HEADING = re.compile(r"^##\s+(not a claim:\s*)?[\"“](.+?)[\"”]\s*$", re.I)
URL = re.compile(r"https?://\S+")

NUMBER_WORDS = (r"one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|"
                r"seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|"
                r"million|billion|half|twice|double|triple|dozen|percent|percentage")
FACTUAL = [
    (re.compile(r"\d"), "a number"),
    (re.compile(rf"\b(?:{NUMBER_WORDS})\b", re.I), "a number"),
    (re.compile(r"[%$£€°]|\b(?:degrees?|celsius|fahrenheit|miles?|km|kilomet\w+|hours?|years?|kg|pounds|dollars)\b", re.I), "a unit"),
    (re.compile(r"\b\w+er than\b|\b(?:more|less|fewer) than\b|\b(?:faster|slower|longer|shorter|most|least|times)\b", re.I), "a comparison"),
    (re.compile(r"\b(?:because|causes?|caused|means|slows?|speeds? up|reduces?|increases?|drops?|rises?|lowers?|raises?|"
                r"prevents?|stops?|comes? back|returns?|works?|happens?)\b", re.I), "a cause or a mechanism"),
    (re.compile(r"\b(?:always|never|every|all|studies|study|research|scientists|experts|according to|proven|says)\b", re.I), "a general or sourced claim"),
]


def norm_words(text):
    return re.findall(r"[a-z0-9']+", str(text).lower().replace("’", "'"))


def contains(haystack, needle):
    """True when the word sequence `needle` appears inside `haystack`."""
    h, n = norm_words(haystack), norm_words(needle)
    if not n:
        return False
    return any(h[i:i + len(n)] == n for i in range(len(h) - len(n) + 1))


def parse(md):
    """Entries: {'quote', 'kind' ('claim' or 'not'), 'source', 'says', 'why', 'line'}."""
    entries, cur = [], None
    for no, raw in enumerate(md.splitlines(), 1):
        line = raw.strip()
        m = HEADING.match(line)
        if m:
            cur = {"quote": m.group(2).strip(), "kind": "not" if m.group(1) else "claim", "source": "", "says": "", "why": "", "line": no}
            entries.append(cur)
            continue
        if line.startswith("## "):
            cur = None
            continue
        if cur is None:
            continue
        low = line.lower()
        for key in ("source", "says", "why"):
            if low.startswith(key + ":"):
                cur[key] = (cur[key] + " " + line[len(key) + 1:].strip()).strip()
    return entries


def looks_factual(sentence):
    if sentence.rstrip().endswith("?"):
        return []
    found = [why for pat, why in FACTUAL if pat.search(sentence)]
    # a capitalised word after the first is usually a name: a brand, a place, a study
    names = [w.strip(",.;:!?\"'") for w in sentence.split()[1:] if re.match(r"[A-Z][a-z]", w) and not w.startswith("I'")]
    if names:
        found.append(f"a name ({', '.join(names[:3])})")
    return sorted(set(found))


def check_claims(script, md):
    """(fails, warns, entries)."""
    fails, warns = [], []
    entries = parse(md)
    if not entries:
        return ["claims.md has no entries: quote each factual sentence under a ## \"...\" heading with a Source: line"], [], []
    for e in entries:
        where = f"claims.md line {e['line']}"
        if not contains(script, e["quote"]):
            fails.append(f"{where}: \"{e['quote']}\" is not in script.txt (quote the script's own words, exactly)")
        if e["kind"] == "claim":
            src = e["source"]
            if not src:
                fails.append(f"{where}: \"{e['quote']}\" has no Source: line")
            elif not URL.search(src) and len(src.split()) < 3:
                fails.append(f"{where}: the source for \"{e['quote']}\" is too thin to check: give a link or a full citation")
            if not e["says"]:
                warns.append(f"{where}: \"{e['quote']}\" has no Says: line; quote the source's own words so a person can check it")
        elif not e["why"]:
            fails.append(f"{where}: \"Not a claim\" needs a Why: line (a scene, an example, a question)")
    for s in sentences(script):
        covered = any(contains(s, e["quote"]) for e in entries)
        reasons = looks_factual(s)
        if covered:
            continue
        if reasons:
            fails.append(f"no source line for a sentence that states a fact ({'; '.join(reasons)}): \"{s}\"")
        elif not s.rstrip().endswith("?"):
            warns.append(f"not in claims.md: \"{s}\". If it states a fact, add it with a source")
    return fails, warns, entries
