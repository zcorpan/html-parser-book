---
layout: chapter.njk
appendix: B
title: Conformance checkers
next: microsyntaxes
nextTitle: Microsyntaxes
toc: true
---
# Appendix B. Conformance checkers

## DTD-based validators

TODO

## Validator.nu

TODO

### Most common errors

Which parse errors are the most common? To find out, I ran the Nu Html Checker (version 26.11.28) over the home pages of the 10,000 most popular websites, as crawled by the [HTTP Archive](https://httparchive.org/) in October 2026: 5,982 pages for desktop and 7,184 for mobile. I filtered for the messages that come from the Validator.nu HTML parser and normalized them by replacing variable parts with "X", then counted a particular error for a given page only once. The [data and scripts](https://github.com/zcorpan/parse-errors-study) are available.

About half of the pages (50.3% on desktop, 49.8% on mobile) have at least one parse error. Almost all of them (94.8% and 93.8%) have at least one conformance error of some kind, but parse errors are only 8.0% (desktop) and 6.8% (mobile) of the error messages. The rest are about things like content models (a `div` in a `span`), attributes that are not allowed on an element, duplicate IDs, and `img` elements without an `alt` attribute.

The table below gives the share of mobile pages with each parse error. Desktop is within a percentage point for every row.

| Pages | Message | Example | Error correction
|---------|---------|---------|-------------
| 21.27%  | Stray end tag "X". | `<div></span></div>` | `<div></div>`
| 12.35%  | Start tag "X" seen but an element of the same type was already open. | `<a>click <a>here</a>` | `<a>click </a><a>here</a>`
| 11.14%  | Duplicate attribute "X". | `<div role="none" role="navigation">` | `<div role="none">`
| 11.11%  | No space between attributes. | `<div class=""title="">` | `<div class="" title="">`
| 8.84%   | End tag "X" seen, but there were open elements. | `<div><span></div>` | `<div><span></span></div>`
| 7.64%   | Stray start tag "X". | `<div><tr></div>` | `<div></div>`
| 5.89%   | No "X" element in scope but a "X" end tag seen. | `<div></p></div>` | `<div><p></p></div>`
| 5.09%   | Bad start tag in "X" in "noscript" in "head". | `<head><noscript><img>` | `<head><noscript></noscript></head><body><img>`
| 4.34%   | End tag for "X" seen, but there were unclosed elements. | `<div></body>` | `<div></div></body>`
| 2.94%   | End tag "X" violates nesting rules. | `<i><p></i>` | Adoption agency algorithm
| 2.53%   | Quote "X" in attribute name. Probable cause: Matching quote missing somewhere earlier. | `<div class=" title="">` | `<div class=" title=" "="">`
| 2.53%   | Self-closing syntax ("`/>`") used on a non-void HTML element. Ignoring the slash and treating as a start tag. | `<div/>` | `<div>`
| 2.44%   | "X" in an unquoted attribute value. Probable causes: Attributes running together or a URL query string in an unquoted attribute value. | `<a href=?x=y>` | `<a href="?x=y">`
| 2.37%   | Start tag seen without seeing a doctype first. Expected "`<!DOCTYPE html>`". | `<html>` | Quirks mode
| 2.20%   | Saw "X" when expecting an attribute name. Probable cause: "`=`" missing immediately before. | `<div class="" ">` | `<div class="" "="">`
| 2.02%   | Stray doctype. | `<div><!doctype html></div>` | `<div></div>`
| 1.91%   | Almost standards mode doctype. Expected "`<!DOCTYPE html>`". | `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">` | Limited-quirks mode
| 1.77%   | Saw "`<?`". Probable cause: Attempt to use an XML processing instruction in HTML. (XML processing instructions are not supported in HTML.) | `<?xml version="1.0"?>` | `<!--?xml version="1.0"?-->`
| 1.60%   | Bad value "X" for the attribute "xmlns" (only "X" permitted here). | `<svg xmlns="https://www.w3.org/2000/svg">` | The `svg` element is in the SVG namespace regardless
| 1.45%   | "X" element between "head" and "body". | `<head></head><link>` | `<head><link></head>`
| 1.32%   | End tag "br". | `</br>` | `<br>`
| 1.18%   | Non-space characters found without seeing a doctype first. Expected "`<!DOCTYPE html>`". | `Hello` | Quirks mode
| 1.00%   | A slash was not immediately followed by "`>`". | `<div / >` | `<div>`

The table is truncated at 1%. To check whether popular sites are typical, I also ran the checker over 10,000 mobile home pages of sites ranked between 100,000 and 1 million, from the November 2026 crawl. The results are close: 52.1% of those pages have a parse error, and the same ten errors lead, in nearly the same order.

The most common stray end tag is `</head>`, on 690 of the mobile pages, and on 654 of those it is followed by a second `<body>` start tag, which explains most of the 'Start tag "body" seen but an element of the same type was already open.' errors. What happened is that the `head` element ended before the author thought it did. On 152 of these pages, no parse error precedes the `</head>`: most often a `div` start tag in the `head` ended it, which is not a parse error by itself. The *in head* insertion mode just pops the `head` element off the stack and lets the *after head* insertion mode deal with the token.

The other common way to end the `head` early is the `noscript` element. Most of the 'Bad start tag in "X" in "noscript" in "head".' errors are tracking snippets: an `img` element from Facebook (on 132 mobile pages), an `iframe` from Google Tag Manager (65), or an `img` from comScore (52), inside `noscript` in `head`. Browsers with scripting enabled parse the contents of `noscript` as text, so for them, nothing is wrong. But the HTML standard says:

> Conformance checkers must check that the input document conforms when parsed without a browsing context (meaning that no scripts are run, and that the parser's scripting is disabled), [...]

With scripting disabled, the parser is in the *in head noscript* insertion mode, where an `img` start tag is a parse error that pops the `noscript` element, and then the `img` start tag also ends the `head` element. The `</noscript>` end tag (a stray end tag on 382 mobile pages) and the `</head>` end tag are then ignored.

The error "No space between attributes." is pretty harmless. In fact it was conforming in HTML4 to omit space between attributes (when they use single or double quotes).

"Duplicate attribute "X"." is pretty high in the list. Only the first attribute is used, subsequent attributes with the same name are ignored. The most common duplicate is `class`, so an author who wanted both classes gets only the first one.

"Quote "X" in attribute name. Probable cause: Matching quote missing somewhere earlier." means that the author likely somehow messed up quoting around attribute values.

'Self-closing syntax ("`/>`") used on a non-void HTML element. Ignoring the slash and treating as a start tag.' means that "`/>`" was incorrectly used on a regular HTML element, which is not supported. It might help to avoid using "`/>`" syntax altogether in HTML (except for SVG and MathML).

One thing I ran into while doing this: the Nu Html Checker's web service uses a streaming version of the parser, which emits elements as it goes and can't go back and change the tree. When the parser needs to do that, e.g., to foster-parent an element out of a `table`, to run the adoption agency algorithm, or to add attributes from a second `<body>` start tag to the `body` element, it gives up with "Cannot recover after last error. Any further errors will be ignored." That happened for 1,376 of the 12,278 distinct documents. The command-line version has a `--no-stream` option that builds the whole tree first, which is what I used for the numbers above.
