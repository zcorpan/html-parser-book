# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The book *Idiosyncrasies of the HTML parser* (<https://htmlparser.info/>). Prose lives in `manuscript/*.md`; Eleventy builds three outputs from that one source: the multi-page site, a single-page HTML version at `/book/`, and an EPUB.

## Commands

```sh
npm install
npm run build        # clean + build:html + build:epub
npm run build:html   # Eleventy -> _site/
npm run build:epub   # tools/build-epub.mjs -> _site/downloads/html-parser-book.epub
npm run build:print  # build:html + tools/build-print.mjs -> _print/*.pdf (Lulu color paperback, needs Firefox)
npm run build:bw     # build:html + tools/build-print.mjs --edition=paperback-bw -> _print/html-parser-book-bw-*.pdf (KDP, Publit; needs Firefox and Ghostscript)
npm run build:pdf    # build:html + tools/build-print.mjs --edition=pdf -> _print/html-parser-book.pdf (Leanpub, needs Firefox)
npm run build:all    # build + check:epub + check:a11y + both paperbacks + the digital PDF + the Kindle cover
npm run check:epub   # EPUBCheck on _site/downloads/html-parser-book.epub (needs epubcheck)
npm run check:a11y   # tools/check-a11y.mjs: axe-core and a reflow check on every page of _site/ (needs Firefox)
npm run build:covers # tools/build-covers.mjs: cover SVGs in _assets/img/ -> their PNGs, and _print/kindle-cover.jpg (needs Firefox)
npm run build:kindle-cover  # only _print/kindle-cover.jpg, the Kindle edition's cover for KDP (needs Firefox)
python3 tools/optimize-pngs.py [FILE...]  # squoosh-like lossy PNG shrinking (needs pngquant and oxipng)
npm run serve        # dev server with watch
npm run debug        # Eleventy with DEBUG=*
```

Node >= 22 (`.nvmrc` pins 24). The print builds, the cover builds and `check:a11y` need Firefox, `build:bw` needs Ghostscript and `check:epub` needs EPUBCheck (`build:all` needs all three); npm can't declare those, so the README lists them. There is no test suite and no lint script; the automated checks are the `naked-url` and `curly-quote` linters inside `eleventy.config.mjs`, which print warnings during the build but never fail it, and `check:epub` and `check:a11y`, which `build` and `serve` don't run (Cloudflare has neither EPUBCheck nor Firefox). `check:a11y` serves `_site/` itself and runs axe in light and dark mode at 320px and 1280px wide, and fails a page that scrolls sideways at 320px; its `disabledRules` say why a rule is off. `build:epub` reads `_site/book/index.html`, so `build:html` must run first.

Cloudflare Workers Builds runs `npm run build`, then `npx wrangler deploy` publishes `_site` as static assets (`wrangler.jsonc`).

## Writing style

The prose is Simon's own first-person account of standards work he took part in, so it makes claims about intent and history that only he can make. When drafting, stay inside what the cited sources support; when editing, don't put new first-person assertions in his mouth.

Voice:

- **"I" for the author's own history and research** — "One of my first contributions to the WHATWG, in June 2005, was to propose to change the doctype", "web compatibility research that I did in 2009", "As part of writing this book, I found a bug in Safari and Chrome".
- **"we" to walk the reader through an algorithm** — "Let's check", "Now we consume the `r`", "We clear the form element pointer, step 3 doesn't apply".
- **"you" for the reader's stake** — "You may recall from the Parsing a simple document section", "You may wonder why this attribute is needed in the first place", "Give it a try!".
- **Rhetorical question, then answer** is the main engine of exposition: "That's cool, but what does it have to do with parsing?", "The `input` is not a descendant of the `form`, but it is still associated with it. How?", "So what exactly is going on?"
- **Dry humor in short standalone sentences**, right after a surprise, never explained: "Sad panda.", "Oops.", "Wouldn't it, indeed.", "Everything else is dropped on the floor." Verdicts are stated flatly: "Having locale-specific default encodings on a global information network is, of course, also absurd."

The recurring explanation pattern, in order:

1. Pose a case — often a quiz reproduced from X, otherwise a short markup snippet.
2. The markup in an `html` code fence.
3. The exact governing spec clause as a block quote, introduced by naming it: "The *attribute name state* says:".
4. A numbered walk through the tokenizer or tree-builder states, one step per transition, quoting the current input character: "3. Consume "`p`": Reconsume in the *tag name state*."
5. The resulting DOM in a `dom-tree` code fence.
6. The answer, stated outright: "The correct answer is thus a comment node."

Then *why*, as history: dated links to primary sources — WHATWG and public-html mailing list archives, Bugzilla, WebKit bugs, `whatwg/html` commits, hixie.ch blog posts — often quoting a whole email at length. Browser behavior is attributed to named browsers and versions ("IE6 had an interesting HTML parser", "Firefox was at version 1.5"), with uncertainty hedged in place ("and maybe some other versions", "as far as I know"). #42 is a standing example of what an unsourced claim costs.

Quizzes: block quote the original X post verbatim, `#` escaped as `\#`, options as a bullet list, and don't reveal the answer until after the walkthrough.

Mechanics:

- One paragraph per line, no hard wrapping — lines run past 700 characters.
- Spec algorithm and state names in *italics*: *data state*, *before attribute name state*. Variables use `|foo|`, which renders as `<var>foo</var>`; the older prose still italicizes variables too, so converting those is fair game when touching a passage.
- The defining instance of a term is `_term_`, which renders as `<dfn>`: where the prose (or a quoted spec sentence, where the spec has a `<dfn>`) says what the term means, e.g., "the parser has an _insertion point_: a position in the input stream". Later uses, state names and emphasis use `*...*`, so `_` never means plain emphasis, not even in quoted material.
- Code spans distinguish tag from element on purpose: `<img>` and `</script>` for the tag, `p` element and `template` for the element. Single characters get both quotes and a code span: "`<`", "`/>`".
- Link a source inline, on the words it backs up: "in 2026, [the serializer was changed](…)", "`button` [moved](…) to its own *button scope*". Don't add a parenthesized commit hash or `whatwg/html#123` after the claim. Book prose is not a GitHub comment, so this overrides any general preference for `#123` shorthand.
- Spec quotes are block quotes. A spec switch clause is quoted as a definition list — term line, `>`, then `> : consequence` — which `markdown-it-deflist` renders. Nested quotes use `> >`. Mark errors in quoted material with `[sic]` rather than fixing them silently.
- DOM trees go in `dom-tree` code fences with `├──`, `│`, `└──`, `DOCTYPE: html`, `#text: `, and `elem attr="value"`. Elements in the SVG and MathML namespaces and namespaced attributes take a label in parentheses before the name: `(svg) a (xlink) href="#"`, `(math) mi`. A backslash escapes the next character where it would otherwise be read as syntax or a symbol (`title="a\"b"`, `#text: a \[…] b` for a literal `[…]`, which otherwise marks data that was cut at 80 characters); the DOM viewer writes these. Generate them with the [DOM viewer](https://zcorpan.github.io/domviewer/) (its `dom-tree` copy) or `tools/dom-tree.html`, from the snippet as shown. The root line is `#document`, `#document (quirks mode)` (required when the markup has no doctype; the build checks against the nearest `html` fence in the same section, or the tree's `DOCTYPE` if there is none) or `#document-fragment`. Whitespace in text, comments and processing instructions is written with symbols (␣ space, ⏎ LF, ␉ tab, ␌ FF, ␍ CR), except a single space between two other characters, `#text: ⏎␣␣`, `#text: ␣to work.`, so editors that strip trailing spaces can't change it; other C0 controls are written as Control Pictures (␀, ␁, ...). The build renders the fences as the HTML standard's `ul.domTree` markup, with the root in a `p`; the styles are in `_assets/css/style.css`, and `tools/build-epub.mjs` copies them into the EPUB.
- Prose that continues a sentence across a code fence resumes with a leading `...` or `…`: "...is parsed into the following DOM tree:".
- ASCII `'` and `"` throughout; the `curly-quote` linter flags a curly one, except in a block quote (quoted material is verbatim) or in a row of the windows-1252 code point table, where the character is the specimen for its code point. Em dashes are rare (7 in the whole book).
- `e.g.,` and `i.e.,` with the comma. "Note that ..." is used freely.
- Not "HTML5" outside quoted material and titles: say "the HTML standard" (or "the WHATWG HTML standard" where older HTML specs make that ambiguous), or name the draft or what the WHATWG did.
- en-US spelling. `-ise` endings are mistakes to fix, except inside quoted material, which is reproduced verbatim (Hixie's "realise", Wikipedia's "analysing", and so on stay as written).
- `*` bullets with a blank line between items. Definition-style bullets take a bold lead-in: "**Void elements.** The list of conforming elements is: ...".
- `# Chapter N. Title` or `# Appendix X. Title`, then the chapter image (chapters only; appendices have none), then `##` sections and `###` subsections. `####` is used twice in the whole book — avoid going deeper.
- Chapter images: one right after the `h1`, alt text a sentence-case sentence ending in a period ("A drawing of an upside-down tree."). Images are ChatGPT-generated, credited in the preface.
- Long quotes from people's private email are used with permission and thanked in the preface's acknowledgements. New ones need the same.

## Chapter structure

`manuscript/Book.txt` is the ordered list of chapter files; it drives the `book` collection, the table of contents, and chapter numbering. A file not listed there is invisible to both the TOC and the single-page build. `index.md` and `book.html` are the site home page and single-page shell, not chapters.

Chapter front matter:

```yaml
layout: chapter.njk
title: The HTML syntax   # short title, no "Chapter N." prefix
next: parser             # slug of the next chapter, or "end" for the last one
nextTitle: The HTML parser
toc: true                # render the per-page collapsible TOC
appendix: C              # optional; makes it "Appendix C." instead of a number
```

Chapter numbers come from position in `Book.txt` (`loop.index - 1`, so the preface is 0), but the `# Chapter 2. The HTML syntax` heading at the top of each file is hand-written. Reordering or inserting a chapter means updating those headings, the `next`/`nextTitle` chain, and any `{% ref %}` titles that spell out a chapter number.

## Cross-references

`{% ref "chapter-slug", "Link text" %}` resolves two ways:

- If the text exactly matches the chapter's `title`, `Chapter N. <title>`, or `Appendix X. <title>`, it links to the chapter page.
- Otherwise it slugifies the text into a fragment: `/<slug>/#<slugified-text>`.

A typo in a heading title therefore produces a silently broken fragment link rather than an error. `slugify` keeps only letters, digits, `-` and `_`, so ids never need percent-encoding: it lowercases, drops accents from Latin letters (other scripts are kept as is), collapses whitespace to `-`, spells out `<` and `>` as `lt` and `gt` (`/` becomes `-`), and removes everything else. Removed characters leave their dashes, so `A & B` becomes `a--b`.

## Heading ids and the single-page build

`h1` ids are forced to the file slug; `h2`–`h6` get ids from `markdown-it-anchor` with the same `slugify`. For the single-page version, `singlePageLinks` prefixes every `h2`–`h6` id with the chapter slug and rewrites `/<slug>/#<frag>` links to `#<slug>-<frag>` and `/<slug>/` to `#<slug>`. Duplicate ids across chapters are fine on the multi-page site but collide in the single page and in the EPUB, so keep section titles unique per chapter at minimum.

Single-page chapters are wrapped in `<section class="book-chapter" headingoffset="1">`; `build-epub.mjs` strips the `headingoffset` attribute.

## Markdown handling worth knowing

- `html: true`, plus `markdown-it-deflist` (the bibliography and the DOM node-type list in the introduction use definition lists).
- Images without explicit dimensions get `width`/`height` injected by parsing PNG/JPEG headers directly in `eleventy.config.mjs`. Only those two formats are handled.
- An `ellipsis` transform replaces every literal `...` with `…` across all output, including code blocks.
- A `var` core rule turns `|foo|` into `<var>foo</var>`. The pipes have to hug the content, so the pipes in "HTML 6 | Rubber Duck Engineering" are left alone; code spans are skipped, and so are table cells, since the table rule splits them before this runs. There is no escape for a hugging literal pipe: put it in a code span.
- A `dfn` core rule renders `_`-delimited emphasis as `<dfn>` instead of `<em>` (markdown-it keeps the delimiter in `token.markup`).
- The `bookStats` global data counts the words of the prose in the `Book.txt` files (code fences, DOM trees and raw HTML are left out) for the word count and reading time on the home page and at the top of each chapter page. The reading speed, 238 wpm, is `WORDS_PER_MINUTE`.
- The `lastUpdated` global data gives the built commit's UTC committer date, URL and branch (`null` on `main`) for the home page footer. On Cloudflare it uses `WORKERS_CI_COMMIT_SHA` and `WORKERS_CI_BRANCH`, since the checkout may be a detached `HEAD`. If git can't date the commit, it falls back to the GitHub API, and if that fails too the paragraph is left out.
- Quiz blocks are block quotes of the original X posts; `#` is escaped as `\#`.
- A table is wrapped in `div.table-scroll`, so a wide one scrolls by itself on a narrow screen (`print.css` turns that off). A table with an empty top left cell gets row headers: the empty cell becomes a `td` and each row's first cell a `th scope="row"`, styled like a `td`.
- Code blocks break lines only at whitespace, before a `␛` (ESC), and, in HTML and XML, before the `>` that ends a tag, not inside a quoted attribute value (`tools/code-breaks.mjs`, called from the fence renderer): a run that mustn't break goes in a `white-space: nowrap` span, `span.nobr` up to 30 characters and `span.nobr-wide` up to 60, which a container query keeps together only in a code block at least 60 characters wide; longer runs fall back to `overflow-wrap: anywhere`. Spans and `<wbr>` rather than word joiners, so copied code stays clean. Inline code of up to 20 characters without spaces gets `code.nobr`. The EPUB has the same rules in its own style sheet.

## EPUB generation

`tools/build-epub.mjs` is self-contained: no epub or zip dependency, it writes the ZIP byte by byte. It extracts `<main id="book">` from the single-page HTML, then converts it to XHTML by regex — closing void elements, escaping attribute entities, dropping `<script>`, and rewriting site-absolute links to fragments or absolute `htmlparser.info` URLs. Consequences:

- Changing the `<main id="book">` wrapper in `book-single.njk` breaks the build (it calls `die`).
- Markup that is valid HTML but not well-formed XML will produce an invalid EPUB, which only `npm run check:epub` (or `build:all`) catches.
- EPUB images must live under `/_assets/` and have a known media type (`.gif .jpg .jpeg .png .svg .webp`); an unknown extension throws, and a missing file degrades to an `[Image: alt]` paragraph.
- The nav/TOC is built from `h1` ids, i.e. one entry per chapter.
- The cover is `_assets/img/title_page.png` (from `tools/build-covers.mjs`), as the `cover-image` and as a `cover.xhtml` page before the book. The nav also has landmarks (cover, table of contents, the preface as the start of the body).
- The package has schema.org accessibility metadata (`accessibility` in `build-epub.mjs`) but no conformance claim (`dcterms:conformsTo`), since nothing has evaluated the EPUB against WCAG. Keep the summary true when the book gains images or charts: each needs a text alternative.

## Publication details

`tools/publication.mjs` holds the publisher line ("Published by Simon Pieters, Sweden, 2026.", a fixed year, not the build date) and the ISBNs, one per edition: EPUB, PDF (Leanpub), the black-and-white paperback (KDP and Publit) and the color paperback (Lulu only). The website has none. ISBNs are entered hyphenated as ISBN Sverige gave them, or `null`; a malformed one or a wrong check digit fails the build. `build-epub.mjs` puts the publisher line and the EPUB's ISBN in the book's header and in the package metadata (`dc:publisher`, `dc:date` as the publication year, and the ISBN as a second `dc:identifier`; the UUID stays the unique identifier). `build-print.mjs` puts them on the copyright page, and the paperback's ISBN as an EAN-13 barcode (`tools/ean13.mjs`) in a white box at the bottom of the back cover next to the spine; KDP adds its own, so its cover only keeps that area clear. Don't put test ISBNs in a commit.

## Fixing an issue

One branch per issue, starting from a fresh `main`: `git switch main && git pull`, branch, research what the issue actually needs, fix it, commit. Don't stack a second issue onto the same branch, and don't branch from whatever happens to be checked out.

## Editorial review

Before opening a PR, and before committing to `main` directly, review changes to `manuscript/`:

- Non-trivial changes (new or rewritten passages, technical claims, walkthroughs, DOM trees, history): run the `editorial-review` skill ([zcorpan-ai/book-skills](https://github.com/zcorpan-ai/book-skills)) on the change, e.g., with `--change main`, and fix what it finds before the checkpoint.
- Trivial changes (a typo, a link, a one-sentence wording fix): skip the skill and review the diff yourself against the writing style above.

The reviewers' rules are in `editorial-review.md`. Its body is given to reviewers, so keep secrets out of it.

## Commits

Subject line and nothing else. Don't describe the change; the diff shows it. Add a body only for something the diff can't hold, such as a measurement, a constraint, or an option that was rejected and why, and keep it to a sentence or two.

When fixing a reported issue, skip the description and just say "Fixes #123.".

A commit that touches `manuscript/` has its subject line posted to [@htmlparserbook](https://x.com/htmlparserbook) on X and [@htmlparser.info](https://bsky.app/profile/htmlparser.info) on Bluesky, so subjects are public and should read on their own. For one that readers wouldn't care about (e.g., a template detail in `manuscript/index.md`), put `[skip social]` on a line of its own in the body. With a squash merge, GitHub copies the commits' messages into the body, so one `[skip social]` skips the whole squashed commit. Backticked code in a message is safe (it used to break the workflow, see `post-to-x.yml`).

## Print edition

`tools/build-print.mjs` builds the paperback for Lulu (Lulu Bookstore only, Standard Color, 7 x 10 in "Executive" trim) from `_site/book/index.html`, into `_print/` (gitignored). It writes `_print/interior.html`, which Paged.js paginates in the browser (`tools/print/prepare.js`, `tools/print/print.css` on top of `style.css`), and `_print/cover.html` (back, spine and front in one page, sized from the page count), then prints both with Firefox Nightly (or Firefox, or `--firefox=PATH`) through `puppeteer-core` over WebDriver BiDi. `--html` stops before printing, to preview the pages in a browser.

- External links become per-page footnotes with the URL; internal links get "(p. N)". The copyright page and the back cover point to the web version. Only the copyright page carries the commit and its date, so an uploaded cover stays valid for a new interior.
- Page numbers and page references are set by `prepare.js` after pagination, not with `target-counter()` or a page `counter-reset`: in Paged.js, the footnote counter reset on the page box clobbers both.
- Paged.js ignores `widows` and `orphans`, so a Paged.js handler in `prepare.js` moves its page breaks to keep at least two lines of a block on each page, keep a short paragraph with what it introduces (one ending in ":", or any before a code block or DOM tree) a list's first item with the rest, and a `dt` with its `dd`, and honor `break-inside: avoid` on an element a page ends in. It also keeps a hyphenated word on one page, and fixes Paged.js resuming from the wrong text node when a break falls in text that repeats within a paragraph. After pagination, `prepare.js` warns about widows and orphans that are left and about text the pages lose or repeat.
- Code blocks wrap as on the web (see above), except that `prepare.js` turns the build's spans into word joiners and no-break spaces, since Paged.js drops the whitespace-only text nodes between spans when it continues a code block on the next page. Inline code isn't hyphenated.
- `<details>` become plain blocks before pagination: a `<details>` split across pages gets a default "Details" summary in Firefox.
- The PDFs must have only embedded, openly licensed fonts and no transparency: Firefox embeds variable fonts as Type 3 (so the fonts are static `@fontsource` instances), and any CJK character needs a glyph in `tools/print/fonts/` (`prepare.js` warns otherwise). No light tints either: Standard Color prints tints under 20% unevenly.
- The front cover is `_assets/img/leanpub-book-cover.svg`'s layout, scaled to the trim box; the platypus is flattened onto the background in a canvas instead of `mix-blend-mode`.
- `--edition=pdf` builds the digital PDF for Leanpub from the same pipeline into `_print/digital.html` and `_print/html-parser-book.pdf`, with `tools/print/pdf.css` on top of `print.css`: no bleed, the same margins and running head on every page, chapters on the next page rather than the next right-hand one, clickable links instead of URL footnotes and page references, and the front cover (with its background in the SVG) as the first page. `prepare.js` tells it apart by the `edition-pdf` class on the root. The paperback's right- and left-page breaks are in `tools/print/paperback.css` rather than overridden in `pdf.css`: Paged.js keeps a break where a named page starts, and `break-before: auto` there makes Firefox drop the links and images from the rest of the printed PDF. Paged.js also replaces a margin box's declarations as a whole, so an override restates all of them.
- `--edition=paperback-bw` builds the black-and-white paperback, one interior for KDP and Publit (`tools/print/bw.css`: all text black, since gray or colored text prints as a halftone screen; the images are grayscale already) and a cover for each printer (`printers` in `build-print.mjs`: bleed and spine formula). The interior has no bleed, since nothing reaches the page edge and KDP's bleed has no inside edge. `--printer=NAME` makes only one cover. Firefox writes RGB, so Ghostscript then converts the interior to grayscale PDF/X-4 with a gray output intent, without links or bookmarks: Publit prints any page that isn't black only in color (and asks for PDF/X-4), and KDP doesn't allow annotations or bookmarks. Ghostscript also gives the covers a TrimBox and BleedBox (Publit needs the TrimBox), measured from the top of the page, since Firefox rounds the page size up to whole points and puts the cover at the top; it's told to keep images lossless, since by default it recompresses them as JPEG. It also renders the trimmed front cover as `_print/html-parser-book-bw-front.jpg`, the product image for the stores (Publit: RGB JPEG, at most 5 million pixels).
- Lulu specs (Book Creation Guide): 0.125 in bleed on all sides (Paged.js `bleed`), 0.5 in safety margin, 1 in total inside margin for 151 to 400 pages (1.125 in above), spine = pages / 444 + 0.06 in. If Lulu's cover template gives a different spine width, pass `--spine=IN`.
- The build warns when an uploaded cover's spine no longer fits the page count, comparing with `uploadedPages` in `printers` (`build-print.mjs`). Update that after uploading a new cover.

## Other

- `.github/workflows/post-to-x.yml` and `post-to-bluesky.yml` post the subject line of a commit pushed to `main` to [@htmlparserbook](https://x.com/htmlparserbook) and [@htmlparser.info](https://bsky.app/profile/htmlparser.info), so subject lines are public-facing. They only fire when the pushed commit itself touches `manuscript/`, to keep infra changes and dependabot bumps off the timeline, and skip a commit with `[skip social]` in its message.
- `tools/dom-tree.html` is a standalone DOM-tree serializer used while writing examples, with the same `dom-tree` output as the DOM viewer; it is not part of the build.
