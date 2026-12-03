// Headings: the H1 and the H2-H6 outline of the main content. Most of this warns: what matters is that the H1 and
// the title describe the same page and that sections are labelled. Question headings belong only on real sub-questions,
// never on every section (the AI chunking Google does not recommend).
import { rule, terms, shared, brandWords } from "../common.mjs";

// Section headings every page carries (a newsletter box, "Related reading", "Sources"): they label the template, not the
// page, so the question-heading rule must not count them, and a page whose only H2s are these has no outline of its own.
const STOCK = /^(faqs?|frequently asked questions|common questions|questions and answers|q ?& ?a|related (reading|articles|posts|guides|tools|pages)|read next|continue reading|more (from|on|guides|articles)|you may also like|sources?( consulted| and methodology)?|references|further reading|key takeaways|summary|conclusion|final thoughts|share( this)?|subscribe|newsletter|stay (in the loop|up to date|informed|at the forefront.*)|get (started|in touch)|contact us|about the author|table of contents|contents|on this page|in this (article|guide))\b/i;
const FAQ = /^(faqs?|frequently asked questions|common questions|questions and answers|q ?& ?a)\b/i;
const key = (t) => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();

export default function headings(site) {
  const ix = site.pages.filter((p) => p.indexable), N = ix.length, drop = brandWords(site.host);
  const content = ix.filter((p) => ["article", "compare", "faq", "family"].includes(p.kind));
  const h1count = new Map(); ix.forEach((p) => p.h1s[0] && h1count.set(p.h1s[0], (h1count.get(p.h1s[0]) || 0) + 1));
  const skips = (p) => { const out = []; for (let i = 1; i < p.outline.length; i++) if (p.outline[i].lvl > p.outline[i - 1].lvl + 1) out.push(`h${p.outline[i - 1].lvl}->h${p.outline[i].lvl} "${p.outline[i].t.slice(0, 50)}"`); return out; };
  const dupH2 = (p) => { const c = new Map(); p.outline.filter((h) => h.lvl === 2 && !FAQ.test(h.t)).forEach((h) => c.set(key(h.t), (c.get(key(h.t)) || 0) + 1)); return [...c].filter(([, n]) => n > 1).map(([t]) => t); }; // repeated FAQs are H11
  const h2s = (p) => p.outline.filter((h) => h.lvl === 2);
  // an H2 on a fifth of the pages (5+) is template chrome on this site, whatever its words
  const h2pages = new Map(); for (const p of ix) for (const k of new Set(h2s(p).map((h) => key(h.t)))) h2pages.set(k, (h2pages.get(k) || 0) + 1);
  const stock = (h) => STOCK.test(h.t) || (h2pages.get(key(h.t)) || 0) >= Math.max(5, N * 0.2);
  const own = (p) => h2s(p).filter((h) => !stock(h));
  const faqs = (p) => p.outline.filter((h) => h.lvl <= 3 && FAQ.test(h.t)).length;
  const rules = [
    rule("H1", "warn", "no <h1>", ix.filter((p) => !p.h1s.length), N),
    rule("H2", "info", "more than one <h1> (often a logo or card title in <h1>)", ix.filter((p) => p.h1s.length > 1), N, (p) => p.h1s.slice(0, 3).join(" | ")),
    rule("H3", "warn", "empty heading tag", ix.filter((p) => p.emptyHeadings), N, (p) => `${p.emptyHeadings} empty`),
    rule("H4", "warn", "same <h1> on more than one page (intent collision? see duplication)", ix.filter((p) => p.h1s[0] && h1count.get(p.h1s[0]) > 1), N, (p) => `${h1count.get(p.h1s[0])}x: ${p.h1s[0]}`),
    // title and H1 share no topic word: the result promises one thing and the page says another
    rule("H5", "warn", "<h1> and <title> share no topic word", ix.filter((p) => p.h1s[0] && p.title && shared(terms(p.h1s[0], drop), terms(p.title, drop)) === 0 && terms(p.h1s[0], drop).size > 0), N, (p) => `title "${p.title}" / h1 "${p.h1s[0]}"`),
    rule("H6", "warn", "content page over 500 words with no <h2>", content.filter((p) => p.words > 500 && !h2s(p).length), content.length, (p) => `${p.words} words`),
    // stock sections ("Frequently asked questions", "Related reading", a newsletter) are left out of the count: a page
    // whose own sections are all questions is the AI chunking Google rejects, whatever the template appends after them
    rule("H7", "warn", "every <h2> of the page's own sections is a question (4+ sections; stock headings like FAQ or Related reading left out) - question headings are for real sub-intents", ix.filter((p) => own(p).length >= 4 && own(p).every((h) => /\?\s*$/.test(h.t))), N, (p) => `${own(p).length} of ${own(p).length} own H2s are questions, e.g. "${own(p)[0].t.slice(0, 70)}"`),
    rule("H8", "info", "heading level skipped in the outline", ix.filter((p) => skips(p).length), N, (p) => skips(p).slice(0, 2).join("; ")),
    rule("H9", "info", "the same <h2> twice on one page", ix.filter((p) => dupH2(p).length), N, (p) => dupH2(p).slice(0, 2).join(" | ")),
    rule("H10", "info", "heading over 110 characters (a sentence styled as a heading?)", ix.filter((p) => p.outline.some((h) => h.t.length > 110)), N, (p) => p.outline.find((h) => h.t.length > 110).t.slice(0, 100)),
    // an enrichment step that appends "new sections + another FAQ" leaves FAQ -> sections -> FAQ: merge into one
    rule("H11", "warn", "more than one FAQ section on the page (an enrichment step appended another: merge them into one)", ix.filter((p) => faqs(p) > 1), N, (p) => `${faqs(p)} FAQ headings`),
    rule("H12", "info", "a heading comes before the <h1> in source order (a newsletter or sidebar title is read first)", ix.filter((p) => p.headBeforeH1), N, (p) => p.headBeforeH1),
    rule("H13", "warn", "every <h2> on the page is a stock heading the template carries everywhere (a newsletter or CTA): no heading names this page's own sections", ix.filter((p) => p.words >= 150 && h2s(p).length && !own(p).length), N, (p) => h2s(p).map((h) => `"${h.t.slice(0, 50)}"`).join(", ")),
  ];
  const outlineOf = Object.fromEntries(ix.map((p) => [p.url, p.outline.filter((h) => h.lvl <= 3).slice(0, 25).map((h) => `${"  ".repeat(h.lvl - 1)}h${h.lvl} ${h.t.slice(0, 90)}`)]));
  return { check: "headings", scope: `${N} indexable pages, ${content.length} content pages; outline read inside the main content`, rules, extra: { outlines: outlineOf } };
}
