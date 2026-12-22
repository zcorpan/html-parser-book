// Runs in the browser on _print/interior.html (see tools/build-print.mjs),
// before Paged.js paginates the book. Sets window.printResult when done, which
// build-print.mjs waits for.
"use strict";

// The digital PDF (build-print.mjs --edition=pdf), where links can be followed.
const digital = document.documentElement.classList.contains("edition-pdf");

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

// Line break opportunities in a code block: only at spaces, and in HTML and
// XML before the ">" that ends a tag, which doesn't change how the markup is
// parsed (unlike a break after "</"). Word joiners keep the rest of each run
// together, and spaces in attribute values become no-break spaces, except in
// runs longer than maxRun, which keep the browser's own break opportunities
// so they can't overflow the page. (Spans with text-wrap-mode: nowrap would
// need text nodes of only spaces between them, which Paged.js drops when it
// continues a code block on the next page.)
function wrapCode(code) {
  const maxRun = 60;
  const markup = /\blanguage-(html|xml)\b/.test(code.className);
  const text = code.textContent;
  const fragment = document.createDocumentFragment();
  let out = "";
  let run = "";
  const flush = () => {
    out += run.length > maxRun ? run : Array.from(run).join("⁠");
    run = "";
  };
  const letter = (i) => /[A-Za-z]/.test(text[i] ?? "");
  let inTag = false;
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    // ␛ (ESC in Control Pictures) starts an escape sequence: break before it.
    if (ch === "␛" && (run || out)) {
      flush();
      fragment.append(out, document.createElement("wbr"));
      out = "";
    }
    if (inTag && quote) {
      quote = ch === quote ? null : quote;
      // Firefox breaks at spaces even next to a word joiner.
      ch = ch === " " ? "\u00a0" : ch;
    } else if (inTag && (ch === '"' || ch === "'")) {
      quote = ch;
    } else if (inTag && ch === ">") {
      flush();
      fragment.append(...(out ? [out] : []), document.createElement("wbr"));
      out = "";
      inTag = false;
    } else if (/\s/.test(ch)) {
      flush();
      out += ch;
      continue;
    } else if (markup && ch === "<" && (letter(i + 1) || (/[\/!]/.test(text[i + 1]) && letter(i + 2)))) {
      inTag = true;
    }
    run += ch;
  }
  flush();
  fragment.append(out);
  code.replaceChildren(fragment);
}

function prepare() {
  const book = document.getElementById("book");

  for (const code of book.querySelectorAll("pre > code")) {
    wrapCode(code);
  }

  // Short inline code doesn't break at "/" or "-", as in "/>" or "-->".
  for (const code of book.querySelectorAll(":not(pre) > code")) {
    if (code.textContent.length <= 20 && !/\s/.test(code.textContent)) {
      code.classList.add("nobreak");
    }
  }

  // Emoticons such as ":(" stay together and with the word before them.
  const walker = document.createTreeWalker(book, NodeFilter.SHOW_TEXT);
  for (let text; (text = walker.nextNode()); ) {
    if (!text.parentElement.closest("pre, code")) {
      text.data = text.data.replace(/\s([:;]-?[()])(?=[\s)\]"'.,!?]|$)/g, (_, emoticon) => " " + Array.from(emoticon).join("⁠"));
    }
  }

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
  // get a page reference. In the digital PDF, only the table of contents has
  // page numbers.
  for (const a of document.querySelectorAll(".print-toc a[href], #book a[href]")) {
    const href = a.getAttribute("href");

    if (href.startsWith("#")) {
      if (href.length > 1 && document.getElementById(decodeURIComponent(href.slice(1)))) {
        if (!digital && !a.closest(".print-toc")) {
          a.classList.add("xref");
        }
        // A placeholder as wide as a page number, filled in by setPageNumbers().
        a.dataset.pageRef = "000";
      }
      continue;
    }

    if (digital || !/^https?:/.test(href)) {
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
// lowercase roman numerals from the title page (the digital PDF's cover comes
// before it), and the numbering restarts at 1 with the first chapter. Each
// page's counters are set explicitly, because a counter-reset on
// the page box for the page number and one for the per-page footnote numbers
// override each other. Page references (the table of contents and internal
// links) are filled in the same way: Paged.js's target-counter() can't read
// the page counter then.
function setPageNumbers() {
  const pages = [...document.querySelectorAll(".pagedjs_page")];
  const start = pages.findIndex((page) => page.querySelector(".book-chapter"));
  const titlePage = pages.findIndex((page) => page.querySelector(".title-page"));
  const numberOf = (index) => (index >= start ? index - start + 1 : index - titlePage + 1);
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

// Widows and orphans: Paged.js ignores the widows and orphans properties, so
// this moves its page breaks instead. A paragraph (or list item, code block,
// and so on) that would leave one line at the bottom of a page moves to the
// next page, with a heading right before it; one that would leave one line at
// the top of the next page breaks a line earlier. A short paragraph that
// introduces what follows it, a list's first item, and a quote's first line
// don't end a page.
const minLines = 2;
// The longest paragraph that stays with what it introduces.
const maxIntroLines = 3;

const isInline = (el) => /^inline|^contents$|^ruby/.test(getComputedStyle(el).display);

// The lines of a block, from the boxes of its text, in the column they're
// laid out in: Paged.js lays out what overflows the page in a second column.
function lineBoxes(block, columnEnd) {
  const rects = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let text; (text = walker.nextNode()); ) {
    if (!text.data.trim() || text.parentElement.closest(".link-note")) {
      continue;
    }
    range.selectNodeContents(text);
    for (const r of range.getClientRects()) {
      if (r.width > 0 && r.height > 0) {
        rects.push({ column: r.left >= columnEnd ? 1 : 0, top: r.top, bottom: r.bottom });
      }
    }
  }
  rects.sort((a, b) => a.column - b.column || a.top - b.top);
  const lines = [];
  for (const r of rects) {
    const line = lines.at(-1);
    if (line && line.column === r.column && (r.top + r.bottom) / 2 < line.bottom) {
      line.bottom = Math.max(line.bottom, r.bottom);
    } else {
      lines.push({ ...r });
    }
  }
  return lines;
}

// A break inside a word (where Firefox hyphenated the line), moved to the
// start of the word so that the word isn't split across pages, as a container
// and an offset. A word, or a break, at the start of an inline element breaks
// before the element: Paged.js would add a hyphen to an empty text node.
const wordChar = /[\p{L}\p{N}\u00ad'\u2019]/u;
function wordStart(node, offset, block) {
  if (node.nodeType !== Node.TEXT_NODE) {
    return [node, offset];
  }
  let start = offset;
  if (offset > 0) {
    if (!wordChar.test(node.data[offset - 1]) || !wordChar.test(node.data[offset] ?? "")) {
      return [node, offset];
    }
    while (start > 0 && wordChar.test(node.data[start - 1])) {
      start--;
    }
    if (start > 0) {
      return [node, start];
    }
  }
  let el = node;
  while (el.parentElement !== block && isInline(el.parentElement) && el.parentElement.firstChild === el) {
    el = el.parentElement;
  }
  // The word goes on from before the element.
  if (offset > 0 && wordChar.test(el.previousSibling?.textContent.at(-1) ?? "")) {
    return [node, offset];
  }
  return [el.parentNode, [...el.parentNode.childNodes].indexOf(el)];
}

// The first character of a line, as a text node and an offset.
function lineStart(block, line, columnEnd) {
  const range = document.createRange();
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let text; (text = walker.nextNode()); ) {
    if (text.parentElement.closest(".link-note")) {
      continue;
    }
    for (let i = 0; i < text.length; i++) {
      if (/\s/.test(text.data[i])) {
        continue;
      }
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      const r = range.getClientRects()[0];
      if (r && r.height > 0 && r.left < columnEnd && r.top >= line.top - 0.5 && r.bottom <= line.bottom + 0.5) {
        return { node: text, offset: i };
      }
    }
  }
}

// Text without the footnotes, which Paged.js moves out of the page content.
function textOf(el) {
  const clone = el.cloneNode(true);
  for (const note of clone.querySelectorAll(".link-note")) {
    note.remove();
  }
  return clone.textContent.trimEnd();
}

// Whether the page has content before an element, so that a break before it
// doesn't leave the page empty.
function hasContentBefore(el, rendered) {
  const range = document.createRange();
  range.setStart(rendered, 0);
  range.setEndBefore(el);
  return Boolean(range.toString().trim());
}

function registerWidowsHandler() {
  class Widows extends Paged.Handler {
    onOverflow(overflow, rendered, bounds) {
      if (!overflow) {
        return;
      }
      const { startContainer, startOffset } = overflow;
      const node = startContainer.nodeType === Node.TEXT_NODE ? startContainer : startContainer.childNodes[startOffset];
      if (!node || !rendered.contains(node)) {
        return;
      }
      const columnEnd = bounds.right;
      const range = document.createRange();
      range.setEndAfter(rendered.lastChild);

      // A break before el that also takes what belongs with it to the next
      // page: the list item, list or quote that el starts, a heading (or
      // anything with break-after: avoid, such as a dt, which Paged.js turns
      // into a data-break-after attribute) right before it, and
      // a short paragraph that introduces it ("…:", or any before a code
      // block or DOM tree). Unless
      // that would leave the page empty, in which case it takes less.
      const isIntro = (el, next) => el.localName === "p" && (textOf(el).endsWith(":") || next.matches("pre, .dom-tree")) && lineBoxes(el, columnEnd).length <= maxIntroLines;
      const breakBefore = (el) => {
        const candidates = [el];
        for (let first = el; ; ) {
          const parent = first.parentElement;
          const previous = first.previousElementSibling;
          if (!previous && parent !== rendered && !parent.matches("section, main") && !parent.dataset.splitFrom) {
            first = parent;
          } else if (previous && (/^H[1-6]$/.test(previous.tagName) || previous.dataset.breakAfter === "avoid" || isIntro(previous, first))) {
            first = previous;
          } else {
            break;
          }
          candidates.push(first);
        }
        const first = candidates.reverse().find((candidate) => !candidate.dataset.splitFrom && hasContentBefore(candidate, rendered));
        if (!first) {
          return;
        }
        range.setStartBefore(first);
        return range;
      };

      // Paged.js only honors break-inside: avoid on an element that starts
      // below the page, not on one that the page ends in.
      let avoid = node.parentElement;
      while (avoid !== rendered && getComputedStyle(avoid).breakInside !== "avoid") {
        avoid = avoid.parentElement;
      }
      if (avoid !== rendered) {
        return breakBefore(avoid);
      }

      // A break between blocks.
      if (node.nodeType === Node.ELEMENT_NODE && !isInline(node)) {
        // A list that would leave only its first item on the page, or a quote
        // (and so on) only a first paragraph of one line.
        const container = node.parentElement;
        const only = node.previousElementSibling?.previousElementSibling ? null : node.previousElementSibling;
        if (only && container !== rendered && !container.matches("section, main") && !container.dataset.splitFrom && (/^(LI|DT|DD)$/.test(node.tagName) || lineBoxes(only, columnEnd).length < minLines)) {
          return breakBefore(container);
        }
        const moved = breakBefore(node);
        return moved && range.startContainer === node.parentNode && range.startOffset === [...node.parentNode.childNodes].indexOf(node) ? undefined : moved;
      }

      // A break in the text of a block.
      let block = node.parentElement;
      while (block !== rendered && isInline(block)) {
        block = block.parentElement;
      }
      if (block === rendered || block.closest("td, th, .dom-tree")) {
        return;
      }
      const lines = lineBoxes(block, columnEnd);
      const before = lines.filter((line) => line.column === 0).length;
      const after = lines.length - before;
      if (before === 0 || after === 0) {
        return;
      }
      let widows = after < minLines;
      if (widows) {
        // Paged.js may not have laid out the whole block yet.
        const source = this.chunker.source.querySelector(`[data-ref="${block.dataset.ref}"]`);
        widows = !source || textOf(source).endsWith(textOf(block));
      }
      if (before >= minLines && !widows) {
        const [container, offset] = wordStart(startContainer, startOffset, block);
        if (container === startContainer && offset === startOffset) {
          return;
        }
        range.setStart(container, offset);
        // The word may be all of the last line.
        const last = lineStart(block, lines[before - 1], columnEnd);
        if (last && range.comparePoint(last.node, last.offset) >= 0 && before - 1 < minLines) {
          return breakBefore(block);
        }
        return range;
      }
      if (widows && before - (minLines - after) >= minLines) {
        const start = lineStart(block, lines[before - (minLines - after)], columnEnd);
        if (!start) {
          return;
        }
        range.setStart(...wordStart(start.node, start.offset, block));
        return range;
      }
      return breakBefore(block);
    }

    // Paged.js finds the text node to continue from in the source as the
    // first one in its parent that contains the rendered text, so a break in
    // " element, a " in "a <code>dd</code> element, a <code>dt</code> element"
    // can continue from the wrong one. Find it from the elements next to it.
    onBreakToken(token, overflow) {
      const text = overflow?.startContainer;
      if (!token || text?.nodeType !== Node.TEXT_NODE) {
        return;
      }
      const source = this.chunker.source;
      const counterpart = (direction) => {
        let steps = 1;
        let sibling = text[direction];
        while (sibling && !sibling.dataset?.ref) {
          steps++;
          sibling = sibling[direction];
        }
        let node = sibling && source.querySelector(`[data-ref="${sibling.dataset.ref}"]`);
        const back = direction === "previousSibling" ? "nextSibling" : "previousSibling";
        for (let i = 0; node && i < steps; i++) {
          node = node[back];
        }
        return node;
      };
      const node = counterpart("previousSibling") ?? counterpart("nextSibling");
      // The rendered text node is the source one, or its end when it
      // continues from the previous page.
      if (node?.nodeType !== Node.TEXT_NODE || !node.data.endsWith(text.data)) {
        return;
      }
      token.node = node;
      token.offset = node.data.length - text.data.length + overflow.startOffset;
      return token;
    }
  }
  Paged.registerHandlers(Widows);
}

// Report widows and orphans that are left, such as in a block that is the
// only thing on its page.
function checkWidows() {
  const problems = [];
  const pages = [...document.querySelectorAll(".pagedjs_page")];
  pages.forEach((page, index) => {
    const content = page.querySelector(".pagedjs_page_content");
    if (!content) {
      return;
    }
    const columnEnd = page.querySelector(".pagedjs_area").getBoundingClientRect().right;
    for (const el of content.querySelectorAll("[data-split-to], [data-split-from]")) {
      // Only blocks that hold the text themselves, not containers of blocks.
      if (isInline(el) || [...el.children].some((child) => !isInline(child) && !child.matches(".link-note"))) {
        continue;
      }
      const lines = lineBoxes(el, columnEnd).filter((line) => line.column === 0).length;
      if (lines > 0 && lines < minLines) {
        const kind = el.dataset.splitTo ? "orphan" : "widow";
        problems.push(`page index ${index + 1}: ${kind} (${el.localName}: "${el.textContent.trim().slice(0, 40)}")`);
      }
    }
  });
  return problems;
}

// Report text that the pages lose or repeat, compared to the source (letters
// and digits only, since breaks add hyphens).
function checkText() {
  const letters = (el) => {
    const clone = el.cloneNode(true);
    for (const note of clone.querySelectorAll(".link-note, .pagedjs_footnote_area")) {
      note.remove();
    }
    return clone.textContent.replace(/[^A-Za-z0-9]/g, "");
  };
  const source = letters(PagedPolyfill.chunker.source);
  const pages = [...document.querySelectorAll(".pagedjs_page_content")].map(letters).join("");
  let i = 0;
  while (i < source.length && source[i] === pages[i]) {
    i++;
  }
  return i === source.length && i === pages.length ? [] : [`the pages' text differs from the source at "${source.slice(Math.max(0, i - 30), i + 30)}"`];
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
      const right = (el.getClientRects()[0]?.left ?? 0) + Math.max(el.scrollWidth, el.getClientRects()[0]?.width ?? 0);
      if (right > area.right + 2 * pt) {
        problems.push(`page index ${index + 1}: ${el.localName}.${el.className} overflows the text width by ${((right - area.right) / pt).toFixed(1)}pt`);
      }
    }
  });
  problems.push(...checkWidows());
  problems.push(...checkText());
  problems.push(...checkGlyphs());
  for (const problem of problems) {
    console.log(`[print] warning: ${problem}`);
  }
  return problems;
}

window.PagedConfig = {
  auto: true,
  async before() {
    registerWidowsHandler();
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
