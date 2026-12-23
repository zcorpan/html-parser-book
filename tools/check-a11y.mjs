#!/usr/bin/env node
// Checks the built site (_site/) for accessibility problems: runs axe-core on
// every page in Firefox, in light and dark mode, on a phone-sized and a
// desktop-sized viewport, and checks that no page scrolls sideways on the
// phone (WCAG's reflow criterion, which axe doesn't test). Exits with 1 if it
// finds anything. Run `npm run build:html` first.
//
//   node tools/check-a11y.mjs [--firefox=PATH] [PAGE...]
//
// PAGE is a path like /parser/; by default every page in _site/.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const site = path.join(root, "_site");
const axeSource = fs.readFileSync(path.join(root, "node_modules/axe-core/axe.min.js"), "utf8");

const args = process.argv.slice(2);
const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const viewports = [
  { name: "phone", width: 320, height: 640 },
  { name: "desktop", width: 1280, height: 800 },
];
const schemes = ["light", "dark"];
// Rules left out, and why:
// - scrollable-region-focusable: wide tables scroll in a `div.table-scroll`.
//   Firefox and Chrome make a scroller that overflows focusable by
//   themselves; a tabindex would make every table a tab stop, even where it
//   doesn't scroll.
const disabledRules = ["scrollable-region-focusable"];

function die(message) {
  console.error(`check-a11y: ${message}`);
  process.exit(1);
}

function firefoxPath() {
  const candidates = [
    option("firefox"),
    process.env.FIREFOX,
    "/Applications/Firefox Nightly.app/Contents/MacOS/firefox",
    "/Applications/Firefox.app/Contents/MacOS/firefox",
  ].filter((candidate) => typeof candidate === "string");
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? die("Firefox not found; pass --firefox=PATH.");
}

// Every page: each index.html in _site/, as its directory's URL path.
function allPages(dir = site) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name.startsWith("_") ? [] : allPages(full);
    }
    return entry.name === "index.html" ? [`/${path.relative(site, dir).split(path.sep).join("/")}/`.replace(/^\/\/$/, "/")] : [];
  });
}

const mediaTypes = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".webmanifest": "application/manifest+json" };

// The site uses root-relative URLs, so it needs a server, not file: URLs.
function serve() {
  const server = http.createServer((request, response) => {
    let file = path.join(site, decodeURIComponent(new URL(request.url, "http://localhost").pathname));
    if (!file.startsWith(site)) {
      response.writeHead(403).end();
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      file = path.join(file, "index.html");
    }
    if (!fs.existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": mediaTypes[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

if (!fs.existsSync(path.join(site, "index.html"))) {
  die("no _site/index.html; run npm run build:html first.");
}
const pages = args.filter((arg) => !arg.startsWith("--"));
const targets = pages.length ? pages : allPages();

const server = await serve();
const origin = `http://127.0.0.1:${server.address().port}`;
const { default: puppeteer } = await import("puppeteer-core");
// Don't let Firefox apply a pending update at startup (see build-print.mjs).
const browser = await puppeteer.launch({ browser: "firefox", executablePath: firefoxPath(), headless: true, env: { ...process.env, MOZ_DISABLE_UPDATE_PROCESSING: "1" } });

// Problems by a key (page, rule, message), with the viewports and color
// schemes where they show up and some example elements.
const problems = new Map();
function report(page, rule, message, where, targets) {
  const key = `${page}\n${rule}\n${message}`;
  const problem = problems.get(key) ?? { page, rule, message, where: new Set(), targets: new Set() };
  problem.where.add(where);
  for (const target of targets) {
    problem.targets.add(target);
  }
  problems.set(key, problem);
}

try {
  const page = await browser.newPage();
  for (const target of targets) {
    for (const viewport of viewports) {
      await page.setViewport({ width: viewport.width, height: viewport.height });
      await page.goto(origin + target, { waitUntil: "load" });
      await page.evaluate(axeSource);
      for (const scheme of schemes) {
        const where = `${viewport.name}, ${scheme}`;
        const result = await page.evaluate(
          async (scheme, disabledRules) => {
            document.documentElement.style.colorScheme = scheme;
            const rules = Object.fromEntries(disabledRules.map((rule) => [rule, { enabled: false }]));
            const { violations } = await axe.run(document, { rules, resultTypes: ["violations"] });
            return {
              overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              violations: violations.map((violation) => ({
                id: violation.id,
                help: violation.help,
                nodes: violation.nodes.map((node) => ({ target: node.target.join(" "), summary: node.failureSummary ?? "" })),
              })),
            };
          },
          scheme,
          disabledRules
        );
        for (const violation of result.violations) {
          // Contrast messages carry the colors, so similar ones group together.
          const byMessage = Map.groupBy(violation.nodes, (node) => (violation.id === "color-contrast" ? node.summary.replace(/^Fix any of the following:\s*/, "").replace(/\s*Expected contrast ratio.*$/s, "") : violation.help));
          for (const [message, nodes] of byMessage) {
            report(target, violation.id, message, where, nodes.map((node) => node.target));
          }
        }
        if (viewport.name === "phone" && result.overflow > 0) {
          report(target, "reflow", `the page scrolls sideways by ${result.overflow}px at ${viewport.width}px wide`, where, []);
        }
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}

for (const problem of problems.values()) {
  const examples = [...problem.targets];
  console.log(`${problem.page}: ${problem.rule}: ${problem.message} (${[...problem.where].join("; ")})`);
  for (const example of examples.slice(0, 3)) {
    console.log(`  ${example}`);
  }
  if (examples.length > 3) {
    console.log(`  and ${examples.length - 3} more`);
  }
}
const checked = `${targets.length} pages, ${viewports.length * schemes.length} ways each`;
if (problems.size) {
  die(`${problems.size} problems in ${checked}.`);
}
console.log(`check-a11y: no problems in ${checked}.`);
