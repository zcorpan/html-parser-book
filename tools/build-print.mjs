#!/usr/bin/env node
// Builds a paperback (the color one for Lulu, or the black-and-white one for
// KDP and Publit), or the digital PDF for Leanpub, from the single-page book:
//
//   _print/interior.html    -> _print/html-parser-book-interior.pdf
//   _print/cover.html       -> _print/html-parser-book-cover.pdf
//   _print/interior-bw.html -> _print/html-parser-book-bw-interior.pdf (--edition=paperback-bw)
//   _print/cover-bw-kdp.html, cover-bw-publit.html
//                           -> _print/html-parser-book-bw-cover-kdp.pdf, ... (--edition=paperback-bw)
//                           -> _print/html-parser-book-bw-front.jpg (the front, for the stores)
//   _print/digital.html     -> _print/html-parser-book.pdf (--edition=pdf)
//
// The interior is paginated by Paged.js (running heads, page numbers, URL
// footnotes, page references) and printed by Firefox, driven by puppeteer over
// WebDriver BiDi. The black-and-white interior is then converted to grayscale
// PDF/X-4 by Ghostscript (`gs`). Run `npm run build:html` first.
//
// Options:
//   --edition=NAME  paperback-color (the default), paperback-bw or pdf.
//   --html          Only write the HTML files (to preview them in a browser).
//   --pages=N       Interior page count for the cover's spine (with --html).
//   --printer=NAME  Only make the cover for kdp or publit (paperback-bw).
//   --spine=IN      Spine width in inches, overriding the computed width
//                   (use the value from the printer's cover template).
//   --firefox=PATH  Firefox binary. Defaults to $FIREFOX, then Firefox.app,
//                   then Firefox Nightly.app.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { ean13Svg } from "./ean13.mjs";
import { isbnFor, publishedBy } from "./publication.mjs";

const root = path.resolve(import.meta.dirname, "..");
const site = path.join(root, "_site");
const out = path.join(root, "_print");

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, value = true] = arg.replace(/^--/, "").split("=");
    return [key, value];
  })
);

// Lulu's "Executive" trim size, also available at KDP and Publit. Lulu's Book
// Creation Guide: 0.125in bleed on every side, 0.5in safety margin, and for
// 151 to 400 pages a total inside margin of 1in (400 to 600 pages: 1.125in).
// KDP's minimum inside margin for 151 to 300 pages is 0.5in.
const trim = { width: 7, height: 10 };
const margins = { top: 0.85, bottom: 0.65, inside: 1, outside: 0.7 };

// The covers: bleed on every side, and the spine width for a page count.
// Lulu: Book Creation Guide. KDP: white paper, from its cover calculator help;
// KDP adds the barcode itself to a cover without one. Publit: 5mm bleed,
// spine pages x 0.0565mm (both of its softcover papers) plus 0.5mm, as in the
// cover template it gives for an uploaded interior. `uploadedPages` is the page
// count that the cover at the printer was made for: update it after uploading a
// new cover. The build warns when the spine no longer fits.
const printers = {
  lulu: { bleed: 0.125, spine: (pages) => pages / 444 + 0.06, barcode: true, uploadedPages: 242 },
  kdp: { bleed: 0.125, spine: (pages) => pages * 0.002252, barcode: false, uploadedPages: 242 },
  publit: { bleed: 5 / 25.4, spine: (pages) => (pages * 0.0565 + 0.5) / 25.4, barcode: true, uploadedPages: 242 },
};

// The barcode's box on the back cover: white, at the bottom next to the spine,
// with the barcode (100% size, 1.47 x 1.17in) in the middle. Lulu wants
// 2.5 x 1.7in (with padding) no closer than 0.25in to an edge, KDP at least
// 0.25in from the spine and trim. On the cover for KDP, which adds its own,
// the area is only kept clear.
const barcodeBox = { width: 2.5, height: 1.7, inset: 0.375 };

// The paperbacks have mirrored margins, chapters that start on a right-hand
// page, and URLs in footnotes. The color one is for Lulu only, with bleed. The
// black-and-white one is one interior for KDP and Publit, without bleed
// (nothing reaches the edge of the page, and KDP's bleed has no inside edge),
// with a cover for each. The digital
// PDF is for reading on a screen: none of those, clickable links, and the
// front cover as its first page (see tools/print/pdf.css).
const editions = {
  "paperback-color": {
    html: "interior.html",
    pdf: "html-parser-book-interior.pdf",
    paper: true,
    bleed: 0.125,
    css: ["tools/print/paperback.css"],
    covers: { lulu: { html: "cover.html", pdf: "html-parser-book-cover.pdf" } },
  },
  "paperback-bw": {
    html: "interior-bw.html",
    pdf: "html-parser-book-bw-interior.pdf",
    paper: true,
    bleed: 0,
    css: ["tools/print/paperback.css", "tools/print/bw.css"],
    grayscale: true,
    covers: Object.fromEntries(
      ["kdp", "publit"].map((printer) => [printer, { html: `cover-bw-${printer}.html`, pdf: `html-parser-book-bw-cover-${printer}.pdf` }])
    ),
  },
  pdf: { html: "digital.html", pdf: "html-parser-book.pdf", paper: false, bleed: 0, css: ["tools/print/pdf.css"], covers: {} },
};
const editionName = args.edition ?? "paperback-color";
const target = editions[editionName] ?? die(`unknown --edition=${editionName}; use ${Object.keys(editions).join(", ")}.`);
const covers = Object.entries(target.covers).filter(([printer]) => !args.printer || printer === args.printer);
if (args.printer && !covers.length) {
  die(`no ${args.printer} cover for --edition=${editionName}; use ${Object.keys(target.covers).join(", ") || "another edition"}.`);
}
// The digital PDF's margins: the paperback's top and bottom, and the mean of
// its inside and outside margins on both sides.
const digitalMargins = { ...margins, inside: (margins.inside + margins.outside) / 2, outside: (margins.inside + margins.outside) / 2 };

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

  // Table of contents (chapters and their sections).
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
    chapters[i] = chapters[i].replace('<section class="book-chapter" headingoffset="1">', `<section class="book-chapter${appendix ? " appendix" : ""}">`);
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
  const pageCss = target.paper
    ? `@page {
  size: ${trim.width}in ${trim.height}in;${target.bleed ? `\n  bleed: ${target.bleed}in;\n  marks: none;` : ""}
  margin: ${margins.top}in ${margins.outside}in ${margins.bottom}in ${margins.inside}in;
}
@page :left {
  margin-left: ${margins.outside}in;
  margin-right: ${margins.inside}in;
}
@page :right {
  margin-left: ${margins.inside}in;
  margin-right: ${margins.outside}in;
}`
    : `@page {
  size: ${trim.width}in ${trim.height}in;
  margin: ${digitalMargins.top}in ${digitalMargins.outside}in ${digitalMargins.bottom}in;
}
@page cover {
  margin: 0;
}`;
  const editionCss = target.css.map((file) => fs.readFileSync(path.join(root, file), "utf8")).join("\n");
  const cover = frontCover({ background: true });
  // On paper, a URL with link text would get a footnote.
  const online = (text, href) => (target.paper ? text : `<a href="${href}">${text}</a>`);
  const made = `${target.paper ? "This printing" : "This version"} was made from commit ${ed.short}${ed.dirty ? " (with uncommitted changes)" : ""}, ${ed.date}.`;

  const front = `${
    target.paper
      ? ""
      : `<section class="pdf-cover" id="cover">
${cover.svg}
</section>
`
  }<div class="front">
<section class="title-page" id="title-page">
<p class="book-title">Idiosyncrasies<br>of the<br>HTML parser</p>
<p class="author">Simon Pieters</p>
<img src="../_site/_assets/img/Platypus_sketch_by_Hmich176_upscaled.png" alt="Sketch of a platypus.">
</section>
<section class="copyright-page" id="copyright">
<p class="online"><strong>Read it online:</strong><br>${online("htmlparser.info", bookUrl)}</p>
<p><strong>${title}</strong><br>by Simon Pieters</p>
<p>${[publishedBy, isbnFor(editionName)?.line].filter(Boolean).map(escapeHtml).join("<br>")}</p>
<p>Copyright © ${ed.firstYear}–${ed.year} Simon Pieters. The text and images are licensed under the Creative Commons Attribution 4.0 International License (CC BY 4.0), except as follows. The platypus sketch is by Hmich176, licensed under CC BY-SA 3.0, and so is the cover, which includes it. Quotes from and images taken from the WHATWG HTML standard are © WHATWG (Apple, Google, Mozilla, Microsoft), licensed under CC BY 4.0. Other quoted material (emails, blog posts, X posts, and so on) remains under the copyright of its authors.</p>
<p>The cover and title page are set in Archistico. The text is set in Inter, DejaVu Sans Mono, Source Serif 4 and Noto Sans JP.</p>
<p>Source and issue tracker: ${online("github.com/zcorpan/html-parser-book", repoUrl)}</p>
<p>${made}</p>
</section>
<nav class="print-toc" id="contents">
<h2>Contents</h2>
<ol>
${tocItems}
</ol>
</nav>
</div>`;

  return `<!doctype html>
<html lang="en" class="book-print edition-${editionName}">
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
${editionCss}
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

// The front cover is _assets/img/leanpub-book-cover.svg (the cover on the web
// and on Leanpub): its 1159 x 1500 box scaled to fit the trim box, with the
// white and green background extended to fill it. The white band ends at y=195
// (33% of the box), on the back cover and spine too; `band` is where, in
// inches from the top of the trim box. The SVG has the background only with
// `background`; the print cover has it in CSS, to extend it into the bleed.
function frontCover({ background = false } = {}) {
  const art = { x: -79.5, y: -300, width: 1159, height: 1500, bandEnd: 195 };
  const inPerUnit = Math.min(trim.width / art.width, trim.height / art.height);
  const viewBox = {
    width: trim.width / inPerUnit,
    height: trim.height / inPerUnit,
  };
  viewBox.x = art.x - (viewBox.width - art.width) / 2;
  viewBox.y = art.y - (viewBox.height - art.height) / 2;
  const backgroundRects = `
    <rect x="${viewBox.x}" y="${viewBox.y}" width="${viewBox.width}" height="${art.bandEnd - viewBox.y}" fill="white"/>
    <rect x="${viewBox.x}" y="${art.bandEnd}" width="${viewBox.width}" height="${viewBox.y + viewBox.height - art.bandEnd}" fill="darkseagreen"/>`;
  const svg = `<svg viewBox="${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}" role="img" aria-label="Idiosyncrasies of the HTML parser, by Simon Pieters">${background ? backgroundRects : ""}
    <image id="platypus" x="378.5" y="-6" width="580.5" height="580.5" href="../_site/_assets/img/Platypus_sketch_by_Hmich176_upscaled.png"></image>
    <g text-anchor="end" font-size="100">
      <text x="820" y="120">Idiosyncrasies</text>
      <text x="720" y="220">of the</text>
      <text x="620" y="320">HTML</text>
      <text x="520" y="420">parser</text>
    </g>
    <text text-anchor="middle" x="500" y="875" font-size="50">Simon Pieters</text>
  </svg>`;
  return { viewBox, inPerUnit, band: (art.bandEnd - viewBox.y) * inPerUnit, svg };
}

async function coverHtml(ed, pages, printerName) {
  const printer = printers[printerName];
  const bleed = printer.bleed;
  const spine = args.spine ? Number(args.spine) : printer.spine(pages);
  // The spine text is sized for the narrowest spine for this page count, so it
  // is the same on every printer's cover.
  const textSpine = Math.min(spine, ...Object.values(printers).map((p) => p.spine(pages)));
  const width = 2 * bleed + 2 * trim.width + spine;
  const height = 2 * bleed + trim.height;
  const back = bleed;
  const spineX = bleed + trim.width;
  const frontX = spineX + spine;
  const { viewBox, inPerUnit, band, svg } = frontCover();
  const bandHeight = bleed + band;
  const about = aboutParagraphs();
  // The paperbacks have an ISBN, and so a barcode.
  const withBarcode = target.paper;
  const isbn = isbnFor(editionName);
  const barcode = withBarcode && printer.barcode && isbn ? `<div class="barcode">${ean13Svg(isbn.hyphenated, { font: "DejaVu Mono" })}</div>` : "";
  // The colophon ends left of the barcode's box (or the area KDP puts it in).
  const contentInset = 0.65;
  const colophonWidth = withBarcode ? trim.width - 2 * contentInset - (barcodeBox.width + barcodeBox.inset - contentInset) - 0.25 : null;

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
.spine-text .title { font-size: ${Math.min(20, textSpine * 29).toFixed(1)}pt; }
.spine-text .author { font-size: ${Math.min(15, textSpine * 21.5).toFixed(1)}pt; }
.back-content { position: absolute; inset: 0.6in ${contentInset}in 0.6in ${contentInset}in; display: flex; flex-direction: column; }
.back h2 { position: absolute; left: 0; top: ${((120 - viewBox.y) * inPerUnit - 0.6).toFixed(3)}in; translate: 0 -80%; font-family: Archistico, serif; font-weight: normal; font-size: 24pt; line-height: 1; margin: 0; }
.back .about { margin-top: ${(bandHeight - bleed - 0.6 + 0.35).toFixed(3)}in; font-size: 11.5pt; line-height: 1.5; hyphens: auto; }
.back .about p { margin: 0 0 0.8em; }
.back .colophon { margin-top: auto; font-size: 8.5pt; line-height: 1.45;${colophonWidth ? ` max-width: ${colophonWidth.toFixed(3)}in;` : ""} }
.barcode { position: absolute; right: ${barcodeBox.inset}in; bottom: ${barcodeBox.inset}in; width: ${barcodeBox.width}in; height: ${barcodeBox.height}in; background: white; display: flex; align-items: center; justify-content: center; }
.barcode svg { width: 37.29mm; height: auto; display: block; }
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
      <p><strong>Read it online: htmlparser.info</strong><br>This printing was made from${withBarcode ? "<br>" : " "}commit ${ed.short}${ed.dirty ? "+" : ""}, ${ed.date}.<br>github.com/zcorpan/html-parser-book</p>
    </div>
  </div>
  ${barcode}
</div>
<div class="panel spine">
  <div class="spine-text"><span class="title">Idiosyncrasies of the HTML parser</span><span class="author">Simon Pieters</span></div>
</div>
<div class="panel front">
  ${svg}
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
  const scale = 2;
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

// Runs Ghostscript's pdfwrite, keeping images as they are (by default, it
// recompresses them as JPEG).
function ghostscript(gsArgs) {
  execFileSync(
    "gs",
    [
      "-q",
      "-dBATCH",
      "-dNOPAUSE",
      "-dSAFER",
      "-sDEVICE=pdfwrite",
      "-dAutoFilterColorImages=false",
      "-dAutoFilterGrayImages=false",
      "-sColorImageFilter=FlateEncode",
      "-sGrayImageFilter=FlateEncode",
      "-dDownsampleColorImages=false",
      "-dDownsampleGrayImages=false",
      ...gsArgs,
    ],
    { stdio: "inherit" }
  );
}

// The first page's MediaBox, in points.
function mediaBox(file) {
  const box = execFileSync(
    "gs",
    ["-q", "-dNODISPLAY", "-dSAFER", `--permit-file-read=${file}`, "-c", `(${file}) (r) file runpdfbegin 1 pdfgetpage /MediaBox pget pop {( ) print ==only} forall () = quit`],
    { encoding: "utf8" }
  );
  return box.trim().split(/\s+/).map(Number);
}

// The cover's own area on its page, in points from the bottom left: Firefox
// rounds the page size up to whole points and puts the cover at the top.
function coverArea(file, { width, height }) {
  const [, , , mediaHeight] = mediaBox(file);
  return { x: 0, y: mediaHeight - height * 72 };
}

// A cover with its TrimBox (the trimmed cover) and BleedBox (the whole cover),
// which Firefox doesn't write. Publit needs the TrimBox with bleed. The boxes
// go on the page (/PAGE, before the first page): /PAGES puts them on the page
// tree, where they aren't inherited, so Publit measured the MediaBox instead.
function setPrintBoxes(file, cover, bleed) {
  const { width, height } = cover;
  const { x, y } = coverArea(file, cover);
  const box = (inset) => [x + inset * 72, y + inset * 72, x + (width - inset) * 72, y + (height - inset) * 72].map((n) => n.toFixed(3)).join(" ");
  const boxed = file.replace(/\.pdf$/, "-boxed.pdf");
  ghostscript([
    `-sOutputFile=${boxed}`,
    "-c",
    `[/TrimBox [${box(bleed)}] /BleedBox [${box(0)}] /PAGE pdfmark`,
    "-f",
    file,
  ]);
  fs.renameSync(boxed, file);
}

// The trimmed front cover as a JPEG, for the product image at the stores:
// Publit wants RGB, at least 1000 x 1000 and at most 5 million pixels.
function frontImage(file, cover, bleed, output) {
  const { x, y } = coverArea(file, cover);
  const left = x + (bleed + trim.width + cover.spine) * 72;
  const bottom = y + bleed * 72;
  const box = [left, bottom, left + trim.width * 72, bottom + trim.height * 72].map((n) => n.toFixed(3)).join(" ");
  const cropped = output.replace(/\.jpg$/, "-cropped.pdf");
  ghostscript([`-sOutputFile=${cropped}`, "-c", `[/CropBox [${box}] /PAGE pdfmark`, "-f", file]);
  execFileSync("gs", ["-q", "-dBATCH", "-dNOPAUSE", "-dSAFER", "-sDEVICE=jpeg", "-dJPEGQ=95", "-r250", "-dUseCropBox", "-dTextAlphaBits=4", "-dGraphicsAlphaBits=4", `-sOutputFile=${output}`, cropped], { stdio: "inherit" });
  fs.rmSync(cropped);
  console.log(`build-print: wrote ${path.relative(root, output)}`);
}

// Ghostscript's directory of ICC profiles, from the search path it prints.
function ghostscriptIccDir() {
  let help;
  try {
    help = execFileSync("gs", ["-h"], { encoding: "utf8" });
  } catch {
    die("the black-and-white interior needs Ghostscript (gs), e.g. brew install ghostscript.");
  }
  const lib = help.match(/^\s*(\S+\/ghostscript)\/lib\b/m);
  const dir = lib && path.join(lib[1], "iccprofiles");
  return dir && fs.existsSync(path.join(dir, "sgray.icc")) ? dir : die("can't find Ghostscript's iccprofiles directory.");
}

// The black-and-white interior as grayscale PDF/X-4 (Firefox writes RGB): a
// printer may print a page with RGB or CMYK in color (Publit asks for black
// only, and PDF/X-4). Without links and bookmarks, which KDP doesn't allow.
function toGrayscale(input, output) {
  const iccDir = ghostscriptIccDir();
  const pdfx = path.join(out, "pdfx-gray.ps");
  fs.writeFileSync(
    pdfx,
    `[ /GTS_PDFXVersion (PDF/X-4) /Title (Idiosyncrasies of the HTML parser) /Trapped /False /DOCINFO pdfmark
[/_objdef {icc_PDFX} /type /stream /OBJ pdfmark
[{icc_PDFX} << /N 1 >> /PUT pdfmark
[{icc_PDFX} (${path.join(iccDir, "sgray.icc")}) (r) file /PUT pdfmark
[/_objdef {OutputIntent_PDFX} /type /dict /OBJ pdfmark
[{OutputIntent_PDFX} << /Type /OutputIntent /S /GTS_PDFX /OutputCondition (Grayscale) /OutputConditionIdentifier (Custom) /Info (sGray) /RegistryName (http://www.color.org) /DestOutputProfile {icc_PDFX} >> /PUT pdfmark
[{Catalog} << /OutputIntents [ {OutputIntent_PDFX} ] >> /PUT pdfmark
`
  );
  ghostscript([
      `--permit-file-read=${iccDir}/`,
      "-dPDFX=4",
      "-sColorConversionStrategy=Gray",
      "-sProcessColorModel=DeviceGray",
      "-dPreserveAnnots=false",
      "-dNO_PDFMARK_OUTLINES",
      `-sOutputFile=${output}`,
      pdfx,
      input,
  ]);
  fs.rmSync(pdfx);
  console.log(`build-print: converted ${path.relative(root, output)} to grayscale PDF/X-4`);
}

function firefoxPath() {
  const candidates = [
    args.firefox,
    process.env.FIREFOX,
    "/Applications/Firefox Nightly.app/Contents/MacOS/firefox",
    "/Applications/Firefox.app/Contents/MacOS/firefox",
  ].filter((candidate) => typeof candidate === "string");
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? die("Firefox not found; pass --firefox=PATH.");
}

const ed = edition();
if (target.grayscale && !args.html) {
  ghostscriptIccDir();
}
fs.mkdirSync(out, { recursive: true });
const interiorFile = path.join(out, target.html);
fs.writeFileSync(interiorFile, await interiorHtml(ed));
console.log(`build-print: wrote ${path.relative(root, interiorFile)}`);

// Whether the cover at the printer still fits. Two pages are one leaf, so an
// odd page count is as thick as the next even one.
function checkUploadedCover(printerName, pages) {
  const { spine, uploadedPages } = printers[printerName];
  const leaves = (count) => Math.ceil(count / 2);
  if (leaves(pages) === leaves(uploadedPages)) {
    console.log(`build-print: ${printerName}: the uploaded cover (${uploadedPages} pages) still fits`);
    return;
  }
  const mm = (count) => (spine(count) * 25.4).toFixed(2);
  console.warn(`build-print: WARNING: ${printerName} needs a new cover: ${pages} pages, but the uploaded one is for ${uploadedPages} (spine ${mm(uploadedPages)}mm -> ${mm(pages)}mm). After uploading it, update uploadedPages in tools/build-print.mjs.`);
}

async function writeCover(printer, files, pages) {
  const cover = await coverHtml(ed, pages, printer);
  const file = path.join(out, files.html);
  fs.writeFileSync(file, cover.html);
  console.log(`build-print: wrote ${path.relative(root, file)} (spine ${cover.spine.toFixed(3)}in)`);
  return { ...cover, file };
}

if (args.html) {
  if (args.pages || args.spine) {
    for (const [printer, files] of covers) {
      await writeCover(printer, files, Number(args.pages));
    }
  }
  process.exit(0);
}

const { default: puppeteer } = await import("puppeteer-core");
// Don't let Firefox apply a pending update at startup: it restarts to do so
// (and asks for an admin password if the app isn't owned by the user), which
// puppeteer sees as the browser exiting.
const browser = await puppeteer.launch({ browser: "firefox", executablePath: firefoxPath(), headless: true, env: { ...process.env, MOZ_DISABLE_UPDATE_PROCESSING: "1" } });
let pages;
try {
  const interiorPdf = path.join(out, target.pdf);
  const printedPdf = target.grayscale ? interiorPdf.replace(/\.pdf$/, "-rgb.pdf") : interiorPdf;
  ({ pages } = await printPdf(browser, interiorFile, printedPdf, {
    width: trim.width + 2 * target.bleed,
    height: trim.height + 2 * target.bleed,
  }));
  if (target.grayscale) {
    toGrayscale(printedPdf, interiorPdf);
    fs.rmSync(printedPdf);
  }
  console.log(`build-print: ${pages} pages`);
  for (const [printer, files] of covers) {
    const cover = await writeCover(printer, files, pages);
    const coverPdf = path.join(out, files.pdf);
    await printPdf(browser, cover.file, coverPdf, cover);
    if (target.grayscale) {
      setPrintBoxes(coverPdf, cover, printers[printer].bleed);
      // The front is the same on every cover.
      if (printer === "publit") {
        frontImage(coverPdf, cover, printers[printer].bleed, path.join(out, "html-parser-book-bw-front.jpg"));
      }
    }
    console.log(`build-print: ${printer} cover ${cover.width.toFixed(3)} x ${cover.height.toFixed(3)} in, spine ${cover.spine.toFixed(3)} in`);
  }
} finally {
  await browser.close();
}
for (const [printer] of covers) {
  checkUploadedCover(printer, pages);
}
