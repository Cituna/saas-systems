# AI crawlers: who reads the site, and what blocking each one does

Compiled from each vendor's own page (checked December 2026). Vendors change these pages: **read
the vendor's page before citing a row**, and say so when it disagrees with this table.

Search crawlers decide whether a site can appear in that engine's answers. Training crawlers decide
whether new pages may be used to train models. Blocking a training crawler is the owner's choice and
does not remove the site from search. Blocking a search crawler does.

| Vendor | Token | Kind | What blocking it does |
|---|---|---|---|
| Google | `Googlebot` | search | Removes pages from Google Search, which includes AI Overviews and AI Mode |
| Google | `Google-Extended` | training control | A robots.txt token only (no separate crawler). Google says it has no effect on Google Search |
| Microsoft | `Bingbot` | search | Removes pages from Bing, which Copilot and others build on |
| OpenAI | `OAI-SearchBot` | search | Sites opted out are not shown in ChatGPT search answers |
| OpenAI | `GPTBot` | training | Opts new pages out of training; independent of OAI-SearchBot |
| OpenAI | `ChatGPT-User` | user-triggered | Visits a page when a user asks. OpenAI says robots.txt rules may not apply and it does not decide search inclusion |
| Perplexity | `PerplexityBot` | search | Removes pages from Perplexity's search results. Perplexity says it is not used for model training |
| Perplexity | `Perplexity-User` | user-triggered | Visits a page when a user asks; not used for crawling or training |
| Anthropic | `Claude-SearchBot` | search | Stops Claude's search from indexing the site; can reduce visibility in Claude's answers |
| Anthropic | `ClaudeBot` | training | Asks that future pages be left out of training |
| Anthropic | `Claude-User` | user-triggered | Controls whether user-initiated requests from Claude can fetch the site |
| Common Crawl | `CCBot` | open dataset | Leaves new pages out of the public crawl that many models train on |
| Apple | `Applebot` / `Applebot-Extended` | search / training control | Applebot powers Siri and Spotlight results; Applebot-Extended controls use for training |
| xAI | none documented | | Grok's crawler has no published robots.txt token at the time of writing |

## Sources

- OpenAI: https://developers.openai.com/api/docs/bots
- Perplexity: https://docs.perplexity.ai/docs/resources/perplexity-crawlers
- Anthropic: https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
- Google: https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers
- Microsoft: https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0
- Apple: https://support.apple.com/en-us/119829
- Common Crawl: https://commoncrawl.org/ccbot

## JavaScript

None of the OpenAI, Anthropic or Perplexity pages above says their crawlers run JavaScript. Treat
the server HTML as what they read: a page whose text appears only after scripts run may be empty to
them (check S20). Google renders JavaScript, but later than it crawls.

## What the checks do with this

SM7 reports a search crawler that robots.txt blocks (a finding). SM8 reports a blocked training
crawler (information only: the owner's choice). The token lists live in `scripts/checks/sitemap.mjs`.
