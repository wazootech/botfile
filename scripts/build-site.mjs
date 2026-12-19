// Writes the botfile.wazoo.dev site to _site/: the landing page plus both
// published schema paths. Needs only Node, no dependencies.
import { cpSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = `${root}_site`;

rmSync(out, { recursive: true, force: true });
cpSync(`${root}site`, out, { recursive: true });
cpSync(`${root}schema.json`, `${out}/schema.json`);
cpSync(`${root}v1`, `${out}/v1`, { recursive: true });
