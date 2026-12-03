"""Is the opening good enough to render? Rules 1 to 6 of RULES.md.

A hook carries rules 1 to 3 (`stake`, `open_loop_by_3s`, `first_noun_familiar`). The storyboard's
`opening` block carries rules 4 to 6. There is no override: a failing opening goes back to the hook.
"""
import re

NO_STAKE = (None, "", "none-clear")
BAD_SCREEN = (None, "", "text-card-or-title", "chart-or-ui")
BAD_OPENING = (None, "", "news-statement", "other")

STAKES = ("personal", "curiosity-about-famous-thing", "social-or-funny", "none-clear")
SCREENS = ("person-to-camera", "real-footage-of-the-thing", "characters-mid-action", "text-card-or-title", "chart-or-ui", "other")
OPENINGS = (
    "scene-in-progress", "everyday-object-or-situation", "surprising-claim-about-famous-thing",
    "threat-or-stake-for-viewer", "direct-question", "condition-for-viewer", "news-statement",
    "list-title", "advice-or-opinion", "other",
)
ENDINGS = ("story-beat", "lesson", "ask", "advice", "flat")
VALUES = ("mechanism", "usable_move", "in_the_know", "identity", "entertainment", "outrage_or_opinion", "aspiration")
TRIGGERS = ("side_to_take", "asks_viewer", "recurring_character", "comment_keyword", "claim_to_add_to", "none_clear")

# Frame 0 must show the thing. A number or a list at frame 0 is a text card; a whip or a flash makes frame 0 empty.
FRAME0_KINDS = ("object", "emoji", "ui")
FRAME0_BAD_FX = ("whip", "flash")
ASK = re.compile(r"\b(follow|subscribe|like and share|smash|hit the|link in (the )?bio|comment (below|down)|let me know in the comments)\b", re.I)


def hook_fails(hook):
    """Rules 1 to 3: what a hook line can be held to before any picture exists."""
    fails = []
    if hook.get("stake") in NO_STAKE:
        fails.append("rule 1: no stake in the first sentence (the viewer's own money, stuff, body or job, or a famous thing they care about)")
    elif hook.get("stake") not in STAKES:
        fails.append(f"rule 1: stake {hook.get('stake')!r} is not one of {', '.join(STAKES)}")
    if hook.get("open_loop_by_3s") != "yes":
        fails.append("rule 2: no question left open by 3 s in the spoken line")
    elif not str(hook.get("open_question") or "").strip():
        fails.append("rule 2: open_loop_by_3s is yes but open_question is empty: write the question the viewer is left with")
    if hook.get("first_noun_familiar") != "yes":
        fails.append("rule 3: the first thing named is not something the viewer already knows")
    if not str(hook.get("line") or "").strip():
        fails.append("the hook has no line")
    return fails


def card_fails(card):
    """Rules 1 to 6 on the full opening card (the picked hook plus the storyboard's opening block)."""
    fails = hook_fails(card)
    screen = card.get("on_screen_0_1s")
    if screen in BAD_SCREEN:
        fails.append(f"rule 4: on_screen_0_1s is {screen!r}; frame 0 shows the thing, a face, or characters already acting")
    elif screen not in SCREENS:
        fails.append(f"rule 4: on_screen_0_1s {screen!r} is not one of {', '.join(SCREENS)}")
    if not str(card.get("frame_0") or "").strip():
        fails.append("rule 4: frame_0 is empty: say what is on screen at frame 0")
    opening = card.get("opening")
    if opening in BAD_OPENING:
        fails.append(f"rule 5: the opening is {opening!r}; open in a situation, not a report")
    elif opening not in OPENINGS:
        fails.append(f"rule 5: opening {opening!r} is not one of {', '.join(OPENINGS)}")
    if card.get("ending") != "story-beat":
        fails.append(f"rule 6: the ending is {card.get('ending')!r}; end on the story's own last beat (an ask lasts 1 s or goes in the caption)")
    return fails


def card_warns(card):
    """Rule 7 timing and the 'why they act' fields: directional evidence, so warnings."""
    warns = []
    first_answer = card.get("first_answer_by_s")
    if not isinstance(first_answer, (int, float)):
        warns.append("rule 7: first_answer_by_s is missing: when does the opening question get its first answer?")
    elif first_answer > 25:
        warns.append(f"rule 7: the first answer comes at {first_answer} s; aim for about 20 s")
    if card.get("value") not in VALUES:
        warns.append(f"value is {card.get('value')!r}; name what the viewer leaves with ({', '.join(VALUES)})")
    trigger = card.get("comment_trigger")
    if trigger in (None, "", "none_clear"):
        warns.append("nothing invites a reply: no side to take, no question to the viewer about their life, no claim to add to")
    elif not card.get("comment_line"):
        warns.append(f"comment_trigger {trigger} has no comment_line (the exact line that invites it)")
    if not card.get("follow_promise"):
        warns.append("no follow_promise: what would a viewer come back for? A series, a character, or say none")
    return warns


def words(text):
    return re.findall(r"[a-z0-9']+", str(text or "").lower().replace("’", "'"))


def first_sentence(text):
    """Up to the first . ? or ! followed by a space or the end, so $6.3 stays whole."""
    text = " ".join(str(text or "").split())
    match = re.search(r"[.?!](\s|$)", text)
    return text[:match.end()].strip() if match else text


def storyboard_fails(storyboard):
    """Rules 4 and 6 as far as the storyboard shows them."""
    fails = []
    scenes = storyboard.get("scenes") or []
    if not scenes:
        return ["the storyboard has no scenes"]
    first = scenes[0]
    kind = (first.get("visual") or {}).get("kind")
    if kind not in FRAME0_KINDS:
        fails.append(f"rule 4: scene 1 opens on a {kind!r} visual; frame 0 must show the thing ({', '.join(FRAME0_KINDS)}), never a number or list card")
    if first.get("fx") in FRAME0_BAD_FX:
        fails.append(f"rule 4: scene 1 uses fx {first.get('fx')!r}, which leaves frame 0 empty or white; use push, punch, snap, shake or pullout")
    last = str(scenes[-1].get("line") or "")
    if ASK.search(last):
        fails.append(f"rule 6: the last line asks for something (\"{last}\"); end on the story's own beat and put the ask in the post caption")
    return fails
