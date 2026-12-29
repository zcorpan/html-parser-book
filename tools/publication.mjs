// Publication details for the EPUB and print editions. The website shows none
// of this.
//
// Enter each ISBN exactly as ISBN Sverige hyphenated it, e.g.
// "978-91-1234-567-8". Leave it null until it's assigned: an edition without
// an ISBN prints no ISBN line and keeps its other identifiers.

export const isbns = {
  epub: "978-91-535-3293-4", // EPUB, the free download and Leanpub
  pdf: "978-91-535-3294-1", // PDF, the digital edition for Leanpub
  paperbackBw: "978-91-535-3292-7", // Paperback with a black-and-white interior: KDP and Publit
  paperbackColor: "978-91-535-3314-6", // Paperback with a color interior: Lulu
};

export const publisher = "Simon Pieters";
export const publicationYear = 2026;
export const publishedBy = `Published by ${publisher}, Sweden, ${publicationYear}.`;

// Edition -> its key in `isbns` and its label in the ISBN line.
const editions = {
  epub: { key: "epub", label: "EPUB" },
  pdf: { key: "pdf", label: "PDF" },
  "paperback-bw": { key: "paperbackBw", label: "paperback, black and white" },
  "paperback-color": { key: "paperbackColor", label: "paperback, color" },
};

function check(name, isbn) {
  if (isbn === null) {
    return;
  }
  const digits = String(isbn).replace(/-/g, "");
  const fail = (reason) => {
    throw new Error(`tools/publication.mjs: isbns.${name} (${JSON.stringify(isbn)}) ${reason}`);
  };
  if (!/^97[89](?:-\d+){3}-\d$/.test(isbn) || digits.length !== 13) {
    fail("isn't a hyphenated ISBN-13 like 978-91-1234-567-8");
  }
  const sum = [...digits].reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
  if (sum % 10 !== 0) {
    fail("has a wrong check digit");
  }
}

for (const [name, isbn] of Object.entries(isbns)) {
  check(name, isbn);
}

// The edition's ISBN, or null if it has none (yet).
export function isbnFor(edition) {
  const entry = editions[edition];
  const isbn = entry && isbns[entry.key];
  if (!isbn) {
    return null;
  }
  return {
    hyphenated: isbn,
    compact: isbn.replace(/-/g, ""),
    line: `ISBN ${isbn} (${entry.label})`,
  };
}
