// An EAN-13 barcode (the ISBN on a book cover) as SVG, in modules: 95 for the
// bars, with the quiet zones of 11 modules on the left and 7 on the right
// (GS1 General Specifications, 5.2.3.4).

const codes = {
  L: ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"],
  G: ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"],
  R: ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"],
};
// The first digit is encoded in the pattern of L and G codes in the left half.
const parity = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

// The 95 modules, "1" for a bar, and which of them are guard bars.
export function ean13Modules(digits) {
  if (!/^\d{13}$/.test(digits)) {
    throw new Error(`EAN-13 needs 13 digits, not ${JSON.stringify(digits)}`);
  }
  const d = [...digits].map(Number);
  const sum = d.slice(0, 12).reduce((total, digit, i) => total + digit * (i % 2 ? 3 : 1), 0);
  if ((10 - (sum % 10)) % 10 !== d[12]) {
    throw new Error(`${digits} has a wrong check digit`);
  }
  const left = d.slice(1, 7).map((digit, i) => codes[parity[d[0]][i]][digit]).join("");
  const right = d.slice(7).map((digit) => codes.R[digit]).join("");
  const bars = "101" + left + "01010" + right + "101";
  const guard = new Set([0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);
  return { bars, guard };
}

// The barcode with its digits below and the ISBN above, as an SVG element in
// units of one module (0.33 mm at 100% magnification), with the quiet zones
// and room for the text included: 113 x 90.24 modules (37.3 x 29.8 mm at
// 100%). The text is in `font`, which should be a monospace font.
export function ean13Svg(isbn, { font = "monospace" } = {}) {
  const digits = isbn.replace(/-/g, "");
  const { bars, guard } = ean13Modules(digits);
  const quiet = 11;
  const top = 12; // the ISBN line
  const barHeight = 69.24; // 22.85 mm
  const guardExtra = 5;
  const rects = [];
  for (let i = 0; i < bars.length; ) {
    if (bars[i] !== "1") {
      i++;
      continue;
    }
    let j = i;
    while (bars[j] === "1" && guard.has(j) === guard.has(i)) {
      j++;
    }
    rects.push(`<rect x="${quiet + i}" y="${top}" width="${j - i}" height="${barHeight + (guard.has(i) ? guardExtra : 0)}"/>`);
    i = j;
  }
  const digitY = top + barHeight + 8;
  const text = (x, s, anchor = "middle") => `<text x="${x}" y="${digitY}" text-anchor="${anchor}">${s}</text>`;
  const width = quiet + 95 + 7;
  const height = top + barHeight + guardExtra + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="ISBN ${isbn}" font-family="${font}" font-size="9.5">
  <rect width="${width}" height="${height}" fill="white"/>
  <text x="${width / 2}" y="8.5" text-anchor="middle" font-size="8">ISBN ${isbn}</text>
  ${rects.join("")}
  ${text(quiet - 2, digits[0], "end")}${text(quiet + 3 + 21, digits.slice(1, 7))}${text(quiet + 50 + 21, digits.slice(7))}
</svg>`;
}
