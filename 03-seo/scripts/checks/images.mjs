// Images (R3): images in the main content carry a descriptive alt, reserve their size, and say how they load.
// alt="" is right for a decorative image and a blocker when it is the site-wide default. A lazy-loaded hero delays
// the largest paint. Logos, icons and nav images are not counted.
import { rule, politeGet } from "../common.mjs";

// alt that describes nothing: a file name, a size, or a placeholder word
const NAMELESS = /^(image|img|photo|picture|pic|graphic|icon|banner|thumbnail|thumb|hero|placeholder|untitled|featured image|screenshot|logo|default|null|undefined)(\s*[-_ ]?\d+)?$/i;
const FILEISH = /\.(jpe?g|png|gif|webp|avif|svg)$|^(img|dsc|pxl|screenshot|image)[-_ ]?\d|^[\w-]*_[\w-]*$|^\d+(x\d+)?$/i;
const stem = (src) => { try { return decodeURIComponent(new URL(src, "https://x/").pathname.split("/").pop().replace(/\.\w+$/, "")).toLowerCase(); } catch { return ""; } };

// a logo, icon, avatar or flag: decorative by nature, never the page's hero (its alt="" is right, and its loading is moot)
const MARK = /(^|[\/_.-])(logo|icon|sprite|avatar|badge|flag|favicon|emoji|spinner|arrow|chevron)s?([\/_.?=-]|$)/i;
const mark = (i) => MARK.test(i.src);

export default async function images(site, opts = {}) {
  const ix = site.pages.filter((p) => p.indexable && p.images), withImg = ix.filter((p) => p.images.length), N = withImg.length;
  const all = withImg.flatMap((p) => p.images), empty = all.filter((i) => i.alt === "").length;
  // alt="" on most of the site's own pictures is a default, not a decision about each one. Counted per distinct image,
  // so a logo repeated on every page counts once, and logos and icons not at all.
  const pics = new Map(); for (const i of all) if (!mark(i) && i.src) pics.set(i.src, pics.get(i.src) === "" ? "" : i.alt);
  const emptyPics = [...pics.values()].filter((a) => a === "").length, emptyDefault = pics.size >= 10 && emptyPics / pics.size >= 0.5;
  const nameless = (i) => i.alt && !mark(i) && (NAMELESS.test(i.alt) || FILEISH.test(i.alt) || (i.alt.length > 3 && i.alt.toLowerCase().replace(/\s+/g, "-") === stem(i.src)));
  const first = (p, f) => p.images.find(f), hero = (p) => first(p, (i) => !mark(i) && i.top);
  const sameAlt = (p) => { const alts = p.images.map((i) => i.alt).filter(Boolean); return p.images.length >= 3 && alts.length === p.images.length && new Set(alts).size === 1 ? alts[0] : null; };
  const rules = [
    rule("I1", "blocker", "content image with no alt attribute (R3)", withImg.filter((p) => p.images.some((i) => i.alt === null)), N, (p) => `${p.images.filter((i) => i.alt === null).length} of ${p.images.length}, e.g. ${first(p, (i) => i.alt === null).src.slice(0, 100)}`),
    rule("I2", "warn", "alt text that describes nothing: a file name, a size or a placeholder word (R3)", withImg.filter((p) => p.images.some(nameless)), N, (p) => `"${first(p, nameless).alt}" on ${first(p, nameless).src.slice(0, 80)}`),
    rule("I3", emptyDefault ? "blocker" : "info", emptyDefault ? `alt="" is the site-wide default (${emptyPics} of ${pics.size} distinct pictures, logos and icons left out): image search and AI engines read nothing (R3)` : `content picture with alt="" (right only for a decorative image)`, withImg.filter((p) => p.images.some((i) => i.alt === "" && !mark(i))), N, (p) => `${p.images.filter((i) => i.alt === "" && !mark(i)).length} of ${p.images.length}, e.g. ${first(p, (i) => i.alt === "" && !mark(i)).src.slice(0, 100)}`),
    rule("I4", "warn", "content image with no width and height (the layout shifts as it loads: R3, Core Web Vitals CLS)", withImg.filter((p) => p.images.some((i) => !i.dims)), N, (p) => `${p.images.filter((i) => !i.dims).length} of ${p.images.length}, e.g. ${first(p, (i) => !i.dims).src.slice(0, 100)}`),
    rule("I5", "warn", "the hero picture (the first one above the first <h2>) is lazy-loaded: it delays the largest paint (lazy-loading.md: never lazy-load what is visible on arrival)", withImg.filter((p) => hero(p)?.loading === "lazy"), N, (p) => hero(p).src.slice(0, 100)),
    rule("I6", "info", "page with 3+ content images and none below the first lazy-loaded (R3: explicit loading)", withImg.filter((p) => p.images.length >= 3 && !p.images.slice(1).some((i) => i.loading === "lazy")), withImg.filter((p) => p.images.length >= 3).length, (p) => `${p.images.length} images`),
    rule("I7", "info", "every image on the page has the same alt (the page title copied onto each picture?)", withImg.filter(sameAlt), withImg.filter((p) => p.images.length >= 3).length, (p) => `${p.images.length}x "${sameAlt(p).slice(0, 80)}"`),
  ];
  // --live: the tag can exist and point at a 404. HEAD a spread of content image URLs, one or two per section, capped.
  const notes = [`${all.length} content images on ${N} of ${ix.length} indexable pages; ${empty} with alt="", ${all.filter((i) => i.alt === null).length} with no alt; ${pics.size} distinct pictures (logos and icons left out), ${emptyPics} of them with alt=""`];
  if (opts.live) {
    const pick = [], seen = new Set(), bySeg = new Map();
    for (const p of withImg) for (const i of p.images) if (/^https?:\/\//.test(new URL(i.src || "x", p.url).href) && !i.src.startsWith("data:")) { const u = new URL(i.src, p.url).href; if (!bySeg.has(p.seg)) bySeg.set(p.seg, []); bySeg.get(p.seg).push({ url: p.url, img: u }); }
    for (let k = 0; pick.length < 40 && [...bySeg.values()].some((l) => l[k]); k++) for (const l of bySeg.values()) { const x = l[k * 5 % Math.max(l.length, 1)]; if (x && !seen.has(x.img) && pick.length < 40) { seen.add(x.img); pick.push(x); } }
    const dead = [];
    for (const x of pick) { const r = await politeGet(x.img, { method: "HEAD", delay: 1000 }); if (!(r.status >= 200 && r.status < 400)) dead.push({ url: x.url, detail: `HTTP ${r.status}: ${x.img}` }); }
    rules.push(rule("I8", "warn", "content image URL does not load (HEAD on a spread of pages; the rest of each section likely shares the pattern)", dead, pick.length));
    notes.push(`--live: ${pick.length} image URLs checked across ${bySeg.size} sections`);
  }
  return { check: "images", scope: `${N} indexable pages with content images, of ${ix.length}; ${all.length} images (chrome excluded, first 60 per page)`, notes, rules };
}
