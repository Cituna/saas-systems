# Google's own pages, per check

Every finding's `fix` names the page it rests on. **Open the page before citing it** (`curl -sL <url>`
or WebFetch) and quote at most a short phrase. Where the page contradicts a check, the page wins and
the finding is a false positive. All links resolved in December 2026; Google moves pages, so follow
redirects and cite where you land.

The check scripts and `checks.md` name these pages by their last path part (for example
`lazy-loading.md` or `breadcrumb.md`). Find that name in the tables below.

`G` = `https://developers.google.com/search/docs`

## Every check

| Name | URL |
|---|---|
| seo-starter-guide | `G/fundamentals/seo-starter-guide` |
| creating-helpful-content | `G/fundamentals/creating-helpful-content` |
| spam-policies | `G/essentials/spam-policies` (scaled content abuse, link spam) |
| ai-optimization-guide | `G/fundamentals/ai-optimization-guide` (AI Overviews and AI Mode are still SEO) |

## meta

| Name | URL |
|---|---|
| title-link | `G/appearance/title-link` |
| snippet | `G/appearance/snippet` (meta descriptions) |
| robots-meta-tag | `G/crawling-indexing/robots-meta-tag` (noindex, nosnippet, max-snippet, max-image-preview) |
| block-indexing | `G/crawling-indexing/block-indexing` |
| google-discover | `G/appearance/google-discover` (large images, max-image-preview:large) |
| site-names | `G/appearance/site-names` |

## headings

| Name | URL |
|---|---|
| title-link | `G/appearance/title-link` (Google may use the main heading as the title link) |
| creating-helpful-content | `G/fundamentals/creating-helpful-content` |

## images

| Name | URL |
|---|---|
| google-images | `G/appearance/google-images` (alt text, file names, dimensions) |
| lazy-loading | `G/crawling-indexing/javascript/lazy-loading` |

## canonical

| Name | URL |
|---|---|
| consolidate-duplicate-urls | `G/crawling-indexing/consolidate-duplicate-urls` |
| canonicalization | `G/crawling-indexing/canonicalization` |
| canonicalization-troubleshooting | `G/crawling-indexing/canonicalization-troubleshooting` |
| 301-redirects | `G/crawling-indexing/301-redirects` |
| url-structure | `G/crawling-indexing/url-structure` |

## duplication

| Name | URL |
|---|---|
| consolidate-duplicate-urls | `G/crawling-indexing/consolidate-duplicate-urls` |
| spam-policies | `G/essentials/spam-policies` (scaled content abuse: many pages, little value each) |
| creating-helpful-content | `G/fundamentals/creating-helpful-content` |

## structure

| Name | URL |
|---|---|
| intro-structured-data | `G/appearance/structured-data/intro-structured-data` |
| sd-policies | `G/appearance/structured-data/sd-policies` (markup must match visible content) |
| breadcrumb | `G/appearance/structured-data/breadcrumb` |
| article | `G/appearance/structured-data/article` (author, datePublished, dateModified) |
| organization | `G/appearance/structured-data/organization` |
| site-names | `G/appearance/site-names` (WebSite schema on the home page) |
| publication-dates | `G/appearance/publication-dates` |
| javascript-seo-basics | `G/crawling-indexing/javascript/javascript-seo-basics` |
| http-status-codes | `https://developers.google.com/crawling/docs/troubleshooting/http-status-codes` (soft 404s) |
| faqpage | retired: `https://developers.google.com/search/updates` ("Removing documentation for the FAQ rich result feature") |

## sitemap

| Name | URL |
|---|---|
| sitemaps-overview | `G/crawling-indexing/sitemaps/overview` |
| build-sitemap | `G/crawling-indexing/sitemaps/build-sitemap` (lastmod, URL form, 50,000-URL limit) |
| large-sitemaps | `G/crawling-indexing/sitemaps/large-sitemaps` (sitemap index files) |
| robots-intro | `G/crawling-indexing/robots/intro` |
| robots-txt-spec | `https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec` |
| google-crawlers | `https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers` (Googlebot, Google-Extended) |

AI crawlers other than Google's: `ai-crawlers.md`.

## links

| Name | URL |
|---|---|
| links-crawlable | `G/crawling-indexing/links-crawlable` (crawlable `<a href>`, descriptive anchor text) |
| 301-redirects | `G/crawling-indexing/301-redirects` |
| url-structure | `G/crawling-indexing/url-structure` |
