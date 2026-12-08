---
layout: chapter.njk
appendix: A
title: Implementations
next: conformance-checkers
nextTitle: Conformance checkers
toc: true
---
# Appendix A. Implementations

The whole point of specifying the HTML parser in detail was that every implementation would produce the same tree for the same input. Before that, as Eric Seidel put it in 2010, "there was no standard for how browsers should parse invalid HTML", so each browser had its own parser, and everyone else had to reverse-engineer them. Now there is one algorithm, and many implementations of it, in many languages. This appendix is a tour of the main ones, and of how they relate to each other.

| Implementation | Language | Started | Used by |
|---|---|---|---|
| html5lib | Python | 2006 | Bleach (deprecated), test suite origin |
| Validator.nu HTML parser | Java (translated to C++) | 2007 | The Nu Html Checker, Gecko (Firefox) |
| WebKit's HTML parser | C++ | 2010 | Safari, and Chrome (Chromium forked it) |
| Go's `x/net/html` | Go | 2010 | Go programs |
| jsoup | Java | 2010 | Java programs |
| parse5 | JavaScript | 2013 | jsdom, Angular, Lit, Cheerio, rehype |
| Gumbo | C | 2013 | Unmaintained since 2016 |
| html5ever | Rust | 2014 | Servo, ammonia |
| Lexbor | C | 2018 | PHP 8.4's `Dom\HTMLDocument`, selectolax |
| lol-html | Rust | 2018 | Cloudflare Workers' `HTMLRewriter` |
| Ladybird's parser | C++, now Rust | 2020 | Ladybird |

## The shared tests

What makes it possible to say that two parsers agree is a shared test suite. At the end of 2006, James Graham and Anne van Kesteren started [html5lib](https://github.com/html5lib/html5lib-python), a Python implementation of the parsing algorithm, together with a test suite. Anne's [notes on HTML5 parser history](https://annevankesteren.nl/2010/05/html5-parser-history) say that html5lib's tests also helped Henri Sivonen when he developed the Validator.nu parser. The tests later got their own repository, [html5lib-tests](https://github.com/html5lib/html5lib-tests), and nearly every parser in this appendix runs them: as a git submodule (html5lib, Validator.nu, html5ever, parse5, Gumbo, Lexbor, lol-html) or as a vendored copy (Go has them in `html/testdata/html5lib-tests`; WebKit imported them in May 2010, and they're still in `LayoutTests/html5lib`; Chromium has them in `web_tests/html5lib`; Gecko has them in `parser/htmlparser/tests/mochitest/html5lib_tree_construction`).

The tree-construction tests are in a simple text format: a `#data` section with the input, an `#errors` section, optional `#new-errors`, `#document-fragment` and `#script-on`/`#script-off` sections, and a `#document` section with the expected tree, one node per line, indented by depth. Here's the second test in `tests1.dat`:

```
#data
<p>One<p>Two
#errors
(1,3): expected-doctype-but-got-start-tag
#document
| <html>
|   <head>
|   <body>
|     <p>
|       "One"
|     <p>
|       "Two"
```

Implementers contribute back; in 2010, the WebKit team [said](https://web.archive.org/web/20120106183546/http://www.webkit.org:80/blog/1273/the-html5-parsing-algorithm/) they had "contributed over 250 test cases to the HTML5lib parser test suite".

In June 2026, Anne [moved](https://github.com/html5lib/html5lib-tests/commit/224991ec10db04f056a89eed8b0bd8695fd2950e) the tree-construction tests to web-platform-tests, where they "are now solely maintained". wpt [runs](https://github.com/web-platform-tests/wpt/commit/31d1feb70e2d02f25ae26254caba19c8de0b56e0) the same `.dat` files in browsers in three ways: loaded from a Blob URL, written with `document.write()`, and written with `document.write()` one character at a time. html5lib-tests keeps the tokenizer, serializer and encoding tests.

To compare how well parsers do, the tree-construction tests in wpt are the yardstick. Browser results are on [wpt.fyi](https://wpt.fyi/results/html/syntax/parsing). For libraries, the [JustHTML](https://github.com/EmilStenstrom/justhtml/blob/main/docs/comparison.md) project has published a comparison, and notes that its library numbers and its browser numbers are "not directly comparable".

## Browser engines

### Gecko

Firefox's parser is the [Validator.nu HTML parser](https://about.validator.nu/htmlparser/), written in Java by Henri Sivonen for his conformance checker (see {% ref "conformance-checkers", "Validator.nu" %} in {% ref "conformance-checkers", "Appendix B. Conformance checkers" %}), and machine-translated to C++. The translator, built on a Java parser library, [started](https://github.com/validator/htmlparser/commit/e40809407c2d05fa13439c837bef14cff3a77b28) in September 2008. Gecko's copy of the Java sources says that changing the generated files "is not worthwhile, as they will just be overwritten by the next translation", so to this day, a change to Gecko's tree builder is made in `TreeBuilder.java` and then translated.

The timeline:

* June 2009: the new parser [landed](https://github.com/mozilla-firefox/firefox/commit/2f19c38b3bfd7d4b239de75e5ee2bc6ba9dc8277), turned off by a pref.

* September 2009: parsing [moved](https://github.com/mozilla-firefox/firefox/commit/87b1f6516dbfdc3f5faac2c3d97a2d618d4e581a) off the main thread.

* April 2010: it was [enabled](https://github.com/mozilla-firefox/firefox/commit/a3bc56582b0aafca700338257c8df780903f9438) by default on trunk. Henri's [post](https://hacks.mozilla.org/2010/05/firefox-4-the-html5-parser-inline-svg-speed-and-more/) about it said that it replaced "Gecko's old HTML parser, dating from 1998".

* March 2011: Firefox 4 shipped with it.

Parsing off the main thread works because the tree builder doesn't touch the DOM directly. It produces _tree operations_, which the main thread then executes. That also lets the parser speculate past a script that is still loading, and replay or discard the operations afterwards (see {% ref "scripting", "Speculative parsing a.k.a. preload scanner" %} in {% ref "scripting", "Chapter 4. Scripting complications" %}).

In November 2026, Gecko [added](https://github.com/mozilla-firefox/firefox/commit/7c96f4edc464c90f0709bad0fa2ace8e2c4e9eb6) a _fast path_ for `innerHTML` and `DOMParser`: a separate, simpler parser that handles a small subset of HTML directly, and falls back to the full parser for anything else. So far, it's only enabled in Nightly.

### WebKit and Chromium

WebKit's current parser was written in 2010, mostly by Eric Seidel and Adam Barth. Eric [started](https://github.com/WebKit/WebKit/commit/35fa7a7c0800012a023aee03e5881ab7fae1bbe6) the new tokenizer on May 17 by copying the preload scanner, and Adam imported the html5lib tests the same day. The new tokenizer was [enabled](https://github.com/WebKit/WebKit/commit/0beefa0e73b2cbf6218dd80978c7794fd1b63087) in June, and the new tree builder on August 4. The [commit message](https://github.com/WebKit/WebKit/commit/7f68fbc56b079d7334ed9fee8b6a56c981c6f172) says: "As far as we can tell, these are all progressions/match minefield." Minefield was the name of Firefox's nightly builds. The next day, Eric wrote [The HTML5 Parsing Algorithm](https://web.archive.org/web/20120106183546/http://www.webkit.org:80/blog/1273/the-html5-parsing-algorithm/) on the WebKit blog:

> Two months ago, we finished the first phase, which consisted of the tokenization algorithm. Late last night, we finished the second major piece: the tree builder algorithm. Together, these two algorithms form the core of the parser and consist of over 10,000 lines of code.

...and promised that "your web page should parse the same way in Firefox 4 and the WebKit nightly".

In 2013, Adam Barth [added](https://github.com/WebKit/WebKit/commit/1b2555160740062fd7a750d26e10c4b14205ddb7) a parser that tokenized on a background thread, which was enabled for Chromium. When Chromium forked WebKit later that year, it took the parser along, so Chromium's HTML parser is WebKit's 2010 parser with 13 years of separate changes. WebKit [removed](https://github.com/WebKit/WebKit/commit/afe003624c8fee9fb3ad3e81983a805a1a47c56c) the threaded parser in 2014, and Chromium [deleted](https://github.com/chromium/chromium/commit/4dbb35444dafd9cf79b9a3dc5d9a44433d90ca5a) its version in 2022, after it had been off by default since Chrome 96.

Chromium and WebKit got their fast paths, for `innerHTML` and friends, three years before Gecko: Chromium [first](https://github.com/chromium/chromium/commit/088bf2684bba356c054451201d6834e6f04578ad), in 2023, and WebKit a few weeks [later](https://github.com/WebKit/WebKit/commit/236ad6cad0564c857858202c291d383ec4a31a60).

### Ladybird

Ladybird's parser started in SerenityOS. In May 2020, Andreas Kling [began](https://github.com/LadybirdBrowser/ladybird/commit/272b35d2e109b5ad17af2e3b62e693da4bbc8440) "work on a spec-compliant HTML parser", in C++, noting: "The tokenizer state machine looks a bit weird but is written in a way that tries to mimic the spec as closely as possible".

In May 2026, the tokenizer, the tree builder and the preload scanner were rewritten in Rust, and the C++ tree builder was [removed](https://github.com/LadybirdBrowser/ladybird/commit/29784ea3978a3bd383992ec7f97881a641b6563a). The Rust code holds the parser state, while C++ provides the hooks for creating and inserting nodes, scripts and templates. Ladybird's [May 2026 newsletter](https://ladybird.org/newsletter/2026-05-31/) says the new parser is "about 10% faster than the C++ version it replaced", and that it was "checked against a corpus of around 7,000 websites for DOM parity with the old parser".

### Flow

[Flow](https://flow-browser.com/), from Ekioh, is a browser engine unrelated to WebKit, Gecko and Chromium. In a 2020 [interview with Peter-Paul Koch](https://www.quirksmode.org/blog/archives/2020/01/new_browser_on.html), Piers Wombwell of Ekioh was asked what was easier to implement than expected:

> The HTML parser. I first wrote an HTML parser back in 2002, and back then there was no detailed specification of how to handle badly-nested elements. We spent so much time writing test cases to figure out what desktop browsers did in each situation, and trying to behave the same. Ten years later, the detail in the WHAT-WG specification was amazing, and it was perfectly possible to write an HTML parser that is completely compatible with all other browsers.

That's the payoff of specifying error handling: a new engine can implement the parser from the spec, rather than from testing other browsers.

## Libraries

### html5lib

html5lib was the first implementation of the parsing algorithm. It was [announced](https://blog.whatwg.org/html5lib-09-released) as version 0.9 in March 2007, as "an implementation of the WHATWG HTML parsing algorithm in Python". It has a tokenizer, a tree builder that can build several kinds of trees, fragment parsing, a serializer and a sanitizer, but no scripting, so the tests that need scripting are skipped. There were also [Ruby](https://github.com/html5lib/html5lib-ruby) and [PHP](https://github.com/html5lib/html5lib-php) versions, both unmaintained now.

The last release of html5lib-python was 1.1, in 2020. Its best-known user, the Bleach sanitizer, was [deprecated](https://github.com/mozilla/bleach/issues/698) in 2023.

### parse5

[parse5](https://github.com/inikulin/parse5), by Ivan Nikulin, started in 2013. It's the parser behind [jsdom](https://github.com/jsdom/jsdom). Its core parser has a scripting option that only affects how `noscript` is parsed, but a separate stream parser package supports running scripts and `document.write()`-style insertion.

### html5ever and Servo

[html5ever](https://github.com/servo/html5ever) is the parser in [Servo](https://servo.org/), written in Rust. Keegan McAllister [started](https://github.com/servo/html5ever/commit/ed20f90f02900cfac093e23351d28d98d190e8dd) it in 2014. It doesn't have its own DOM: the tree builder calls methods on a "tree sink" that the embedder implements, so it can build Servo's DOM, or something else entirely. Its README says it "passes all tokenizer tests from html5lib-tests, with most tree builder tests outside of the unimplemented features". Ladybird's Rust parser is split in a similar way, with C++ hooks for creating and inserting nodes.

In 2017, a Google Summer of Code project [moved](https://servo.org/blog/2017/08/23/gsoc-parsing/) Servo's parsing off the main thread, by turning the calls into the tree sink into messages that the main thread executes. That's the same idea as Gecko's tree operations.

### lol-html

[lol-html](https://github.com/cloudflare/lol-html), by Cloudflare, is a streaming HTML rewriter written in Rust, behind the `HTMLRewriter` API in Cloudflare Workers. Ivan Nikulin, who wrote parse5, [started](https://github.com/cloudflare/lol-html/commit/b2ecc82443019533ec4f191a84c4fc4ac8171af0) it in 2018. It changes HTML as it passes through, e.g., rewriting URLs in `a` elements, without buffering the whole page. [Part 1](https://blog.cloudflare.com/html-parsing-1/) of Cloudflare's posts about it describes the problem:

> the specification expects a tree builder to drive the lexer, essentially meaning you can't correctly tokenize HTML (split into separate tags) without a DOM.

Whether what follows `<title>` or `<script>` is markup or text depends on the tokenizer state, which the tree builder sets, and building a DOM "is not something we could do for streaming transformation without adding significant delays". So lol-html has a "parser feedback simulator": a tree builder that tracks only what the tokenizer needs (which text state to switch to, and whether CDATA sections are allowed; see {% ref "parser", "The foreign lands: SVG and MathML" %}), without a stack of open elements. [Part 2](https://blog.cloudflare.com/html-parsing-2/) describes a fast tag scanner that only looks for tags the rewriting rules could match, and hands off to the full tokenizer when one shows up.

Where the simulator can't know what a real tree builder would do, lol-html gives up rather than guess. In strict mode, its "ambiguity guard" stops with an error when a start tag that changes the tokenizer state, like `script` or `xmp`, shows up inside a `select` element or after a `frameset`, where a tree builder could ignore it. The guard was written for the "in select" insertion mode, which was removed from the spec in 2025 (see {% ref "parser", "The `select` element" %}); since then, a `select` element can contain such tags. So a parser change affects code that works around the parser, too (see {% ref "security", "Chapter 6. Security implications" %}).

lol-html runs the html5lib tokenizer tests, plus "feedback tests" that check that the simulator picks the same tokenizer states as a full tree builder.

### Others

* **Go's [`x/net/html`](https://pkg.go.dev/golang.org/x/net/html)**, started by Nigel Tao in [2010](https://github.com/golang/go/commit/56b989f1b9d5290ab38bcdd96be80600ea97b61b), "implements an HTML5-compliant tokenizer and parser". It runs the tree-construction tests with a short list of skipped cases, e.g., the new `selectedcontent` cases.

* **[jsoup](https://github.com/jhy/jsoup)**, by Jonathan Hedley, became an "HTML5 conformant parser" in version 1.6.0 (2011), but only got SVG and MathML namespaces in 1.16.2 (2023), and its test suite doesn't include html5lib-tests.

* **[Lexbor](https://github.com/lexbor/lexbor)**, by Alexander Borisov, claims to pass "all tree construction tests". PHP 8.4 uses it for its new `Dom\HTMLDocument` class; the [RFC](https://wiki.php.net/rfc/domdocument_html5_parser) rejected Gumbo as unmaintained, and html5ever because of its Rust build dependency and its lack of encoding support.

* **[Gumbo](https://github.com/google/gumbo-parser)**, Google's C parser from 2013, originally claimed to be "fully conformant with the HTML5 spec", and to be "tested on over 2.5 billion pages from Google's index". Its README now says it "has been unmaintained since 2016 and should not be used".
