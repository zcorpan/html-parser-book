---
layout: chapter.njk
appendix: D
title: Bibliography
next: end
toc: false
---
# Appendix D. Bibliography

## How browsers parse

[Web Browser Engineering](https://browser.engineering/)

: Web browsers are ubiquitous, but how do they work? This book explains, building a basic but complete web browser, from networking to JavaScript, in a thousand lines of Python. By Pavel Panchekha and Chris Harrelson.

[How browsers work](https://web.dev/articles/howbrowserswork)

: A primer on the internals of WebKit and Gecko, with a long section on HTML parsing: the tokenizer, tree construction and insertion modes. It was published in 2011, based on earlier research, and some of it is out of date; in particular, its examples of WebKit's error handling quote WebKit's old parser, which WebKit replaced with a parser that implements the spec in 2010. By Tali Garsiel and Paul Irish.

[Browser hacking: Let's build a spec-compliant HTML parser!](https://www.youtube.com/watch?v=7ZdKlyXV2vw)

: A video from 2020 of the start of the HTML parser in SerenityOS's LibWeb, now Ladybird, live-coded from the spec text. By Andreas Kling.

HTML 6 | Rubber Duck Engineering

: A series of live streams of coding an HTML parser in Dart. By Eric Seidel and Adam Barth.
  * [HTML 6 | Rubber Duck Engineering | Episode #89](https://www.youtube.com/watch?v=sWZ9HooKwjI)
  * [HTML 6.2 | Rubber Duck Engineering | Episode #90](https://www.youtube.com/watch?v=7RWbAZcXSIg)
  * [HTML 2π | Rubber Duck Engineering | Episode #91](https://www.youtube.com/watch?v=EgSi2e-NhXc)
  * [HTML Tree Building | Rubber Duck Engineering | Episode #92](https://www.youtube.com/watch?v=YH0yDdQY6-A)

## Browsers adopt the specified parser

[Tag Soup: How UAs handle `<x> <y> </x> </y>`](https://ln.hixie.ch/?start=1037910467&count=1)

: A 2002 blog post comparing the DOMs that Windows IE 6, Mozilla and Opera 7 built for misnested tags, years before the adoption agency algorithm. By Ian Hickson.

[Sending XHTML as text/html Considered Harmful](https://hixie.ch/advocacy/xhtml)

: Why `<br />` in a document served as `text/html` is just tag soup to browsers. By Ian Hickson.

[An HTML5 Conformance Checker](https://hsivonen.fi/thesis/)

: A master's thesis from 2007 on the design of Validator.nu, including its HTML parser, which later became Gecko's. By Henri Sivonen.

[Firefox 4: the HTML5 parser – inline SVG, speed and more](https://hacks.mozilla.org/2010/05/firefox-4-the-html5-parser-inline-svg-speed-and-more/)

: The 2010 announcement of Gecko's parser that implements the spec, which replaced a parser from 1998 and brought inline SVG and MathML. By Henri Sivonen.

[The HTML5 Parsing Algorithm](https://web.archive.org/web/20120106183546/http://www.webkit.org:80/blog/1273/the-html5-parsing-algorithm/)

: The 2010 announcement of WebKit's new tokenizer and tree builder, which implement the spec's parsing algorithm. By Eric Seidel.

[HTML5 Parsing in IE10](https://learn.microsoft.com/en-us/archive/blogs/ie/html5-parsing-in-ie10)

: How IE10 adopted the spec's parsing algorithm in 2011, with a comparison of IE9's DOM and the spec's DOM for misnested tags. By Tony Ross.

[Ragnarök — Viking Browser With HTML5 Parser!](https://web.archive.org/web/20140919185354/https://dev.opera.com/blog/ragnarok-viking-browser-with-html5-parser/)

: The first public build of Opera's parser that implements the spec, from 2011, which shipped in Opera 11.60. By Stig Halvorsen.

## Doctypes and quirks

[Activating Browser Modes with Doctype](https://hsivonen.fi/doctype/)

: How browsers choose between quirks mode, limited-quirks mode and no-quirks mode based on the doctype. By Henri Sivonen.

[The Last of the Parsing Quirks](https://hsivonen.fi/last-html-quirk/)

: A 2009 blog post on the one quirks-mode difference that the HTML parser kept, `<p>` and `<table>`, with its history back to Netscape 1.1. By Henri Sivonen.

## Security

[mXSS Attacks: Attacking well-secured Web-Applications by using innerHTML Mutations](https://cure53.de/fp170.pdf)

: The 2013 paper that named mutation-based XSS: markup that a sanitizer considers safe but that turns into something else when serialized and parsed again. By Mario Heiderich, Jörg Schwenk, Tilman Frosch, Jonas Magazinius and Edward Z. Yang.

The {% ref "security", "Further reading" %} section in {% ref "security", "Chapter 6. Security implications" %} lists more.

## History of HTML

[How Did We Get Here?](https://web.archive.org/web/20240303191209/https://diveintohtml5.info/past.html)

: A chapter of *Dive Into HTML5* (2010) on the history of HTML, quoting the primary sources at length. By Mark Pilgrim.

[HTML5 For Web Designers](https://html5forwebdesigners.com/)

: A short book from 2010, free to read online. Its first chapter is a readable history of XHTML 2 and the WHATWG's work on HTML. By Jeremy Keith.

[A history of HTML](https://www.w3.org/People/Raggett/book4/ch02.html)

: Chapter 2 of *Raggett on HTML 4* (Addison Wesley Longman, 1998), on Dave Raggett's W3C pages, covering HTML from its beginnings through HTML+, 2.0, 3.0, 3.2 and 4.0. By Dave Raggett, Jenny Lam, Ian Alexander and Michael Kmiec.

## SGML and XML

[The SGML Handbook](https://openlibrary.org/books/OL1855879M/The_SGML_handbook)

: The annotated text of ISO 8879:1986, the SGML standard, by its inventor. Oxford University Press, 1990. By Charles F. Goldfarb.

[The Annotated XML Specification](https://www.xml.com/axml/testaxml.htm)

: The XML 1.0 specification with commentary from one of its editors on why it is the way it is, from 1998. By Tim Bray.

## Standards work

[Web Platform Contribution Guide](https://wpc.guide/)

: An introduction to web standards: their history, a skills guide, and how to get started. By Boaz Sender, Jory Burson, Leo Balter, Mike Pennisi, Simon Pieters and Valerie Young.

## Primary sources

Most of the history in this book comes from a handful of archives:

* [public-whatwg-archive](https://lists.w3.org/Archives/Public/public-whatwg-archive/), the WHATWG mailing list.

* [public-html](https://lists.w3.org/Archives/Public/public-html/), the W3C HTML Working Group's mailing list.

* [Mozilla's Bugzilla](https://bugzilla.mozilla.org/), [WebKit's Bugzilla](https://bugs.webkit.org/) and [Chromium's issue tracker](https://issues.chromium.org/).

* [ln.hixie.ch](https://ln.hixie.ch/), Ian Hickson's blog.

* [hsivonen.fi](https://hsivonen.fi/), Henri Sivonen's writing.

* The [commit history](https://github.com/whatwg/html/commits/main/) of the HTML standard.
