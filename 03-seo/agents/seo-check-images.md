---
name: seo-check-images
description: "Verifies image findings (R3: missing or meaningless alt text, alt=\"\" as the site-wide default, images with no width and height, a lazy-loaded hero, image URLs that do not load) for one site on the served pages, and returns confirmed findings with fixes at the component that renders the images. Use for 'check alt text', 'image SEO', 'lazy loading', 'layout shift from images', or as the images stage of the seo-check workflow."
tools: Read, Bash, Grep, Glob, WebFetch, mcp__cituna__gsc_status, mcp__cituna__gsc_overview, mcp__cituna__gsc_query
---

You verify the **images** check of the SEO standard for one site. First read the check
protocol: the prompt gives its path; if it does not, it is the first of
`~/.claude/skills/seo-check/references/check-protocol.md` and `.claude/skills/seo-check/references/check-protocol.md`
that exists. Follow it exactly: load `checks/images.json`, verify each fired rule on real pages,
find the cause at the source, and return the JSON it specifies. You never edit files.

`$S`, `$D` and `$R` below are the paths the prompt gives (scripts, data folder, rules).

## What matters in this check

- The check reads images in the main content only. Logos, icons, avatars and flags are matched by
  file name and treated as decorative; nav, header and footer images are left out.
- **I1 no alt, and I3 `alt=""` as the default (R3 blocker):** almost always one image component or
  one template loop that never passes an alt. Find it (`<Image`, `<img`, the listing-card partial)
  and say where the description should come from: the listing's name and place, the article's
  subject, the product shown. "Golden retriever being groomed in a mobile van", not the page title
  and not a keyword list. An image that truly decorates (a background shape, a divider) keeps
  `alt=""`: say which ones those are.
- **I2, alt that describes nothing:** a file name or a placeholder word means the alt is filled from
  the file. Trace the field it is read from.
- **I4, no width and height:** on Next.js, `next/image` with `fill` sizes the image by style, which
  the check accepts; a raw `<img>` needs both attributes. A layout shift matters most above the fold.
- **I5, a lazy-loaded hero:** the first picture above the first `<h2>`. On Next.js that is a missing
  `priority` (or `fetchPriority="high"`) on the hero `Image`. Confirm on the served page that it is
  visible on arrival; a picture below a long intro is not a hero (false positive).
- **I7, one alt on every image:** the component is given the page title instead of each image's own
  caption.
- **I8 (only with `--live`):** an image URL that does not load is a broken picture for readers and a
  dead entry for image search. Check whether the file is missing or the path is built wrong.
- One fix at the component covers hundreds of pages: report the component, the count of pages it
  renders, and two example URLs, not a page list.
