// Writes the botfile.wazoo.dev site to _site/: the landing page, the spec page,
// and both published schema paths. Run `npm ci` first: the spec page needs marked.
// An optional first argument overrides the output directory.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml, renderSpec } from "./render-spec.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = process.argv[2] ? path.resolve(process.argv[2]) : `${root}_site`;

const readme = readFileSync(`${root}README.md`, "utf8");
const landing = [
  ["{{EXPORT_PROMPT}}", escapeHtml(exportPrompt(readme))],
  ["{{IMPORT_PROMPT}}", escapeHtml(importPrompt(readme))],
];
const spec = [["{{SPEC}}", renderSpec(readFileSync(`${root}SPEC.md`, "utf8"))]];

rmSync(out, { recursive: true, force: true });
cpSync(`${root}site`, out, { recursive: true });
cpSync(`${root}schema.json`, `${out}/schema.json`);
cpSync(`${root}v1`, `${out}/v1`, { recursive: true });

fillPage("index.html", landing);
fillPage("spec.html", spec);

function fillPage(name, values) {
  let page = readFileSync(`${out}/${name}`, "utf8");
  for (const [marker, html] of values) {
    if (!page.includes(marker)) {
      throw new Error(`site/${name} is missing ${marker}`);
    }
    // A function, so `$` in the text is not read as a replacement pattern.
    page = page.replaceAll(marker, () => html);
  }
  writeFileSync(`${out}/${name}`, page);
}

// The copy-paste blocks on the landing page are the fenced prompts in the
// README, so the site and README cannot drift. The export block is the first
// ```text under "Generate a Botfile from your Grok Bot".
function exportPrompt(markdown) {
  const heading = "## Generate a Botfile from your Grok Bot";
  const next = "## Quick start";
  const start = markdown.indexOf(heading);
  const end = markdown.indexOf(next);
  if (start < 0 || end < start) {
    throw new Error("README.md is missing the Grok Bot copy-paste prompt section");
  }
  const match = markdown.slice(start, end).match(/```text\n([\s\S]*?)```/);
  if (!match) throw new Error("README.md is missing the ```text copy-paste prompt");
  const text = match[1].replace(/\n$/, "");
  if (!text.trim()) throw new Error("README.md copy-paste prompt is empty");
  return text;
}

function importPrompt(markdown) {
  const heading = "## Import a Botfile into your Grok Bot";
  const next = "## Keep a Botfile in sync";
  const start = markdown.indexOf(heading);
  const end = markdown.indexOf(next);
  if (start < 0 || end < start) {
    throw new Error("README.md is missing the import copy-paste prompt section");
  }
  const match = markdown.slice(start, end).match(/```text\n([\s\S]*?)```/);
  if (!match) throw new Error("README.md is missing the ```text import copy-paste prompt");
  const text = match[1].replace(/\n$/, "");
  if (!text.trim()) throw new Error("README.md import copy-paste prompt is empty");
  return text;
}
