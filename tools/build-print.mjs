#!/usr/bin/env node
// Builds the print edition for Lulu from the single-page book:
//
//   _print/interior.html -> _print/html-parser-book-interior.pdf
//   _print/cover.html    -> _print/html-parser-book-cover.pdf
//
// The interior is paginated by Paged.js (running heads, page numbers, URL
// footnotes, page references) and printed by Firefox, driven by puppeteer over
// WebDriver BiDi. Run `npm run build:html` first.
//
// Options:
//   --html          Only write the HTML files (to preview them in a browser).
//   --pages=N       Interior page count for the cover's spine (with --html).
//   --spine=IN      Spine width in inches, overriding the computed width
//                   (use the value from Lulu's cover template).
//   --firefox=PATH  Firefox binary. Defaults to $FIREFOX, then Firefox.app,
//                   then Firefox Nightly.app.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import QRCode from "qrcode";

const root = path.resolve(import.meta.dirname, "..");
const site = path.join(root, "_site");
const out = path.join(root, "_print");

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, value = true] = arg.replace(/^--/, "").split("=");
    return [key, value];
  })
);

// Lulu's "Executive" trim size. Lulu's Book Creation Guide: 0.125in bleed on
// every side, 0.5in safety margin, and for 151 to 400 pages a total inside
// margin of 1in (400 to 600 pages: 1.125in).
const trim = { width: 7, height: 10 };
const bleed = 0.125;
const margins = { top: 0.85, bottom: 0.8, inside: 1, outside: 0.7 };

// Lulu's paperback spine formula: pages / 444 + 0.06 in.
const spineWidth = (pages) => pages / 444 + 0.06;

const bookUrl = "https://htmlparser.info/";
const repoUrl = "https://github.com/zcorpan/html-parser-book";

function die(message) {
  console.error(`build-print: ${message}`);
  process.exit(1);
}

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function git(...gitArgs) {
  return execFileSync("git", gitArgs, { cwd: root, encoding: "utf8", env: { ...process.env, TZ: "UTC" } }).trim();
}

function edition() {
  const sha = git("rev-parse", "HEAD");
  const date = git("log", "-1", "--date=format-local:%Y-%m-%d", "--format=%cd", sha);
  const firstYear = git("log", "--reverse", "--date=format-local:%Y", "--format=%cd").split("\n")[0];
  const dirty = git("status", "--porcelain", "--", "manuscript", "_assets", "_includes", "tools") !== "";
  if (dirty) {
    console.warn("build-print: uncommitted changes; the printed commit doesn't match the content.");
  }
  return { sha, short: sha.slice(0, 12), date, firstYear, year: date.slice(0, 4), dirty };
}

async function qr(url, { light = "#ffffff", margin = 0 } = {}) {
  return QRCode.toString(url, { type: "svg", margin, errorCorrectionLevel: "M", color: { dark: "#000000", light } });
}

// @font-face rules from the @fontsource packages, with URLs relative to _print/.
function fontCss() {
  const sheets = [
    // Static instances: Firefox embeds variable fonts in PDFs as Type 3 fonts.
    "@fontsource/inter/400.css",
    "@fontsource/inter/400-italic.css",
    "@fontsource/inter/600.css",
    "@fontsource/inter/600-italic.css",
    "@fontsource/inter/700.css",
    "@fontsource/inter/800.css",
    "@fontsource/source-serif-4/400-italic.css",
    "@fontsource/dejavu-mono/400.css",
    "@fontsource/dejavu-mono/700.css",
    "@fontsource/dejavu-mono/400-italic.css",
    "@fontsource/dejavu-sans/400.css",
    "@fontsource/dejavu-sans/700.css",
    "@fontsource/noto-sans-symbols-2/400.css",
  ];
  const css = sheets.map((sheet) => {
    const dir = path.dirname(sheet);
    return fs
      .readFileSync(path.join(root, "node_modules", sheet), "utf8")
      .replace(/url\(\.\/files\//g, `url(../node_modules/${dir}/files/`);
  });
  css.push(fs.readFileSync(path.join(root, "tools/print/fonts/noto-sans-jp.css"), "utf8"));
  css.push(`@font-face {
  font-family: Archistico;
  src: url(../_site/_assets/fonts/Archistico_Bold.woff) format("woff");
}`);
  return css.join("\n");
}

function readSite(file) {
  const fullPath = path.join(site, file);
  if (!fs.existsSync(fullPath)) {
    die(`${fullPath} not found; run npm run build:html first.`);
  }
  return fs.readFileSync(fullPath, "utf8");
}

function siteAssets(html) {
  return html.replace(/(src|href)="\/_assets\//g, '$1="../_site/_assets/');
}

const textOf = (html) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();

async function interiorHtml(ed) {
  const single = readSite("book/index.html");
  const main = single.match(/<main id="book">([\s\S]*)<\/main>/);
  if (!main) {
    die('no <main id="book"> in _site/book/index.html');
  }
  // Leave out the web-only header (title and chapter list).
  let book = siteAssets(main[1]).replace(/^\s*<header>[\s\S]*?<\/header>/, "");

  // The parsing model diagram, inline rather than an <img>: without its drop
  // shadow filter (which Firefox rasterizes, with transparency) and in the
  // print fonts (an SVG image would use the system's sans-serif and monospace).
  book = book.replace(/<img src="[^"]*\/parsing-model-overview\.svg" alt="([^"]*)">/, (_, alt) =>
    fs
      .readFileSync(path.join(root, "_assets/img/parsing-model-overview-flat.svg"), "utf8")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<filter[\s\S]*?<\/filter>/, "")
      .replace(/ filter="url\(#dropshadow\)"/g, "")
      .replace(/id="grad"/, 'id="parsing-model-grad"')
      .replace(/url\(#grad\)/g, "url(#parsing-model-grad)")
      .replace('font-family="sans-serif"', 'font-family="Inter, sans-serif"')
      .replace(/font-family="monospace"/g, 'font-family="DejaVu Mono, monospace"')
      .replace("<svg ", `<svg role="img" aria-label="${alt}" `)
      .replace(/\n\s*\n/g, "\n")
  );
  if (/parsing-model-overview\.svg/.test(book)) {
    die("couldn't inline parsing-model-overview.svg");
  }

  // Table of contents (chapters and their sections), and a QR code on each
  // chapter opener that points to the web version, where the links work.
  const toc = [];
  const chapters = book.split(/(?=<section class="book-chapter")/);
  for (let i = 0; i < chapters.length; i++) {
    const h1 = chapters[i].match(/<h1 id="([^"]+)">([\s\S]*?)<\/h1>/);
    if (!h1) {
      continue;
    }
    const [, slug, title] = h1;
    toc.push({ level: 1, id: slug, html: textOf(title) });
    for (const [, id, html] of chapters[i].matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)) {
      toc.push({ level: 2, id, html: html.replace(/<\/?a\b[^>]*>/g, "") });
    }

    const appendix = /^Appendix\b/.test(textOf(title));
    const url = `${bookUrl}${slug}/`;
    const online = `<aside class="chapter-online">${await qr(url)}<p>Read this ${appendix ? "appendix" : "chapter"} online, with working links: <strong>${escapeHtml(url.replace(/^https:\/\//, ""))}</strong></p></aside>`;
    chapters[i] = chapters[i]
      .replace('<section class="book-chapter" headingoffset="1">', `<section class="book-chapter${appendix ? " appendix" : ""}">`)
      .replace(/(<h1 id="[^"]+">[\s\S]*?<\/h1>\s*(?:<p><img [^>]*><\/p>)?)/, `$1\n${online}`);
  }
  book = chapters.join("");

  const tocItems = toc
    .map(
      (entry) =>
        `<li class="${entry.level === 1 ? "chapter" : "section"}"><a href="#${entry.id}"><span>${entry.html}</span><span class="leader"></span></a></li>`
    )
    .join("\n");

  const title = "Idiosyncrasies of the HTML parser";
  const styleCss = fs.readFileSync(path.join(site, "_assets/css/style.css"), "utf8");
  const printCss = fs.readFileSync(path.join(root, "tools/print/print.css"), "utf8");
  const pageCss = `@page {
  size: ${trim.width}in ${trim.height}in;
  bleed: ${bleed}in;
  marks: none;
  margin: ${margins.top}in ${margins.outside}in ${margins.bottom}in ${margins.inside}in;
}
@page :left {
  margin-left: ${margins.outside}in;
  margin-right: ${margins.inside}in;
}
@page :right {
  margin-left: ${margins.inside}in;
  margin-right: ${margins.outside}in;
}`;

  const front = `<div class="front">
<section class="title-page" id="title-page">
<p class="book-title">Idiosyncrasies<br>of the<br>HTML parser</p>
<p class="author">Simon Pieters</p>
<img src="../_site/_assets/img/Platypus_sketch_by_Hmich176.png" alt="Sketch of a platypus.">
</section>
<section class="copyright-page" id="copyright">
<div class="online">${await qr(bookUrl)}<p><strong>Read it online, with working links:</strong><br>htmlparser.info</p></div>
<p><strong>${title}</strong><br>by Simon Pieters</p>
<p>Copyright © ${ed.firstYear}–${ed.year} Simon Pieters. The text and images are licensed under the Creative Commons Attribution 4.0 International License (CC BY 4.0), except as follows. The platypus sketch is by Hmich176, licensed under CC BY-SA 3.0, and so is the cover, which includes it. Quotes from and images taken from the WHATWG HTML standard are © WHATWG (Apple, Google, Mozilla, Microsoft), licensed under CC BY 4.0. Other quoted material (emails, blog posts, X posts, and so on) remains under the copyright of its authors.</p>
<p>The cover and title page are set in Archistico. The text is set in Inter, DejaVu Sans Mono, Source Serif 4 and Noto Sans JP.</p>
<p>Source and issue tracker: github.com/zcorpan/html-parser-book</p>
<p>This printing was made from commit ${ed.short}${ed.dirty ? " (with uncommitted changes)" : ""}, ${ed.date}.</p>
</section>
<nav class="print-toc" id="contents">
<h2>Contents</h2>
<ol>
${tocItems}
</ol>
</nav>
</div>`;

  return `<!doctype html>
<html lang="en" class="book-print">
<meta charset="utf-8">
<title>${title}</title>
<style>
${fontCss()}
</style>
<style>
${styleCss}
</style>
<style>
${pageCss}
${printCss}
</style>
<script src="../tools/print/prepare.js"></script>
<script src="../node_modules/pagedjs/dist/paged.polyfill.js"></script>
<body>
${front}
<main id="book">
${book}
</main>
</body>
</html>
`;
}

function aboutParagraphs() {
  const home = readSite("index.html");
  const about = home.match(/<h2 id="about-this-book">[\s\S]*?<\/h2>([\s\S]*?)<h2/);
  if (!about) {
    die("no About this Book section in _site/index.html");
  }
  // Drop the paragraph about the other formats; the back cover says where to
  // read it online.
  return [...about[1].matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]).filter((p) => !/also available/.test(p));
}

async function coverHtml(ed, pages) {
  const spine = args.spine ? Number(args.spine) : spineWidth(pages);
  const width = 2 * bleed + 2 * trim.width + spine;
  const height = 2 * bleed + trim.height;
  const back = bleed;
  const spineX = bleed + trim.width;
  const frontX = spineX + spine;
  // The front cover is _assets/img/leanpub-book-cover.svg (the cover on the
  // web and on Leanpub): its 1159 x 1500 box scaled to fit the trim box, with
  // the white and green background extended to fill it. The white band ends
  // at y=195 (33% of the box), on the back cover and spine too.
  const art = { x: -79.5, y: -300, width: 1159, height: 1500, bandEnd: 195 };
  const inPerUnit = Math.min(trim.width / art.width, trim.height / art.height);
  const viewBox = {
    width: trim.width / inPerUnit,
    height: trim.height / inPerUnit,
  };
  viewBox.x = art.x - (viewBox.width - art.width) / 2;
  viewBox.y = art.y - (viewBox.height - art.height) / 2;
  const bandHeight = bleed + (art.bandEnd - viewBox.y) * inPerUnit;
  const about = aboutParagraphs();

  return {
    spine,
    width,
    height,
    html: `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Idiosyncrasies of the HTML parser (cover)</title>
<style>
${fontCss()}
@page { size: ${width}in ${height}in; margin: 0; }
:root { --green: darkseagreen; --text: #10200f; }
html, body { margin: 0; }
body { width: ${width}in; height: ${height}in; position: relative; overflow: hidden; background: var(--green); font-family: Inter, sans-serif; color: var(--text); print-color-adjust: exact; }
.band { position: absolute; inset: 0 0 auto 0; height: ${bandHeight}in; background: white; }
.panel { position: absolute; top: ${bleed}in; height: ${trim.height}in; }
.back { left: ${back}in; width: ${trim.width}in; }
.spine { left: ${spineX}in; width: ${spine}in; }
.front { left: ${frontX}in; width: ${trim.width}in; }
.front svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.front text { font-family: Archistico, serif; }
.spine-text { position: absolute; top: 0; left: 50%; width: ${trim.height}in; height: ${spine}in; transform-origin: 0 0; transform: rotate(90deg) translateY(-50%); display: flex; align-items: center; justify-content: space-between; box-sizing: border-box; padding-inline: 0.6in; font-family: Archistico, serif; white-space: nowrap; }
.spine-text .title { font-size: ${Math.min(20, spine * 26).toFixed(1)}pt; }
.spine-text .author { font-size: ${Math.min(15, spine * 19).toFixed(1)}pt; }
.back-content { position: absolute; inset: 0.6in 0.65in 0.6in 0.65in; display: flex; flex-direction: column; }
.back h2 { position: absolute; left: 0; top: ${((120 - viewBox.y) * inPerUnit - 0.6).toFixed(3)}in; translate: 0 -80%; font-family: Archistico, serif; font-weight: normal; font-size: 24pt; line-height: 1; margin: 0; }
.back .about { margin-top: ${(bandHeight - bleed - 0.6 + 0.35).toFixed(3)}in; font-size: 11.5pt; line-height: 1.5; hyphens: auto; }
.back .about p { margin: 0 0 0.8em; }
.back .colophon { margin-top: auto; display: flex; align-items: end; gap: 0.18in; font-size: 8.5pt; line-height: 1.45; }
.back .colophon svg { width: 0.95in; height: 0.95in; flex: none; }
.back .colophon p { margin: 0; }
.back .colophon strong { font-size: 10.5pt; }
</style>
<div class="band"></div>
<div class="panel back">
  <div class="back-content">
    <h2>About this Book</h2>
    <div class="about">
${about.map((p) => `      <p>${p}</p>`).join("\n")}
    </div>
    <div class="colophon">
      ${await qr(bookUrl, { margin: 2 })}
      <p><strong>Read it online: htmlparser.info</strong><br>This printing was made from commit ${ed.short}${ed.dirty ? "+" : ""}, ${ed.date}.<br>github.com/zcorpan/html-parser-book</p>
    </div>
  </div>
</div>
<div class="panel spine">
  <div class="spine-text"><span class="title">Idiosyncrasies of the HTML parser</span><span class="author">Simon Pieters</span></div>
</div>
<div class="panel front">
  <svg viewBox="${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}" role="img" aria-label="Idiosyncrasies of the HTML parser, by Simon Pieters">
    <image id="platypus" x="382" y="0" width="568" height="574" href="../_site/_assets/img/Platypus_sketch_by_Hmich176.png"></image>
    <g text-anchor="end" font-size="100">
      <text x="820" y="120">Idiosyncrasies</text>
      <text x="720" y="220">of the</text>
      <text x="620" y="320">HTML</text>
      <text x="520" y="420">parser</text>
    </g>
    <text text-anchor="middle" x="500" y="875" font-size="50">Simon Pieters</text>
  </svg>
</div>
<script>
// Flatten the platypus onto the cover's background (as mix-blend-mode:
// multiply would), so that the PDF has no transparency. The band edge is at
// ${bandHeight}in from the top of the page; work out where that falls in the
// image, then draw the image multiplied over white above it and green below.
(async () => {
  const image = document.getElementById("platypus");
  const img = new Image();
  img.src = image.href.baseVal;
  await img.decode();
  await document.fonts.ready;
  const box = image.getBoundingClientRect();
  const pxPerIn = document.querySelector(".band").getBoundingClientRect().height / ${bandHeight};
  const splitY = (${bandHeight} * pxPerIn - box.top) / box.height;
  const scale = 4;
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth * scale;
  canvas.height = img.naturalHeight * scale;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
  ctx.fillRect(0, splitY * canvas.height, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "multiply";
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  image.setAttribute("href", canvas.toDataURL("image/png"));
  window.printResult = { pages: 1 };
})();
</script>
`,
  };
}

async function printPdf(browser, htmlFile, pdfFile, { width, height }) {
  const page = await browser.newPage();
  page.on("console", (message) => {
    if (message.text().startsWith("[print]")) {
      console.log(message.text());
    }
  });
  page.on("pageerror", (error) => console.error(`${path.basename(htmlFile)}: ${error.message}`));
  await page.goto(pathToFileURL(htmlFile).href, { waitUntil: "load" });
  await page.waitForFunction(() => window.printResult, { timeout: 15 * 60 * 1000, polling: 1000 });
  const result = await page.evaluate(() => window.printResult);
  await page.pdf({
    path: pdfFile,
    width: `${width}in`,
    height: `${height}in`,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    printBackground: true,
    preferCSSPageSize: true,
    timeout: 15 * 60 * 1000,
  });
  await page.close();
  console.log(`build-print: wrote ${path.relative(root, pdfFile)}`);
  return result;
}

function firefoxPath() {
  const candidates = [
    args.firefox,
    process.env.FIREFOX,
    "/Applications/Firefox.app/Contents/MacOS/firefox",
    "/Applications/Firefox Nightly.app/Contents/MacOS/firefox",
  ].filter((candidate) => typeof candidate === "string");
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? die("Firefox not found; pass --firefox=PATH.");
}

const ed = edition();
fs.mkdirSync(out, { recursive: true });
const interiorFile = path.join(out, "interior.html");
const coverFile = path.join(out, "cover.html");
fs.writeFileSync(interiorFile, await interiorHtml(ed));
console.log(`build-print: wrote ${path.relative(root, interiorFile)}`);

if (args.html) {
  if (args.pages || args.spine) {
    const cover = await coverHtml(ed, Number(args.pages));
    fs.writeFileSync(coverFile, cover.html);
    console.log(`build-print: wrote ${path.relative(root, coverFile)} (spine ${cover.spine.toFixed(3)}in)`);
  }
  process.exit(0);
}

const { default: puppeteer } = await import("puppeteer-core");
const browser = await puppeteer.launch({ browser: "firefox", executablePath: firefoxPath(), headless: true });
try {
  const { pages } = await printPdf(browser, interiorFile, path.join(out, "html-parser-book-interior.pdf"), {
    width: trim.width + 2 * bleed,
    height: trim.height + 2 * bleed,
  });
  const cover = await coverHtml(ed, pages);
  fs.writeFileSync(coverFile, cover.html);
  await printPdf(browser, coverFile, path.join(out, "html-parser-book-cover.pdf"), cover);
  console.log(
    `build-print: ${pages} pages; cover ${cover.width.toFixed(3)} x ${cover.height.toFixed(3)} in, spine ${cover.spine.toFixed(3)} in`
  );
} finally {
  await browser.close();
}
