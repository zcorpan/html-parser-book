// Runs in the browser on _print/interior.html (see tools/build-print.mjs),
// before Paged.js paginates the book. Sets window.printResult when done, which
// build-print.mjs waits for.
"use strict";

// A URL as printed in a footnote: without "https://", with break opportunities
// where the Chicago Manual of Style allows them (after "//", before "/", "."
// and other punctuation, before or after "=" and "&").
function printableUrl(href) {
  const shown = href.replace(/^https:\/\//, "");
  const fragment = document.createDocumentFragment();
  let run = "";
  const flush = () => {
    if (run) {
      fragment.append(run);
      run = "";
    }
  };
  for (let i = 0; i < shown.length; i++) {
    const ch = shown[i];
    const breakBefore = /[\/~.,\-_?#%=&]/.test(ch) && !(ch === "/" && (shown[i - 1] === "/" || shown[i + 1] === "/"));
    if (breakBefore && run) {
      flush();
      fragment.append(document.createElement("wbr"));
    }
    run += ch;
    if (ch === "=" || ch === "&") {
      flush();
      fragment.append(document.createElement("wbr"));
    }
  }
  flush();
  return fragment;
}

function prepare() {
  const book = document.getElementById("book");

  // Expanded <details>, as plain blocks: Paged.js may split a <details>
  // across pages, and Firefox gives the continuation a default "Details"
  // summary.
  for (const details of document.querySelectorAll("details")) {
    const block = document.createElement("div");
    block.className = "details";
    for (const child of [...details.childNodes]) {
      if (child.localName === "summary") {
        const caption = document.createElement("p");
        caption.className = "details-summary";
        caption.append(...child.childNodes);
        block.append(caption);
      } else {
        block.append(child);
      }
    }
    details.replaceWith(block);
  }

  // The ruby rendering sample: set it as text rather than the 171x78 image.
  for (const img of book.querySelectorAll('img[src$="/sample-ruby-ja.png"]')) {
    const p = img.closest("p");
    const sample = document.createElement("p");
    sample.className = "ruby-sample";
    sample.setAttribute("role", "img");
    sample.setAttribute("aria-label", img.alt);
    sample.innerHTML = "<ruby>漢<rp>（</rp><rt>かん</rt><rp>）</rp>字<rp>（</rp><rt>じ</rt><rp>）</rp></ruby>";
    p.replaceWith(sample);
  }

  // External links get their URL in a footnote, once per block. Internal links
  // get a page reference.
  for (const a of document.querySelectorAll(".print-toc a[href], #book a[href]")) {
    const href = a.getAttribute("href");

    if (href.startsWith("#")) {
      if (href.length > 1 && document.getElementById(decodeURIComponent(href.slice(1)))) {
        if (!a.closest(".print-toc")) {
          a.classList.add("xref");
        }
        // A placeholder as wide as a page number, filled in by setPageNumbers().
        a.dataset.pageRef = "000";
      }
      continue;
    }

    if (!/^https?:/.test(href)) {
      continue;
    }

    const text = a.textContent.trim();
    if (text === href || text === href.replace(/^https?:\/\//, "")) {
      continue;
    }

    const block = a.closest("p, li, dd, dt, td, th, figcaption, h1, h2, h3, h4, h5, h6") ?? a.parentElement;
    block.printedUrls ??= new Set();
    if (block.printedUrls.has(href)) {
      continue;
    }
    block.printedUrls.add(href);

    const note = document.createElement("span");
    note.className = "link-note";
    note.append(printableUrl(href));
    a.after(note);
  }
}

const roman = (n) =>
  [[10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]].reduce((out, [value, numeral]) => {
    for (; n >= value; n -= value) out += numeral;
    return out;
  }, "");

// Page numbers, set after pagination: the front matter is numbered in
// lowercase roman numerals, and the numbering restarts at 1 with the first
// chapter. Each page's counters are set explicitly, because a counter-reset on
// the page box for the page number and one for the per-page footnote numbers
// override each other. Page references (the table of contents and internal
// links) are filled in the same way: Paged.js's target-counter() can't read
// the page counter then.
function setPageNumbers() {
  const pages = [...document.querySelectorAll(".pagedjs_page")];
  const start = pages.findIndex((page) => page.querySelector(".book-chapter"));
  const numberOf = (index) => (index >= start ? index - start + 1 : index + 1);
  const folio = (index) => (index >= start ? String(numberOf(index)) : roman(numberOf(index)));

  pages.forEach((page, index) => {
    page.style.counterReset = `page ${numberOf(index) - 1} footnote 0 footnote-marker 0`;
    page.style.counterIncrement = "page 1";
    const content = page.querySelector(".pagedjs_page_content");
    if (content && !content.textContent.trim() && !content.querySelector("img, svg")) {
      page.classList.add("pagedjs_blank_page");
    }
  });

  for (const a of document.querySelectorAll(".pagedjs_pages a[data-page-ref]")) {
    const target = document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1)));
    const index = pages.findIndex((page) => page.contains(target));
    if (index === -1) {
      console.warn(`[print] no target for ${a.getAttribute("href")}`);
      continue;
    }
    a.dataset.pageRef = folio(index);
  }
}

// CJK characters with a glyph in tools/print/fonts/ (the Latin fonts have none).
const cjkWithGlyphs = new Set("漢字かんじ（）");

// Report CJK characters without a glyph in the print fonts, which would be set
// in whatever system font the browser falls back to.
function checkGlyphs() {
  const text = document.body.textContent;
  const missing = new Set([...text.matchAll(/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/gu)].map((m) => m[0]).filter((ch) => !cjkWithGlyphs.has(ch)));
  return missing.size ? [`no print font has ${[...missing].join("")}; add them to tools/print/fonts/ (see noto-sans-jp.css)`] : [];
}

// Report content that runs into the page margins: footnotes that don't fit
// their area, and wide code, tables or DOM trees.
function checkOverflow() {
  const problems = [];
  const pages = [...document.querySelectorAll(".pagedjs_page")];
  pages.forEach((page, index) => {
    const area = page.querySelector(".pagedjs_area")?.getBoundingClientRect();
    const notes = page.querySelector(".pagedjs_footnote_content")?.getBoundingClientRect();
    const lastNote = page.querySelector(".pagedjs_footnote_inner_content > :last-child")?.getBoundingClientRect();
    const pt = 96 / 72;
    if (notes && lastNote && lastNote.bottom > notes.bottom + 2 * pt) {
      problems.push(`page index ${index + 1}: footnotes overflow by ${((lastNote.bottom - notes.bottom) / pt).toFixed(1)}pt`);
    }
    for (const el of page.querySelectorAll(".pagedjs_page_content pre, .pagedjs_page_content table, .pagedjs_page_content .dom-tree, .pagedjs_page_content img, .pagedjs_page_content svg")) {
      // The first fragment: an element that Paged.js splits across pages also
      // has a fragment in a hidden overflow column, which the bounding box covers.
      const right = el.getClientRects()[0]?.right ?? 0;
      if (right > area.right + 2 * pt) {
        problems.push(`page index ${index + 1}: ${el.localName}.${el.className} overflows the text width by ${((right - area.right) / pt).toFixed(1)}pt`);
      }
    }
  });
  problems.push(...checkGlyphs());
  for (const problem of problems) {
    console.log(`[print] warning: ${problem}`);
  }
  return problems;
}

window.PagedConfig = {
  auto: true,
  async before() {
    prepare();
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    await document.fonts.ready;
  },
  after(flow) {
    setPageNumbers();
    const warnings = checkOverflow();
    window.printResult = { pages: flow.total, warnings };
    console.log(`[print] ${flow.total} pages`);
  },
};
