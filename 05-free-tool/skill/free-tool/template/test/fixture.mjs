// A tiny local website for the tests: robots.txt blocks ChatGPT search, the page has no H1.
import http from 'node:http';

export function startFixture() {
  const pages = {
    '/robots.txt': ['text/plain', 'User-agent: OAI-SearchBot\nDisallow: /\n\nUser-agent: *\nAllow: /\nSitemap: /sitemap.xml\n'],
    '/': ['text/html', `<!doctype html><html><head><title>Fixture Co</title>
      <meta name=description content="A fixture page for tests">
      <link rel=canonical href=/>
      <script type="application/ld+json">{"@type":"Organization","name":"Fixture Co"}</script></head>
      <body>${'<p>Plain words a crawler can read without running any script at all. </p>'.repeat(20)}</body></html>`],
    '/hop': null,
  };
  const server = http.createServer((req, res) => {
    if (req.url === '/hostile') {
      // Unclosed tags, a giant tag and blank lines: what made the old regexes run for a minute.
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<title>x' + '<script>'.repeat(40_000) + '<'.repeat(200_000) + `<meta name=${'a'.repeat(200_000)}` + ' \n'.repeat(300_000));
    }
    if (req.url === '/hop') { res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' }); return res.end(); }
    const p = pages[req.url];
    if (!p) { res.writeHead(404); return res.end('nope'); }
    res.writeHead(200, { 'content-type': p[0] });
    res.end(p[1]);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` })));
}
