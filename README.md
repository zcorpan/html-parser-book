# Idiosyncrasies of the HTML parser

This book is published as a multi-page web book at <https://htmlparser.info/>. The same source also builds a single-page HTML version and an EPUB.

## Building locally

Install dependencies:

```sh
npm install
```

Build the multi-page HTML, single-page HTML, and EPUB:

```sh
npm run build
```

Outputs:

- `_site/` — deployable web site
- `_site/book/` — single-page HTML version
- `_site/downloads/html-parser-book.epub` — EPUB generated from the single-page HTML

Development server:

```sh
npm run serve
```

## Deployment

Cloudflare Workers Builds runs `npm run build` and deploys `_site` as static assets (`wrangler.jsonc`).
