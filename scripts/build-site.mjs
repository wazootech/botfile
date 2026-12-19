// Writes the botfile.wazoo.dev site to _site/: the landing page plus both
// published schema paths. Needs only Node, no dependencies.
// An optional first argument overrides the output directory.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = process.argv[2] ? path.resolve(process.argv[2]) : `${root}_site`;

const readme = readFileSync(`${root}README.md`, "utf8");
const prompts = [
  ["{{EXPORT_PROMPT}}", exportPrompt(readme)],
  ["{{IMPORT_PROMPT}}", importPrompt(readme)],
];

rmSync(out, { recursive: true, force: true });
cpSync(`${root}site`, out, { recursive: true });
cpSync(`${root}schema.json`, `${out}/schema.json`);
cpSync(`${root}v1`, `${out}/v1`, { recursive: true });

const pagePath = `${out}/index.html`;
let page = readFileSync(pagePath, "utf8");
for (const [marker, prompt] of prompts) {
  if (!page.includes(marker)) {
    throw new Error(`site/index.html is missing ${marker}`);
  }
  page = page.replaceAll(marker, escapeHtml(prompt));
}
writeFileSync(pagePath, page);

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

function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
