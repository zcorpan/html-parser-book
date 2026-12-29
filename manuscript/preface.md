---
layout: chapter.njk
title: Preface
next: introduction
nextTitle: Introduction
toc: true
---
# Preface

![A drawing of a person reading a book.](/_assets/img/person-reading-a-book.png)

## Intended audience

This is not an HTML beginner's book. It's for anyone who wants a deeper understanding of how the HTML parser works, or the history and rationale behind certain behaviors: web developers, browser implementers, people who contribute to web standards, and tinkerers who are curious about browsers or HTML. Some prior knowledge of HTML and the DOM is assumed. If you need a refresher, the HTML standard has [a quick introduction to HTML](https://html.spec.whatwg.org/multipage/introduction.html#a-quick-introduction-to-html). If you are going to implement your own HTML parser (awesome!), then this book will hopefully be helpful, but please implement from the [HTML standard](https://html.spec.whatwg.org/multipage/), and test your implementation with the shared tests (see {% ref "implementations", "The shared tests" %} in {% ref "implementations", "Appendix A. Implementations" %}). If nothing else, I hope it will at least be an interesting read.

## Definition

Dictionary.com offers the following [definition](https://www.dictionary.com/browse/parse) of _parse_ in the context of computers:

> to analyze (a string of characters) in order to associate groups of characters with the syntactic units of the underlying grammar.

The Wikipedia page for [Parsing](https://en.wikipedia.org/wiki/Parsing) offers the following:

> _Parsing_, _syntax analysis_ or _syntactic analysis_ is the process of analysing a string of symbols, either in natural language, computer languages or data structures, conforming to the rules of a formal grammar. The term parsing comes from Latin pars (orationis), meaning part (of speech).

In the context of HTML, the _HTML parser_ is responsible for the process of converting a stream of characters (the HTML markup) to a tree representation known as the _Document Object Model_ (the DOM).

## Scope

* {% ref "introduction", "Chapter 1. Introduction" %} introduces the DOM, parsing and serialization, and the history of HTML parsers up to when the HTML parser was specified.

* {% ref "syntax", "Chapter 2. The HTML syntax" %} covers how to write syntactically correct HTML.

* {% ref "parser", "Chapter 3. The HTML parser" %} goes through how the HTML parser works, including error handling, from detecting the character encoding to the tokenizer and tree construction.

* {% ref "scripting", "Chapter 4. Scripting complications" %} covers how scripts interact with the parser: `document.write()`, blocking and speculative parsing, the scripting flag, `innerHTML` and other APIs that parse HTML, and changing the DOM while it's being parsed.

* {% ref "serializing", "Chapter 5. Serializing" %} covers turning the DOM back into a string, and why parsing that string doesn't always give back the same DOM.

* {% ref "security", "Chapter 6. Security implications" %} looks at the parser from an attacker's point of view: cross-site scripting, sanitizers, mutation XSS, and what the web platform offers to defend against them.

* The appendices cover implementations, conformance checkers, and parsing of some HTML _microsyntaxes_ (parsing of some attribute values), followed by a bibliography.

Parsing of other languages, such as XML, JavaScript, JSX (React's HTML-like syntax), or CSS, is not covered in this book. XML does come up, but only to contrast it with HTML.

## Conventions

Markup is shown like this:

```html
<p><img src="...">
   <svg/>
```

...and the DOM tree that the HTML parser produces from it like this:

```dom-tree
#document (quirks mode)
└── html
    ├── head
    └── body
        └── p
            ├── img src="..."
            ├── #text: ⏎␣␣␣
            └── (svg) svg
```

The first line is the root of the tree: a document, or a document fragment when the markup is parsed with, e.g., `innerHTML`. "(quirks mode)" means that the document is in quirks mode, which is the case when, e.g., the markup has no doctype (see {% ref "parser", "Determining rendering mode" %} in {% ref "parser", "Chapter 3. The HTML parser" %}). Elements are shown with their name and attributes, e.g., `img src="…"`. Elements in the SVG and MathML namespaces are labeled "(svg)" and "(math)", e.g., an SVG `svg` element is shown as "(svg) `svg`". Whitespace in text is shown with symbols, except a single space between two other characters: `␣` for a space, `⏎` for a newline, and `␉` for a tab. To try an example yourself, paste it into the [DOM viewer](https://zcorpan.github.io/domviewer/).

Some sections start with a quiz that was posted on X (Twitter, at the time). Try to answer it before reading on: the answer usually comes after the walkthrough.

## Practical application

Knowing exactly how the HTML parser works is not necessary to be a successful web developer. However, some things can be good to know, and having a deeper understanding makes it easier to reason about its behavior. It can also be good to know that you should usually pull in an HTML parser instead of writing a [regular expression to "parse" HTML](https://stackoverflow.com/a/1732454).

The following is a non-exhaustive list of things that would be good for most web developers to understand about the HTML parser.

* **How `</script>` works.** "`</script>`" in a script block does not always close the script. This is discussed in the {% ref "parser", "Script states" %} section in {% ref "parser", "Chapter 3. The HTML parser" %}.

* **Implied tags/omitted tags.** Some tags are optional, and some tags are implied without being optional. This explains why, for example, it's not possible to nest a `ul` element in a `p` element. This is discussed in the {% ref "parser", "Implied tags" %} section in {% ref "parser", "Chapter 3. The HTML parser" %}.

* **`document.body` being null.** A classic script without `async` or `defer` runs when the parser reaches its end tag, before the rest of the document has been parsed. So in a script in the `head`, `document.body` is null, and elements later in the document don't exist yet. {% ref "scripting", "Chapter 4. Scripting complications" %} covers what else scripts can do while the parser is running.

* **Performance.** A classic external script without `async` or `defer` blocks the parser until it has been fetched and run, and an inline script after a style sheet waits for the style sheet to load. See the {% ref "scripting", "Blocking the parser" %} section in {% ref "scripting", "Chapter 4. Scripting complications" %}.

* **Scripting and styling.** Knowing what the DOM will look like helps when working with the DOM in script or writing CSS selectors. For example, the contents of a `template` element are not its children, so `document.querySelector()` doesn't find them and selectors in the page's style sheets don't match them (see {% ref "parser", "Templates" %} in {% ref "parser", "Chapter 3. The HTML parser" %}).

* **Writing correct HTML.** Knowing how the parser works may give you more confidence in how to write HTML. For example, a relatively common error is to use "`/>`" syntax on a non-void HTML element (`br` is a void element, `div` is not void), although that is not supported (it will be treated as a regular start tag, ignoring the slash). See {% ref "syntax", "Chapter 2. The HTML syntax" %}.

* **Security.** Cross-site scripting (XSS) bugs often come down to markup that is parsed differently than expected, e.g., when a sanitizer's output is parsed again and becomes something else (mutation XSS). See {% ref "security", "Chapter 6. Security implications" %}.

* **Web compatibility.** The HTML parser specification is known to be compatible with HTML as it is used on the web. When Opera implemented the specified HTML parser, it eliminated [20% of its web compatibility bugs](https://web.archive.org/web/20150428053817/https://dev.opera.com/blog/opera-mini-server-upgrade/) (of any kind).

* **HTML is not short for Hotmail.** Well, my wife thought it was when I first met her. In her defense, Hotmail was [originally written "HoTMaiL"](https://en.wikipedia.org/wiki/Outlook.com#Launch_of_Hotmail) to show off the letters HTML. (HTML is short for HyperText Markup Language.) Reading books like this one can maybe clear up such misconceptions.

## About the author

Simon started contributing to the WHATWG in 2005, worked at Opera Software between 2007 and 2017, then at Bocoup between 2017 and 2022, and is currently working at Mozilla as a Web Standards Engineer. He contributed to the design of some aspects of the HTML parser specification, such as how SVG in HTML works and how to tokenize `script` elements in a web-compatible way. More recently, he addressed some mutation XSS issues in the parser (`</p>` and `</br>` in SVG/MathML) and the serializer (`<` and `>` in attribute values). He edited the specification for the `picture` element from 2014 onwards and is currently an editor of the WHATWG [HTML standard](https://html.spec.whatwg.org/) and the WHATWG [Quirks Mode standard](https://quirks.spec.whatwg.org/). He is @zcorpan on [X](https://x.com/zcorpan), on [Bluesky](https://bsky.app/profile/zcorpan.bsky.social), and in [the fediverse](https://mastodon.social/@zcorpan).

## Acknowledgements

Thanks to Mathias Bynens for suggesting the platypus for the front cover (I asked on X "If the HTML parser were an animal, what would it be?").

The [platypus sketch](https://en.wikipedia.org/wiki/File:Platypus_sketch_by_Hmich176.gif) on the front cover is from Wikipedia, by Hmich176, upscaled from the original using ChatGPT, with the following licenses:

> GNU Free Documentation License
>
> Creative Commons Attribution-ShareAlike 3.0

The font used on the front cover is [Archistico](https://www.fontsquirrel.com/fonts/archistico), by [Archistico](https://www.archistico.com/), and has the following license:

> You can use the font for commercial purposes, but not sell it! Every once in a comment on the page would be nice.

This book contains quotes from the [WHATWG HTML standard](https://html.spec.whatwg.org/multipage/), its `ruby` rendering example in {% ref "parser", "Chapter 3. The HTML parser" %}, and its parsing model diagram in {% ref "scripting", "Chapter 4. Scripting complications" %}, which have the following copyright and license:

> Copyright © WHATWG (Apple, Google, Mozilla, Microsoft). This work is licensed under a [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/). To the extent portions of it are incorporated into source code, such portions in the source code are licensed under the [BSD 3-Clause License](https://opensource.org/licenses/BSD-3-Clause) instead.

The chapter images in this book were generated using OpenAI's ChatGPT, as allowed by their [terms of use](https://openai.com/policies/row-terms-of-use/).

In 2026, I used Claude Code (mostly with Claude Opus 5.5) for research, drafting and editing. I reviewed and edited everything.

Thanks to Ian Hickson and Henri Sivonen for letting me quote their emails, blog posts, etc. in this book.

Thanks to Ingvar Stepanyan for letting me use some of his X quizzes in this book.

Thanks to Mike Smith for providing a raw log from a validator instance, which was the basis for the first version of the {% ref "conformance-checkers", "Most common errors" %} section in {% ref "conformance-checkers", "Appendix B. Conformance checkers" %} and a useful starting point for the research behind the current one.

Thanks to Marcos Caceres, Sam Sneddon, Taylor Hunt, Mike Smith, Anne van Kesteren, Marie Staver, Ian Hickson, Mathias Bynens, Henri Sivonen, and Philip Jägenstedt for reviewing an early draft of this book, when it was about half-finished.

Thanks to Jens Oliver Meiert for contributing fixes for this book.

Thanks to everyone who bought this book on [Leanpub](https://leanpub.com/html-parser-book/) while it was half-finished for about [eight years](https://youtu.be/d-BfjHbHj60), and to everyone who has shared or recommended it.

Thanks to my family, Mathilda, Selma, Levi, Amalia and Ingrid, for putting up with me staying up late to work on this book.

## Contribute

The source code for this book is [available on GitHub](https://github.com/zcorpan/html-parser-book/). The text of this book is licensed under CC-BY-4.0 and the code under the MIT License, with some exceptions; see [the license section in the README](https://github.com/zcorpan/html-parser-book/blob/main/README.md#license). Feel free to report issues or submit pull requests!

In the [web version of this book](https://htmlparser.info/), there is a feedback link in the bottom-right corner. You can select some text and click the feedback link to create a new issue about the selected text in the GitHub repository. The link has `accesskey="1"` so it can be activated with the keyboard — how to activate it depends on the browser and OS; see [documentation on MDN about `accesskey`](https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/accesskey).

If you want to be notified about new commits, you can follow [@htmlparserbook](https://x.com/htmlparserbook) on X or [@htmlparser.info](https://bsky.app/profile/htmlparser.info) on Bluesky.
