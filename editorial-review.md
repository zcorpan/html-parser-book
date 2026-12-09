+++
# Rules for the editorial-review skill (zcorpan-ai/book-skills). The front matter configures
# the scripts; the Markdown body below is given to every reviewer, so keep secrets out of it.
manuscript = "manuscript"
order = "manuscript/Book.txt"
slice-lines = 1200
model = "opus"
build = "npm run build"
rendered = ["_site/book/index.html"]
style-guide = ["CLAUDE.md"]
pass-note = "The book is published online and is about to be printed; this is the final editorial pass, so what you miss goes to print."

[[quote-sources]]
name = "WHATWG HTML"
url = "https://raw.githubusercontent.com/whatwg/html/main/source"
path = "~/git/whatwg/html/source"
git-ref = "origin/main"

[[code-terms]]
name = "elements"
# "a" is left out: as an article it would match "a start tag".
words = [
  "abbr", "address", "area", "article", "aside", "audio", "b", "base", "bdi", "bdo",
  "blockquote", "body", "br", "button", "canvas", "caption", "cite", "code", "col", "colgroup",
  "data", "datalist", "dd", "del", "details", "dfn", "dialog", "div", "dl", "dt", "em",
  "embed", "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5",
  "h6", "head", "header", "hgroup", "hr", "html", "i", "iframe", "img", "input", "ins", "kbd",
  "label", "legend", "li", "link", "main", "map", "mark", "menu", "meta", "meter", "nav",
  "noscript", "object", "ol", "optgroup", "option", "output", "p", "param", "picture", "pre",
  "progress", "q", "rp", "rt", "ruby", "s", "samp", "script", "search", "section", "select",
  "slot", "small", "source", "span", "strong", "style", "sub", "summary", "sup", "table",
  "tbody", "td", "template", "textarea", "tfoot", "th", "thead", "time", "title", "tr",
  "track", "u", "ul", "var", "video", "wbr", "applet", "acronym", "basefont", "bgsound", "big",
  "blink", "center", "dir", "font", "frame", "frameset", "image", "isindex", "keygen",
  "listing", "marquee", "menuitem", "multicol", "nextid", "nobr", "noembed", "noframes",
  "plaintext", "rb", "rtc", "spacer", "strike", "tt", "xmp", "svg", "math", "mi", "mo", "mn",
  "ms", "mtext", "annotation-xml", "foreignObject", "desc", "selectedcontent",
]
followed-by = "elements?|start tags?|end tags?|tags?|element's"

[[code-terms]]
name = "interfaces"
words = [
  "DocumentFragment", "DocumentType", "ShadowRoot", "CDATASection", "ProcessingInstruction",
  "HTMLElement", "HTMLTemplateElement", "HTMLScriptElement", "HTMLUnknownElement", "DOMParser",
  "XMLHttpRequest", "XMLSerializer", "TrustedHTML", "NamedNodeMap", "HTMLDocument",
  "XMLDocument", "Window",
]

[[code-terms]]
name = "apis"
words = [
  "innerHTML", "outerHTML", "textContent", "innerText", "setHTML", "setHTMLUnsafe", "getHTML",
  "parseHTMLUnsafe", "parseHTML", "insertAdjacentHTML", "createContextualFragment",
  "parseFromString", "document.write", "document.writeln", "document.open", "document.close",
  "writeln", "createElement", "createElementNS", "appendChild", "querySelector",
  "getElementById", "srcdoc", "contentEditable", "designMode", "nodeName", "tagName",
  "localName", "namespaceURI", "parentNode", "childNodes", "firstChild", "nextSibling",
  "dangerouslySetInnerHTML", "RETURN_DOM_FRAGMENT", "SAFE_FOR_XML", "text/html",
  "application/xhtml+xml", "text/xml", "application/xml", "image/svg+xml", "text/plain",
  "onerror", "onload", "onclick", "javascript:",
]
+++

## The book

*Idiosyncrasies of the HTML parser* is a technical book about how HTML is parsed (the WHATWG HTML standard's tokenizer and tree builder), its history, and its consequences: scripting, serialization, security, implementations, conformance checkers and microsyntaxes. It's written in the first person by someone who took part in the standards work; first-person claims about the author's own history are theirs to make.

Audience: working web developers who know HTML and JavaScript well but have never read the HTML parsing spec, and implementers and spec readers who want the history.

## Markup that isn't an error

- `{% ref "chapter-slug", "Link text" %}` is a cross-reference to a chapter, or to a section in another chapter: the link text is either the chapter's title or a section heading in that chapter.
- `|foo|` renders as a variable (`<var>foo</var>`).
- `_term_` renders as the defining instance of a term (`<dfn>`); `*term*` is ordinary italics. Spec state and algorithm names are in italics.
- Definition lists: a term line, then a line starting with `: `. Spec switch clauses are quoted this way.
- ```` ```dom-tree ```` fences show a DOM tree. Whitespace in text nodes is written with symbols: ␣ space, ⏎ line feed, ␉ tab, ␌ form feed, ␍ carriage return (a single space between two other characters stays a plain space); other control characters use Control Pictures. `(svg)`, `(math)` and `(xlink)` mark namespaces. A backslash escapes the next character. The root is `#document`, `#document (quirks mode)` or `#document-fragment`.
- `\#` in a block quote is an escaped `#`.
- A literal `...` becomes `…` at build time.
- Each paragraph is one long line (no hard wrapping).
- `[sic]` marks an error in quoted material that is kept as is. Curly quotes and British spellings inside block quotes are verbatim.
- Quizzes are block quotes of the original X posts; their answers come after the walkthrough on purpose.

## Technical reviewer expertise

An expert in the WHATWG HTML parsing algorithm (tokenizer states, tree construction insertion modes, the adoption agency algorithm, foster parenting, foreign content, encoding sniffing, serialization, `document.write()` and script execution, DOM APIs) and its history (SGML-based HTML, the browsers of the 2000s, the WHATWG and W3C HTML work).

Check every walkthrough step (state names, transitions, the character consumed, tokens emitted, insertion modes), and every DOM tree against the markup before it: would a conforming HTML parser produce exactly that tree, including implied `html`/`head`/`body`/`tbody`, whitespace text nodes, attributes, namespaces and quirks mode?

## First-time reader

A working web developer who knows HTML and JavaScript well but has never read the HTML parsing spec, reading the book from start to finish.
