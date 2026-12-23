// Renders SPEC.md as HTML for the /spec page: heading ids match GitHub's, and
// repository links point to the site or to GitHub.
import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Marked, Renderer } from "marked";

const root = fileURLToPath(new URL("../", import.meta.url));
const repository = "https://github.com/wazootech/botfile";
const sitePaths = new Set(["schema.json", "v1/schema.json"]);

export function renderSpec(markdown) {
  const seen = new Map();
  // Wide tables and code scroll in their own box, named by the nearest heading.
  let section = "";
  const marked = new Marked({
    walkTokens(token) {
      if (token.type === "link") token.href = siteHref(token.href);
    },
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        section = uniqueSlug(html, seen);
        return `<h${depth} id="${section}">${html}</h${depth}>\n`;
      },
      code({ text }) {
        return `<pre tabindex="0" aria-labelledby="${section}"><code>${escapeHtml(text)}</code></pre>\n`;
      },
      table(token) {
        const table = Renderer.prototype.table.call(this, token);
        return `<div class="table" role="group" tabindex="0" aria-labelledby="${section}">${table}</div>\n`;
      },
    },
  });
  return marked.parse(markdown);
}

// GitHub's heading ids: lowercase, no punctuation, spaces as hyphens, and a
// counter on repeats.
function uniqueSlug(html, seen) {
  const slug = html
    .replace(/<[^>]+>|&[^;\s]+;/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replaceAll(" ", "-");
  const count = seen.get(slug) ?? 0;
  seen.set(slug, count + 1);
  return count ? `${slug}-${count}` : slug;
}

function siteHref(href) {
  if (/^(?:[a-z][a-z\d+.-]*:|#|\/\/)/i.test(href)) return href;
  const [, file, hash] = href.match(/^(?:\.\/)?([^#]*)(#.*)?$/);
  if (!existsSync(`${root}${file}`)) throw new Error(`SPEC.md links to a missing file: ${href}`);
  if (file === "SPEC.md") return hash ?? "/spec";
  if (sitePaths.has(file)) return `/${file}`;
  const kind = statSync(`${root}${file}`).isDirectory() ? "tree" : "blob";
  return `${repository}/${kind}/main/${file}${hash ?? ""}`;
}

export function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
