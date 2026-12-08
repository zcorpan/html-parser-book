---
layout: chapter.njk
appendix: B
title: Conformance checkers
next: microsyntaxes
nextTitle: Microsyntaxes
toc: true
---
# Appendix B. Conformance checkers

The HTML standard has requirements for two kinds of things: user agents, like browsers, and documents. These are separate, as the [conformance classes](https://html.spec.whatwg.org/multipage/infrastructure.html#conformance-classes) section says:

> There is no implied relationship between document conformance requirements and implementation conformance requirements.

A browser parses a non-conforming document exactly as the spec says, so why have rules for documents at all? Henri Sivonen [put it like this](https://hsivonen.fi/thesis/html5-conformance-checker.html#motivation) in 2007:

> Even if browsers adopt the well-defined error-recovering processing models of HTML5, authors generally do not make errors on purpose in order to elicit particular error recovery response. Silent recovery from inadvertent mistakes – even if deterministic and well defined – may still confuse an author who did not mean to invoke error recovery.

The spec has a [list of reasons](https://html.spec.whatwg.org/multipage/introduction.html#syntax-errors), each with an example. Some error handling is unintuitive (`<table><hr>` puts the `hr` element *before* the `table`), some syntax is fragile (`<a href="?art&copy">` gets a "©"), and some errors are likely typos (`<capton>`).

The list has a history. In June 2009, Mike Smith filed a [W3C bug](https://www.w3.org/Bugs/Public/show_bug.cgi?id=7034) against the spec:

> Please change all instances of the phrase "conformance checker" in the spec to either "ideology checker" or "loyalty checker".

The bug was debated for months. In March 2010, Ian Hickson [added](https://github.com/whatwg/html/commit/e57e4f5e82ff08a0493f78a2d6eb6c3c8090ba0d) the list of reasons, hoping it would explain "why conformance criteria are in fact an important part of a language specification."

A conformance checker is a tool that checks a document against the document requirements. The spec [says](https://html.spec.whatwg.org/multipage/infrastructure.html#conformance-checkers):

> Conformance checkers must verify that a document conforms to the applicable conformance criteria described in this specification. Automated conformance checkers are exempt from detecting errors that require interpretation of the author's intent (for example, while a document is non-conforming if the content of a `blockquote` element is not a quote, conformance checkers running without the input of human judgement do not have to check that `blockquote` elements only contain quoted material).

The checker has to parse the document with scripting disabled. Checking what scripts do to the document is only a "should", "because it has been proven to be impossible." The proof the spec cites is Alan Turing's 1937 paper [*On computable numbers, with an application to the Entscheidungsproblem*](https://turingarchive.kings.cam.ac.uk/publications-lectures-and-talks-amtb/amt-b-12).

## DTD-based validators

Dan Connolly had been "encouraging folks to install and use the excellent sgmls package by James Clark" to check HTML documents against the DTD. In July 1994, he [announced](https://lists.w3.org/Archives/Public/www-html/1994Jul/0015.html) HaL's "Interactive HTML Validation Service", which he had set up with Mark Gaither: "Now, anyone with a forms-capable web browser [...] can use sgmls to validate documents and ask 'is this legal?' with automated responses." The W3C [credits](https://validator.w3.org/about.html) it as the first online HTML validation service.

In August 1995, Gerald Oskoboiny started the "Kinder, Gentler HTML Validator", which showed the offending markup next to each error message. Its [change log](https://impressive.net/people/gerald/1996/ugweb/validate/changes.html) records that the red arrows pointing out errors were `img` elements inside `pre`, which HTML 2.0 doesn't allow, so the validator's own output was invalid. Oops. In December 1997, it became the W3C Markup Validation Service at validator.w3.org, which uses James Clark's SGML parser SP (now the OpenSP version). These are _validators_ in the SGML sense: they check a document against the DTD (document type definition) that the document declares in its doctype. Nothing more, nothing less.

The problem is that a DTD can't express most of what a markup language requires. In his [thesis](https://hsivonen.fi/thesis/html5-conformance-checker.html#dtd), Henri Sivonen listed the problems:

* DTDs are "local" grammars, so "the content model of an element cannot depend on the context of the element in the document tree".

* The attribute types are few and generic: "These datatypes are rather useless unless the desired datatype constraint happens to match the definition of `NMTOKEN`." For example, HTML 4.01 required the `datetime` attribute to be a date, but "since SGML DTDs cannot express this constraint, any string passes as a valid value for `datetime`."

* There is one document-wide namespace for IDs, and "A particular reference cannot be constrained to point to elements of a certain type only."

* "DTD-based validation only shows whether a document conforms to the grammar that the document declares for itself." The document can even change the grammar with declarations in the doctype's internal subset, e.g., `<!ATTLIST p foo CDATA #IMPLIED>` makes a made-up `foo` attribute valid.

XML DTDs are weaker still. HTML 4.01's DTD uses an SGML _exclusion_ to say that an `a` element can't contain another `a` element: `<!ELEMENT A - - (%inline;)* -(A) -- anchor -->`. XML DTDs can't do that, so XHTML 1.0 [moved the rule to prose](https://www.w3.org/TR/xhtml1/#prohibitions): "Such prohibitions (called 'exclusions') are not possible in XML." An XHTML 1.0 document with an `a` element in an `a` element was thus valid according to its DTD.

The WHATWG HTML standard never had a DTD, and it [says](https://html.spec.whatwg.org/multipage/infrastructure.html#conformance-checkers):

> XML DTDs cannot express all the conformance requirements of this specification. Therefore, a validating XML processor and a DTD cannot constitute a conformance checker. Also, since neither of the two authoring formats defined in this specification are applications of SGML, a validating SGML system cannot constitute a conformance checker either.
>
> To put it another way, there are three types of conformance criteria:
>
> 1. Criteria that can be expressed in a DTD.
>
> 2. Criteria that cannot be expressed by a DTD, but can still be checked by a machine.
>
> 3. Criteria that can only be checked by a human.
>
> A conformance checker must check for the first two. A simple DTD-based validator only checks for the first class of errors and is therefore not a conforming conformance checker according to this specification.

The DTD-based validator still exists at [validator.w3.org](https://validator.w3.org/), for HTML 4.01 and XHTML 1.x.

## Validator.nu

Henri Sivonen built a checker for the WHATWG's draft spec for his master's thesis, [*An HTML5 Conformance Checker*](https://hsivonen.fi/thesis/html5-conformance-checker.html) (2007), funded by the Mozilla Foundation. It went online as [Validator.nu](https://validator.nu/) later that year, and is now called the Nu Html Checker. The thesis abstract starts:

> Realizing that no schema language is adequate for describing the conformance requirements for (X)HTML5, a mainly RELAX NG-based implementation approach was chosen nonetheless for this project.

The checker is built in layers:

1. **The parser.** An implementation of the HTML parsing algorithm in Java, which reports parse errors and emits the same events as an XML parser would for the equivalent XHTML document. This lets the XML tools in the next layers check HTML.

2. **The schema.** A RELAX NG schema, started in 2005 by fantasai (Elika Etemad) and Henri Sivonen, checked with James Clark's Jing. Unlike a DTD, RELAX NG can make an element's content model depend on context.

3. **The datatype library.** Java code for the attribute values that a schema can't check, i.e., most of the microsyntaxes (see {% ref "microsyntaxes", "Appendix C. Microsyntaxes" %}): dates, media queries, `srcset`, language tags, and so on.

4. **Everything else.** The thesis used Schematron for constraints that a grammar can't express well, but these were [replaced with Java](https://github.com/validator/validator/commit/3cf607bc9d9810e7d25e24b9dcf9398afee53704) in 2008. Other checks are also code, e.g., the table integrity checker, which checks that table cells don't overlap (a [table model error](https://html.spec.whatwg.org/multipage/tables.html#table-model-error) in the spec).

Some checks need a human. The thesis said "a machine cannot check if the document outline produced by the HTML5 outline algorithm makes sense. However, a machine could generate the outline and show it to the human user for review." The checker can show a heading outline, and an image report that lists images with their alternative text.

The W3C [started using](https://www.w3.org/blog/2008/w3c-validator-now-with-html5/) Validator.nu as the engine for its experimental support for the new spec in 2008, and launched the Nu checker at [validator.w3.org/nu](https://validator.w3.org/nu/) in [2012](https://www.w3.org/news/2012/w3c-launches-new-markup-validation-service/). Mike Smith maintains it. It's also available as `vnu.jar` and other downloads from the [validator/validator](https://github.com/validator/validator) repository, which is how I ran it for the next section.

The parser has a second life. In 2008, Mozilla [contracted](https://bugzilla.mozilla.org/show_bug.cgi?id=373864#c4) Henri Sivonen to translate the Validator.nu HTML parser into C++ for Gecko. The translation is done by a program, from the Java source, and Gecko's HTML parser is still translated from it today (see `parser/html/java/` in the Firefox source). It was enabled by default in 2010 and shipped in Firefox 4. Because the parser was written for a checker, it reports parse errors, and Firefox's View Source shows them. Henri Sivonen [wrote](https://hsivonen.fi/view-source/) in 2011:

> All the errors you have seen above are parse errors. [...] There is much more to checking HTML validity than just finding the parse errors.
>
> For example, putting a `div` element as a child of an `ul` element or as a child of a `span` element is not a parse error. In an HTML validator, content model errors like that are detected by a validation layer above the parser.
>
> [...]
>
> Please do not advertise the new View Source implementation by saying that Firefox now has a validator in the View Source window.

Parse errors in the spec can also prepare for a parser change. In 2026, I [proposed](https://github.com/whatwg/html/pull/13301) adding parse errors for SVG and MathML content that a planned parser change would parse differently, so that conformance checkers can report such content before browsers change, and [filed](https://github.com/validator/validator/issues/2180) the corresponding issue for the Nu checker.

## Other conformance checkers

The Nu Html Checker isn't the only checker that parses the way browsers do. [markuplint](https://markuplint.dev/), a linter, uses [parse5](https://github.com/inikulin/parse5), which implements the spec's parser, and since version 5, in 2026, it can report the spec's parse errors too (off by default).

Many other HTML linters have parsers of their own. [HTMLHint](https://htmlhint.com/) finds tags with a [regular expression](https://github.com/htmlhint/HTMLHint/blob/e5529f7235792d473b92ae48755c0609a9e20189/src/core/htmlparser.ts#L57), and [html-validate](https://html-validate.org/) lists "Strict and non-forgiving parsing" as a feature. Such a tool can disagree with browsers about what a document is, which is the same problem as with the DTD-based validators.

## What checkers leave to humans

Even a conforming conformance checker leaves a lot to the author. Some examples from the spec:

* **Meaning.** "Authors must not use elements, attributes, or attribute values for purposes other than their appropriate intended semantic purpose". A checker doesn't have to tell whether a `blockquote` element contains a quote.

* **Alternative text.** A checker must report a missing `alt` attribute, but it can't judge the text, since "state-of-the-art automated conformance checkers cannot distinguish phony alternative text from correct alternative text". The spec even lets markup generators omit `alt` in some cases, since an error "might encourage markup generators to include bogus alternative text purely in an attempt to silence validators."

* **Scripts.** A checker only has to check the document as parsed with scripting disabled. One could also check the DOM after scripts have run, e.g., in browser developer tools, or by serializing the DOM and checking that, but it only tells you about that one moment, not every state the scripts could lead to.

The spec's line between what a machine can check and what needs a human was drawn with classical programs in mind. Today, a language model can make a decent guess at whether a `blockquote` contains a quote, or whether alternative text describes the image. The spec doesn't assume a conformance checker runs one, though: checkers are still exempt from errors that "require interpretation of the author's intent", and a model's guess is an interpretation, not a check. Such a guess fits better alongside the outline and the image report: something to show the author, who makes the call.

## Most common errors

Which parse errors are the most common? To find out, I ran the Nu Html Checker (version 26.11.28) over the home pages of the 10,000 most popular websites, as crawled by [HTTP Archive](https://httparchive.org/) in October 2026: 5,982 pages for desktop and 7,184 for mobile. I filtered for the messages that come from the Validator.nu HTML parser and normalized them by replacing variable parts with "X", then counted a particular error for a given page only once. The [data and scripts](https://github.com/zcorpan/parse-errors-study) are available.

About half of the pages (50.3% on desktop, 49.8% on mobile) have at least one parse error. Almost all pages (94.8% and 93.8%) have at least one conformance error of some kind, but parse errors are only 8.0% (desktop) and 6.8% (mobile) of the error messages. The rest are about things like content models (a `div` in a `span`), attributes that are not allowed on an element, duplicate IDs, and `img` elements without an `alt` attribute.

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
| 2.53%   | Quote "X" in attribute name. Probable cause: Matching quote missing somewhere earlier. | `<div class=" title="x">` | `<div class=" title=" x"="">`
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

The table is truncated at 1%. To check whether popular sites are typical, I also ran the checker over 10,000 mobile home pages of sites ranked between 500,000 and 1 million, from the November 2026 crawl. The results are close: 52.1% of those pages have a parse error, and the same ten errors lead, in nearly the same order.

The most common stray end tag is `</head>`, on 690 of the mobile pages, and on 654 of those it is followed by a second `<body>` start tag, which explains most of the 'Start tag "body" seen but an element of the same type was already open.' errors. What happened is that the `head` element ended before the author thought it did. On 152 of these pages, no parse error precedes the `</head>`: most often a `div` start tag in the `head` ended it, which is not a parse error by itself. The *in head* insertion mode just pops the `head` element off the stack and lets the *after head* insertion mode deal with the token.

The other common way to end the `head` early is the `noscript` element. Most of the 'Bad start tag in "X" in "noscript" in "head".' errors are tracking snippets: an `img` element from Facebook (on 132 mobile pages), an `iframe` from Google Tag Manager (65), or an `img` from comScore (52), inside `noscript` in `head`. Browsers with scripting enabled parse the contents of `noscript` as text, so for them, nothing is wrong. But the HTML standard says:

> Conformance checkers must check that the input document conforms when parsed without a browsing context (meaning that no scripts are run, and that the parser's scripting is disabled), [...]

With scripting disabled, the parser is in the *in head noscript* insertion mode, where an `img` start tag is a parse error that pops the `noscript` element, and then the `img` start tag also ends the `head` element. The `</noscript>` end tag (a stray end tag on 382 mobile pages) and the `</head>` end tag are then ignored.

The error "No space between attributes." is pretty harmless. In fact, it was conforming in HTML4 to omit the space between attributes (when they use single or double quotes).

'Duplicate attribute "X".' is pretty high in the list. Only the first attribute is used; subsequent attributes with the same name are ignored. The most common duplicate is `class`, so an author who wanted both classes gets only the first one.

'Quote "X" in attribute name. Probable cause: Matching quote missing somewhere earlier.' means that the author likely somehow messed up quoting around attribute values.

'Self-closing syntax ("`/>`") used on a non-void HTML element. Ignoring the slash and treating as a start tag.' means that "`/>`" was incorrectly used on a regular HTML element, which is not supported. It might help to avoid using "`/>`" syntax altogether in HTML (except for SVG and MathML).

One thing I ran into while doing this: the Nu Html Checker's web service uses a streaming version of the parser, which emits elements as it goes and can't go back and change the tree. When the parser needs to do that, e.g., to foster-parent an element out of a `table`, to run the adoption agency algorithm, or to add attributes from a second `<body>` start tag to the `body` element, it gives up with "Cannot recover after last error. Any further errors will be ignored." That happened for 1,376 of the 12,278 distinct documents. The command-line version has a `--no-stream` option that builds the whole tree first, which is what I used for the numbers above.

## Further reading

* [The Nu Html Checker](https://validator.w3.org/nu/), and its source at [validator/validator](https://github.com/validator/validator).

* [The WHATWG's list of conformance checkers](https://whatwg.org/validator/).

* Henri Sivonen, [*An HTML5 Conformance Checker*](https://hsivonen.fi/thesis/html5-conformance-checker.html), 2007.

* [The W3C Markup Validation Service](https://validator.w3.org/), the DTD-based validator.
