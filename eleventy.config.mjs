import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import MarkdownIt from "markdown-it";
import markdownItAnchor from "markdown-it-anchor";
import markdownItDeflist from "markdown-it-deflist";
import { codeHtml } from "./tools/code-breaks.mjs";
import { nvdChart } from "./tools/nvd-chart.mjs";

const bookTitle = "Idiosyncrasies of the HTML parser";
const bookFile = path.join("manuscript", "Book.txt");
const repoUrl = "https://github.com/zcorpan/html-parser-book";

// The average rate of silent reading of English non-fiction, from Brysbaert,
// M. (2019). How many words do we read per minute? A review and meta-analysis
// of reading rate. Journal of Memory and Language, 109, 104047.
// https://doi.org/10.1016/j.jml.2019.104047
// It was measured on prose, so code examples and DOM trees aren't counted.
const WORDS_PER_MINUTE = 238;

// Ids never need escaping in a URL: no "%", "?", "#", and nothing that could
// look like ":~:" or the end of a URL in prose. Latin letters lose their
// accents ("é" -> "e"), "<" and ">" are spelled out, letters and digits in
// other scripts are kept as is, and everything else is removed.
const LATIN_LETTERS = { ß: "ss", æ: "ae", œ: "oe", ø: "o", đ: "d", ð: "d", ł: "l", þ: "th", ı: "i" };

function slugify(value) {
  const slug = String(value)
    .normalize("NFKD")
    // Only after Latin letters: in other scripts, marks are part of the letter.
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/[ßæœøđðłþı]/g, (c) => LATIN_LETTERS[c])
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{M}\p{N}_<>/-]/gu, "")
    // "`<svg></p>`" -> "lt-svg-gt-lt-p-gt". The \0 marks where "<", ">" and
    // "/" were, so that only the dashes around them are collapsed or trimmed.
    .replace(/[<>/]/g, (c) => ({ "<": "\0lt\0", ">": "\0gt\0", "/": "\0" })[c])
    .replace(/^[-\0]*\0[-\0]*|[-\0]*\0[-\0]*$/g, "")
    .replace(/[-\0]*\0[-\0]*/g, "-");

  if (!/[\p{L}\p{N}]/u.test(slug)) {
    throw new Error(`slugify: ${JSON.stringify(value)} has no letters or digits to make an id from`);
  }
  return slug;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripTags(value) {
  return String(value)
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function readBookOrder() {
  return fs
    .readFileSync(bookFile, "utf8")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function fileNameFromInputPath(inputPath) {
  return path.basename(String(inputPath).replace(/\\/g, "/"));
}

function prefixFragment(chapterSlug, fragment) {
  if (!chapterSlug || !fragment) {
    return fragment;
  }

  const decoded = decodeURIComponent(String(fragment));

  if (decoded.startsWith(`${chapterSlug}-`)) {
    return fragment;
  }

  return `${chapterSlug}-${fragment}`;
}

function rewriteHeadingIds(html, chapterSlug) {
  if (!chapterSlug) {
    return String(html);
  }

  return String(html).replace(
    /<h([2-6])([^>]*?)\s+id=(['"])([^'"]+)\3([^>]*)>/gi,
    (match, level, before, quote, id, after) => {
      return `<h${level}${before} id=${quote}${prefixFragment(chapterSlug, id)}${quote}${after}>`;
    }
  );
}

function rewriteForSinglePage(html, chapterSlug = "") {
  return rewriteHeadingIds(html, chapterSlug)
    .replace(/href="\/([^"\/?#]+)\/#([^"]+)"/g, (match, pageSlug, fragment) => {
      return `href="#${prefixFragment(pageSlug, fragment)}"`;
    })
    .replace(/href="\/([^"\/?#]+)\/"/g, (match, pageSlug) => {
      return `href="#${pageSlug}"`;
    });
}
function tableOfContents(html) {
  const headings = [...String(html).matchAll(/<h([2-6])\s+[^>]*id=["']([^"']+)["'][^>]*>([\s\S]*?)<\/h\1>/gi)];

  if (!headings.length) {
    return "";
  }

  const items = headings
    .map((match) => {
      const level = Number(match[1]);
      const id = match[2];
      // Already HTML: stripping the tags leaves escaped text.
      const text = stripTags(match[3]);
      return `<li class="toc-level-${level}"><a href="#${escapeHtml(id)}">${text}</a></li>`;
    })
    .join("\n");

  return `<ol class="table-of-contents">\n${items}\n</ol>`;
}

function imageSize(filePath) {
  const buffer = fs.readFileSync(filePath);

  // PNG
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return {
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20),
    };
  }

  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;

    while (offset < buffer.length) {
      if (buffer[offset] !== 0xff) {
        break;
      }

      const marker = buffer[offset + 1];
      const length = buffer.readUInt16BE(offset + 2);

      if (marker >= 0xc0 && marker <= 0xc3) {
        return {
          height: buffer.readUInt16BE(offset + 5),
          width: buffer.readUInt16BE(offset + 7),
        };
      }

      offset += 2 + length;
    }
  }

  return null;
}

const escapeHTML = (string) =>
  string
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Element lines are a namespace label, the name, then the attributes:
// "(svg) a (xlink) href="#"" is an SVG `a` element with an `href` attribute in
// the XLink namespace. The label is a short name (svg, math, xlink, xml,
// xmlns), "null" for an element in no namespace, or the namespace itself; HTML
// elements and attributes in no namespace have none. A backslash escapes the
// next character, e.g., a `)` in a label or a `"` in a value, and stays in the
// rendered tree, like the whitespace symbols. Returns null if `label` isn't an
// element line.
function scanDomTreeElement(label) {
  let i = 0;
  const readUntil = (stops) => {
    const start = i;
    while (i < label.length && !stops.includes(label[i])) {
      i += label[i] === "\\" ? 2 : 1;
    }
    i = Math.min(i, label.length);
    return label.slice(start, i);
  };
  const readLabel = () => {
    if (label[i] !== "(") {
      return null;
    }
    const start = i++;
    const ns = readUntil(")");
    if (ns && label.startsWith(") ", i)) {
      i += 2;
      return ns;
    }
    i = start;
    return null;
  };

  const ns = readLabel();
  const name = readUntil(" ");
  if (!name || name.startsWith("#") || name.startsWith("(")) {
    return null;
  }
  const attributes = [];
  while (i < label.length) {
    const start = i;
    i++;
    const attributeNs = readLabel();
    const attributeName = readUntil("= ");
    if (label[start] !== " " || !attributeName || !label.startsWith('="', i)) {
      return { ns, name, attributes, rest: label.slice(start) };
    }
    i += 2;
    const value = readUntil('"');
    if (label[i] !== '"') {
      return { ns, name, attributes, rest: label.slice(start) };
    }
    i++;
    attributes.push({ ns: attributeNs, name: attributeName, value });
  }
  return { ns, name, attributes, rest: "" };
}

function domTreeNamespace(label) {
  return `<span class="ns">(${escapeHTML(label)})</span> `;
}

// Returns [nodeType, inner HTML] for one tree line's label.
function domTreeItem(label, warn) {
  let match;

  if ((match = /^#text:(?: (.*))?$/.exec(label))) {
    return [3, `<code>#text</code>: <span>${escapeHTML(match[1] ?? "")}</span>`];
  }

  if ((match = /^#cdata-section:(?: (.*))?$/.exec(label))) {
    return [4, `<code>#cdata-section</code>: <span>${escapeHTML(match[1] ?? "")}</span>`];
  }

  if ((match = /^#comment:(?: (.*))?$/.exec(label))) {
    return [8, `<code>#comment</code>: <span>${escapeHTML(match[1] ?? "")}</span>`];
  }

  if ((match = /^#processing-instruction (\S+):(?: (.*))?$/.exec(label))) {
    return [7, `<code>#processing-instruction</code>: <span>${escapeHTML(`${match[1]} ${match[2] ?? ""}`)}</span>`];
  }

  if ((match = /^DOCTYPE: (.*)$/.exec(label))) {
    return [10, `DOCTYPE: <code>${escapeHTML(match[1])}</code>`];
  }

  if ((match = /^(#document-fragment|#shadow-root)(?: (\(.*\)))?$/.exec(label))) {
    return [11, `<code>${match[1]}</code>${match[2] ? ` ${escapeHTML(match[2])}` : ""}`];
  }

  const element = scanDomTreeElement(label);

  if (element) {
    if (!element.ns && (element.name === "svg" || element.name === "math")) {
      warn(`"${label}" is an HTML element; did you mean "(${element.name}) ${element.name}"?`);
    }
    let html = (element.ns ? domTreeNamespace(element.ns) : "") + `<code>${escapeHTML(element.name)}</code>`;

    for (const attribute of element.attributes) {
      html +=
        ` <span class="t2">${attribute.ns ? domTreeNamespace(attribute.ns) : ""}` +
        `<code class="attribute name">${escapeHTML(attribute.name)}</code>="` +
        `<code class="attribute value">${escapeHTML(attribute.value)}</code>"</span>`;
    }

    if (element.rest) {
      warn(`can't parse the attributes in "${label}"`);
      html += escapeHTML(element.rest);
    }

    return [1, html];
  }

  warn(`can't parse "${label}"`);
  return [1, escapeHTML(label)];
}

const frontMatterCache = new Map();

function frontMatterLineCount(inputPath) {
  if (!frontMatterCache.has(inputPath)) {
    let count = 0;

    try {
      const lines = fs.readFileSync(inputPath, "utf8").split("\n");

      if (lines[0] === "---") {
        count = lines.indexOf("---", 1) + 1;
      }
    } catch {
      // Unknown file: report the line within the content.
    }

    frontMatterCache.set(inputPath, count);
  }

  return frontMatterCache.get(inputPath);
}

function renderDomTree(content, warn, { snippet }) {
  const [rootLine, ...lines] = content.replace(/\n$/, "").split("\n");
  const root = { children: [] };
  const stack = [root];

  for (const line of lines) {
    const match = /^((?:│   | {4})*)(?:├── |└── )(.*)$/.exec(line);

    if (!match) {
      warn(`can't parse the line "${line}"`);
      continue;
    }

    const depth = match[1].length / 4 + 1;

    if (depth > stack.length) {
      warn(`unexpected indentation in "${line}"`);
      continue;
    }

    const [type, html] = domTreeItem(match[2], warn);
    const node = { type, html, children: [] };
    stack.length = depth;
    stack[depth - 1].children.push(node);
    stack.push(node);
  }

  const rootMatch = /^(#document(?:-fragment)?)(?: (\(.*\)))?$/.exec(rootLine);

  if (!rootMatch) {
    warn(`unexpected root "${rootLine}"`);
  } else if (rootMatch[1] === "#document") {
    // Quirks mode has to match the markup: a snippet without a doctype, or,
    // when there is no snippet right above, a tree without a DOCTYPE node.
    // (A tree can still be in quirks mode when its snippet has a doctype, e.g.
    // after `document.write()` replaced the document.)
    const hasDoctype = root.children.some((child) => child.type === 10);
    const quirks = rootMatch[2] === "(quirks mode)";
    const snippetHasDoctype = snippet === null ? null : /^\s*<!doctype\b/i.test(snippet);

    if (quirks && hasDoctype) {
      warn(`"#document (quirks mode)" has a DOCTYPE`);
    } else if (!quirks && !hasDoctype && snippetHasDoctype !== true) {
      warn(`"#document" for markup without a doctype should be "#document (quirks mode)"`);
    } else if (!quirks && snippetHasDoctype === false) {
      warn(`"#document" for markup without a doctype should be "#document (quirks mode)"`);
    }
  }

  const list = (nodes) =>
    `<ul>${nodes
      .map((node) => `<li class="t${node.type}">${node.html}${node.children.length ? list(node.children) : ""}</li>`)
      .join("")}</ul>`;

  const rootHTML = rootMatch
    ? `<code>${rootMatch[1]}</code>${rootMatch[2] ? ` ${escapeHTML(rootMatch[2])}` : ""}`
    : escapeHTML(rootLine);

  return (
    `<div class="dom-tree"><p class="domTreeRoot">${rootHTML}</p>` +
    list(root.children).replace(/^<ul>/, '<ul class="domTree">') +
    "</div>\n"
  );
}

export default function (eleventyConfig) {
  const md = new MarkdownIt({ html: true })
    .use(markdownItAnchor, {
      slugify,
      tabIndex: false
    })
    .use(markdownItDeflist);

  const defaultImageRenderer =
    md.renderer.rules.image ||
    ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const src = token.attrGet("src");

    if (
      src &&
      !token.attrGet("width") &&
      !token.attrGet("height") &&
      !/^[a-z][a-z0-9+.-]*:/i.test(src) &&
      !src.startsWith("#")
    ) {
      const srcPath = src.startsWith("/")
        ? path.join(process.cwd(), src.slice(1))
        : path.join(process.cwd(), path.dirname(env.page.inputPath), src);

      try {
        const size = imageSize(srcPath);

        if (size) {
          token.attrSet("width", String(size.width));
          token.attrSet("height", String(size.height));
        }
      } catch {
        // Ignore missing/unsupported images.
      }
    }

    return defaultImageRenderer(tokens, idx, options, env, self);
  };

  const defaultHeadingOpen =
    md.renderer.rules.heading_open ||
    ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.heading_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx];

    if (token.tag === "h1" && env?.page?.fileSlug) {
      token.attrSet("id", env.page.fileSlug);
    }

    return defaultHeadingOpen(tokens, idx, options, env, self);
  };

  // "Chapter 2." or "Appendix B." goes on its own line above the title. The
  // space becomes a newline that `h1 { white-space: pre-line }` renders as a
  // break, so text extracted from the heading (e.g., the EPUB nav) still reads
  // as one line.
  md.core.ruler.push("heading-number-break", (state) => {
    state.tokens.forEach((token, i) => {
      const inline = state.tokens[i + 1];
      if (token.type !== "heading_open" || token.tag !== "h1" || !inline?.children?.length) {
        return;
      }
      const first = inline.children[0];
      if (first.type === "text") {
        first.content = first.content.replace(/^((?:Chapter \d+|Appendix [A-Z])\.) /, "$1\n");
      }
    });
  });

  // `|foo|` is a variable, rendered as <var>foo</var>, the way Bikeshed spells
  // one. This has to run as a core rule over the parsed text tokens, because
  // markdown-it's inline text rule does not stop at "|", so an inline rule
  // would never be reached. Working on text tokens also leaves code spans
  // alone. The pipes must hug the content, like emphasis markers do, so prose
  // such as "HTML 6 | Rubber Duck Engineering | Episode #89" is untouched.
  const varRegexp = /\|(\S(?:[^|\n]*\S)?)\|/g;

  md.core.ruler.before("anchor", "var", (state) => {
    for (const blockToken of state.tokens) {
      if (blockToken.type !== "inline") {
        continue;
      }

      const children = [];

      for (const token of blockToken.children) {
        if (token.type !== "text" || !token.content.includes("|")) {
          children.push(token);
          continue;
        }

        let last = 0;
        let match;

        varRegexp.lastIndex = 0;

        while ((match = varRegexp.exec(token.content)) !== null) {
          if (match.index > last) {
            const before = new state.Token("text", "", 0);
            before.content = token.content.slice(last, match.index);
            children.push(before);
          }

          children.push(new state.Token("var_open", "var", 1));

          const content = new state.Token("text", "", 0);
          content.content = match[1];
          children.push(content);

          children.push(new state.Token("var_close", "var", -1));

          last = varRegexp.lastIndex;
        }

        if (last === 0) {
          children.push(token);
        } else if (last < token.content.length) {
          const after = new state.Token("text", "", 0);
          after.content = token.content.slice(last);
          children.push(after);
        }
      }

      blockToken.children = children;
    }
  });

  // A table whose top left cell is empty has a header row and a header
  // column: the empty cell is a `td`, so it isn't an empty column header, and
  // each row's first cell is its row header.
  md.core.ruler.push("row-headers", (state) => {
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type !== "table_open") {
        continue;
      }
      const corner = tokens.findIndex((token, j) => j > i && token.type === "th_open");
      if (tokens[corner + 1].content.trim() !== "") {
        continue;
      }
      tokens[corner].tag = tokens[corner + 2].tag = "td";
      for (let j = corner; tokens[j].type !== "table_close"; j++) {
        if (tokens[j].type === "tr_open" && tokens[j + 1].type === "td_open" && j > corner) {
          tokens[j + 1].tag = tokens[j + 3].tag = "th";
          tokens[j + 1].attrSet("scope", "row");
        }
      }
    }
  });

  // A wide table scrolls by itself on a narrow screen, not the whole page.
  md.renderer.rules.table_open = (tokens, idx, options, env, self) => `<div class="table-scroll">\n${self.renderToken(tokens, idx, options)}`;
  md.renderer.rules.table_close = (tokens, idx, options, env, self) => `${self.renderToken(tokens, idx, options)}</div>\n`;

  // `_term_` is the defining instance of a term, rendered as <dfn>term</dfn>;
  // `*word*` stays <em>. markdown-it records the delimiter in `markup`.
  md.core.ruler.push("dfn", (state) => {
    for (const blockToken of state.tokens) {
      for (const token of blockToken.children || []) {
        if ((token.type === "em_open" || token.type === "em_close") && token.markup === "_") {
          token.tag = "dfn";
        }
      }
    }
  });

  // A `dom-tree` fence is written as box-drawing lines (readable in the source
  // and in diffs) and rendered as the HTML standard's `ul.domTree` markup, as
  // in the DOM viewer (https://zcorpan.github.io/domviewer/), with the root
  // (`#document`, `#document (quirks mode)`, `#document-fragment`) in a `p`.
  const defaultFence =
    md.renderer.rules.fence ||
    ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx];

    // Code blocks break only where it doesn't change the code's meaning (see
    // tools/code-breaks.mjs).
    if (token.info.trim() !== "dom-tree") {
      const html = defaultFence(tokens, idx, options, env, self);
      const language = token.info.trim().split(/\s+/)[0];
      const content = codeHtml(token.content, { markup: language === "html" || language === "xml" });
      return html.replace(/(<code[^>]*>)[\s\S]*(<\/code>)/, (_, open, close) => `${open}${content}${close}`);
    }

    // The markup the tree is for: the nearest `html` fence before it in the
    // same section.
    let snippet = null;

    for (let i = idx - 1; i >= 0 && tokens[i].type !== "heading_open"; i--) {
      if (tokens[i].type === "fence" && tokens[i].info.trim() === "html") {
        snippet = tokens[i].content;
        break;
      }
    }

    // Eleventy strips the front matter before markdown-it sees the file, so
    // add its lines back to get the line number in the source.
    const inputPath = env?.page?.inputPath ?? "";
    const frontMatterLines = frontMatterLineCount(inputPath);
    const where = `${inputPath}:${(token.map?.[0] ?? 0) + 1 + frontMatterLines}`;
    const warn = (message) => console.warn(`DOM Tree (${where}): ${message}`);

    return renderDomTree(token.content, warn, { snippet });
  };

  // Short inline code doesn't break at "/" or "-", as in "/>" or "-->".
  const defaultCodeInline = md.renderer.rules.code_inline;
  md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
    const { content } = tokens[idx];
    if (content.length <= 20 && !/\s/.test(content)) {
      tokens[idx].attrJoin("class", "nobr");
    }
    return defaultCodeInline(tokens, idx, options, env, self);
  };

  eleventyConfig.setLibrary("md", md);
  eleventyConfig.addPassthroughCopy("_assets");

  // Words in the prose of a chapter's source: text and code spans, including
  // block quotes, but not code fences (code examples, DOM trees) or raw HTML.
  function countWords(source) {
    const text = source
      .replace(/^---\n[\s\S]*?\n---\n/, "")
      .replace(/\{%\s*ref\s+"[^"]*",\s*"([^"]*)"\s*%\}/g, "$1")
      .replace(/\{%[\s\S]*?%\}/g, "");
    let words = 0;

    for (const token of md.parse(text, {})) {
      if (token.type !== "inline") {
        continue;
      }

      // Join the pieces as rendered, so that "*foo*bar" or "|x|." is one word.
      const prose = token.children
        .map((child) =>
          child.type === "text" || child.type === "code_inline"
            ? child.content
            : child.type === "softbreak" || child.type === "hardbreak"
              ? " "
              : ""
        )
        .join("");
      words += prose.match(/\S+/g)?.length ?? 0;
    }

    return words;
  }

  eleventyConfig.addGlobalData("bookStats", () => {
    const minutes = (words) => Math.round(words / WORDS_PER_MINUTE);
    const chapters = {};
    let words = 0;

    for (const fileName of readBookOrder()) {
      const count = countWords(fs.readFileSync(path.join("manuscript", fileName), "utf8"));
      chapters[path.parse(fileName).name] = { words: count, minutes: minutes(count) };
      words += count;
    }

    return { wordsPerMinute: WORDS_PER_MINUTE, words, minutes: minutes(words), chapters };
  });

  // The commit the site is built from. Cloudflare Workers Builds sets
  // WORKERS_CI_COMMIT_SHA and WORKERS_CI_BRANCH (it may build a detached HEAD);
  // locally, ask git. The date comes from git, or from the GitHub API if the
  // build has no usable git history.
  eleventyConfig.addGlobalData("lastUpdated", async () => {
    const git = (...args) =>
      execFileSync("git", args, { encoding: "utf8", env: { ...process.env, TZ: "UTC" }, stdio: ["ignore", "pipe", "ignore"] }).trim();
    const tryGit = (...args) => {
      try {
        return git(...args);
      } catch {
        return "";
      }
    };

    const sha = process.env.WORKERS_CI_COMMIT_SHA || tryGit("rev-parse", "HEAD");
    const branch = process.env.WORKERS_CI_BRANCH || tryGit("branch", "--show-current");

    if (!sha) {
      console.warn("[lastUpdated] No commit found; leaving out the last-updated date.");
      return null;
    }

    let date = tryGit("log", "-1", "--date=format-local:%Y-%m-%d", "--format=%cd", sha);
    let source = "git";

    if (!date) {
      source = "GitHub API";
      try {
        const response = await fetch(`https://api.github.com/repos/zcorpan/html-parser-book/commits/${sha}`);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        date = (await response.json()).commit.committer.date.slice(0, 10);
      } catch (error) {
        console.warn(`[lastUpdated] No date for ${sha} (${error.message}); leaving out the last-updated date.`);
        return null;
      }
    }

    const shownBranch = branch && branch !== "main" ? branch : null;
    console.log(`[lastUpdated] ${date} ${sha.slice(0, 7)} (${branch || "no branch"}, via ${source})`);
    return { date, sha, url: `${repoUrl}/commit/${sha}`, branch: shownBranch };
  });

  eleventyConfig.addFilter("number", (value) => Number(value).toLocaleString("en-US"));
  eleventyConfig.addFilter("duration", (totalMinutes) => {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const unit = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    const parts = [hours && unit(hours, "hour"), (minutes || !hours) && unit(minutes, "minute")];
    return parts.filter(Boolean).join(" and ");
  });

  eleventyConfig.addGlobalData("bookTitle", bookTitle);

  eleventyConfig.addFilter("slugify", slugify);
  eleventyConfig.addFilter("toc", tableOfContents);
  eleventyConfig.addFilter("singlePageLinks", rewriteForSinglePage);

  const chapterLinkTitlesBySlug = new Map();

  eleventyConfig.addCollection("book", function (collectionApi) {
    const byFileName = new Map();

    for (const item of collectionApi.getAll()) {
      if (item.inputPath && item.inputPath.endsWith(".md")) {
        byFileName.set(fileNameFromInputPath(item.inputPath), item);
      }
    }

    const book = readBookOrder()
      .map((fileName) => byFileName.get(fileName))
      .filter(Boolean);

    chapterLinkTitlesBySlug.clear();

    for (const [index, chapter] of book.entries()) {
      const chapterNum = chapter.data.appendix ?? index;
      const titles = new Set([chapter.data.title]);

      if (chapter.data.appendix) {
        titles.add(`Appendix ${chapter.data.appendix}. ${chapter.data.title}`);
      } else if (chapterNum !== 0) {
        titles.add(`Chapter ${chapterNum}. ${chapter.data.title}`);
      }

      chapterLinkTitlesBySlug.set(chapter.fileSlug, titles);
    }

    return book;
  });

  // The link text is left to markdown-it, which escapes it (and renders `code`).
  eleventyConfig.addShortcode("ref", function (page, title) {
    if (chapterLinkTitlesBySlug.get(page)?.has(title)) {
      return `<a href="/${page}/">${title}</a>`;
    }

    return `<a href="/${page}/#${slugify(title)}">${title}</a>`;
  });

  eleventyConfig.addShortcode("nvdChart", nvdChart);

  eleventyConfig.addTransform("ellipsis", function (content) {
    return content.replace(/\.\.\./g, "\u2026");
  });

  eleventyConfig.addLinter("naked-url", function (content, inputPath) {
    const file = this.inputPath ?? inputPath ?? "";

    if (!file.endsWith(".md")) {
      return;
    }

    // The linter sees rendered HTML. Drop the constructs where a URL is
    // expected, so that what is left is text where a URL means a missing link:
    // code samples, already-linked URLs, and attribute values (in particular
    // URLs nested in a URL, like the ones on web.archive.org).
    const text = content
      .replace(/<pre\b[\s\S]*?<\/pre>/gi, "")
      .replace(/<div class="dom-tree">[\s\S]*?<\/div>/gi, "")
      .replace(/<code\b[\s\S]*?<\/code>/gi, "")
      .replace(/<a\b[\s\S]*?<\/a>/gi, "")
      .replace(/<[^>]*>/g, "");

    const nakedUrlRegexp = /https?:[^\s<>"']+/g;
    const found = [...new Set(text.match(nakedUrlRegexp) ?? [])];

    if (found.length) {
      console.warn(`Naked URL Linter (${file}):`);
      console.warn(` ${found.join("\n ")}`);
    }
  });

  eleventyConfig.addLinter("curly-quote", function (content, inputPath) {
    const file = this.inputPath ?? inputPath ?? "";

    if (!file.endsWith(".md")) {
      return;
    }

    // The book writes apostrophes and quotes as ASCII, so a curly one is a
    // mistake, except in the two places it is data rather than typography: the
    // specimen column of the windows-1252 code point table, and quoted
    // material, which is reproduced verbatim. Read the source rather than the
    // rendered HTML, both to see those constructs and to report line numbers.
    const found = [];

    fs.readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, index) => {
        if (/^\s*>/.test(line) || /^\s*\|\s*0x[0-9a-f]+\s*\|/i.test(line)) {
          return;
        }

        for (const match of line.matchAll(/[\u2018\u2019\u201c\u201d]/g)) {
          const start = Math.max(0, match.index - 30);
          found.push(`${index + 1}: \u2026${line.slice(start, match.index + 30)}\u2026`);
        }
      });

    if (found.length) {
      console.warn(`Curly Quote Linter (${file}):`);
      console.warn(` ${found.join("\n ")}`);
    }
  });

  return {
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    dir: {
      input: "manuscript",
      output: "_site",
      includes: "../_includes"
    }
  };
}
