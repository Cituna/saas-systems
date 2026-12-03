# The attention rules

Read this before you write a hook, a script, a storyboard or a review. `video.py` enforces the parts a
machine can check. The rest is your judgement, and the numbers below are what that judgement rests on.

## Where the numbers come from

- 155 short videos were measured the same way: frames from the first 3 seconds, when the first sound and
  the first word land, and how much moves on screen.
- 97 of them were labelled by a separate reader for what the first sentence and the first frame do.
- The main comparison is the 40 most viewed against the 30 least viewed, from new accounts that grew fast on
  Instagram, TikTok and YouTube. Views were read from 1 to 4 Nov 2026.
- "Top 88%, bottom 47%" means 88% of the top 40 did it, and 47% of the bottom 30.

**Mechanics don't separate winners.** In both groups the first word lands at about 0.07 s, and the cut rate
and speech rate are the same. What separates them is what the first sentence and the first frame do.

## The rules

**1. A stake in the first sentence.** The viewer's own money, stuff, body or job, or a famous thing they
already care about. Top 88%, bottom 47%. No clear stake: top 5%, bottom 33%.

**2. A question left open by 3.0 s, in the spoken line.** A paradox, a how or a why, a list promise, or a
situation whose outcome is pending. A question on a title card alone does not count. Top 90%, bottom 53%.

**3. Name something the viewer already knows first.** For a general feed: a supermarket, water, a jar, your
mom, a message from a recruiter. In a niche, it is what that niche touches every day, such as the name of an
AI tool for people who build with AI. Top 100%, bottom 80%.

**4. Frame 0 shows the thing, a face, or characters already doing something.** Never a headline card, a
chart or an empty frame. Upload your designed cover as the platform's cover instead. No top-40 video opened
on a text card. 5 of the bottom 30 did.

**5. Open in a situation, not a report.** A scene under way, an everyday object, a surprising fact about a
famous thing, or a threat to the viewer. Top 60%, bottom 20%. A news statement only wins with a known
presenter's face and the viewer's own stake.

**6. End on the story's own last beat.** The answer, a twist on it, a joke that applies it, or a loop back
to the first line. A follow or comment ask lasts 1 s at most, or goes in the post caption. Top 51%,
bottom 21%. Flat endings: top 8%, bottom 31%.

**7. Pace means escalation, not speed.** Every few seconds the same problem gets worse, or one step of the
answer lands. The opening question gets its first answer by about 20 s. Cut lines that only react ("Love
that for you.") and numbers that go sideways. This is weaker evidence: it comes from 5 top videos.

**8. Plain words, not few words.** Every line has to make sense to a stranger who hears it once with no
screen.
- Quote messages, emails and prompts in full sentences, the way a person writes them.
- Never point at something by its size ("her text was three words") unless the thing follows in plain
  words ("She texted: I'm outside, come down.").
- A pronoun needs its noun first. "It died" means nothing until the viewer knows what "it" is.
- Word counts in a format are what was measured, not caps. Cutting words until the context goes is the
  most common way a script fails this rule.

**Rules 1 to 3 together:** 78% of the top 40 did all three, and 30% of the bottom 30. They look necessary,
not sufficient: 9 of the bottom 30 did all three and still flopped. A video can follow every rule and still
be dull. The rules stop the known failures. They don't write the hit.

**For skits.** In a study of one skit format (10 winners against 8 weak, Instagram and TikTok, 1 to 5 Nov
2026), the winners named the fix 41 to 52% of the way through, after the punchline. A fix up front is the
advert pattern, and it flopped. The winners averaged about 7 to 8 words a line and had a median length of
53 s. Keep the setup said in words: who wants what, where, and why.

## The opening card

The hook you pick carries rules 1 to 3. The storyboard's `opening` block carries rules 4 to 6. Together they
are the opening card, and `video.py check` reads it. Each field takes one value:

| Field | Values |
| --- | --- |
| `stake` | personal, curiosity-about-famous-thing, social-or-funny, none-clear |
| `open_loop_by_3s` | yes, no (with `open_question`: the question the viewer is left with) |
| `first_noun_familiar` | yes, no |
| `on_screen_0_1s` | person-to-camera, real-footage-of-the-thing, characters-mid-action, text-card-or-title, chart-or-ui, other |
| `opening` | scene-in-progress, everyday-object-or-situation, surprising-claim-about-famous-thing, threat-or-stake-for-viewer, direct-question, condition-for-viewer, news-statement, list-title, advice-or-opinion, other |
| `ending` | story-beat, lesson, ask, advice, flat |
| `value` | mechanism, usable_move, in_the_know, identity, entertainment, outrage_or_opinion, aspiration |
| `comment_trigger` | side_to_take, asks_viewer, recurring_character, comment_keyword, claim_to_add_to, none_clear |

A drawn phone or app screen counts as `real-footage-of-the-thing` when the phone is what the story is about.
A chart or a dashboard does not.

**Nothing renders with a failing opening.** A hook that fails rules 1 to 3 is never offered. `check` fails
while the card breaks rules 1 to 6, or while the script does not open with the picked hook word for word.
`render` refuses while `check` fails. There is no override: a failing opening goes back to the hook, not
around the check.

The checks cannot tell whether an opening is interesting. Read the first sentence as a stranger would, and
look at the frame strip that `video.py review` saves.

## Why they act: value, comments and follows

Stopping the scroll is the first of five things a video has to earn. The other four are below. This evidence
is directional (n in the tens), so `check` only warns on it.

| The viewer... | Driven by | The number that shows it |
| --- | --- | --- |
| stops | rules 1 to 5 | YouTube "stayed to watch", TikTok kept at 1 s and 3 s |
| stays | the question answered step by step, the problem getting worse (rule 7) | the retention curve after 3 s |
| comments | something to reply to | comments per 1,000 views |
| follows | someone or something to come back to | follows per 1,000 views |
| gets value | a move, a mechanism, or the news | saves (a move), shares (news, a verdict) |

**Value: name what the viewer leaves with.** Each kind moves a different number (TikTok, 44 winners from new
accounts, 1 to 5 Nov 2026):
- A `usable_move` (a step, prompt, tool or tactic) is saved: a median 5.2% of views saved (n=6), against
  0.96% for a mechanism (n=16), 0.59% for entertainment (n=9) and 0.53% for news (n=7). A larger niche
  study agrees: teaching saves 3.5%, telling 1.0% (171 accounts, 2 Nov 2026).
- News (`in_the_know`) is shared about as often as it is saved: 0.52% shared, 0.53% saved (n=7).
- A `mechanism` (how a thing really works) is the most common winning value (55 of 132 videos) and sits at
  about the median for comments (x0.91, n=47). It earns the view, not the action, unless it carries one of
  the triggers below.

**Comments: build one reply into the story.** Across the three platforms (128 labelled videos, 1 to 5 Nov
2026, each video's comments per 1,000 views against its platform's median), a video with nothing to reply
to got about half the median (x0.49, n=25). What raised it:
1. **A side to take** (a villain, a verdict waiting to be given): x1.9 (n=15, 11 accounts). The top
   comments are then verdicts.
2. **A question to the viewer about their own life, asked in the video:** x1.7 (n=11, 9 accounts). The same
   question in the post caption alone did nothing: x1.00 against each account's own median (TikTok, n=90
   captions, 2 Nov 2026). Never "what do you think?". Ask what they would pay, pick, did or would do.
3. **A recurring character** people talk about: x2.7 (n=10, 8 accounts).
4. **A comment keyword** ("comment GUIDE and I'll send it"): x8.2 on Instagram (n=8, 3 accounts). Those
   comments are the keyword, so read them as intent, not conversation.

In the 859 most-liked comments read (YouTube and TikTok, 89 videos, 5 Nov 2026), commenters corrected or
added a fact 23% of the time, joked or quoted a line 22%, gave a verdict 19%, confessed ("I used to...") 8%
and talked about the character 8%. Nobody tagged a friend. So state the boldest true version of a claim
plainly, because hedges kill the reply. Never plant an error to bait corrections: the facts stay true.

The topic sets the floor (TikTok, 1,732 videos, 2 Nov 2026, comments per 1,000 views): consumer rights 3.0,
news 1.5, money 1.3, career 1.2, AI 1.2, curious mechanisms 0.64, tech 0.50, recipes 0.38.

**Follows: give them someone to come back to, and a next episode.** Followers per 1,000 lifetime views, for
accounts with 100,000+ views, read 5 Nov 2026:
- A recurring character on TikTok: 8.3 (n=11), against 3.3 to 4.1 for a person, a format or nothing
  (n=6 to 14). On YouTube a recurring person leads: 1.78 (n=12) against about 1.0 for the rest.
- A series (numbered parts, a named recurring segment) on TikTok: 6.8 (n=8) against 3.3 (n=37). On
  YouTube, no edge (n=5).
- News converts worst: TikTok 2.1 (n=11), YouTube 0.45 (n=4).
- A clear promise in the bio did not separate accounts on its own (TikTok 3.2 against 3.7, n=15 and 25).
  The videos keep the promise: the same character, look and kind of payoff every time.

So a follow ask only works when there is something to follow. Name the series or the character, or say
nothing.

## After you post

- Read each post at about 2 h and 24 h in the platform's own analytics.
- YouTube's "stayed to watch" is the fastest honest signal of an opening. TikTok's "most viewers stopped
  watching at" says where the video lost them.
- Compare your posts with your own posts, like with like. Under 5,000 views a rate is not comparable with
  the studies above, and one post is an anecdote.
