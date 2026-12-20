/**
 * Renders the 28 rank badges from badge.js to public/ranks: NN.webp (640 px) and NN-s.webp (160 px), where NN is
 * the rank's position (01 = Bronze 1 … 28 = The Chosen Ones). The hub only ever loads these still images, so the
 * badges cost no 3D work on a page. Run `node scripts/rank-badges/render.mjs` after changing badge.js; it needs the
 * Playwright browser the E2E tests use and takes a few minutes, because it draws without a graphics card.
 * `--sheet` also writes all of them side by side to the path that follows it.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "@playwright/test";

const HERE = import.meta.dirname;
const ROOT = path.join(HERE, "..", "..");
const OUT = path.join(ROOT, "public", "ranks");
const PAGE = `<!doctype html><meta charset=utf8><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<body style="margin:0;background:#060505;display:grid;grid-template-columns:repeat(9,200px);width:1800px"><script type="module">
import { environment, makeRenderer, render } from "/badge.js";
const big = makeRenderer(1280), env = environment(big);
const scaled = (px) => { const c = document.createElement("canvas"); c.width = c.height = px; const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(big.domElement, 0, 0, px, px); return c; };
window.badge = (position) => {
  render(big, env, Math.min(9, Math.floor((position - 1) / 3)), position === 28 ? 3 : ((position - 1) % 3) + 1);
  const large = scaled(640); large.style.width = "200px"; document.body.append(large);
  return [large.toDataURL("image/webp", 0.88), scaled(160).toDataURL("image/webp", 0.9)];
};
document.body.dataset.ready = 1;
</script>`;

const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/") return res.writeHead(200, { "content-type": "text/html" }).end(PAGE);
  const file = url.startsWith("/three/") ? path.join(ROOT, "node_modules", path.normalize(url)) : path.join(HERE, path.basename(url));
  fs.readFile(file, (err, body) => (err ? res.writeHead(404).end() : res.writeHead(200, { "content-type": "text/javascript" }).end(body)));
});

server.listen(0, "127.0.0.1", async () => {
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1800, height: 800 } });
    page.setDefaultTimeout(600_000);
    page.on("pageerror", (e) => console.error(String(e)));
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "commit" });
    await page.waitForSelector("body[data-ready]", { state: "attached" });
    fs.mkdirSync(OUT, { recursive: true });
    for (let position = 1; position <= 28; position++) {
      const [large, small] = await page.evaluate((p) => window.badge(p), position);
      const name = String(position).padStart(2, "0");
      fs.writeFileSync(path.join(OUT, `${name}.webp`), Buffer.from(large.split(",")[1], "base64"));
      fs.writeFileSync(path.join(OUT, `${name}-s.webp`), Buffer.from(small.split(",")[1], "base64"));
      console.log(name);
    }
    const sheet = process.argv.indexOf("--sheet");
    if (sheet > 0) await page.screenshot({ path: process.argv[sheet + 1], fullPage: true });
  } finally {
    await browser.close();
    server.close();
  }
});
