import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (rel) => readFileSync(`${root}${rel}`, "utf8");

execFileSync(process.execPath, [`${root}scripts/build-site.mjs`]);

test("the built site publishes both schema paths unchanged", () => {
  for (const rel of ["schema.json", "v1/schema.json"]) {
    assert.equal(read(`_site/${rel}`), read(rel));
  }
});

test("every local link on the site's pages resolves", () => {
  for (const page of ["index.html", "404.html"]) {
    const links = [...read(`_site/${page}`).matchAll(/(?:href|src)="\/([^"]*)"/g)];
    assert.ok(links.length > 0);
    for (const [, rel] of links) {
      assert.ok(existsSync(`${root}_site/${rel || "index.html"}`), `${page}: /${rel}`);
    }
  }
});

test("the landing page shows the minimal YAML example", () => {
  const [, html] = read("_site/index.html").match(/<code id="example">([\s\S]*?)<\/code>/);
  const normalize = (text) => text.replaceAll('"', "").trim();
  assert.equal(normalize(html.replace(/<[^>]+>/g, "")), normalize(read("examples/minimal.botfile.yaml").replaceAll("\r", "")));
});
