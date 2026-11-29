# TODO

Open issues and PRs as of 2026-11-29.

## Pull requests

- #41 — WIP scripting. Draft, still mergeable. Adds intro prose and `document.write()` description to `scripting.md`, but leaves an empty `![]()` for the HTML standard's parser diagram, a "TODO discuss nested document.write limit", an empty "The scripting flag and the `noscript` element" section, and the existing bare `TODO`s.

## Security chapter

`security.md` is still three bare `TODO`s, so most of these are unwritten rather than incomplete.

- #19 — Explain how changes to the HTML parser can cause XSS problems.
- #76 — Hoisting attributes causes DOM clobbering with `getElementById` (PortSwigger service worker hijacking research).
- #1 — Use the Google `noscript` XSS as an example.
- #55 — Trusted Types.
- #56 — Sanitizer API.
- #74 — CWE over time (NVD visualization; owner later added a 2025 MITRE/CISA "XSS ranked #1" link in the thread).

## Parser and spec content

- #84 — Reader wants detail on special tags: what "namespace boundaries" meant in the 2008 whatwg post, why exactly `mi`/`mo`/`mn`/`ms`/`mtext` are MathML text integration points, and the rationale for the element set in "has an element in scope".
- #45 — Document `document.execCommand` with `insertHTML` under "Other parser APIs" in `scripting.md`. The linked Trusted Types issue is also a case study for the security chapter.
- #44 — Write something about declarative shadow DOM.

## Implementations chapter

`implementations.md` is a bare `TODO`.

- #22 — Servo's HTML parser.
- #23 — Cloudflare's LOL HTML rewriter.
- #25 — Flow browser (quirksmode interview: the parser was easier than expected thanks to the spec).
