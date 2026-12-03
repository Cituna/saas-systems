# 02 · Social posting

**Cost:** $15/mo for PostWharf Starter (7 days free). Claude writes, PostWharf posts.
**Disclosure:** PostWharf is my product.

## What you get

- A Claude Code skill, `social-posting`. It turns one real thing (a result, a lesson, a video) into
  a version written for each network: X, LinkedIn, Threads, Bluesky, Instagram, TikTok, YouTube
  Shorts, Pinterest, Facebook and Telegram.
- `check_posts.py`, an offline checker (stdlib Python, no installs). It catches what a network would
  refuse before anything is sent:
  - text over the limit, counted the way X counts it (a link is 23, most emoji are 2);
  - a network that needs a file and has none;
  - too many pictures, or pictures mixed with video where the network does not allow it;
  - a time already past;
  - the same caption pasted on two networks;
  - em dashes.
- A payload builder: one `schedule_many` call queues the whole week or month through PostWharf's
  MCP server. It sends drafts unless you say to schedule, and it is safe to retry.

## Install

```bash
./install.sh            # into ~/.claude/skills (or: ./install.sh --project)
```

Then connect PostWharf once:

1. Sign up at [postwharf.com](https://postwharf.com), connect your channels, and copy the workspace
   key from the API keys screen.
2. Add the MCP server to Claude Code:

```bash
export POSTWHARF_API_KEY=your_key
claude mcp add --transport http wharf https://mcp.postwharf.com/mcp --header "Authorization: Bearer $POSTWHARF_API_KEY"
```

## Run

Ask Claude: *"Turn this changelog into posts for next week, Monday, Wednesday and Friday at 9."*

The skill:
1. reads your workspace and connected channels;
2. writes each network's version;
3. runs the checker until it passes;
4. uploads any files;
5. calls `validate_post`;
6. shows you a table of every post;
7. queues the batch only after you say yes, as drafts unless you said schedule.

The checker on its own:

```bash
python3 ~/.claude/skills/social-posting/check_posts.py posts.json
python3 ~/.claude/skills/social-posting/check_posts.py posts.json --payload channels.json   # writes payload.json
```

`examples/posts.example.json` shows the format.

## Test it

```bash
./selftest.sh
```

It installs into an empty temporary home folder, checks a good batch and a bad one, and builds the
payload. The payload shape was also checked against PostWharf's live `validate_post`, on 4 Dec 2026.

## Limits

- `networks.json` is a snapshot of PostWharf's `describe_networks` from 4 Dec 2026. The skill reads the
  live one before it schedules, because limits change.
- The X limit assumes a free account (280). Premium accounts can post longer.
- It writes and queues. It does not read comments or reply.
- PostWharf publishes to the 10 networks above. Reddit, Discord, Snapchat and WordPress are not live there.
