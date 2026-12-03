// CANONICALS and URL form (R1, R2). The canonical tag, every internal href and the server's redirects must agree on
// one host shape and one path shape. The fix is normalising the link emitter and 301'ing the losing form, never
// rewriting canonicals to match the links, and never noindex. http:// twins in Google's index need Search Console.
import { rule, idOf, dominantForm, offForm, bareHost, sameUrl } from "../common.mjs";

export default function canonical(site) {
  const all = site.pages, ix = all.filter((p) => p.indexable), N = ix.length;
  const form = dominantForm(ix);
  const host = bareHost(site.host);
  const target = (p) => (p.canonical ? site.known.get(idOf(p.canonical)) : null);
  const targetPage = (p) => (p.canonical ? site.byId.get(idOf(p.canonical)) : null);
  const elsewhere = (p) => p.canonical && idOf(p.canonical) !== idOf(p.finalUrl);
  // internal links whose form disagrees with the site form, counted per page
  const linkOff = new Map();
  for (const p of all) { const off = p.links.filter((l) => offForm(l.to, form)); if (off.length) linkOff.set(p.url, off); }
  const offLinks = [...linkOff.values()].reduce((a, l) => a + l.length, 0), allLinks = all.reduce((a, p) => a + p.links.length, 0);
  const rules = [
    rule("C1", "blocker", "indexable page has no canonical (R1)", ix.filter((p) => !p.canonical), N),
    rule("C2", "blocker", "more than one canonical tag (Google may ignore all of them)", all.filter((p) => new Set(p.canonicals.map((c) => c.trim())).size > 1), all.length, (p) => p.canonicals.join(" | ")),
    rule("C3", "blocker", "canonical points at a different host (staging, old domain?)", ix.filter((p) => p.canonical && bareHost(new URL(p.canonical).host) !== host), N, (p) => p.canonical),
    rule("C4", "blocker", "canonical uses http://", ix.filter((p) => p.canonical?.startsWith("http://")), N, (p) => p.canonical),
    rule("C5", "blocker", "canonical points at another URL (verify: deliberate consolidation, or a template bug?)", ix.filter(elsewhere), N, (p) => `-> ${p.canonical}`),
    // verification-traps §R: the exact pair Google warns against
    rule("C6", "blocker", "noindex AND a canonical pointing elsewhere (the pair Google warns against; fix is a 301, not noindex)", all.filter((p) => !p.indexable && elsewhere(p)), all.length, (p) => `${p.robots} -> ${p.canonical}`),
    rule("C7", "blocker", "canonical target is broken, redirects, or is noindex (checked where the target is in the crawl cache)", ix.filter((p) => {
      const t = target(p), tp = targetPage(p); if (!t) return false;
      return !t.ok || (t.finalUrl && idOf(t.finalUrl) !== idOf(p.canonical)) || (tp && !tp.indexable);
    }), N, (p) => { const t = target(p), tp = targetPage(p); return `${p.canonical}: ${!t.ok ? `status ${t.status ?? t.error}` : tp && !tp.indexable ? "noindex" : `redirects to ${t.finalUrl}`}`; }),
    rule("C8", "blocker", "canonical chain: the target's own canonical points somewhere else", ix.filter((p) => { const tp = targetPage(p); return elsewhere(p) && tp?.canonical && idOf(tp.canonical) !== idOf(tp.finalUrl); }), N, (p) => `${p.canonical} -> ${targetPage(p).canonical}`),
    rule("C9", "blocker", "sitemap URL redirects to a different form (R2)", all.filter((p) => !sameUrl(p.finalUrl, p.url)), all.length, (p) => `${p.url} -> ${p.finalUrl}`),
    rule("C10", "blocker", "canonical not in the site's dominant URL form (R2)", ix.filter((p) => p.canonical && offForm(p.canonical, form)), N, (p) => p.canonical),
    rule("C11", "blocker", `pages whose internal links use the other URL form (R2): ${offLinks} of ${allLinks} internal links`, all.filter((p) => linkOff.has(p.url)), all.length, (p) => { const l = linkOff.get(p.url); return `${l.length} links, e.g. ${l.slice(0, 2).map((x) => x.raw).join("  ")}`; }),
    rule("C12", "info", "canonical is a relative URL (valid, but absolute is Google's recommendation)", ix.filter((p) => p.canonicals[0] && !/^https?:\/\//.test(p.canonicals[0])), N, (p) => p.canonicals[0]),
  ];
  const notes = [form ? `site form from ${form.basis}: ${form.https ? "https" : "http"}, ${form.www ? "www" : "bare host"}, ${form.slash ? "trailing slash" : "no trailing slash"}` : "no canonicals, so no site form could be read"];
  return { check: "canonical", scope: `${N} indexable of ${all.length} pages; ${allLinks} internal links read`, notes, rules, extra: { form } };
}
