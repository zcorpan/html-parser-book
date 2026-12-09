---
layout: chapter.njk
title: Serializing
next: security
nextTitle: Security implications
toc: true
---
# Chapter 5. Serializing

![A drawing of a hand writing HTML markup on a sheet of paper.](/_assets/img/serializing.jpg)

Serializing is the opposite of parsing: you start with a DOM tree and turn it into a string of markup. It's what you get when you read `innerHTML`. After the previous chapters, you may expect another state machine with dozens of states. It's not. The parser has 84 tokenizer states and 21 insertion modes; the serializer is one walk over the tree, with a case for each of the five kinds of node that can show up in it.

That doesn't mean there are no idiosyncrasies, though. Some come from the escaping rules, some from history, and the most important one is that serializing and then parsing again doesn't always give you back the tree you started with.

## The algorithm

The [HTML fragment serialization algorithm](https://html.spec.whatwg.org/multipage/parsing.html#serialising-html-fragments) takes an element, a document or a document fragment, and serializes its *children*, not the node itself. That's why `innerHTML` gives you the contents of an element, and `outerHTML` has to wrap the element in a fictional parent node first.

For each child, in tree order, it appends:

* **Element.** "`<`", the tag name, and then for each attribute, a space, the attribute's name, "`="`", the attribute's value (escaped, see below) and "`"`". Then "`>`". If the element is a void element (or one of `basefont`, `bgsound`, `frame`, `keygen` or `param`), that's it. Otherwise, the element's children, serialized with the same algorithm, followed by the end tag. The tag name is the local name for HTML, SVG and MathML elements, and the qualified name for elements in other namespaces.

* **Text.** The text, escaped, unless the parent is a `style`, `script`, `xmp`, `iframe`, `noembed`, `noframes` or `plaintext` element, or a `noscript` element when scripting is enabled. Then the text is appended as is.

* **Comment.** "`<!--`", the comment's data, and "`-->`".

* **Processing instruction.** "`<?`", the target, a space, the data, and "`?>`".

* **Doctype.** "`<!DOCTYPE `", the name, and "`>`". The public and system identifiers are dropped.

A few things follow from this. Attribute values are always quoted, with double quotes. There is never a "`/>`". Tag and attribute names are written as they are in the DOM, which is lowercase for HTML elements created by the parser or `createElement()`. And the serializer never fails: there's no error handling at all, not even for trees that the parser could never produce.

For example, take this markup:

```html
<p class=x title='say "hi"'>Tom &amp; Jerry&nbsp;<br/><!-- c --></p>
```

The parser drops the "`/`" of `<br/>` and decodes the character references. Serializing the resulting `p` element gives:

```html
<p class="x" title="say &quot;hi&quot;">Tom &amp; Jerry&nbsp;<br><!-- c --></p>
```

A `template` element is serialized as its template contents, so that `innerHTML` on a `template` gives what you'd expect, rather than the empty string (a `template` element normally has no children).

Shadow roots are left out, unless you ask for them with `getHTML()` (see below): either all serializable shadow roots, or specific shadow roots that you pass in. Then a shadow root becomes a declarative shadow root, i.e., a `template` element with a `shadowrootmode` attribute, as described in {% ref "parser", "Declarative shadow DOM" %} in {% ref "parser", "Chapter 3. The HTML parser" %}:

```html
<div><template shadowrootmode="open" shadowrootserializable=""><b>shadow</b></template>light</div>
```

Processing instructions used to end with just "`>`". In 2026, [the serializer was changed](https://github.com/whatwg/html/commit/2e477cf1f42933bd118eea2cab4e01e1ba1601b4) to end them with "`?>`", as in XML: "This prevents question marks from disappearing when re-parsing." A processing instruction with the target "pi" and the data "?" serializes as `<?pi ??>`. With just "`>`", that would be `<?pi ?>`, which the parser reads as a processing instruction with empty data (see {% ref "parser", "Processing instructions" %}).

## Escaping

[Escaping a string](https://html.spec.whatwg.org/multipage/parsing.html#escapingString) is short enough to quote in full:

> 1. Replace any occurrence of "`&`" character by "`&amp;`".
>
> 2. Replace any occurrences of the U+00A0 NO-BREAK SPACE character by "`&nbsp;`".
>
> 3. Replace any occurrences of the "`<`" character by "`&lt;`".
>
> 4. Replace any occurrences of the "`>`" character by "`&gt;`".
>
> 5. If the algorithm was invoked in the *attribute mode*, then replace any occurrences of the "`"`" character by "`&quot;`".

Attribute values are escaped in *attribute mode*, and text is not, so a `"` in text stays as it is. An `'` is never escaped, since attribute values are always in double quotes.

Why is the no-break space the only character that gets a named character reference? The first draft of the serializer, in 2006, escaped `&`, `<`, `>` and `"` everywhere. In 2007, I compared the spec with what browsers did, and reported the differences to the public-html mailing list. One was that [IE7 and Firefox serialized U+00A0 as `&nbsp;`](https://lists.w3.org/Archives/Public/public-html/2007Aug/1074.html), and Safari and Opera didn't. Alexey Proskuryakov from WebKit [replied](https://lists.w3.org/Archives/Public/public-html/2007Aug/1087.html) that "This has caused a compatibility issue for WebKit at least once" (the issue was [WebKit bug 11947](https://bugs.webkit.org/show_bug.cgi?id=11947), from the developer of the FCKeditor rich text editor). Hixie [added it in February 2008](https://github.com/whatwg/html/commit/c00e5451e51f5744fd3279b10a3d538d905ec9a7), with this commit message:

> Sigh. Apparently U+00A0, out of the million Unicode characters out there, is the only one who needs special treatment. Talk about a drama queen.

Another was that [no browser escaped `"` in text](https://lists.w3.org/Archives/Public/public-html/2007Jul/1030.html), which is how the spec [got its *attribute mode*](https://github.com/whatwg/html/commit/4505f1261db931efbd747bac5918fa525a2ce45c), in May 2008.

### `<` and `>` in attribute values

Steps 3 and 4 apply in attribute mode too, so `<a title="<b>">` serializes as `<a title="&lt;b&gt;">`. That's the case today, but from 2008 to 2025, it wasn't.

In 2008, all browsers except IE escaped `<` and `>` in attribute values. A bug report for Opera had a page that broke in Opera but worked in IE, because of this, so I asked for the spec to stop escaping them. It did, [in October 2008](https://github.com/whatwg/html/commit/4eeb8a1706c9545d5aedb5d569d7f55778da9782), and browsers followed. The kind of code that breaks is something like this, which I [reconstructed](https://github.com/whatwg/html/issues/6235#issuecomment-766916695) later:

```html
<a href="javascript: if (foo < 10) doSomething()" id="theLink">link</a>
...
<script>
theLink.onclick = function() {
  eval(this.outerHTML.match(/href="([^"]+)"/)[1]);
  return false;
}
</script>
```

Yes, extremely silly code.

Not escaping `<` and `>` turned out to be bad for security. In 2020, after a Twitter exchange with me, Michał Bentkowski [filed an issue](https://github.com/whatwg/html/issues/6235) to change it back. HTML sanitizers typically parse the markup, remove what's not allowed, serialize, and then the result is parsed again by the browser, e.g., with `innerHTML`. If the second parse puts the tokenizer in a different state than the first one did, markup hidden in an attribute value can come alive. Escaping `<` and `>` in attribute values means that no tag can hide there. I opened a pull request in 2021, and it [landed](https://github.com/whatwg/html/commit/e21bd3b4a94bfdbc23d863128e0b207be9821a0f) in May 2025. The change shipped in Firefox 139 in May 2025, in Chrome 138 in June 2025, and in Safari 26 in September 2025. This is discussed in more detail in {% ref "security", "Chapter 6. Security implications" %}.

## APIs

The APIs that serialize are `innerHTML` and `getHTML()`, on elements and shadow roots, and `outerHTML`, on elements.

`getHTML()` was [added in 2024](https://github.com/whatwg/html/pull/10139), as the serializing counterpart to `setHTMLUnsafe()`. It takes an options dictionary: `serializableShadowRoots` (include shadow roots that are serializable) and `shadowRoots` (include these shadow roots). Without options, it gives the same result as `innerHTML`, except in XML documents, where `innerHTML` uses the XML serializer and `getHTML()` always uses the HTML serializer.

There is no `document.innerHTML`, and no method that gives you the HTML serialization of a whole document including the doctype. Usually, people concatenate `"<!DOCTYPE html>"` and `document.documentElement.outerHTML`.

Some history: Firefox didn't support `outerHTML` at all until [version 11](https://bugzilla.mozilla.org/show_bug.cgi?id=92264), in 2012. And IE's serialization was quite different. In IE8 and earlier, tag names were uppercase and attribute values were left unquoted when possible; IE9 serialized lowercase tag names and quoted attribute values in every rendering mode.

### XML

`XMLSerializer`'s `serializeToString()` uses the XML serializer, and so does `innerHTML` in an XML document. For HTML elements, the result differs from the HTML serialization in a few ways: the root gets an `xmlns` attribute, void elements are written as `<br />`, and text in `script` and `style` is escaped.

```js
new XMLSerializer().serializeToString(p)
```

...where `p` is the parsed `<p>a<br>b</p>`, gives:

```html
<p xmlns="http://www.w3.org/1999/xhtml">a<br />b</p>
```

## It doesn't round-trip

The HTML standard [warns](https://html.spec.whatwg.org/multipage/parsing.html#warning-html-serializer-roundtrip):

> It is possible that the output of this algorithm, if parsed with an HTML parser, will not return the original tree structure. Tree structures that do not roundtrip a serialize and reparse step can also be produced by the HTML parser itself, although such cases are typically non-conforming.

Here are some cases. The first two are trees made with DOM methods, which the parser could never produce.

* **A `style` with "`</style>`" in its text.** Text in `style` is appended literally, so this:

  ```js
  style.textContent = 'a</style><img src=x onerror=alert(1)>';
  ```

  ...serializes as `<style>a</style><img src=x onerror=alert(1)></style>`. When this is parsed, the `style` element ends at the first `</style>` end tag, and the `img` element is a real element, which runs the `onerror` script.

* **A comment with "`-->`" in its data.** `document.createComment('x--><img src=x onerror=alert(1)>')` serializes as `<!--x--><img src=x onerror=alert(1)>-->`, with the same result.

The parser itself can produce trees that don't round-trip, too:

* **A `p` element in a `p` element.** In quirks mode, a `<table>` start tag doesn't close a `p` element (see {% ref "parser", "The last of the parsing quirks" %}), so `<p><table><p>` gives a `p` element with a `p` element and a `table` element in it, since the second `p` element is foster-parented. It serializes as `<p><p></p><table></table></p>`. When parsed, the second `<p>` start tag closes the first `p` element, and the stray `</p>` end tag inserts another, empty, `p` element after the `table` (see {% ref "parser", "Implied tags" %}), so you get three `p` elements and a `table` as siblings.

* **A nested `form`.** `<form id="outer"><div></form><form id="inner"><input>` gives a `form` element inside another `form` element: the `</form>` end tag removes the outer `form` element from the stack of open elements and clears the `form` element pointer, but leaves the `div` element open, so the second `<form>` start tag isn't ignored (see {% ref "parser", "Forms" %}). It serializes as `<form id="outer"><div><form id="inner"><input></form></div></form>`, and when that's parsed, the inner `<form>` start tag is ignored, so the `input` element is now associated with the outer form.

* **A foster-parented `a`.** `<a><table><a>` serializes as `<a><a></a><table></table></a>`. When parsed, the second `<a>` start tag closes the first `a` element (see {% ref "parser", "Misnested tags" %}), so the two `a` elements and the `table` end up as siblings.

* **A leading newline in `pre`.** `<pre>` followed by two newlines and `Hello.` gives a `pre` element whose text starts with one newline, since the parser drops the first one. The serializer doesn't add a newline back, so after another round, the text is just "Hello.". The spec required the serializer to add a newline from 2012 to 2016, but no browser implemented it, and it was [removed](https://github.com/whatwg/html/issues/944).

* **A `plaintext` element.** `<plaintext>a` gives a `plaintext` element with the text "a". It serializes as `<plaintext>a</plaintext>`, but nothing ends the *PLAINTEXT state*, so when that's parsed, "`</plaintext>`" is part of the text. Every round adds another one. In 2006, Hixie [pointed out](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2006-December/050932.html) that the serializer "would always introduce a new `</plaintext>` element [sic]". In 2007, I [noticed](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2007-June/054181.html) that IE stopped serializing after the children of a `plaintext` element, and pointed out how the spec could copy that. In 2011, Hixie [said on IRC](https://krijnhoetmer.github.io/irc-logs/whatwg/20110318#l-785) "i guess we could omit optional end tags after it or something if we cared", but nobody did, and the spec still emits the end tags. In 2026, I [filed an issue](https://github.com/whatwg/html/issues/13353) to change that.

Serializing as XML and then parsing as HTML doesn't round-trip either. This happens when, e.g., an SVG image is stored as a standalone `image/svg+xml` file and later inlined in an HTML page. Take this SVG file:

```xml
<svg xmlns="http://www.w3.org/2000/svg"><?x > <img src=x onerror=alert(1)> ?></svg>
```

The XML parser sees a processing instruction whose data is "`> <img src=x onerror=alert(1)> `", so there is no `img` element, and `XMLSerializer` gives the same string back. The HTML parser ends the processing instruction (or, in browsers without processing instructions in HTML, the bogus comment) at the first "`>`" (see {% ref "parser", "Processing instructions" %}). Then the `<img>` start tag breaks out of foreign content (see {% ref "parser", "The foreign lands: SVG and MathML" %}), and you get an HTML `img` element, which runs the `onerror` script.

The spec's warning goes on: "This can enable cross-site scripting attacks." The first two cases and the SVG file are examples of that, and there are more subtle variants, where the parser is in a different state the second time around. That's the topic of {% ref "security", "Chapter 6. Security implications" %}.
