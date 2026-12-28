// Renders the timer overlay for the last 2 s (58-60) as transparent PNGs -> out/ovl/%04d.png (60 fps)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.cwd(), OUT = path.join(ROOT, 'out', 'ovl'); fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto(`http://localhost:${port}/index.html`);
  await page.waitForFunction('window.READY === true', null, { timeout: 120000 });
  for (let i = 0; i < 120; i++) {
    await page.evaluate(t => window.overlayAt(t), 58 + i / 60);
    await page.screenshot({ path: path.join(OUT, String(i).padStart(4, '0') + '.png'), omitBackground: true });
  }
  await browser.close(); srv.close();
})();
