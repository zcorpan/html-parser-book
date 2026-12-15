---
layout: chapter.njk
title: Scripting complications
next: serializing
nextTitle: Serializing
toc: true
---
# Chapter 4. Scripting complications

![A drawing of a spinning top.](/_assets/img/totem.jpg)

Implementations of HTML that do not need to support executing scripts are exempt from various complications, in particular the necessary hoops for `document.write()`. Browsers that wish to be compatible with the vast majority of the web will have to support scripting, and jump through the hoops with elegance.

## Revised overview of the HTML parser

Because of `document.write()`, the {% ref "parser", "Overview of the HTML parser" %} in {% ref "parser", "Chapter 3. The HTML parser" %} is incomplete.

The HTML standard has [this diagram](https://html.spec.whatwg.org/multipage/parsing.html#overview-of-the-parsing-model):

![A flowchart. Network leads to Byte Stream Decoder, which leads to Input Stream Preprocessor, Tokenizer, Tree Construction and DOM. Tree Construction also leads to Script Execution, which is linked to the DOM, and which leads back to the Input Stream Preprocessor via document.write().](/_assets/img/parsing-model-overview.svg)

The new part is the Script Execution box. The tree builder runs scripts, and a script can call `document.write()`, which feeds characters back into the parser. Note where the `document.write()` arrow points: at the input stream preprocessor, not at the byte stream decoder. The written string is already a string of characters, so it is not decoded again, but it does go through the preprocessor and the tokenizer, like the characters from the network.

The HTML standard says:

> In the common case, the data handled by the tokenization stage comes from the network, but it can also come from script running in the user agent, e.g. using the `document.write()` API.
>
> There is only one set of states for the tokenizer stage and the tree construction stage, but the tree construction stage is reentrant, meaning that while the tree construction stage is handling one token, the tokenizer might be resumed, causing further tokens to be emitted and processed before the first token's processing is complete.

So the parser can be in the middle of handling a `script` end tag token when it is asked to handle a `p` start tag token from the script. How does that work? Let's find out.

## `document.write()`

A script in an inline `<script>` is executed by the tree builder, while handling the `</script>` end tag. The parser is blocked until the script has completed. If the script calls `document.write()`, the characters passed in are added to the parser's input stream. The algorithm for `document.write()` makes the HTML parser consume those characters, before returning (i.e., before allowing the next statement in the script to run).

What if those characters are `<script>...</script>`? Then you have to execute that script before the `document.write()` can return. What if that script `document.write()`s another script? You get the picture.

To keep track of where the written characters go, the parser has an _insertion point_: a position in the input stream, or "undefined". It also has two more pieces of state:

> To handle these cases, parsers have a _script nesting level_, which must be initially set to zero, and a _parser pause flag_, which must be initially set to false.

Let's see how these are used with this document:

```html
<!DOCTYPE html><body><script>document.write("<p>")</script>Hello
```

Nothing special happens until the `script` end tag. At that point, the tree builder is in the "text" insertion mode, and the insertion point is undefined. Among other things, the "text" insertion mode says for a `script` end tag:

> Let the |old insertion point| have the same value as the current insertion point. Let the insertion point be just before the next input character.
>
> Increment the parser's script nesting level by one.
>
> If the active speculative HTML parser is null, then prepare the script element |script|. This might cause some script to execute, which might cause new characters to be inserted into the tokenizer, and might cause the tokenizer to output more tokens, resulting in a reentrant invocation of the parser.
>
> Decrement the parser's script nesting level by one. If the parser's script nesting level is zero, then set the parser pause flag to false.
>
> Let the insertion point have the value of the |old insertion point|. (In other words, restore the insertion point to its previous value. This value might be the "undefined" value.)

(The "active speculative HTML parser" is discussed in the {% ref "scripting", "Speculative parsing a.k.a. preload scanner" %} section below.)

1. Save the insertion point (undefined) as |old insertion point|. Set the insertion point to just before the next input character, i.e., just before "`H`".

2. Increment the script nesting level to 1.

3. Prepare the script element. It's an inline script, so it is executed right away. It calls `document.write("<p>")`, which runs the *document write steps*. The insertion point is not undefined, so:

   > Insert |string| into the input stream just before the insertion point.

   The input stream now has "`<p>Hello`" left in it, and the insertion point is between "`<p>`" and "`Hello`". The document write steps then have the parser process the new characters, stopping when the tokenizer reaches the insertion point. The tokenizer emits a `p` start tag token, which the tree builder inserts as a `p` element, while it is still in the middle of handling the `script` end tag token. Then `document.write()` returns, and the script is done.

4. Decrement the script nesting level to 0, and set the parser pause flag to false.

5. Restore the insertion point to undefined.

Then the parser continues with "`Hello`", which goes into the `p` element.

```dom-tree
#document
├── DOCTYPE: html
└── html
    ├── head
    └── body
        ├── script
        │   └── #text: document.write("<p>")
        └── p
            └── #text: Hello
```

The written characters are parsed with the same tokenizer and tree builder state as everything else, so a script can change how the rest of the document is parsed. For example:

```html
<!DOCTYPE html><body><script>document.write("<plaintext>")</script><p>Hello</p>
```

...is parsed into:

```dom-tree
#document
├── DOCTYPE: html
└── html
    ├── head
    └── body
        ├── script
        │   └── #text: document.write("<plaintext>")
        └── plaintext
            └── #text: <p>Hello</p>
```

What about the parser pause flag? It is for when a written script needs to block the parser. A [commit](https://github.com/whatwg/html/commit/ee775a430a51482e9a3514e52d77d37828d31d7b) by Ian Hickson in 2008, which introduced the script nesting level and the parser pause flag, has this commit message:

> Attempt to define that `<script>document.write('<script src=a.js><'+'/script>1');document.write('2<script src=a.js><'+'/script>');</script>` must output 12 not 21.

The first `document.write()` writes an external script and a "1". The parser reaches the external script, which has to be fetched before it can run, so the parser has to stop there. But the parser was invoked from `document.write()`, inside another script, so it can't just wait. Instead, the `script` end tag handling says:

> If the script nesting level is not zero:
>
> : Set the parser pause flag to true, and abort the processing of any nested invocations of the tokenizer, yielding control back to the caller. (Tokenization will resume when the caller returns to the "outer" tree construction stage.)

So `document.write()` returns, with "1" still unparsed in the input stream. The second `document.write()` inserts its string just before the insertion point, which is after the "1". Since the parser pause flag is set, the tokenizer doesn't parse anything. When the inline script is done, the outer parser waits for the external script to load and run, and then continues with "1", then "2". Hence "12".

### When `document.write()` blows the page away

The insertion point is defined only while a parser-inserted script without `async` or `defer` is running (or after `document.open()`, more on that below). When the parser is just parsing from the network, the insertion point is undefined. This is what makes `document.write()` behave so differently depending on when it's called. The document write steps say:

> 6. If |document| is an XML document, then throw an "`InvalidStateError`" `DOMException`.
>
> 7. If |document|'s throw-on-dynamic-markup-insertion counter is greater than 0, then throw an "`InvalidStateError`" `DOMException`.
>
> 8. If |document|'s active parser was aborted is true, then return.
>
> 9. If the insertion point is undefined:
>
>     1. If |document|'s unload counter is greater than 0 or |document|'s ignore-destructive-writes counter is greater than 0, then return.
>
>     2. Run the document open steps with |document|.
>
> 10. Insert |string| into the input stream just before the insertion point.

So there are four outcomes:

1. **Insert in place.** The insertion point is defined, so the string is parsed right there, as in the previous section.

2. **Replace the whole document.** The insertion point is undefined, so the document open steps run, which throw away the document and create a new parser for it. This happens when `document.write()` is called from a timer or an event handler after the document has finished parsing.

3. **Ignored.** The insertion point is undefined, but an external or module script is running, or the document is being unloaded, or its parser was aborted.

4. **Throw an exception.** In an XML document, or in a custom element constructor called by the parser (see {% ref "scripting", "Custom elements during parsing" %}).

Let's try the second case:

```html
<!DOCTYPE html><body><p>Original<script>onload = () => setTimeout(() => document.write("Replaced"))</script>
```

After the timeout, the DOM is:

```dom-tree
#document (quirks mode)
└── html
    ├── head
    └── body
        └── #text: Replaced
```

The doctype is gone, too. The new parser that `document.open()` set up is a _script-created parser_, which keeps waiting for more input until `document.close()` is called, so the page will look like it's still loading.

Calling `document.open()` (or `document.write()` with no insertion point) from an inline script during parsing would also blow away the document, which would be quite surprising. The document open steps have a guard for that:

> If |document| has an active parser whose script nesting level is greater than 0, then return |document|.
>
> Note: This basically causes `document.open()` to be ignored when it's called in an inline script found during parsing, while still letting it have an effect when called from a non-parser task such as a timer callback or event handler.

What about external scripts? A parser-blocking external script runs from the `script` end tag handling, so the insertion point is defined and `document.write()` inserts in place, just like for an inline script. But an `async` or `defer` script runs at some other time, when the insertion point is undefined. In 2010, the HTML standard [got the *ignore-destructive-writes counter*](https://github.com/whatwg/html/commit/9c2a807be3ab0630255aad3f29d766025d7d346d), which replaced a narrower flag:

> `Document` objects have an _ignore-destructive-writes counter_, which is used in conjunction with the processing of `script` elements to prevent external scripts from being able to use `document.write()` to blow away the document by implicitly calling `document.open()`. Initially, the counter must be set to zero.

The counter is incremented while an external script or a module script runs. A module script is always deferred or async, so it never runs from the `script` end tag handling, which means that `document.write()` in a module script normally does nothing at all:

```html
<!DOCTYPE html><body><script type=module>document.write("<p>Written")</script><p>Original
```

```dom-tree
#document
├── DOCTYPE: html
└── html
    ├── head
    └── body
        ├── script type="module"
        │   └── #text: document.write("<p>Written")
        └── p
            └── #text: Original
```

Firefox, Chrome and Safari all ignore the write here. Firefox logs "A call to document.write() from an asynchronously-loaded external script was ignored." to the console.

The HTML standard's own description of `document.write()` is quite frank:

> This method has very idiosyncratic behavior. In some cases, this method can affect the state of the HTML parser while the parser is running, resulting in a DOM that does not correspond to the source of the document (e.g. if the string written is the string "`<plaintext>`" or "`<!--`"). In other cases, the call can clear the current page first, as if `document.open()` had been called. In yet more cases, the method is simply ignored, or throws an exception. User agents are explicitly allowed to avoid executing `script` elements inserted via this method. And to make matters even worse, the exact behavior of this method can in some cases be dependent on network latency, which can lead to failures that are very hard to debug. **For all these reasons, use of this method is strongly discouraged.**

### Nested `document.write()`

Back to scripts that write scripts that write scripts. How deep can we go? The HTML standard doesn't set a limit, although there has been an [issue to specify one](https://github.com/whatwg/html/issues/1954) since 2016. It only has a general allowance for limits:

> The algorithm described below places no limit on the depth of the DOM tree generated, or on the length of tag names, attribute names, attribute values, `Text` nodes, etc. While implementers are encouraged to avoid arbitrary limits, it is recognized that practical concerns will likely force user agents to impose nesting depth constraints.

Browsers do have a limit, though, and it is the same in Firefox, Chrome and Safari. It started with a crash. In March 2003, [Mozilla bug 197052](https://bugzilla.mozilla.org/show_bug.cgi?id=197052) was filed with this test case:

```html
<div id="uniqid"><script>document.write(">" + document.getElementById('uniqid').innerHTML + "<");</script></div>
```

The script writes a copy of the `div`'s contents, including the script itself, which then writes another copy, and so on. Two days later, Johnny Stenback commented:

> I don't immediately see how this could be fixed w/o limiting the nesting depth of document.write().

Four years later, in February 2007, Olli Pettay fixed it by limiting the nesting depth of `document.write()` to 20. Once the limit is reached, every `document.write()` call throws until the outermost call has returned. Olli explained why:

> the problem is that write calls with mWriteLevel < whatever_max_depth may generate new write calls; too-much-recursion is prevented, but there is still endless loop.

WebKit had the same problem ([WebKit bug 15123](https://bugs.webkit.org/show_bug.cgi?id=15123), "Self-replicating code makes Safari hang and eventually crash"), and fixed it in 2011 by copying Firefox's limit. The [ChangeLog](https://commits.webkit.org/67426@main) says:

> Here we are replicating the Firefox safeguard against recursive document.write( ) 's. [...] Firefox does two things - a) imposes a recursion limit of 20 on document.write( ) and b) once that limit is passed, panics all the way the call stack (rather than just returning one level.) To see why this is necessary, consider the script : `<script> var t = document.body.innerHTML; document.write(t); </script>` This will create a tree both broad and deep as the script keeps appending itself to the text. If we just return one level after the recursion limit is reached, we still allow millions of copies to duplicate (and execute). The recursion is fortunately depth-first, so as soon as we cross this limit, we panic up the callstack to prevent this situation. (IE apparently does the same thing, with a lower recursion limit.)

Chrome inherited the limit from WebKit. Firefox has `#define NS_MAX_DOCUMENT_WRITE_DEPTH 20`, and WebKit and Chromium have a constant set to 21, but because they count differently, the result is the same. Here's what happens with a script that writes a script that calls itself, in Firefox Nightly 163, Chrome Canary 160 and Safari Technology Preview 255:

| | Firefox | Chrome | Safari |
|---|---|---|---|
| Nested scripts that run | 22 (21 nested writes) | 22 | 22 |
| The write that is too deep | throws | is ignored | is ignored |
| Another write, while returning from the nested scripts | throws | is ignored | is ignored |
| A write from a later script | works | works | works |

Past 21 nested writes, you're in limbo, and nothing gets written until the kick has woken up every level.

The limit only applies to inline scripts. A written external script doesn't run inside the `document.write()` call: as we saw above, the parser pauses, `document.write()` returns, and the outer parser runs the external script later. So a chain of external scripts that write external scripts doesn't nest at all, and there seems to be no limit on how long such a chain can be.

### Blocking the parser

When the parser reaches the end tag of a classic external script without `async` or `defer`, it has to stop and wait until the script has been fetched and executed, because the script might call `document.write()`, which has to insert at the parser's current position. The HTML standard explains the `async` and `defer` attributes like this:

> For external classic scripts, if the `async` attribute is present, then the classic script will be fetched in parallel to parsing and evaluated as soon as it is available (potentially before parsing completes). If the `async` attribute is not present but the `defer` attribute is present, then the classic script will be fetched in parallel and evaluated when the page has finished parsing. If neither attribute is present, then the script is fetched and evaluated immediately, blocking parsing until these are both complete.
>
> For module scripts, if the `async` attribute is present, then the module script and all its dependencies will be fetched in parallel to parsing, and the module script will be evaluated as soon as it is available (potentially before parsing completes). Otherwise, the module script and its dependencies will be fetched in parallel to parsing and evaluated when the page has finished parsing. (The `defer` attribute has no effect on module scripts.)

A script that doesn't run at its end tag has no meaningful place to write to, so the parser doesn't need to wait for it, and as we saw in {% ref "scripting", "When `document.write()` blows the page away" %}, `document.write()` from it is ignored.

A script that was inserted by another script (e.g., with `document.createElement('script')` and `appendChild()`) doesn't block the parser either. Such scripts are "async" by default, even without the `async` attribute: a `script` element has a _force async_ flag, which is initially true, but the HTML parser sets it to false on the `script` elements it creates.

Scripts can also be blocked by style sheets. A script might want to check the computed style of an element, so it would be bad if it ran before the style sheets were loaded. A `style` element or a `<link rel=stylesheet>` that the parser inserted, whose `media` matches, is a _script-blocking style sheet_ until it has loaded (or until the browser gives up on it). While a document has a script-blocking style sheet, the parser waits before running a parser-inserted script, even an inline one. So this inline script can't run until `slow.css` has loaded:

```html
<!DOCTYPE html>
<link rel=stylesheet href=slow.css>
<script>console.log("Hello");</script>
```

...and since the inline script blocks the parser, nothing after it is parsed either. A common example is an inline analytics snippet after a slow style sheet.

Loading the style sheet doesn't block the parser by itself: the parser can go on past the `<link>`. It's the `script` that waits for the style sheet, and the parser that waits for the `script`. Gecko used to block the parser itself on style sheets, until a [change in 2007](https://github.com/mozilla-firefox/firefox/commit/fd6692de97d6579c688369de3eac4a5ed26eebb4): "Stop blocking the parser on CSS stylesheet loads. We still block scriptexecution on them, however."

### Speculative parsing a.k.a. preload scanner

While the parser is blocked on a script, it doesn't see the rest of the document, so it doesn't discover the images, style sheets and other scripts that the document uses. With a few parser-blocking scripts in a row, each one waiting for the network, page loads get slow. So browsers keep looking ahead in the markup while the parser is blocked, and start fetching resources that are likely to be needed. This is called _speculative parsing_, or the _preload scanner_.

WebKit [added](https://github.com/WebKit/WebKit/commit/2495e8dad689d876a60a34a36a0c6aa763d90af3) a preload scanner in March 2008. The ChangeLog entry starts with "Make page loads go fast." and continues:

> Implement speculative preloading. When a script load blocks the main parser, use a side parser to pick up more resources.

The new source file describes itself as "HTML5 tokenization plus some glue code. Fake CSS parsing thrown in just for fun." WebKit's preload scanner (and Chromium's, which inherited it) runs its own tokenizer on the rest of the markup, but not a tree builder. It approximates the tree builder with some state, e.g., whether it is inside a `template` element, and it switches the tokenizer state for elements like `style` and `script`. The output is just a list of URLs to fetch.

Chromium also had a *threaded* HTML parser, which tokenized on a background thread from 2013. It was turned off by default in Chrome 96, in 2021, and the code was [deleted](https://chromium.googlesource.com/chromium/src/+/4dbb35444dafd9cf79b9a3dc5d9a44433d90ca5a) in February 2022:

> The ForceSynchronousHTMLParsing feature has been enabled by default since M96 (via Finch from M96 to M98, and in code from M99 on). With this feature enabled, the background html parser and all of its associated machinery is no longer being used.

Gecko does something rather different from WebKit's and Chromium's preload scanner: instead of a side tokenizer that only collects URLs, it speculatively parses for real. Its HTML parser, which got speculative parsing in [2009](https://github.com/mozilla-firefox/firefox/commit/e5e8f90558a59f9ac084bb35bb683b1873e46bb7) and shipped in Firefox 4, parses the HTML from the network on a separate thread, with the real tokenizer and tree builder. When it reaches a parser-blocking script, the parser thread continues parsing, speculatively, and stores the resulting changes to the DOM as "tree operations", while the main thread waits for the script. When the script has run, Gecko checks whether the script's `document.write()` calls (if any) left the parser in the same state as the parser thread assumed. Henri Sivonen's [documentation](https://web.archive.org/web/20210612234716/https://developer.mozilla.org/en-US/docs/Mozilla/Gecko/HTML_parser_threading) for the parser described the check like this:

> If the last character seen by the `document.write()` tokenizer was not a carriage return, if the `document.write()` tokenizer is in the "data" state and if the tree builder state snapshot on the speculation matches the state of the `document.write()` tree builder, the speculation has succeeded. Otherwise it has failed.

If the speculation succeeded, the stored tree operations are applied to the DOM. If it failed, they are thrown away, and the parser starts over from where the speculation started, with the state from the main thread. So in Gecko, a failed speculation wastes the parsing work, and not just some fetches. Firefox logs "An unbalanced tree was written using document.write() causing data from the network to be reparsed." to the console when this happens. MDN's page on [speculative parsing](https://developer.mozilla.org/en-US/docs/Glossary/Speculative_parsing) translates the check into advice for authors, e.g., "Don't write unbalanced trees." (like `document.write("<div>")`), "Don't write an unfinished token." (like `document.write("<div></div")`) and "Don't finish your writing with a carriage return."

Pages can be pathological, though. In 2015, a page full of unbalanced `document.write()` calls made the speculation fail over and over ([bug 1151048](https://bugzilla.mozilla.org/show_bug.cgi?id=1151048)), so now Gecko stops speculating after 100 failures:

> The 100 is picked pretty randomly to be not too small (so most pages are not affected) but small enough that we don't end up with failed speculations over and over in pathological cases.

Speculative parsing wasn't specified until 2021, when I [added a section](https://github.com/whatwg/html/pull/5959) about [speculative HTML parsing](https://html.spec.whatwg.org/multipage/parsing.html#speculative-html-parsing) to the HTML standard, with tests in web-platform-tests. It is deliberately loose:

> User agents may implement an optimization, as described in this section, to speculatively fetch resources that are declared in the HTML markup while the HTML parser is waiting for a pending parsing-blocking script to be fetched and executed, or during normal parsing, at the time an element is created for a token. While this optimization is not defined in precise detail, there are some rules to consider for interoperability.

The speculative parser acts like the normal parser, building a tree of _speculative mock elements_ rather than real elements, with these rules, among others:

> * The state of the normal HTML parser and the document itself must not be affected.
>
> [...]
>
> * The result of the speculative parsing is primarily a series of speculative fetches. Which kinds of resources to speculatively fetch is implementation-defined, but user agents must not speculatively fetch resources that would not be fetched with the normal HTML parser, under the assumption that the script that is blocking the HTML parser does nothing.

That last part means that a script like `document.write("<!--")`, which comments out the rest of the document, legitimately makes the speculative fetches useless. It's assumed to do nothing.

Some consequences for authors:

* **`base`.** The speculative parser does process `base` elements, so that URLs are resolved correctly. But a `base` element that is inserted by a script is invisible to the speculative parser, so speculative fetches would use the wrong URL. MDN's advice is to "put the element in the non-scripted part of the document".

* **`meta charset`.** A character encoding declaration found speculatively is ignored, as the HTML standard notes: "The speculative HTML parser doesn't speculatively apply character encoding declarations in order to reduce implementation complexity."

* **`template`.** URLs inside `template` elements are not fetched speculatively, since they might be placeholders rather than real URLs (except in declarative shadow roots).

* **`sizes`.** For images, the browser has to choose an image before it knows the layout of the page, which is why `srcset` with `w` descriptors needs the `sizes` attribute (see {% ref "microsyntaxes", "Sizes" %} in {% ref "microsyntaxes", "Appendix C. Microsyntaxes" %}).

## The scripting flag and the `noscript` element

The parser has a flag, *parser scripting disabled*, which decides how the `noscript` element is parsed (see the {% ref "parser", "Noscript" %} section in {% ref "parser", "Chapter 3. The HTML parser" %}):

> A boolean _parser scripting disabled_, initially true if scripting is disabled for the `Document` with which the parser is associated, and false otherwise.

Scripting is disabled for a document if the user has turned off JavaScript, but also in a sandboxed `iframe` without `allow-scripts`, and in documents without a browsing context, e.g., documents created by `DOMParser`, `XMLHttpRequest` or `document.implementation.createHTMLDocument()`. So the same markup can be parsed differently depending on where it ends up:

```html
<!DOCTYPE html><body><noscript><p>Hi</p></noscript>
```

In a normal document (with scripting enabled), the contents of `noscript` are raw text:

```dom-tree
#document
├── DOCTYPE: html
└── html
    ├── head
    └── body
        └── noscript
            └── #text: <p>Hi</p>
```

With `new DOMParser().parseFromString(markup, "text/html")`, they are elements:

```dom-tree
#document
├── DOCTYPE: html
└── html
    ├── head
    └── body
        └── noscript
            └── p
                └── #text: Hi
```

The HTML standard isn't proud of this:

> All these contortions are required because, for historical reasons, the `noscript` element is handled differently by the HTML parser based on whether scripting was disabled when the parser was invoked.

The fragment parser (for `innerHTML` and friends) takes the flag from the context element's document. But `template` contents belong to a separate document without a browsing context, which gives some inconsistent results for `template.innerHTML`. Henri Sivonen [found](https://github.com/whatwg/html/issues/10879) that Firefox parses all cases as if scripting was enabled, while Chrome and Safari parse `template` contents set with `innerHTML` as if scripting was disabled. And there is at least one site that depends on the Chrome and Safari behavior.

Parsing `noscript` differently in different documents has also caused security problems, because a sanitizer might parse markup in one mode and the browser in another. See {% ref "security", "Chapter 6. Security implications" %}.

In 2023, I [proposed](https://github.com/whatwg/html/issues/9426) to make the flag only depend on whether the user has disabled scripting, so that `noscript` is parsed the same way in `DOMParser`, `template` contents and sandboxed `iframe`s as in normal documents. In 2026, I checked whether that would be web compatible, with a Firefox build that could switch between Firefox's behavior, Chrome's and Safari's, and the proposed one, on pages from HTTP Archive. I [concluded](https://github.com/whatwg/html/issues/10879#issuecomment-6440928253):

> I think #9426 is web compatible. The only visible changes were in sandboxed iframes without `allow-scripts`, where noscript content stops rendering. That broke 2 pages out of the ~1,000 checked.

As of this writing, it is still a proposal.

## Other parser APIs

The HTML parser can be invoked in many ways other than loading a page. Here's an overview:

| API | Parses | Scripts run? | Declarative shadow DOM? |
|---|---|---|---|
| `innerHTML`, `outerHTML`, `insertAdjacentHTML()` | a fragment | no | no |
| `Range.createContextualFragment()` | a fragment | yes, when inserted | no |
| `DOMParser.parseFromString(s, "text/html")` | a document | no | no |
| `setHTMLUnsafe()` | a fragment | only with `runScripts` | yes |
| `Document.parseHTMLUnsafe()` | a document | no | yes |
| `setHTML()`, `Document.parseHTML()` | a fragment or a document, sanitized | no | yes |
| `streamHTMLUnsafe()` and friends | a fragment, incrementally | only with `runScripts` | yes |
| `document.open()` and `document.write()` | a document | yes | like the document |
| `iframe srcdoc` | a document | yes | yes |
| `document.execCommand("insertHTML")` | a fragment | no (see below) | n/a |

"Scripts run?" is only about `script` elements. Event handler attributes, like `<img src=x onerror=...>`, still work when the parsed nodes end up in a document with scripting enabled, whichever of these APIs was used, unless the sanitizer in `setHTML()` removed them. So "doesn't run scripts" doesn't mean "safe". {% ref "security", "Chapter 6. Security implications" %} has more on this.

### `innerHTML` and friends

`innerHTML`, `outerHTML`, `insertAdjacentHTML()` and `createContextualFragment()` all use the HTML fragment parsing algorithm, which sets up a new parser in a state that is appropriate for the context element. These used to be specified in the [DOM Parsing and Serialization](https://w3c.github.io/DOM-Parsing/) specification, but were moved into the HTML standard in 2024.

`script` elements inserted with `innerHTML` don't run, because the fragment parser marks them as already started (see {% ref "scripting", "The `script` element's state" %}):

> If the parser's script target document is the `Document`, then set the element's already started to true. (fragment case)

Here the "`Document`" is a temporary document that the fragment parser parses into. `createContextualFragment()` is the exception: it sets the script target document to the context's document instead, so the scripts run when the fragment is inserted, and they do in Firefox, Chrome and Safari.

> [\#htmlpubquiz](https://x.com/zcorpan/status/207345250744803328) How do you get a Siamese twins document (i.e. two `<head>`s and two `<body>`s) using only `innerHTML`/`outerHTML`?

Correct answer:

```html
<!DOCTYPE html>
<script>
document.head.outerHTML = '';
document.body.outerHTML = '';
</script>
```

When the parser reaches `</script>`, before running the script, the `body` element hasn't been created yet:

```dom-tree
#document
├── DOCTYPE: html
└── html
    └── head
        └── script
            └── #text: ⏎document.head.outerHTML = '';⏎document.body.outerHTML = '';⏎
```

The first line in the script sets `document.head.outerHTML` to the empty string. `outerHTML` is like `innerHTML` but it replaces the element with the parsed nodes. The spec for the [`outerHTML`](https://html.spec.whatwg.org/multipage/dynamic-markup-insertion.html#dom-element-outerhtml) setter invokes the [fragment parsing algorithm steps](https://html.spec.whatwg.org/multipage/parsing.html#fragment-parsing-algorithm-steps) on the given value, and then [replaces](https://dom.spec.whatwg.org/#concept-node-replace) the element with the parsed result.

The fragment parsing algorithm steps then call the [HTML fragment parsing algorithm](https://html.spec.whatwg.org/multipage/parsing.html#html-fragment-parsing-algorithm), with the `html` element (the parent of the `head` element) as the context element. This will [initialize an HTML fragment parser](https://html.spec.whatwg.org/multipage/parsing.html#initialize-an-html-fragment-parser): a new instance of the HTML parser, with the state of the HTML parser as appropriate for the context element. In particular, this step:

> 18. Reset |parser|'s insertion mode appropriately.

...which [says](https://html.spec.whatwg.org/multipage/parsing.html#reset-the-insertion-mode-appropriately):

> 15. If |node| is an `html` element, run these substeps:
>
>     1. If the `head` element pointer is null, switch the insertion mode to "before head" and return. (fragment case)

So when this parser parses the markup given (the empty string), it starts in the "before head" insertion mode. It immediately reaches EOF, so it steps through the usual insertion modes and appends a `head` and a `body` element.

At this point, if we were to inspect the DOM right after the `document.head.outerHTML` assignment, it would look like this:

```dom-tree
#document
├── DOCTYPE: html
└── html
    ├── head
    └── body
```

The parser-created `head` has been replaced by fragment parser-created `head` and `body` elements. Now, `document.body` is no longer null, since a `body` element exists, even though the still-running main parser hasn't created one yet.

Next, the `document.body.outerHTML = ''` line does basically the same thing but for the new `body` element: replace it with new `head` and `body` elements:

```dom-tree
#document
├── DOCTYPE: html
└── html
    ├── head
    ├── head
    └── body
```

The first `head` didn't go away; `outerHTML` only replaces the element you call it on, not its siblings.

Now the script is done, and the main parser is allowed to continue. The insertion mode is "in head", since the `script` element was in `head`. The next token is end-of-file, so the insertion mode switches to "after head", where it inserts a `body` element and switches to "in body", and then it stops parsing.

```dom-tree
#document
├── DOCTYPE: html
└── html
    ├── head
    ├── head
    ├── body
    └── body
```

### `setHTMLUnsafe()` and `Document.parseHTMLUnsafe()`

`innerHTML` and `DOMParser` don't support declarative shadow DOM (see {% ref "parser", "Declarative shadow DOM" %} in {% ref "parser", "Chapter 3. The HTML parser" %}): a `<template shadowrootmode>` stays a `template` element. In 2023, the HTML standard [got new methods](https://github.com/whatwg/html/pull/9538) that do support it: `setHTMLUnsafe()`, which is like `innerHTML`, and `Document.parseHTMLUnsafe()`, which is like `DOMParser`. "Unsafe" is in contrast to the `setHTML()` and `Document.parseHTML()` methods of the Sanitizer API, which remove anything that could run script (more on those in {% ref "security", "Chapter 6. Security implications" %}).

`setHTMLUnsafe()` doesn't run scripts by default either. In 2024, I [filed an issue](https://github.com/whatwg/html/issues/10090) to make that configurable, and in 2026 it got a `runScripts` option:

```js
element.setHTMLUnsafe('<script>console.log("Hello")</script>', { runScripts: true });
```

As of November 2026, only Chrome supports `runScripts`. Firefox Nightly 163 and Safari Technology Preview 255 ignore it, so the script doesn't run.

The serializing counterpart is `getHTML()`, which can include shadow roots (see {% ref "serializing", "Chapter 5. Serializing" %}).

### Streaming HTML

None of the APIs above can insert HTML as it arrives, e.g., from `fetch()`. They all parse a complete string. One way to stream HTML into a page has been a hack with `document.write()` into an `iframe`. In 2016, Jake Archibald [asked](https://github.com/whatwg/html/issues/2142) for "a way to stream content into an element". Ten years later, in November 2026, the HTML standard [got methods for that](https://github.com/whatwg/html/pull/12758): `streamHTML()`, `streamHTMLUnsafe()`, `streamAppendHTML()`, and so on, which return a `WritableStream`:

```js
const response = await fetch("/comments");
await response.body
  .pipeThrough(new TextDecoderStream())
  .pipeTo(element.streamHTMLUnsafe({ runScripts: true }));
```

Each chunk written to the stream is parsed right away, with a fragment parser that keeps its state between chunks, so a chunk can end in the middle of a tag. This is the first time since `document.write()` that a parser can be paused in the middle to run a script: with `runScripts`, a parser-blocking script pauses the parser until the script has run, so the script sees the elements before it but not the ones after it. As of November 2026, only Chrome has implemented these methods.

A related feature is [`<template for>`](https://github.com/whatwg/html/pull/11818), for streaming content *out of order*: a server can send a placeholder first and the content later in the same document, without script. The placeholder is a processing instruction (see {% ref "parser", "Processing instructions" %} in {% ref "parser", "Chapter 3. The HTML parser" %}). The HTML standard has this example:

```html
<select id=countries><?marker name="country-options"?></select>
...
<template for="country-options"><option>Antigua</option>...</template>
```

The `<?marker?>` processing instruction is replaced with the `option` elements from the `template` element. The tree builder handles this when it sees the `template` start tag: it finds the marker, and inserts the template's contents there instead of in the `template` element. Chrome 150 shipped `<template for>`. Firefox has it behind a preference that is off by default, and Safari doesn't have it yet.

### `execCommand('insertHTML')`

`document.execCommand("insertHTML", false, markup)` inserts markup at the selection in an editable element. It's another API that invokes the HTML parser, specified in the [execCommand](https://w3c.github.io/editing/docs/execCommand/) specification:

> Let |frag| be the result of calling `createContextualFragment(value)` on the active range.

`createContextualFragment()` runs scripts, so as specified, `insertHTML` should run scripts, too. But it doesn't, in any browser. Browsers don't use `createContextualFragment()`, and they disagree with each other. For this markup:

```html
<script>console.log("Hello")</script><img src="data:," onerror="console.log('error')"><noscript><p>Hi</p></noscript>
```

| | Firefox | Chrome | Safari |
|---|---|---|---|
| The `script` element | inserted, doesn't run | inserted, doesn't run | removed |
| The `onerror` attribute | kept, the handler runs | kept, the handler runs | removed |
| The `noscript` contents | `<p>Hi</p>` | empty | empty |

[Since 2019](https://bugs.webkit.org/show_bug.cgi?id=199147), WebKit removes anything with script-observable side effects from the parsed fragment, e.g., `script`, `style`, event handler attributes and `javascript:` URLs. Gecko and Blink insert the parsed nodes without running the `script` elements, but keep event handler attributes.

`insertHTML` is also a way to insert HTML without going through Trusted Types, as reported in [w3c/trusted-types#345](https://github.com/w3c/trusted-types/issues/345). That is discussed in {% ref "security", "Chapter 6. Security implications" %}.

## DOM manipulation

Scripts don't just insert markup into the parser; they can also change the DOM while the parser is building it. The parser keeps references to elements (in the stack of open elements, the `head` element pointer, the `form` element pointer, and so on), and it doesn't look them up in the DOM again. So if a script moves or removes an element that the parser is still using, the parser keeps inserting into it, wherever it is now.

### Modifying the DOM during parsing

Scripts can execute during parsing, and those scripts can modify the DOM. This can lead to some interesting effects.

Simple example:

```html
<!doctype html>
<body>
<script>
 document.body.remove();
</script>
Oops.
```

The resulting DOM is:

```dom-tree
#document
├── DOCTYPE: html
└── html
    └── head
```

At least it didn't lose its head...

Note that the text "Oops.", which the parser processed *after* running the script, is not in the DOM. It was inserted into the `body` element, which the script had removed.

> [\#HTMLQuiz](https://x.com/zcorpan/status/775616491379187712) what happens?
> ```html
> <iframe id=x></iframe>
> <script>
> x.contentDocument.body.appendChild(x);
> </script>
> ```
>
> * wild `DOMException` appears
> * `iframe` escapes

Correct answer: `iframe` escapes.

Nothing prevents the `iframe` element from being moved to its own document (`about:blank` is same-origin). So the `iframe` element is removed from its original document.

The spec for [`appendChild()`](https://dom.spec.whatwg.org/#dom-node-appendchild) does have various checks in place to make sure that the resulting DOM wouldn't violate invariants; e.g., if you tried to append an element to a text node, that would throw. But appending an element to another element is allowed, even across (same-origin) documents.

When an `iframe` is removed from a document, its [browsing context](https://html.spec.whatwg.org/multipage/browsers.html#windows) disappears. So the child document does not have a browsing context when the `iframe` element is inserted into it. Therefore the `iframe`, after the move, does not have a new child browsing context (there's no infinite recursion happening). The [spec for the `iframe` element](https://html.spec.whatwg.org/multipage/embedded-content.html#the-iframe-element) says:

> The `iframe` HTML element removing steps, given |removedNode|, are to destroy a child navigable given |removedNode|.

If the script had [saved a reference](https://software.hixie.ch/utilities/js/live-dom-viewer/saved/4461) to the `iframe`'s `window`, the script would still be able to access it, its document, and the moved `iframe` element, after the move.

### The `script` element's state

How does a browser know whether a `script` element has run? Each `script` element has some state, e.g.:

> A `script` element has a _parser document_, which is either null or a `Document`, initially null. It is set by the HTML parser and the XML parser on `script` elements they insert, and affects the processing of those elements. `script` elements with non-null parser documents are known as _parser-inserted_.

> A `script` element has an already started boolean, initially false.

The first step of *prepare the script element* is:

> If |el|'s already started is true, then return.

Already started is set to true once the script has been found to be runnable: not before it has some content (or a `src` attribute), is connected and has a supported type. So a script runs at most once, even if its text is changed later. But an empty `script` element doesn't run, and if a text node is appended to it later, it runs then:

```html
<!DOCTYPE html><body><script id=s></script><script>s.append("console.log('Hello')")</script>
```

This logs "Hello".

The parser itself sets already started in a few cases, to prevent scripts from running:

* **The fragment parser,** for `innerHTML` (see {% ref "scripting", "`innerHTML` and friends" %}).

* **End-of-file in a `script` element.** In `<script>console.log("Hello")` without an end tag, the tree builder sets already started on the `script` element when it reaches the end of the input, so the script never runs.

* **`document.write()`.** The HTML standard allows browsers to not run `script` elements inserted with `document.write()`, by setting already started.

Scripts can also be moved between documents while the parser is still working on them. [Since 2011](https://github.com/whatwg/html/commit/7c52fca3722ede5d22c9de19356c5d5495640b2a), a parser-inserted script doesn't run if it has been moved to another document before it runs.

### Custom elements during parsing

When the parser creates an element for which a custom element definition exists (see {% ref "parser", "Custom elements" %} in {% ref "parser", "Chapter 3. The HTML parser" %}), it runs the custom element's constructor right away, in the middle of tree building:

> Let |willExecuteScript| be true if |definition| is non-null and the parser's fragment context element is null; otherwise false.

So a custom element constructor is another way for a script to run during parsing. What if it calls `document.write()`? That throws, because the parser increments a counter around the constructor call:

> `Document` objects have a _throw-on-dynamic-markup-insertion counter_, which is used in conjunction with the create an element for the token and prepare content patching algorithms to prevent script that runs synchronously during them (such as custom element constructors, or event listeners that run when nodes are removed) from being able to use `document.open()`, `document.close()`, and `document.write()`. Initially, the counter must be set to zero.

This was the fourth outcome of `document.write()` in {% ref "scripting", "When `document.write()` blows the page away" %}. Custom elements that are defined after their elements have been parsed are upgraded later instead, outside of the parser.
