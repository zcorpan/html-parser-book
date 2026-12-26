// Renders the cover-derived PNGs in _assets/img/, and the Kindle cover JPEG in
// _print/, from their SVG sources with Firefox Nightly (or Firefox). Each SVG is made self-contained (images and the font
// as data URLs) and drawn on a canvas, so the result doesn't depend on the
// display's pixel ratio. Small PNGs are drawn larger and then halved down to
// size, so that the hatched title looks the same at every size; drawn small
// directly, each hatch line darkens a whole pixel and the text turns solid.
//
// node tools/build-covers.mjs [--html] [--firefox=PATH] [FILE...]
//
// FILE names the outputs to render (e.g. kindle-cover.jpg); the default is all
// of them. --html writes the render page to _print/covers.html and stops; open
// it in Firefox and save window.result (name -> data URL) yourself.
//
// The PNGs are written as full-color PNGs; tools/optimize-pngs.py makes them a
// lot smaller. The Kindle cover is for uploading to KDP (which wants a JPEG or
// TIFF for an ebook), so it goes in _print/ rather than in the repository.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const img = path.join(root, "_assets/img");
const argv = process.argv.slice(2);
const args = Object.fromEntries(argv.filter((arg) => arg.startsWith("--")).map((arg) => {
  const [key, value] = arg.replace(/^--/, "").split("=");
  return [key, value ?? true];
}));

const allCovers = [
  { svg: "leanpub-book-cover.svg", file: "title_page.png", width: 2550, height: 3300 },
  { svg: "leanpub-book-cover.svg", file: "book-cover-small.png", width: 510, height: 660 },
  { svg: "card.svg", file: "card.png", width: 1280, height: 640 },
  { svg: "sticker.svg", file: "sticker.png", width: 2400, height: 2400 },
  { svg: "favicon.svg", file: "favicon.png", width: 192, height: 192 },
  { svg: "leanpub-book-cover.svg", file: "kindle-cover.jpg", dir: "_print", width: 2550, height: 3300 },
];
const only = argv.filter((arg) => !arg.startsWith("--"));
const unknown = only.filter((file) => !allCovers.some((cover) => cover.file === file));
if (unknown.length) {
  die(`unknown output ${unknown.join(", ")}; choose from ${allCovers.map((cover) => cover.file).join(", ")}`);
}
const covers = only.length ? allCovers.filter((cover) => only.includes(cover.file)) : allCovers;

const mediaTypes = { ".png": "image/png", ".jpg": "image/jpeg", ".woff": "font/woff" };
function dataUrl(file) {
  const type = mediaTypes[path.extname(file)] ?? die(`Unknown media type: ${file}`);
  return `data:${type};base64,${fs.readFileSync(file).toString("base64")}`;
}

function die(message) {
  console.error(`build-covers: ${message}`);
  process.exit(1);
}

// Draw at least at title_page.png's 2.2 pixels per SVG unit, by doubling.
const MIN_SCALE = 2.2;
function supersample({ svg, width }) {
  const viewBoxWidth = Number(fs.readFileSync(path.join(img, svg), "utf8").match(/viewBox="[^"]*?([\d.]+) [\d.]+"/)[1]);
  return 2 ** Math.max(0, Math.ceil(Math.log2(MIN_SCALE * viewBoxWidth / width) - 0.01));
}

// SVG used as an image can't load other files, so inline them. Only the WOFF
// is kept from the @font-face src list.
function selfContained({ svg, width, height }) {
  return fs.readFileSync(path.join(img, svg), "utf8")
    .replace(/(xlink:href|href)="([^"#:]+)"/g, (_, attr, href) => `${attr}="${dataUrl(path.join(img, href))}"`)
    .replace(/src:\s*url\('([^']+\.woff)'\)[^;]*;/g, (_, href) => `src: url('${dataUrl(path.join(img, href))}') format('woff');`)
    .replace(/ width="[\d.]+" height="[\d.]+">/, ` width="${width}" height="${height}">`);
}

const page = `<!doctype html>
<meta charset="utf-8">
<title>Covers</title>
<script>
const covers = ${JSON.stringify(covers.map((cover) => {
  const factor = supersample(cover);
  return { ...cover, factor, source: selfContained({ ...cover, width: cover.width * factor, height: cover.height * factor }) };
}))};
async function draw({ source, width, height, factor, file }) {
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([source], { type: "image/svg+xml" }));
  await image.decode();
  // Give the SVG document's web font time to load before drawing.
  await new Promise((resolve) => setTimeout(resolve, 500));
  let canvas = document.createElement("canvas");
  canvas.width = width * factor;
  canvas.height = height * factor;
  const ctx = canvas.getContext("2d");
  // Paint white first, so that antialiased edges don't leave the PNG partly transparent.
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Halving with bilinear smoothing averages each 2x2 block of pixels.
  while (canvas.width > width) {
    const half = document.createElement("canvas");
    half.width = canvas.width / 2;
    half.height = canvas.height / 2;
    const halfCtx = half.getContext("2d");
    halfCtx.imageSmoothingQuality = "high";
    halfCtx.drawImage(canvas, 0, 0, half.width, half.height);
    canvas = half;
  }
  // A high JPEG quality, since the hatching in the title shows artifacts early.
  return file.endsWith(".jpg") ? canvas.toDataURL("image/jpeg", 0.95) : canvas.toDataURL("image/png");
}
(async () => {
  const result = {};
  for (const cover of covers) {
    await draw(cover);
    result[cover.file] = await draw(cover);
  }
  window.result = result;
})();
</script>
`;

const out = path.join(root, "_print");
fs.mkdirSync(out, { recursive: true });
const pageFile = path.join(out, "covers.html");
fs.writeFileSync(pageFile, page);
console.log(`build-covers: wrote ${path.relative(root, pageFile)}`);
if (args.html) {
  process.exit(0);
}

const firefox = [args.firefox, process.env.FIREFOX, "/Applications/Firefox Nightly.app/Contents/MacOS/firefox", "/Applications/Firefox.app/Contents/MacOS/firefox"]
  .filter((candidate) => typeof candidate === "string")
  .find((candidate) => fs.existsSync(candidate)) ?? die("Firefox not found; pass --firefox=PATH.");
const { default: puppeteer } = await import("puppeteer-core");
// Don't let Firefox apply a pending update at startup: it restarts to do so
// (and asks for an admin password if the app isn't owned by the user), which
// puppeteer sees as the browser exiting.
const browser = await puppeteer.launch({ browser: "firefox", executablePath: firefox, headless: true, env: { ...process.env, MOZ_DISABLE_UPDATE_PROCESSING: "1" } });
try {
  const tab = await browser.newPage();
  await tab.goto(pathToFileURL(pageFile).href, { waitUntil: "load" });
  await tab.waitForFunction(() => window.result, { timeout: 60 * 1000, polling: 200 });
  const result = await tab.evaluate(() => window.result);
  for (const { file, dir = "_assets/img" } of covers) {
    const url = result[file];
    fs.writeFileSync(path.join(root, dir, file), Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
    console.log(`build-covers: wrote ${dir}/${file}`);
  }
} finally {
  await browser.close();
}
