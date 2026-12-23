// Line break opportunities in a code block: only at whitespace, before a "␛"
// (ESC in Control Pictures, which starts an escape sequence), and in HTML and
// XML before the ">" that ends a tag, which doesn't change how the markup is
// parsed (unlike a break after "</", or after the ">"). Not inside quoted
// attribute values, even at a space.
//
// The build (eleventy.config.mjs) puts each run between two break
// opportunities that the browser could otherwise break (at punctuation, or at
// a space in an attribute value) in a span with `white-space: nowrap`, and a
// `wbr` where a break opportunity has no whitespace. A run of up to shortRun
// characters gets `span.nobr`, which fits the narrowest screens; a longer one,
// up to maxRun, gets `span.nobr-wide`, which is only kept together in a code
// block at least maxRun characters wide (a container query in style.css).
// Longer runs are left to the browser's own break opportunities, so they can't
// overflow. tools/print/prepare.js turns both spans into word joiners for
// Paged.js.

export const shortRun = 30;
export const maxRun = 60;

// The code as a list of pieces: { space }, { run } and { wbr: true }.
export function codePieces(text, { markup = false } = {}) {
  const pieces = [];
  let run = "";
  const flush = () => {
    if (run) {
      pieces.push({ run });
      run = "";
    }
  };
  const letter = (i) => /[A-Za-z]/.test(text[i] ?? "");
  let inTag = false;
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "␛") {
      flush();
      pieces.push({ wbr: true });
    }
    if (inTag && quote) {
      quote = ch === quote ? null : quote;
    } else if (inTag && (ch === '"' || ch === "'")) {
      quote = ch;
    } else if (inTag && ch === ">") {
      flush();
      pieces.push({ wbr: true });
      inTag = false;
    } else if (/\s/.test(ch)) {
      flush();
      if (pieces.at(-1)?.space !== undefined) {
        pieces.at(-1).space += ch;
      } else {
        pieces.push({ space: ch });
      }
      continue;
    } else if (markup && ch === "<" && (letter(i + 1) || (/[\/!]/.test(text[i + 1]) && letter(i + 2)))) {
      inTag = true;
    }
    run += ch;
  }
  flush();
  // A break next to whitespace, or at the start or end, is no use.
  return pieces.filter((piece, i) => !piece.wbr || (pieces[i - 1]?.run !== undefined && pieces[i + 1]?.run !== undefined));
}

const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// The code block's content as HTML.
export function codeHtml(text, options) {
  return codePieces(text, options)
    .map((piece) => {
      if (piece.wbr) {
        return "<wbr>";
      }
      if (piece.space !== undefined) {
        return escapeHtml(piece.space);
      }
      const html = escapeHtml(piece.run);
      const length = Array.from(piece.run).length;
      if (length < 2 || length > maxRun || !/[^\p{L}\p{N}_]/u.test(piece.run)) {
        return html;
      }
      return `<span class="${length > shortRun ? "nobr-wide" : "nobr"}">${html}</span>`;
    })
    .join("");
}
