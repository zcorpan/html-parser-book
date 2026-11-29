---
layout: chapter.njk
appendix: C
title: Microsyntaxes
next: bibliography
nextTitle: Bibliography
toc: true
---
# Appendix C. Microsyntaxes

Microsyntaxes in HTML are technically not part of the HTML parser. Instead they are a layer above, (usually) operating on attribute values. For example, boolean attributes have a simple microsyntax, where the allowed value is either the empty string or the same as the attribute name, case-insensitively, and the processing is to ignore the value.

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

Some of the more interesting microsyntaxes are explained in this chapter.

## Numbers

HTML has the following kinds of numbers:

* Integers

  * Signed integers

  * Non-negative integers

* Dimensions

  * Percentages and lengths

* Non-zero percentages and lengths

* Floating-point numbers

It further specifies lists of floating-point numbers (used for {% ref "microsyntaxes", "image map coordinates" %}), and lists of dimensions (used by the `cols` and `rows` attributes on `frameset`, not covered in this book).

### Integers

The format of a signed integer is an optional "-" followed by one or more ASCII digits. The format of non-negative integers is just ASCII digits.

The processing of signed integers is as follows:

* Leading whitespace is skipped.

* A "+" sign before the number is ignored (and is non-conforming).

* A "-" sign before the number makes the number negative.

* The following ASCII digits, if any, are collected.

* Trailing garbage is ignored.

* If there is leading garbage, or if there is no number, then an error is returned. Otherwise the parsed number is returned.

The processing of non-negative integers is the same as that of signed integers, except that negative values result in an error.

### Dimensions

The allowed format for dimensions in HTML (for example for the `width` attribute of `img`) is simply that of non-negative integers.

The processing allows for fractions and percentages, but that is non-conforming to use.

* Leading whitespace is skipped.

* A "+" sign before the number is ignored (and is non-conforming).

* A "-" sign before the number makes the number negative.

* The following ASCII digits, and the fraction (if any), are collected.

* If there is a "%" sign after the number, it marks the number as a percentage.

* Trailing garbage is ignored.

* If there is leading garbage, or if there is no number, then an error is returned. Otherwise the return value is the parsed number and the kind of value (percentage or length).

The processing of non-zero dimensions is the same as that of dimensions, except that negative values result in an error.

### Floating-point numbers

HTML, JavaScript and CSS all have their own definitions of floating-point numbers. HTML differs from the other two in the format in that a leading "+" sign is not allowed, and if the number is a fraction of one, the leading "0" cannot be omitted. HTML and CSS further cannot represent the Infinity or NaN values.

The following are examples of HTML floating-point numbers.

1

-5.2

1.9e3

1.9E+3

1.9e-3

The numbers with an "e" are using so-called scientific notation, and means the number before the "e" times 10 to the power of the number after the "e". 1.9e3 thus means 1900.

The processing is as follows:

* Leading whitespace is skipped.

* A "+" sign before the number is ignored (and is non-conforming).

* A "-" sign before the number makes the number negative.

* The following ASCII digits, the fraction (if any), the "e" or "E" and the exponent (if any), are collected.

* Trailing garbage is ignored.

* If there is leading garbage, or if there is no number, then an error is returned. Otherwise the parsed number is returned, converted to a finite [IEEE 754 double-precision floating-point](https://en.wikipedia.org/wiki/Double-precision_floating-point_format) value.

## Image map coordinates

The `area` element represents an area of an image that is a hyperlink. The coordinates of this area is described using the `coords` attributes, which is a list of floating-point numbers, each separated by a "," character (and no other characters, e.g, no whitespace).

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

  * Leading garbage (anything but whitespace, comma, semicolon, ASCII digits, "." or "-") is ignored.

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

Before the change, only integers were allowed, and using a fraction in a number caused that value to be ignored, which was not particularly useful. The handling of bogus values was also especially strange, sometimes dropping all subsequent values.

## Responsive images

In May 2012, Ian Hickson added a `srcset` attribute to the `img` element, to address the needs of being able to use images of different resolution depending on the resolution of the screen, and images of different size depending on the viewport size.

Separately, a group of web developers were advocating for an element-based solution instead (`picture`), similar to the markup for the `audio` and `video` elements, citing that the proposed `srcset` syntax was hard to grasp. The [Responsive Images Community Group](https://www.w3.org/community/respimg/) (RICG) was started.

In the end (2014), both the `picture` element and the `srcset` attribute were specified, since they could complement each other. A `sizes` attribute was also added, to be used together with "width" descriptors in the `srcset` attribute. For an introduction to responsive images, see the [relevant section in the HTML standard](https://html.spec.whatwg.org/multipage/images.html#introduction-3), or MDN's [Responsive images](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images) guide.

### Srcset

The format of the srcset attribute is as follows:

* One or more *image candidate strings*, separated by a comma.

* An *image candidate string* has this format:

  * Optional whitespace.

  * A non-empty URL that doesn't start or end with a comma.

  * Optionally a descriptor:

    * A *width descriptor*: Whitespace, a non-negative integer, and a "w" character.

    * A *pixel density descriptor*: Whitespace, a floating-point number, and an "x" character.

  * Optional whitespace.

* If an *image candidate string* has no descriptors and no trailing whitespace, then the next *image candidate string* must begin with whitespace (otherwise it would get jammed together with the previous URL).

The `srcset` microsyntax doesn't have legacy baggage (other than URLs) to attribute its complexity to. It was a new attribute and the syntax was designed. However, a number of requirements led to complexity anyway:

* graceful error handling: in the spirit of HTML, an error somewhere shouldn't cause the entire attribute value to be ignored.

* compatibility with URLs: URLs can contain basically any character and should still work. A naïve processing would be to split the string on commas and then split on whitespace, to get a list of URLs and their descriptors. However, this would fail to correctly parse URLs that contain commas (for example, `data:` URLs).

* support future extensions: it should be possible to add new descriptors in the future without causing unexpected behavior in legacy user agents that don't support the new descriptor. One such anticipated descriptor is a descriptor analogous to the `integrity` attribute on `script` and `link`: integrity checks would need to be per URL, so for images, each URL in `srcset` would need to be annotated individually.

The processing is as follows:

* Leading whitespace and commas are skipped. Leading commas are non-conforming.

* If the end of the string is reached, return the parsed candidates.

* Any non-whitespace is collected for the URL.

* If the URL ends with a comma, then all trailing commas are removed (only a single trailing comma is conforming). Otherwise, descriptors for the current item are parsed:

  * A state machine is used to tokenize descriptors. This is to handle whitespace and commas inside parentheses. For example, `size(50, 50, 30)` is tokenized to a single descriptor. A top-level comma ends the descriptors tokenizer.

* The tokenized descriptors are parsed into |density|, |width|, and |future-compat-h|. If any of the descriptors are invalid, the entire candidate is dropped. The |future-compat-h| descriptor is for gracefully handling future web content that uses not-yet-specified *height* descriptors in addition to *width* descriptors: when the candidate also has a *width* descriptor, the "h" descriptor is ignored instead of dropping the candidate.

* Run the above steps in a loop until reaching the end of the string.

### Sizes

The `sizes` attribute is used in conjunction with the `srcset` attribute when *width* descriptors are used. The *width* descriptor tells the browser the width of the image resource, and the `sizes` attribute tells the browser what the *intended* layout size is for the image.

You may wonder why this attribute is needed in the first place. Can't the browser just use the layout information that is provided in the CSS to decide which image to load?

To answer this question, we first need to know a bit about how browsers load web pages. When navigating to a web page, the browser will first receive the HTML, and it will subsequently fetch further resources as it finds them in the HTML. For most kinds of resources, the HTML parser will continue processing while the subresource is being fetched. So for a simple document that includes an external stylesheet and then an image, the browser will fetch both in parallel.

```html
<!doctype html>
<link rel=stylesheet href=style.css>
<img src=image.png alt="wow">
```

The image load starts when the parser creates the `img` element, which is typically while `style.css` is still loading. Browsers don't render the page until the stylesheet has loaded anyway, so if the choice of image had to wait for layout, no image could start loading until about the time of the first paint, and images would show up late. The speculative parser, which fetches subresources past a `script` element that blocks the parser, makes the browser want to start image loads even earlier. When Ian Hickson [added `srcset` in May 2012](https://lists.whatwg.org/pipermail/whatwg-whatwg.org/2012-May/035855.html), he wrote:

> The problem with this proposal is that user agents want to prefetch the images before they start layout. This means they don't know what the available dimensions _are_.
>
> In practice, the only information regarding dimensions that can be usefully leveraged here is the viewport dimensions.

So the `sizes` attribute has the author state the intended layout size, in terms of the viewport. In the simplest case, it has a single value, which is a CSS `<length>`. In the following example, `50vw` means half the width of the viewport.

```html
<img srcset="small.jpg 640w, large.jpg 1280w" sizes="50vw" alt="wow">
```

The intended layout size of an image often depends on how much space is available. In CSS, page layout can be made fluid, e.g., by using percentage widths. The layout can be further adapted to better suit different viewport sizes using *breakpoints*: using media queries, the page can switch to a single column layout for narrow viewports and a multiple column layout for wider viewports. To support this, the `sizes` attribute can provide several widths for different breakpoints:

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

Note that `sizes` uses a *media condition*, which is different from a *media query* (used in `@media` and in the `media` attribute in HTML): media conditions don't include media types such as `screen` and `print`. In 2014, I [suggested](https://github.com/ResponsiveImagesCG/picture-element/issues/226) changing it to a media query, since web developers know what a media query is, but not what a media condition is. Tab Atkins replied:

> Yes, print stylesheets exist today, but they shouldn't, and we should support the new media features that allow people to replace them [...] It's just that the media types are mostly deprecated, with the remaining ones in the process of getting replaced. Spreading them around to more places isn't great.

The length can use CSS math functions. `calc()` was allowed from the start, and `min()`, `max()`, and `clamp()` [since 2018](https://github.com/whatwg/html/pull/3084). For example, `sizes="min(100vw, 600px)"` is the same as `sizes="(max-width: 600px) 100vw, 600px"`, without a breakpoint. Safari only added support for `min()`, `max()`, and `clamp()` in `sizes` in version 26.4, in 2026.

## Colors

## Meta refresh
