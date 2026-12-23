import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { renderSpec } from "../scripts/render-spec.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const origin = "https://botfile.wazoo.dev";
const read = (rel) => readFileSync(`${root}${rel}`, "utf8");

execFileSync(process.execPath, [`${root}scripts/build-site.mjs`]);

test("the built site publishes both schema paths unchanged", () => {
  for (const rel of ["schema.json", "v1/schema.json"]) {
    assert.equal(read(`_site/${rel}`), read(rel));
  }
});

test("every local link on the site's pages resolves", () => {
  for (const page of ["index.html", "spec.html", "404.html"]) {
    const links = [...read(`_site/${page}`).matchAll(/(?:href|src)="\/([^"]*)"/g)];
    assert.ok(links.length > 0);
    for (const [, rel] of links) {
      // Cloudflare serves /spec from spec.html.
      const file = path.extname(rel) ? rel : `${rel || "index"}.html`;
      assert.ok(existsSync(`${root}_site/${file}`), `${page}: /${rel}`);
    }
  }
});

test("the landing page shows the minimal YAML example", () => {
  const [, html] = read("_site/index.html").match(/<code id="example">([\s\S]*?)<\/code>/);
  const normalize = (text) => text.replaceAll('"', "").trim();
  assert.equal(normalize(html.replace(/<[^>]+>/g, "")), normalize(read("examples/minimal.botfile.yaml").replaceAll("\r", "")));
});

test("the landing page includes the export and import prompts", () => {
  const html = read("_site/index.html");
  const readme = read("README.md");
  const exportPrompt = fencedPrompt(readme, "## Generate a Botfile from your Grok Bot", "## Quick start");
  const importPrompt = fencedPrompt(readme, "## Import a Botfile into your Grok Bot", "## Keep a Botfile in sync");

  assert.equal(codeText(html, "export-prompt"), escapeHtml(exportPrompt));
  assert.equal(codeText(html, "import-prompt"), escapeHtml(importPrompt));
  assert.equal(html.includes("{{EXPORT_PROMPT}}"), false);
  assert.equal(html.includes("{{IMPORT_PROMPT}}"), false);
  assert.match(exportPrompt, /Botfile 1\.2/);
  assert.match(html, /returns one Botfile 1\.2 manifest/);
  assert.match(html, /Include a Botfile 1\.0, 1\.1, or 1\.2 manifest/);
  assert.ok(exportPrompt.includes("skills/botfile-export/SKILL.md"));
  assert.equal(exportPrompt.includes("skills/botfile-import/SKILL.md"), false);
  assert.ok(importPrompt.includes("skills/botfile-import/SKILL.md"));
  assert.equal(importPrompt.includes("skills/botfile-export/SKILL.md"), false);
  assert.ok(html.indexOf('id="export-prompt"') < html.indexOf('id="import-prompt"'));
  assert.ok(html.indexOf('id="import-prompt"') < html.indexOf('id="start"'));
  assert.match(
    html,
    /href="https:\/\/github\.com\/wazootech\/botfile\/blob\/main\/skills\/botfile-export\/SKILL\.md"/,
  );
  assert.match(
    html,
    /href="https:\/\/github\.com\/wazootech\/botfile\/blob\/main\/skills\/botfile-import\/SKILL\.md"/,
  );
  assert.match(html, /<button type="button" class="button primary" id="copy-prompt">Copy<\/button>/);
  assert.match(html, /<button type="button" class="button primary" id="copy-import">Copy<\/button>/);
});

test("the social image is a 1200x630 PNG", () => {
  const png = readFileSync(`${root}_site/og.png`);
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.toString("latin1", 12, 16), "IHDR");
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
});

for (const [file, url] of [["index.html", `${origin}/`], ["spec.html", `${origin}/spec`]]) {
  test(`the social tags describe ${url} and its image`, () => checkSocialTags(read(`_site/${file}`), url));
}

function checkSocialTags(html, url) {
  const [, canonical] = html.match(/<link rel="canonical" href="([^"]*)">/);
  assert.equal(canonical, url);
  assert.equal(metaContent(html, "og:url"), canonical);
  assert.equal(metaContent(html, "og:site_name"), "Botfile");
  assert.equal(metaContent(html, "og:title"), html.match(/<title>([^<]*)<\/title>/)[1]);
  assert.equal(metaContent(html, "og:image"), `${origin}/og.png`);
  assert.equal(metaContent(html, "og:image:type"), "image/png");
  assert.equal(metaContent(html, "og:image:width"), "1200");
  assert.equal(metaContent(html, "og:image:height"), "630");
  assert.ok(metaContent(html, "og:image:alt"));
  assert.equal(metaContent(html, "twitter:card"), "summary_large_image");
  assert.equal(metaContent(html, "og:description"), metaContent(html, "description"));
}

test("the landing and spec pages share everything but their own text", () => {
  const own = /<title>.*|.*(?:"description"|"canonical"|"og:(?:title|description|url)").*|<script[\s\S]*?<\/script>| aria-current="page"|<main[\s\S]*<\/main>/g;
  const [home, spec] = ["index.html", "spec.html"].map((page) =>
    read(`_site/${page}`).replace(own, "").replace(/\s+/g, " "));
  assert.equal(spec, home);
  const text = (page, name) => metaContent(read(`_site/${page}`), name);
  for (const name of ["og:title", "description"]) {
    assert.notEqual(text("spec.html", name), text("index.html", name));
  }
});

test("the landing page links to the spec page, and the sitemap lists it", () => {
  assert.equal(read("_site/index.html").match(/href="\/spec"/g)?.length, 2);
  assert.ok(read("_site/sitemap.xml").includes(`<loc>${origin}/spec</loc>`));
});

test("the spec page shows every heading, table, and code block of SPEC.md", () => {
  const html = read("_site/spec.html");
  const prose = read("SPEC.md").replace(/^```[\s\S]*?^```/gm, "");
  const count = (text, pattern) => (text.match(pattern) ?? []).length;
  assert.equal(html.includes("{{SPEC}}"), false);
  assert.equal(count(html, /<h1[ >]/g), 1);
  assert.equal(count(html, /<h[1-6][ >]/g), count(prose, /^#+ /gm));
  assert.equal(count(html, /<div class="table"[^>]*><table>/g), count(prose, /^\| ---/gm));
  assert.equal(count(html, /<pre /g), count(read("SPEC.md"), /^```\w+/gm));
  assert.ok(html.includes("&lt;name&gt;.botfile.json"));
  assert.ok(html.includes('href="https://github.com/wazootech/botfile/blob/main/SPEC.md"'));
});

test("every fragment link to the spec resolves to one heading id", () => {
  const html = read("_site/spec.html");
  const ids = [...html.matchAll(/ id="([^"]*)"/g)].map(([, id]) => id);
  assert.equal(new Set(ids).size, ids.length);
  // Ids that GitHub gives these headings.
  for (const id of ["9-interoperability", "62-source", "91-agentsmd-and-other-instruction-files"]) {
    assert.ok(ids.includes(id), id);
  }
  const links = [
    ...html.matchAll(/(?:href="|aria-labelledby=")#?([^":/]+)"/g),
    ...read("README.md").matchAll(/\(SPEC\.md#([^)]*)\)/g),
  ];
  assert.ok(links.length > 0);
  for (const [, id] of links) assert.ok(ids.includes(id), `#${id}`);
});

test("the spec page has no relative links, and its GitHub links name real files", () => {
  const targets = [...read("_site/spec.html").matchAll(/(?:href|src)="([^"]*)"/g)].map(([, target]) => target);
  for (const target of targets) assert.match(target, /^(?:https:\/\/|\/|#)/);
  const files = targets.map((target) => target.match(/wazootech\/botfile\/(blob|tree)\/main\/([^#]*)/)).filter(Boolean);
  assert.ok(files.some(([, kind]) => kind === "tree"));
  for (const [target, kind, rel] of files) {
    assert.equal(statSync(`${root}${rel}`).isDirectory(), kind === "tree", target);
  }
});

test("the renderer escapes code, and links schemas to the site and other files to GitHub", () => {
  const html = renderSpec("# A `b`\n\n# A b\n\n[s](schema.json) [v](./v1/schema.json) [r](README.md#layout) [d](SPEC.md#a-b)\n");
  assert.deepEqual([...html.matchAll(/(?:id|href)="([^"]*)"/g)].map(([, value]) => value), [
    "a-b",
    "a-b-1",
    "/schema.json",
    "/v1/schema.json",
    "https://github.com/wazootech/botfile/blob/main/README.md#layout",
    "#a-b",
  ]);
  assert.match(renderSpec("```html\n<b>&\n```"), /<code>&lt;b&gt;&amp;<\/code>/);
  assert.throws(() => renderSpec("[x](missing.md)"), /missing file: missing\.md/);
});

test("the JSON-LD names the site and its publisher", () => {
  const [, json] = read("_site/index.html").match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  const data = JSON.parse(json);
  assert.equal(data["@type"], "WebSite");
  assert.equal(data.name, "Botfile");
  assert.equal(data.url, `${origin}/`);
  assert.deepEqual(data.publisher, { "@type": "Organization", name: "Wazoo", url: "https://wazoo.dev/" });
});

test("robots.txt names the sitemap, and every sitemap URL is a built page", () => {
  assert.match(read("_site/robots.txt"), new RegExp(`^Sitemap: ${origin}/sitemap\\.xml$`, "m"));
  const urls = [...read("_site/sitemap.xml").matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, url]) => new URL(url));
  assert.ok(urls.length > 0);
  for (const url of urls) {
    assert.equal(url.origin, origin);
    const rel = url.pathname.slice(1) || "index";
    assert.ok(existsSync(`${root}_site/${rel}.html`), url.href);
  }
});

function metaContent(html, name) {
  const tag = html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)">`));
  assert.ok(tag, name);
  return tag[1];
}

function fencedPrompt(markdown, heading, next) {
  const start = markdown.indexOf(heading);
  const end = markdown.indexOf(next);
  assert.ok(start >= 0 && end > start, heading);
  const match = markdown.slice(start, end).match(/```text\n([\s\S]*?)```/);
  assert.ok(match, `${heading} copy-paste prompt`);
  return match[1].replace(/\n$/, "");
}

function codeText(html, id) {
  const block = html.match(new RegExp(`<code id="${id}">([\\s\\S]*?)<\\/code>`));
  assert.ok(block, id);
  return block[1];
}

function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
