# Idiosyncrasies of the HTML parser

This book is published as a multi-page web book at <https://htmlparser.info/>. The same source also builds a single-page HTML version and an EPUB.

## Building locally

Requirements:

- Node.js 22 or later (`.nvmrc` pins 24), for everything.
- Firefox Nightly or Firefox, for the print editions, the digital PDF and the accessibility check (`build:print`, `build:bw`, `build:pdf`, `check:a11y`, `build:kindle-cover`, `build:all`).
- Ghostscript, for the black-and-white paperback (`build:bw`, `build:all`): `brew install ghostscript`.
- EPUBCheck, to validate the EPUB (`check:epub`, `build:all`): `brew install epubcheck`, which also installs Java.

Install dependencies:

```sh
npm install
```

Build the multi-page HTML, single-page HTML, and EPUB:

```sh
npm run build
```

Outputs:

- `_site/` — deployable web site
- `_site/book/` — single-page HTML version
- `_site/downloads/html-parser-book.epub` — EPUB generated from the single-page HTML

Validate the EPUB with EPUBCheck, and check the site's accessibility with axe-core in Firefox (`build:all` does both before the print builds):

```sh
npm run check:epub
npm run check:a11y
```

Build the print edition (for Lulu) with Firefox:

```sh
npm run build:print
```

This writes `_print/html-parser-book-interior.pdf` and `_print/html-parser-book-cover.pdf`. `npm run build:bw` builds the black-and-white paperback the same way, and then converts its interior to grayscale with Ghostscript: `_print/html-parser-book-bw-interior.pdf` and a cover for each printer, `_print/html-parser-book-bw-cover-kdp.pdf` and `-publit.pdf`, and the front cover as a product image for the stores, `_print/html-parser-book-bw-front.jpg`. `npm run build:pdf` builds the digital PDF (for Leanpub) into `_print/html-parser-book.pdf`. `npm run build:kindle-cover` renders the cover for the Kindle edition, which KDP wants as a JPEG, into `_print/kindle-cover.jpg`. `npm run build:all` builds everything: the site, the EPUB (and checks both), both paperbacks, the digital PDF and the Kindle cover. It uses `/Applications/Firefox Nightly.app` (or Firefox); pass `--firefox=PATH` to `node tools/build-print.mjs`, or set `FIREFOX`, to use another one. `node tools/build-print.mjs --html --pages=N` only writes `_print/interior.html` and `_print/cover.html`, to preview them in a browser.

Development server:

```sh
npm run serve
```

## Deployment

Cloudflare Workers Builds runs `npm run build` and deploys `_site` as static assets (`wrangler.jsonc`).

## License

The text of the book (`manuscript/`) and its images are licensed under [CC-BY-4.0](LICENSE), except as listed below.

The code (`eleventy.config.mjs`, `tools/`, `_includes/`, `_assets/css/`, `_assets/js/`, `_assets/pwa/`) is licensed under the [MIT License](LICENSE-MIT).

Exceptions:

- The platypus sketch (`_assets/img/Platypus_sketch_by_Hmich176.png`) is [by Hmich176](https://en.wikipedia.org/wiki/File:Platypus_sketch_by_Hmich176.gif), licensed under [CC-BY-SA-3.0](https://creativecommons.org/licenses/by-sa/3.0/) or the GFDL, and so is `Platypus_sketch_by_Hmich176_upscaled.png`, upscaled from it using ChatGPT. The cover images that include it (`leanpub-book-cover.svg`, `card.svg`, `favicon.svg`, `sticker.svg`, the PNGs rendered from them, and the cover in `manuscript/index.md`) are licensed under CC-BY-SA-3.0.
- The Archistico font (`_assets/fonts/`) is [by Archistico](https://www.fontsquirrel.com/fonts/archistico) and has [its own license](_assets/fonts/Archistico.txt), which doesn't allow selling it.
- Quotes from and images taken from the [WHATWG HTML standard](https://html.spec.whatwg.org/multipage/) (`parsing-model-overview.svg`, `parsing-model-overview-flat.svg`, `sample-ruby-ja.png`) are © WHATWG (Apple, Google, Mozilla, Microsoft), licensed under CC-BY-4.0.
- The Noto Sans JP subsets (`tools/print/fonts/`) are licensed under the [SIL Open Font License 1.1](tools/print/fonts/OFL.txt).
- Other quoted material (emails, blog posts, X posts, and so on) remains under the copyright of its authors and isn't covered by these licenses.
