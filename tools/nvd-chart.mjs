// Renders the security chapter's NVD charts, each with its data table, from
// manuscript/_data/nvdCwe.json (written by tools/nvd-cwe-by-year.py --json).
// The output is one line per element with no blank lines, so that markdown-it
// keeps it as one HTML block, and well-formed XML, for the EPUB.

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const SERIES = [
  { key: "xss", label: "XSS", name: "XSS", className: "chart-xss", color: "#257de0", marker: "circle" },
  { key: "memorySafety", label: "Memory safety", name: "memory safety", className: "chart-mem", color: "#f47230", marker: "square", dash: "6 4" },
];

const WIDTH = 640;
const HEIGHT = 320;
const LEFT = 48;
const RIGHT = 136;
const TOP = 12;
const BOTTOM = 32;

function percent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function round(value) {
  return Math.round(value * 10) / 10;
}

const count = (n) => n.toLocaleString("en-US");

// What differs between the two charts: the value plotted, the y ticks, and the
// text around the chart.
const KINDS = {
  share: {
    value: (row, key) => row[key] / row.tagged,
    ticks: (max) => {
      const top = Math.ceil(max * 10);
      return Array.from({ length: top + 1 }, (_, i) => i / 10);
    },
    tickLabel: (tick) => `${Math.round(tick * 100)}%`,
    format: percent,
    title: "XSS and memory-safety weaknesses as a share of CVEs with a CWE",
    caption: "XSS (CWE-79, solid line) and memory-safety weaknesses (dashed line) as a share of CVEs with a CWE",
    columns: [
      ["CVEs with a CWE", (row) => count(row.tagged)],
      ["XSS (CWE-79)", (row) => count(row.xss)],
      ["XSS share", (row) => percent(row.xss / row.tagged)],
      ["Memory-safety share", (row) => percent(row.memorySafety / row.tagged)],
    ],
  },
  count: {
    value: (row, key) => row[key],
    ticks: (max) => {
      const magnitude = 10 ** Math.floor(Math.log10(max / 4));
      const step = [1, 2, 5, 10].map((m) => m * magnitude).find((st) => max / st <= 5);
      return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
    },
    tickLabel: (tick) => (tick >= 1000 ? `${tick / 1000}k` : String(tick)),
    format: count,
    title: "Number of XSS and memory-safety CVEs",
    caption: "Number of CVEs with XSS (CWE-79, solid line) and with memory-safety weaknesses (dashed line)",
    columns: [
      ["All CVEs", (row) => count(row.total)],
      ["XSS (CWE-79)", (row) => count(row.xss)],
      ["Memory safety", (row) => count(row.memorySafety)],
    ],
  },
};

export function nvdChart(data, kindName = "share") {
  const kind = KINDS[kindName];
  const id = `nvd-${kindName}-chart`;
  const [genYear, genMonth, genDay] = data.generated.split("-").map(Number);
  const dateText = `${MONTHS[genMonth - 1]} ${genDay}, ${genYear}`;
  const rows = data.years.map((row) => ({ ...row, partial: row.year === genYear }));
  const value = (row, s) => kind.value(row, s.key);
  const yearLabel = (row) => (row.partial ? `${row.year} (to ${MONTHS[genMonth - 1]} ${genDay})` : String(row.year));

  const firstYear = rows[0].year;
  const lastYear = rows[rows.length - 1].year;
  const ticks = kind.ticks(Math.max(...rows.flatMap((row) => SERIES.map((s) => value(row, s)))));
  const yMax = ticks[ticks.length - 1];
  const plotWidth = WIDTH - LEFT - RIGHT;
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const x = (year) => round(LEFT + ((year - firstYear) / (lastYear - firstYear)) * plotWidth);
  const y = (v) => round(TOP + plotHeight - (v / yMax) * plotHeight);

  const out = [];
  const range = (s) => {
    const values = rows.map((row) => value(row, s));
    const min = rows[values.indexOf(Math.min(...values))];
    const max = rows[values.indexOf(Math.max(...values))];
    return `${s.name} was between ${kind.format(value(min, s))} (${min.year}) and ${kind.format(value(max, s))} (${max.year})`;
  };
  out.push(`<figure class="chart">`);
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-labelledby="${id}-title ${id}-desc" font-size="75%" fill="currentColor">`);
  out.push(`<title id="${id}-title">${kind.title}, ${firstYear} to ${lastYear}</title>`);
  out.push(`<desc id="${id}-desc">${SERIES.map(range).join("; ")}.</desc>`);

  ticks.forEach((tick, i) => {
    const ty = y(tick);
    out.push(`<line x1="${LEFT}" x2="${WIDTH - RIGHT}" y1="${ty}" y2="${ty}" stroke="currentColor" stroke-opacity="${i === 0 ? 0.6 : 0.2}" />`);
    out.push(`<text${i === 0 ? ` class="chart-y0"` : ""} x="${LEFT - 6}" y="${ty}" dy="0.32em" text-anchor="end">${kind.tickLabel(tick)}</text>`);
  });
  for (let year = firstYear + (firstYear % 2); year <= lastYear; year += 2) {
    out.push(`<text x="${x(year)}" y="${HEIGHT - BOTTOM + 18}" text-anchor="middle">${year}</text>`);
  }

  const labels = SERIES.map((s) => ({ s, y: y(value(rows[rows.length - 1], s)) }));
  labels.sort((a, b) => a.y - b.y);
  if (labels[1].y - labels[0].y < 16) {
    const mid = (labels[0].y + labels[1].y) / 2;
    labels[0].y = round(mid - 8);
    labels[1].y = round(mid + 8);
  }

  for (const s of SERIES) {
    const points = rows.map((row) => `${x(row.year)},${y(value(row, s))}`).join(" ");
    out.push(`<g class="${s.className}" stroke="${s.color}" fill="${s.color}">`);
    out.push(`<polyline points="${points}" fill="none" stroke-width="2"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""} />`);
    for (const row of rows) {
      const cx = x(row.year);
      const cy = y(value(row, s));
      const fill = row.partial ? ` fill="none" stroke-width="2"` : ` stroke="none"`;
      if (s.marker === "circle") {
        out.push(`<circle cx="${cx}" cy="${cy}" r="${row.partial ? 3 : 4}"${fill} />`);
      } else {
        const size = row.partial ? 6 : 8;
        out.push(`<rect x="${round(cx - size / 2)}" y="${round(cy - size / 2)}" width="${size}" height="${size}"${fill} />`);
      }
    }
    out.push(`</g>`);
    const label = labels.find((l) => l.s === s);
    out.push(`<text x="${WIDTH - RIGHT + 10}" y="${label.y}" dy="0.32em">${s.label}</text>`);
  }
  out.push(`</svg>`);
  out.push(`<figcaption>${kind.caption}, by year published, from NVD data as of ${dateText}. The hollow markers are the year so far.</figcaption>`);
  out.push(`</figure>`);

  out.push(`<details>`);
  out.push(`<summary>The data</summary>`);
  out.push(`<table>`);
  out.push(`<thead><tr><th>Year</th>${kind.columns.map(([head]) => `<th>${head}</th>`).join("")}</tr></thead>`);
  out.push(`<tbody>`);
  for (const row of rows) {
    out.push(`<tr><td>${yearLabel(row)}</td>${kind.columns.map(([, cell]) => `<td>${cell(row)}</td>`).join("")}</tr>`);
  }
  out.push(`</tbody>`);
  out.push(`</table>`);
  out.push(`</details>`);
  return out.join("\n");
}
