---
layout: chapter.njk
title: Idiosyncrasies of the HTML parser - The HTML Parser Book
toc: false
---
<link rel=preload as=font crossorigin href=/_assets/fonts/Archistico_Bold.woff>
<header class=book-cover>
<h1 role="presentation">
<svg viewBox="-50 -350 1100 1600" role="presentation" focusable="false" id="book-cover-svg">
  <!--
    font    <https://www.fontsquirrel.com/fonts/archistico>
    license <https://www.fontsquirrel.com/license/archistico>
  -->
  <style>
    @font-face {
      font-family: Archistico;
      src: url('/_assets/fonts/Archistico_Bold.woff') format('woff'),
           url('/_assets/fonts/Archistico_Bold.ttf') format('truetype');
    }
    #book-cover-svg #book-title {
      font-size: 100px;
    }
    #book-cover-svg text {
      font-family: Archistico, sans-serif;
      font-weight: normal;
    }
    #book-cover-svg #book-author {
      font-size: 50px;
    }
    #book-cover-svg image { mix-blend-mode: multiply }
  </style>
  <defs>
    <filter id="book-cover-shadow">
      <feDropShadow dx="0" dy="0" stdDeviation="15" flood-opacity="0.3"></feDropShadow>
    </filter>
    <linearGradient id="book-cover-bg" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="33%" stop-color="white"></stop>
      <stop offset="33%" stop-color="darkseagreen"></stop>
    </linearGradient>
  </defs>
  <rect fill="url(#book-cover-bg)" x="0" y="-300" width="1000" height="1500" rx="10" filter="url(#book-cover-shadow)"></rect>
  <image role="img" aria-label="Sketch of a platypus." xlink:href="/_assets/img/Platypus_sketch_by_Hmich176_upscaled.png" x="378.5" y="-6" width="580.5" height="580.5"></image>
  <g text-anchor="end" id="book-title" role="heading" aria-level="1">
    <text x="820" y="120">Idiosyncrasies</text>
    <text x="720" y="220">of the</text>
    <text x="620" y="320">HTML</text>
    <text x="520" y="420">parser</text>
  </g>
  <g id="book-author">
    <text role="paragraph" text-anchor="middle" x="500" y="875">Simon Pieters</text>
  </g>
</svg>
</h1>

</header>

## About this Book

The HTML parser is a piece of software that processes HTML markup and produces an in-memory tree representation (known as the DOM).

The HTML parser has many strange behaviors. This book will highlight the ins and outs of the HTML parser, and contains almost-impossible quizzes.

HTML is not only used by basically all of the web, but it is also part of many modern applications. The HTML parser is part of the foundation of the web platform.

The book also looks at the parser from an attacker's point of view. XSS, which MITRE ranked as the most dangerous software weakness of 2024 and 2025, often comes down to markup that the parser reads differently than expected.

## Available Formats

The whole book is free to read, in whichever form suits you:

* **On this site.** One chapter per page, starting from the table of contents below, or all of it as [a single page](/book/).

* **EPUB.** [Download it](/downloads/html-parser-book.epub) for your e-reader.

If you'd like to pay for a copy:

* **eBook (PDF and EPUB).** [Buy it on Leanpub](https://leanpub.com/html-parser-book/), where the author gets a share of each sale.

* **Paperback.** [Order it from Lulu](https://www.lulu.com/shop/simon-pieters/idiosyncrasies-of-the-html-parser/paperback/product-657r5yw.html), sold at print cost.

## Table of Contents

{% include "book-toc.njk" %}

<footer>
<p>{{ bookStats.words | number }} words, {{ bookStats.minutes | duration }} at {{ bookStats.wordsPerMinute }} wpm</p>
{%- if lastUpdated %}
<p>Last updated: {{ lastUpdated.date }} (commit <a href="{{ lastUpdated.url }}">{{ lastUpdated.sha.slice(0, 12) }}</a>{% if lastUpdated.branch %}, branch <code>{{ lastUpdated.branch }}</code>{% endif %})</p>
{%- endif %}
</footer>
