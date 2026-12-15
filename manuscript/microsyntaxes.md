---
layout: chapter.njk
appendix: C
title: Microsyntaxes
next: bibliography
nextTitle: Bibliography
toc: true
---
# Appendix C. Microsyntaxes

Microsyntaxes in HTML are technically not part of the HTML parser. Instead, they are a layer above, usually operating on attribute values. For example, boolean attributes have a simple microsyntax, where the allowed value is either the empty string or the same as the attribute name, case-insensitively, and the processing is to ignore the value.

These are thus valid:

```html
<input disabled="">
<input disabled="disabled">
<input disabled="DISABLED">
```

This is invalid, but is treated the same as the above (the input is disabled):

```html
<input disabled="false">
```

Some of the more interesting microsyntaxes are explained in this appendix.

## Numbers

How many is `1e3`? In JavaScript, 1000. In an HTML attribute that takes an integer, like `<ol start="1e3">`, it's 1: the parsing rules read the digits, stop at the "e", and ignore the rest.

HTML has several kinds of numbers, and for each, a _format_ (what's valid) and _parsing rules_ (what browsers do with any value). The kinds are [signed integers](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#signed-integers) and [non-negative integers](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#non-negative-integers), [floating-point numbers](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#floating-point-numbers), and [dimensions](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#percentages-and-dimensions) (percentages and lengths, with a nonzero variant). HTML also has lists of floating-point numbers (used for {% ref "microsyntaxes", "image map coordinates" %}), and lists of dimensions (used by the `cols` and `rows` attributes on `frameset`).

### Integers

The format of a signed integer is an optional "`-`" followed by one or more ASCII digits. The format of non-negative integers is just ASCII digits. The [rules for parsing integers](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-integers) skip leading ASCII whitespace, allow a "`-`" (or a "`+`", which is ignored and non-conforming), and then collect ASCII digits. Anything after the digits is ignored, so `5px` is 5 and `1e3` is 1. If there are no digits, or something other than whitespace and a sign comes before them, the result is an error. The [rules for parsing non-negative integers](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-non-negative-integers) are the same, except that a negative value is an error.

### Floating-point numbers

HTML, JavaScript and CSS all have their own definitions of floating-point numbers. A [valid floating-point number](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-floating-point-number) in HTML is an optional "`-`", then one or more digits, a "`.`" followed by one or more digits, or both, then optionally an exponent ("`e`" or "`E`", an optional sign, and digits).

```html
1
-5.2
.5
1.9e3
1.9E+3
1.9e-3
```

The numbers with an "`e`" use so-called scientific notation, and mean the number before the "`e`" times 10 to the power of the number after the "`e`". `1.9e3` thus means 1900.

`.5` has been valid [since 2011](https://github.com/whatwg/html/commit/b13c08b6df4f4e609cdbb28344c59bd83c787017). What isn't valid is a leading "`+`" (`+5`), and a "`.`" without a digit after it (`5.`), both of which JavaScript accepts in `Number()`. The [rules for parsing floating-point number values](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-floating-point-number-values) accept those anyway, like the integer rules accept a "`+`": they skip leading whitespace, ignore trailing garbage, and convert the result to a finite IEEE 754 double-precision value. `-0` becomes 0, and a number too large to represent, like `1e400`, is an error rather than Infinity. HTML can't represent Infinity or NaN at all. CSS can, but only inside math functions, e.g., `calc(infinity * 1px)`.

The difference between the format and the parsing rules shows up in `<input type=number>`. Its value sanitization algorithm says:

> If the value of the element is not a valid floating-point number, then set it to the empty string instead.

So `<input type=number value="+5">` and `<input type=number value="5.">` have an empty value, while `value=".5"` and `value="1e3"` are kept.

### Dimensions

The allowed format for dimensions in HTML (for example for the `width` attribute of `img`) is simply that of non-negative integers.

The [rules for parsing dimension values](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-dimension-values) allow fractions and percentages, but those are non-conforming. Leading whitespace is skipped, and then the value has to start with an ASCII digit: there's no sign. A "`+`" used to be skipped, until it was [disallowed in 2019](https://github.com/whatwg/html/pull/4747), and a "`-`" was never handled. Then the digits and the fraction (if any) are collected, and if a "`%`" follows, the value is a percentage; otherwise it's a length. Trailing garbage is ignored. The same change in 2019 made a trailing "`.`" work, so `5.%` is 5%.

The [rules for parsing nonzero dimension values](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-non-zero-dimension-values) are the same, except that zero results in an error.

### Comparison

Here's how the same strings parse as HTML attribute values, in JavaScript, and in CSS:

| Input | HTML integer | HTML float | HTML dimension | JS `Number()` | JS `parseInt()` | CSS
|-------|--------------|------------|----------------|---------------|-----------------|-----
| `+5` | 5 | 5 | error | 5 | 5 | 5
| `.5` | error | 0.5 | error | 0.5 | NaN | 0.5
| `5.` | 5 | 5 | 5 | 5 | 5 | invalid
| `1e3` | 1 | 1000 | 1 | 1000 | 1 | 1000, but not an `<integer>`
| `5px` | 5 | 5 | 5 | NaN | 5 | a length
| `0x1A` | 0 | 0 | 0 | 26 | 26 | invalid
| `-0` | 0 | 0 | error | -0 | -0 | 0
| `1e400` | 1 | error | 1 | Infinity | 1 | implementation-defined range
| (empty) | error | error | error | 0 | NaN | invalid

As of December 2026, Firefox [doesn't follow](https://bugzilla.mozilla.org/show_bug.cgi?id=2099510) the float rules for trailing text: `max="5px"` on a `meter` element gives the default, 1, instead of 5.

## Image map coordinates

The `area` element represents an area of an image that is a hyperlink. The coordinates of this area are described using the `coords` attribute, which is a list of floating-point numbers, each separated by a "," character (and no other characters, e.g., no whitespace).

```html
<img src="cats.jpg" alt="The cats Hedral and Pillar" usemap="#cats">
<map name="cats">
 <area href="hedral.html" shape="rect" coords="50,50,150,200" alt="Hedral">
 <area href="pillar.html" shape="circle" coords="300,150,100" alt="Pillar">
</map>
```

The processing is as follows:

* Leading whitespace, commas and semicolons are ignored.

* For each value in the list:

  * Leading garbage (anything but whitespace, comma, semicolon, ASCII digits, "`.`" or "`-`") is ignored.

  * The number is parsed as a floating-point number. If that returns an error, zero is used instead.

  * Trailing garbage is ignored.

  * Whitespace, comma, or semicolon separates one value from the next.

In January 2016, I [changed](https://github.com/whatwg/html/commit/ead6cfe392d338b66ed85fa84855061fd0990431) the specification for parsing lists of floating-point numbers. The commit message is as follows:

> Revamp coords parsing to be more compatible and less insane
>
> The old parser tried to mimic IE as close as possible. Now Edge is instead interested in aligning with Gecko/WebKit. This new algorithm was designed by studying implementations as well as invalid Web content.
>
> At the same time, support parsing of floating point numbers, as suggested by Travis Leithead in the bug below.
>
> Fixes [https://www.w3.org/Bugs/Public/show_bug.cgi?id=28148](https://www.w3.org/Bugs/Public/show_bug.cgi?id=28148).

Before the change, only integers were allowed: a fraction was truncated, and a stray letter could make the parser drop the rest of the list. For example, `1,2,x,4` gave just 1 and 2.

## Responsive images

In May 2012, Ian Hickson added a `srcset` attribute to the `img` element, to make it possible to use images of different resolutions depending on the resolution of the screen, and images of different sizes depending on the viewport size.

Separately, a group of web developers were advocating for an element-based solution instead (`picture`), similar to the markup for the `audio` and `video` elements, citing that the proposed `srcset` syntax was hard to grasp. The [Responsive Images Community Group](https://www.w3.org/community/respimg/) (RICG) was started.

In the end (2014), both the `picture` element and the `srcset` attribute were specified, since they could complement each other. A `sizes` attribute was also added, to be used together with "width" descriptors in the `srcset` attribute. For an introduction to responsive images, see the [relevant section in the HTML standard](https://html.spec.whatwg.org/multipage/images.html#introduction-3), or MDN's [Responsive images](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images) guide. For the rationale behind "width" descriptors and `sizes`, see Eric Portis's 2014 article [*Srcset and sizes*](https://ericportis.com/posts/2014/srcset-sizes/).

### Srcset

The format of the `srcset` attribute is as follows:

* One or more *image candidate strings*, separated by a comma.

* An _image candidate string_ has this format:

  * Optional whitespace.

  * A non-empty URL that doesn't start or end with a comma.

  * Optionally a descriptor:

    * A _width descriptor_: Whitespace, a non-negative integer greater than zero, and a "w" character.

    * A _pixel density descriptor_: Whitespace, a floating-point number greater than zero, and an "x" character.

  * Optional whitespace.

* If an *image candidate string* has no descriptors and no trailing whitespace, then the next *image candidate string* must begin with whitespace (otherwise it would get jammed together with the previous URL).

The `srcset` microsyntax doesn't have legacy baggage (other than URLs) to attribute its complexity to. It was a new attribute and the syntax was designed. However, a number of requirements led to complexity anyway:

* graceful error handling: in the spirit of HTML, an error somewhere shouldn't cause the entire attribute value to be ignored.

* compatibility with URLs: URLs can contain basically any character and should still work. A naïve processing would be to split the string on commas and then split on whitespace, to get a list of URLs and their descriptors. However, this would fail to correctly parse URLs that contain commas (for example, `data:` URLs).

* support future extensions: it should be possible to add new descriptors in the future without causing unexpected behavior in legacy user agents that don't support the new descriptor. In 2014, the RICG [anticipated](https://github.com/ResponsiveImagesCG/picture-element/issues/239) descriptors like `type()` and `integrity()`, the latter analogous to the `integrity` attribute on `script` and `link`: integrity checks would need to be per URL, so for images, each URL in `srcset` would need to be annotated individually.

The processing is as follows:

* Leading whitespace and commas are skipped. Leading commas are non-conforming.

* If the end of the string is reached, return the parsed candidates.

* Any non-whitespace is collected for the URL.

* If the URL ends with a comma, then all trailing commas are removed (only a single trailing comma is conforming). Otherwise, descriptors for the current item are parsed:

  * A state machine is used to tokenize descriptors. This is to handle whitespace and commas inside parentheses. For example, `size(50, 50, 30)` is tokenized to a single descriptor. A top-level comma ends the descriptors tokenizer.

* The tokenized descriptors are parsed into |density|, |width|, and |future-compat-h|. If any of the descriptors are invalid, the entire candidate is dropped. The |future-compat-h| descriptor is for gracefully handling future web content that uses not-yet-specified *height* descriptors in addition to *width* descriptors: when the candidate also has a *width* descriptor, the "h" descriptor is ignored instead of dropping the candidate.

* Run the above steps in a loop until reaching the end of the string.

Why a descriptor that doesn't do anything? Ian Hickson's [first version](https://github.com/whatwg/html/commit/969543cd259a0cc41a0a5cbe97e0010c6999eb09) of `srcset`, in 2012, had "w" and "h" descriptors meaning the maximum *viewport* width and height. The RICG's 2014 redesign changed "w" to mean the width of the image itself, to be used with `sizes`, and dropped "h". In May 2014, I [suggested](https://github.com/ResponsiveImagesCG/picture-element/issues/176) handling "h" in the parser anyway:

> Since we anticipate adding a `h` descriptor in the future (#85 #86) I think we should make the parser do the right thing now so that we don't get into a situation where Web compat expects `2x 100h` to not drop the entire candidate (like we currently do with `2x 100w`).

Later that year, the parser was changed to drop candidates with an "h" descriptor but no "w" descriptor, and to drop candidates with unknown descriptors. So today, `image.jpg 100w 50h` is used, with the "h" ignored, but `image.jpg 50h` and `image.jpg 2x 50h` are dropped.

In October 2026, Noam Rosenthal opened a [pull request](https://github.com/whatwg/html/pull/13053) to make "h" a real descriptor, so that the browser can know each candidate's aspect ratio before fetching it.

### Sizes

The `sizes` attribute is used in conjunction with the `srcset` attribute when *width* descriptors are used. The *width* descriptor tells the browser the width of the image resource, and the `sizes` attribute tells the browser what the *intended* layout size is for the image.

You may wonder why this attribute is needed in the first place. Can't the browser just use the layout information that is provided in the CSS to decide which image to load?

To answer this question, we first need to know a bit about how browsers load web pages. When navigating to a web page, the browser will first receive the HTML, and it will subsequently fetch further resources as it finds them in the HTML. For most kinds of resources, the HTML parser will continue processing while the subresource is being fetched. So for a simple document that includes an external style sheet and then an image, the browser will fetch both in parallel.

```html
<!doctype html>
<link rel=stylesheet href=style.css>
<img src=image.png alt="wow">
```

The image load starts when the parser creates the `img` element, which is typically while `style.css` is still loading. Browsers don't render the page until the style sheet has loaded anyway, so if the choice of image had to wait for layout, no image could start loading until about the time of the first paint, and images would show up late. The speculative parser, which fetches subresources past a `script` element that blocks the parser, makes the browser want to start image loads even earlier. When Ian Hickson [added `srcset` in May 2012](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2012-May/035855.html), he wrote:

> The problem with this proposal is that user agents want to prefetch the images before they start layout. This means they don't know what the available dimensions *are*.
>
> In practice, the only information regarding dimensions that can be usefully leveraged here is the viewport dimensions.

So the `sizes` attribute has the author state the intended layout size, in terms of the viewport. In the simplest case, it has a single value, which is a CSS `<length>`. In the following example, `50vw` means half the width of the viewport.

```html
<img srcset="small.jpg 640w, large.jpg 1280w" sizes="50vw" alt="wow">
```

The intended layout size of an image often depends on how much space is available. In CSS, page layout can be made fluid, e.g., by using percentage widths. The layout can be further adapted to better suit different viewport sizes using _breakpoints_: using media queries, the page can switch to a single-column layout for narrow viewports and a multiple-column layout for wider viewports. To support this, the `sizes` attribute can provide several widths for different breakpoints:

```html
<img srcset="small.jpg 640w, large.jpg 1280w" sizes="(min-width: 900px) 50vw, 100vw" alt="wow">
```

The syntax is a `<source-size-list>`, defined using the [CSS value definition syntax](https://drafts.csswg.org/css-values-4/#value-defs):

```css-value-syntax-definition
<source-size-list> = auto | [ auto , ]? [ <source-size># , ]? <source-size-value>
<source-size> = <media-condition> <source-size-value>
<source-size-value> = <length>
```

In English: optionally `auto`, then optionally a comma-separated list of `<source-size>`s, each being a media condition followed by a length, and finally a length on its own. Since it's CSS, CSS syntax features work in this attribute, e.g., character escapes and CSS comments. `auto` (added in 2023) is only used for lazy-loaded images, which wait for layout anyway, so the browser can use the actual layout width. Curiously, an `img` element's `sizes` attribute has to be exactly "`auto`" or start with "`auto,`" for this to work, while a `source` element's `sizes` attribute is parsed as CSS, so whitespace and comments are allowed around `auto` there.

However, the parsing doesn't use the normal CSS property value rules. For a CSS property, a syntax error causes the entire declaration to be ignored. This wouldn't allow for graceful degradation in legacy browsers when new features are added to `sizes`. Instead, `sizes` uses an approach similar to how CSS parses media query lists: an error in one media query causes only that media query to be ignored, not the entire list of media queries.

```css
@media (min-width: 500px), (unknown-feature: 123), print { ... }
```

`(unknown-feature: 123)` is invalid, so it is dropped, but the `(min-width: 500px)` and `print` media queries can still apply.

For `sizes`, each comma-separated entry is handled on its own: the last component value has to be a valid length, and whatever comes before it is parsed as a media condition. The first entry whose media condition matches, or that has no media condition, gives the size. An invalid entry is skipped. If no entry gives a size, the size is `100vw`. A length without a media condition is accepted anywhere in the list, not just at the end. The spec says:

> This is to enable future extensions, and protect against simple author errors such as a final trailing comma.

From 2015 to 2020, the fallback was the `width` attribute's value, if there was one, before `100vw`. No browser implemented that, so it was [removed](https://github.com/whatwg/html/pull/5900).

Note that `sizes` uses a _media condition_, which is different from a _media query_ (used in `@media` and in the `media` attribute in HTML): media conditions don't include media types such as `screen` and `print`. In 2014, I [suggested](https://github.com/ResponsiveImagesCG/picture-element/issues/226) changing it to a media query, since web developers know what a media query is, but not what a media condition is. Tab Atkins replied:

> Yes, print stylesheets exist today, but they shouldn't, and we should support the new media features that allow people to replace them [...] It's just that the media types are mostly deprecated, with the remaining ones in the process of getting replaced. Spreading them around to more places isn't great.

The length can use CSS math functions. `calc()` was allowed from the start, and `min()`, `max()`, and `clamp()` [since 2018](https://github.com/whatwg/html/pull/3084). For example, `sizes="min(100vw, 600px)"` is the same as `sizes="(max-width: 600px) 100vw, 600px"`, without a breakpoint. Safari only added support for `min()`, `max()`, and `clamp()` in `sizes` in version 26.4, in 2026.

## Colors

Some obsolete attributes take a color: `bgcolor` on `body`, tables and table cells, and `marquee`; `text`, `link`, `vlink`, and `alink` on `body`; `color` on `font` and `hr`; and `bordercolor` on `table`, `frameset`, and `frame`. They don't use CSS color parsing. They use the [rules for parsing a legacy color value](https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#rules-for-parsing-a-legacy-colour-value), which come from Internet Explorer and turn almost any string into a color.

A named color like `red`, and a `#rgb` value like `#abc`, work as in CSS. Anything else goes through the IE algorithm: it removes a leading "`#`", replaces every character that isn't a hex digit with "`0`", pads the string with zeros to a multiple of three, splits it into three equal parts for red, green and blue, and then trims the parts down to two hex digits each.

A popular Stack Overflow question from 2011 asks: [Why does HTML think "chucknorris" is a color?](https://stackoverflow.com/questions/8318911) Let's walk through `<font color="chucknorris">`:

1. "`chucknorris`" isn't empty, and has no whitespace to strip.

2. It isn't "`transparent`", isn't a named color, and isn't a "`#`" followed by three hex digits.

3. It has no characters outside the basic multilingual plane, is not longer than 128 characters, and doesn't start with "`#`".

4. Replace any character that isn't an ASCII hex digit with "`0`": "`c00c0000000`". Only the two "`c`"s survive.

5. The length is 11, which is not a multiple of three, so append "`0`": "`c00c00000000`", length 12.

6. Split into three components of length 4: "`c00c`", "`0000`", "`0000`".

7. The length isn't greater than 8, so nothing is removed.

8. While the length is greater than two and the first character in *each* component is "`0`", remove it. "`c00c`" starts with "`c`", so nothing is removed.

9. The length is still greater than two, so keep only the first two characters of each component: "`c0`", "`00`", "`00`".

10. Interpret them as hex: red is 192, green is 0, and blue is 0.

So "`chucknorris`" is `#c00000`, a dark red. Similarly, `#fffffff` (one "`f`" too many) is `#fffff0`, not white, and `#ff0000ff`, which is opaque red in CSS, is `#ff00ff`, magenta. `abc` without a "`#`" is `#0a0b0c`, while `#abc` is `#aabbcc`.

The behavior comes from Internet Explorer. In 2002, Mozilla [bug 121738](https://bugzilla.mozilla.org/show_bug.cgi?id=121738), '"navyblue" color converted to #0a0b0e instead of #a0b0e0', was about matching IE, and in 2005, a JavaScript version of "what IE does with unknown colour values" was [attached](https://bugzilla.mozilla.org/attachment.cgi?id=188040) to it. In July 2007, I [wrote](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2007-July/054400.html) to the WHATWG list with tests and an algorithm based on that attachment, and in October 2008, at Opera, I [drafted](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2008-October/058957.html) a spec for color attributes. Andy Lyttle [replied](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2008-October/058981.html):

> Has it occurred to you that while your algorithm makes the string "foo" return an error, the string "l33tsp34k" is converted to a dark purple?

I [replied](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2008-October/058989.html):

> Yes. I thought it matched webkit. But further testing shows that it does not. :-(

So the "chucknorris" effect was known as "l33tsp34k" in 2008. Ian Hickson [added](https://github.com/whatwg/html/commit/fda3fb16096c9556e360fb378e207cb5b7cb8573) the algorithm to the spec in February 2009, with the commit message "How to parse a color in an IE-compatible way. (credit: sp)", and [wrote](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2009-February/060733.html) "Thanks for your work on this. It was hugely helpful."

In 2011, Tab Atkins [proposed](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2011-April/073458.html) accepting any CSS color instead, but Philip Taylor's data showed that existing web content would be affected, and Ian Hickson [kept](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2011-July/032476.html) the algorithm:

> I've left it as-is. I think compat here is vastly more important than adding new capabilities, since this is only used for legacy features.

As part of writing this book, I noticed that web-platform-tests barely covered this algorithm, and [wrote tests](https://github.com/web-platform-tests/wpt/pull/65856) for it.

The tests found two places where browsers disagree. The spec truncates the value to 128 characters before it removes a leading "`#`", which is what Firefox does, but Chrome and Safari remove the "`#`" first. So `"#" + "0".repeat(127) + "ff"` is `#0000f0` in Chrome and Safari, where the truncation cuts off the last "`f`", but black in Firefox, where it cuts off both. And the empty string is a failure, but a single space isn't: the spec strips whitespace after the check for the empty string, so the space becomes the empty string, which the padding step (which also pads an empty string) turns into "`000`", black. Chrome and Safari follow the spec here, while Firefox strips the whitespace first and returns failure. Anne van Kesteren, reviewing the tests, [commented](https://github.com/web-platform-tests/wpt/pull/65856#discussion_r4736727683): "It seems weird that the empty string and spaces are different."

So in November 2026, I [filed an issue](https://github.com/whatwg/html/issues/13337) to swap the steps for the 128 characters and the "`#`", so that only Firefox would need to change. I wrote:

> IIRC, this was intentionally specced this way to match IE, but I think that doesn't matter now.

I then suggested also swapping the check for the empty string and the whitespace stripping, which would match Firefox, so Chrome and Safari would change instead. The issue got the number 13337, confirming that the simulation is real.

## Meta refresh

`<meta http-equiv="refresh" content="5; url=next.html">` loads `next.html` after 5 seconds. Its `content` attribute (and the `Refresh` HTTP header) has a microsyntax that was never designed: it was first [specified](https://github.com/whatwg/html/commit/d9d20c39fa74550cd16c3cee21086a4d04348aeb) in 2007 ("behold: the world's first actual meta refresh specification"), and the [current steps](https://html.spec.whatwg.org/multipage/semantics.html#shared-declarative-refresh-steps) still show it:

```html
<meta http-equiv="refresh" content="1.9; url=a">  <!-- navigates after 1 second; the fraction is ignored -->
<meta http-equiv="refresh" content=".9; url=a">   <!-- navigates right away -->
<meta http-equiv="refresh" content="1e3; url=a">  <!-- does nothing -->
```

Only the digits before a "`.`" count, and the number has to be followed by a "`;`", a "`,`" or whitespace, so unlike in an HTML float (see {% ref "microsyntaxes", "Comparison" %}), "`1e3`" makes the whole value invalid.

In 2009, I [reported](https://www.w3.org/Bugs/Public/show_bug.cgi?id=6464) that IE8, Firefox and Safari supported quotes around the URL, and that a page relied on it, so support for quotes was [added](https://github.com/whatwg/html/commit/cbf1fe11160c1b28ec696bc12dc6d363bd6eb0e8) to the spec. In 2015, I [changed](https://github.com/whatwg/html/commit/94750dc5f3ffca7c6b54a79b86526a39b2cbff14) the parsing to better match Gecko, so that "`0 url=foo`" and "`0; foo`" work, for web compatibility.
