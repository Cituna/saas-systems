---
name: social-posting
description: Turn one real thing (a result, a lesson, a video, a blog post) into a native version for each social network, check every version against that network's limits, and queue the week or month through PostWharf in one call, as drafts unless the person says to schedule. Use when the user says write posts for this, repurpose this, post this everywhere, plan my social week, schedule a month of posts, or turn this video into posts.
---

# Social posting: one thing, written ten ways, queued once

You write. A small checker catches what each network would refuse. PostWharf posts.
`CHECK` below is `check_posts.py` in this skill's own folder (beside this SKILL.md, with
`networks.json`). Run it with `python3`; it needs nothing else installed.

## 0 · Connected?

Call PostWharf's `get_workspace` (time zone, plan) and `list_channels`. If the tools are missing,
stop and give the person the two setup lines from the README (`claude mcp add ...`). Leave any
channel with `connected: false` off every post and tell the person to reconnect it.

## 1 · Start from one real thing

Ask for, or find in the repo, the thing worth saying: a number from their own data, something
they shipped, a mistake and its fix, a finished video. One idea per post. If there is nothing
real to say, say so instead of writing filler.

## 2 · Write each network's version

Same idea, written for the people who read that network. Never paste one caption everywhere:
the checker flags identical text.

- **X**: one idea. The first line has to make a stranger stop: a stake, a number from their own
  data, or a question left open. 280 characters on a free account (a link counts as 23).
  Put the link in `first_comment` when the post works without it.
- **LinkedIn**: first person, a short story with its lesson. Only the first two lines show
  before "see more", so they carry the hook. Line breaks between thoughts. No hashtag wall.
- **Threads**: conversational, as you would say it to a peer. Up to 500 characters.
- **Bluesky**: like X, tighter: 300 characters.
- **Instagram / TikTok**: the picture or video does the work. The caption's first line adds
  what the video does not say. A few specific hashtags, not thirty. Both need a file.
- **YouTube Shorts**: the title starts with the words people search (up to 100 characters).
  The description answers the question in its first sentence. Add tags. Needs a video.
- **Pinterest**: a title with the searched words, a description that says what they get, and a
  `link`. Needs a picture or a video.
- **Facebook / Telegram**: plain and friendly. Telegram allows 1,024 characters when a file is attached.

House rules: plain words, no em dashes, no claim you cannot back with the person's own data or a
source, and no "game-changer" filler.

## 3 · Write posts.json and check it

```json
{"batch": "launch-week", "draft": true,
 "posts": [
  {"publish_at": "2027-01-12T09:00",
   "media": [{"file": "renders/clip.mp4", "kind": "video"}],
   "first_comment": "https://example.com/guide",
   "versions": {
     "x": "...",
     "linkedin": "...",
     "youtube": {"text": "answer-first description", "title": "keyword first title", "post_type": "short"}
   }}
 ]}
```

`publish_at` is a bare wall-clock time, read in the workspace's own time zone. Then:

```
python3 CHECK posts.json
```

Fix every ERROR and rerun until it says OK. Warnings are judgement calls: fix them or tell the
person why not.

## 4 · Files

For a file you made (a render, a carousel slide), call `stage_upload` with its exact
`content_type` and byte size, PUT the bytes to `upload_url`, and put the returned `media_id` in
that media entry as `"id"`. For a file already online, `upload_media` with its URL. Write `alt`
text for pictures.

## 5 · Map channels, validate, show the plan

Write `channels.json` from `list_channels`, mapping each network to its channel id:
`{"x": "ch_...", "linkedin": "ch_..."}`. Then:

```
python3 CHECK posts.json --payload channels.json
```

It writes `payload.json`, the arguments for one `schedule_many` call. Call `validate_post` on
the first post of each network mix (it takes the same fields). Then show the person a table:
date and time, network, text, file. Nothing goes out before they say yes to that table.

## 6 · Queue it

- `"draft": true` (the default): `schedule_many` with `draft: true`. The posts wait in
  PostWharf for the person to publish them. Say where to find them.
- Only when the person said to schedule: `"draft": false`, then `schedule_many`.

The `idempotency_prefix` in the payload makes a retry safe: the same call never queues the batch twice.
Read `refused` in the answer and report each post separately. Fix and resend only the refused ones.

## 7 · After it goes out

`get_status` per post, and `health` for which networks publish for real. A post is published only
when its delivery is live. Never call a queued or simulated post published. A week later,
`get_analytics` shows which version worked: write the next batch from that.

Never schedule, publish, edit or cancel a post the person did not approve.
