import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
// The package root export is draft-07. Botfile is draft 2020-12.
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import YAML from "yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CANONICAL_ID = "https://botfile.wazoo.dev/v1/schema.json";
const ALIAS_URL = "https://botfile.wazoo.dev/schema.json";
const META_SCHEMA = "https://json-schema.org/draft/2020-12/schema";

const SECRET_MARKERS = [
  /sk-[A-Za-z0-9]/,
  /ghp_[A-Za-z0-9]/,
  /xox[baprs]-/,
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

function readText(rel) {
  return readFileSync(path.join(root, rel), "utf8");
}

function loadJson(rel) {
  return JSON.parse(readText(rel));
}

function loadManifest(file) {
  const text = readFileSync(file, "utf8");
  if (file.endsWith(".yaml") || file.endsWith(".yml")) {
    const doc = YAML.parse(text);
    if (doc === null || typeof doc !== "object" || Array.isArray(doc)) {
      throw new Error(`${file} did not parse to an object`);
    }
    return doc;
  }
  return JSON.parse(text);
}

function compile(schema) {
  const ajv = new Ajv({
    allErrors: true,
    strict: true,
    validateSchema: true,
  });
  addFormats(ajv);
  return ajv.compile(schema);
}

function errorsOf(validate) {
  return validate.errors ?? [];
}

function errorText(validate) {
  return JSON.stringify(errorsOf(validate), null, 2);
}

function listManifests(dir) {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".botfile.json") || name.endsWith(".botfile.yaml") || name.endsWith(".botfile.yml"))
    .sort()
    .map((name) => path.join(dir, name));
}

function collectRefs(node, refs = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectRefs(item, refs);
    return refs;
  }
  if (node && typeof node === "object") {
    if (typeof node.$ref === "string") refs.push(node.$ref);
    for (const value of Object.values(node)) collectRefs(value, refs);
  }
  return refs;
}

function resolvePointer(doc, ref) {
  assert.equal(ref.startsWith("#/"), true, `remote or relative $ref is not statically servable: ${ref}`);
  let cursor = doc;
  const parts = ref
    .slice(2)
    .split("/")
    .map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"));
  for (const part of parts) {
    assert.ok(cursor && typeof cursor === "object" && Object.hasOwn(cursor, part), `unresolved $ref ${ref}`);
    cursor = cursor[part];
  }
  return cursor;
}

function unique(values, label) {
  const seen = new Set();
  for (const value of values) {
    assert.equal(seen.has(value), false, `duplicate ${label}: ${value}`);
    seen.add(value);
  }
}

const schema = loadJson("v1/schema.json");
const alias = loadJson("schema.json");
const validate = compile(schema);

test("pinned schema is a draft 2020-12 document with the canonical id", () => {
  assert.equal(schema.$schema, META_SCHEMA);
  assert.equal(schema.$id, CANONICAL_ID);
  assert.equal(readText("v1/schema.json").endsWith("\n"), true);
  const ajv = new Ajv({ strict: true, validateSchema: true, allErrors: true });
  addFormats(ajv);
  assert.equal(ajv.validateSchema(schema), true, ajv.errorsText(ajv.errors));
});

test("root schema.json stays byte-for-byte in sync with v1/schema.json", () => {
  assert.deepEqual(readFileSync(path.join(root, "schema.json")), readFileSync(path.join(root, "v1/schema.json")));
  assert.equal(alias.$id, CANONICAL_ID);
  assert.deepEqual(alias, schema);
});

test("schema refs are internal and resolve", () => {
  const refs = collectRefs(schema);
  assert.ok(refs.length > 0);
  for (const ref of refs) resolvePointer(schema, ref);
});

test("valid JSON and YAML examples pass", () => {
  const files = listManifests(path.join(root, "examples"));
  assert.ok(files.length >= 4, "expected the minimal and assistant examples in both formats");
  for (const file of files) {
    const data = loadManifest(file);
    assert.equal(validate(data), true, `${path.basename(file)}\n${errorText(validate)}`);
    assert.equal(typeof data.botfileVersion, "string");
  }
});

test("paired JSON and YAML examples are the same document", () => {
  for (const stem of ["minimal", "assistant"]) {
    const json = loadJson(`examples/${stem}.botfile.json`);
    const yaml = loadManifest(path.join(root, "examples", `${stem}.botfile.yaml`));
    assert.deepEqual(yaml, json);
  }
});

test("valid examples keep collection ids unique and memory dates ordered", () => {
  const assistant = loadJson("examples/assistant.botfile.json");
  for (const [label, items, field] of [
    ["routine id", assistant.routines, "id"],
    ["routine slug", assistant.routines, "slug"],
    ["skill id", assistant.skills, "id"],
    ["skill slug", assistant.skills, "slug"],
    ["memory id", assistant.memory.entries, "id"],
    ["redaction id", assistant.memory.redactions, "id"],
    ["connector id", assistant.connectors, "id"],
    ["file path", assistant.files, "path"],
    ["channel id", assistant.channels, "id"],
    ["teammate id", assistant.teammates, "id"],
  ]) {
    unique(items.map((item) => item[field]), label);
  }
  for (const entry of assistant.memory.entries) {
    if (entry.createdAt && entry.updatedAt) {
      assert.ok(Date.parse(entry.updatedAt) >= Date.parse(entry.createdAt), entry.id);
    }
  }
});

test("published examples do not carry common credential markers", () => {
  const files = [
    ...listManifests(path.join(root, "examples")),
    ...listManifests(path.join(root, "examples", "invalid")),
  ];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const marker of SECRET_MARKERS) {
      assert.equal(marker.test(text), false, `${path.basename(file)} matched ${marker}`);
    }
  }
});

test("invalid fixtures parse and fail schema validation for the intended reason", () => {
  const dir = path.join(root, "examples", "invalid");
  const files = listManifests(dir);
  assert.ok(files.length >= 2 && files.length <= 3);
  const expectations = {
    "missing-profile.botfile.json": /"missingProperty": "profile"/,
    "connector-token.botfile.json": /"additionalProperty": "token"/,
    "bounded-without-expiry.botfile.yaml": /"missingProperty": "expiresAt"/,
  };
  assert.deepEqual(files.map((file) => path.basename(file)).sort(), Object.keys(expectations).sort());
  for (const file of files) {
    const data = loadManifest(file);
    assert.equal(validate(data), false, `${path.basename(file)} should fail`);
    assert.match(errorText(validate), expectations[path.basename(file)], errorText(validate));
  }
});

test("extensions reject credential keys and allow model settings", () => {
  const base = {
    botfileVersion: "1.0",
    profile: { id: "bot.example.ext", name: "Ext" },
  };
  for (const key of ["apiKey", "API_KEY", "token", "password", "client_secret", "botToken", "aws_secret_access_key"]) {
    assert.equal(validate({ ...base, extensions: { [key]: "x" } }), false, key);
  }
  for (const key of ["modelHint", "maxOutputTokens", "max_tokens", "tokenizer", "contextWindow"]) {
    assert.equal(validate({ ...base, extensions: { [key]: "x" } }), true, `${key}\n${errorText(validate)}`);
  }
  assert.equal(validate({ ...base, extensions: { lumen: { apiKey: "x" } } }), false);
  assert.equal(
    validate({ ...base, extensions: { lumen: { modelHint: "balanced", maxOutputTokens: 1024 } } }),
    true,
    errorText(validate),
  );
});

test("connector URLs reject userinfo and credential query parameters", () => {
  const base = {
    botfileVersion: "1.0",
    profile: { id: "bot.example.url", name: "Url" },
    connectors: [
      {
        id: "conn.example",
        name: "Example",
        type: "http",
        url: "https://issues.example.com/lumen",
      },
    ],
  };
  assert.equal(validate(base), true, errorText(validate));
  for (const url of [
    "https://user:pass@example.com/mcp",
    "https://example.com/mcp?token=abc",
    "https://example.com/mcp?api_key=abc",
    "ftp://example.com/mcp",
  ]) {
    const doc = structuredClone(base);
    doc.connectors[0].url = url;
    assert.equal(validate(doc), false, url);
  }
});

test("unquoted YAML 1.0 is a number and does not satisfy botfileVersion", () => {
  const doc = YAML.parse('botfileVersion: 1.0\nprofile:\n  id: bot.example.minimal\n  name: Minimal\n');
  assert.equal(typeof doc.botfileVersion, "number");
  assert.equal(validate(doc), false);
  assert.match(errorText(validate), /botfileVersion/);
});

test("unquoted YAML 1.1 is a number and does not satisfy botfileVersion", () => {
  const doc = YAML.parse('botfileVersion: 1.1\nprofile:\n  id: bot.example.minimal\n  name: Minimal\n');
  assert.equal(typeof doc.botfileVersion, "number");
  assert.equal(validate(doc), false);
  assert.match(errorText(validate), /botfileVersion/);
});

test("1.0 documents remain valid and 1.1 is opt-in", () => {
  for (const rel of ["examples/minimal.botfile.json", "examples/minimal.botfile.yaml"]) {
    const data = loadManifest(path.join(root, rel));
    assert.equal(data.botfileVersion, "1.0");
    assert.equal(data.profile.agentCard, undefined);
    assert.equal(validate(data), true, `${rel}\n${errorText(validate)}`);
  }

  const assistant = loadJson("examples/assistant.botfile.json");
  assert.equal(assistant.botfileVersion, "1.1");
  const legacy = structuredClone(assistant);
  legacy.botfileVersion = "1.0";
  delete legacy.profile.agentCard;
  for (const file of legacy.instructions.files) delete file.format;
  for (const skill of legacy.skills) {
    delete skill.sha256;
    delete skill.version;
  }
  for (const connector of legacy.connectors) {
    delete connector.transport;
    delete connector.registryRef;
  }
  for (const teammate of legacy.teammates) delete teammate.agentCard;
  assert.equal(validate(legacy), true, errorText(validate));

  // The new fields are optional on the v1 schema. Producers that set them use "1.1".
  const mixed = structuredClone(legacy);
  mixed.profile.agentCard = "https://example.com/.well-known/agent-card.json";
  assert.equal(validate(mixed), true, errorText(validate));

  assert.equal(
    validate({ botfileVersion: "1.3", profile: { id: "bot.example.minimal", name: "Minimal" } }),
    false,
  );
  assert.equal(
    validate({ botfileVersion: "1.1", profile: { id: "bot.example.minimal", name: "Minimal" } }),
    true,
    errorText(validate),
  );
});

test("assistant examples showcase the 1.1 interoperability fields", () => {
  const assistant = loadJson("examples/assistant.botfile.json");
  assert.equal(assistant.profile.agentCard, "https://harbor.example.com/.well-known/agent-card.json");
  assert.deepEqual(
    assistant.instructions.files.map((file) => file.format),
    ["agents-md", "markdown"],
  );
  assert.match(assistant.instructions.files[0].sha256, /^[a-f0-9]{64}$/);
  const review = assistant.skills.find((skill) => skill.id === "skill.code-review");
  assert.equal(review.path, "skills/code-review/SKILL.md");
  assert.equal(review.version, "1.2.0");
  assert.match(review.sha256, /^[a-f0-9]{64}$/);
  const docs = assistant.connectors.find((connector) => connector.id === "conn.docs");
  assert.equal(docs.type, "mcp");
  assert.equal(docs.transport, "streamable-http");
  assert.equal(docs.registryRef, "io.example.lumen/studio-docs");
  assert.equal(assistant.teammates[0].agentCard, "https://quill.example.com/.well-known/agent-card.json");
});

test("1.1 interoperability fields accept documented values and reject secrets", () => {
  const sha = "3c25a9b6018b1898948e0676d4d2ce1a5ab66719f8764e285d69e6cedbfb41dd";
  const base = {
    botfileVersion: "1.1",
    profile: {
      id: "bot.example.interop",
      name: "Interop",
      agentCard: "https://example.com/.well-known/agent-card.json",
    },
    instructions: {
      files: [
        {
          path: "AGENTS.md",
          description: "Shared agent instructions.",
          format: "agents-md",
          sha256: "e27d0ba768cbaa5de1f01f2015604ba5f754079ee35ba8555ee2bbae1858b12b",
        },
      ],
    },
    skills: [
      {
        id: "skill.review",
        name: "Review",
        path: "skills/review/SKILL.md",
        version: "1.2.0",
        sha256: sha,
      },
    ],
    connectors: [
      {
        id: "conn.docs",
        name: "Docs",
        type: "mcp",
        transport: "streamable-http",
        registryRef: "io.modelcontextprotocol/github",
        url: "https://mcp.example.com/github",
      },
    ],
    teammates: [
      {
        id: "bot.example.peer",
        name: "Peer",
        agentCard: "https://peer.example.com/.well-known/agent-card.json",
      },
    ],
  };
  assert.equal(validate(base), true, errorText(validate));

  for (const format of ["agents-md", "claude-md", "markdown", "text", "custom", "cursor-rules"]) {
    const doc = structuredClone(base);
    doc.instructions.files[0].format = format;
    assert.equal(validate(doc), true, `${format}\n${errorText(validate)}`);
  }
  for (const format of ["AGENTS.md", "Markdown", "agents.md", "agents md", ""]) {
    const doc = structuredClone(base);
    doc.instructions.files[0].format = format;
    assert.equal(validate(doc), false, format);
  }

  for (const transport of ["streamable-http", "http", "sse", "stdio", "custom"]) {
    const doc = structuredClone(base);
    doc.connectors[0].transport = transport;
    assert.equal(validate(doc), true, `${transport}\n${errorText(validate)}`);
  }
  for (const transport of ["websocket", "STREAMABLE-HTTP", ""]) {
    const doc = structuredClone(base);
    doc.connectors[0].transport = transport;
    assert.equal(validate(doc), false, transport);
  }

  for (const registryRef of [
    "io.modelcontextprotocol/github",
    "@modelcontextprotocol/server-filesystem",
    "server-filesystem",
    "https://registry.example.com/servers/io.example.lumen/studio-docs",
  ]) {
    const doc = structuredClone(base);
    doc.connectors[0].registryRef = registryRef;
    assert.equal(validate(doc), true, `${registryRef}\n${errorText(validate)}`);
  }
  for (const registryRef of [
    "TOKEN=value",
    "${GITHUB_TOKEN}",
    "env:GITHUB_TOKEN",
    "https://user:pass@registry.example.com/servers/demo",
    "https://registry.example.com/servers/demo?token=abc",
    "https://registry.example.com/servers/demo?api_key=abc",
    "https://registry.example.com/servers/demo?secret=abc",
    "io.example/demo?secret=abc",
    "",
  ]) {
    const doc = structuredClone(base);
    doc.connectors[0].registryRef = registryRef;
    assert.equal(validate(doc), false, registryRef);
  }

  for (const badSha of [
    "nope",
    "3c25a9b6",
    "3C25A9B6018B1898948E0676D4D2CE1A5AB66719F8764E285D69E6CEDBFB41DD",
    `${sha}ff`,
  ]) {
    const doc = structuredClone(base);
    doc.skills[0].sha256 = badSha;
    assert.equal(validate(doc), false, badSha);
  }

  for (const url of [
    "https://user:pass@example.com/.well-known/agent-card.json",
    "https://example.com/.well-known/agent-card.json?token=abc",
    "https://example.com/.well-known/agent-card.json?api_key=abc",
    "https://example.com/.well-known/agent-card.json?apiKey=abc",
    "https://example.com/.well-known/agent-card.json?access_token=abc",
    "https://example.com/.well-known/agent-card.json?password=abc",
    "https://example.com/.well-known/agent-card.json?secret=abc",
    "ftp://example.com/.well-known/agent-card.json",
  ]) {
    for (const target of ["profile", "teammate"]) {
      const doc = structuredClone(base);
      if (target === "profile") doc.profile.agentCard = url;
      else doc.teammates[0].agentCard = url;
      assert.equal(validate(doc), false, `${target} ${url}`);
    }
  }
});

test("schema files validate when served as static documents", async () => {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const decoded = decodeURIComponent(url.pathname);
    if (decoded.includes("\0") || decoded.split("/").includes("..")) {
      res.writeHead(400).end();
      return;
    }
    const full = path.normalize(path.join(root, decoded));
    if (!full.startsWith(`${root}${path.sep}`) && full !== root) {
      res.writeHead(403).end();
      return;
    }
    let body;
    try {
      if (!statSync(full).isFile()) throw new Error("not a file");
      body = readFileSync(full);
    } catch {
      res.writeHead(404).end();
      return;
    }
    const type = full.endsWith(".json") ? "application/schema+json; charset=utf-8" : "text/yaml; charset=utf-8";
    res.writeHead(200, { "content-type": type });
    res.end(body);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const { port } = server.address();
    const fetched = [];
    for (const schemaPath of ["/schema.json", "/v1/schema.json"]) {
      const response = await fetch(`http://127.0.0.1:${port}${schemaPath}`);
      assert.equal(response.status, 200, schemaPath);
      assert.match(response.headers.get("content-type") ?? "", /json/);
      const document = await response.json();
      fetched.push(document);
      assert.equal(document.$id, CANONICAL_ID);
      assert.equal(document.$schema, META_SCHEMA);
      const served = compile(document);
      const example = await fetch(`http://127.0.0.1:${port}/examples/minimal.botfile.json`);
      assert.equal(example.status, 200);
      const minimal = await example.json();
      assert.equal(served(minimal), true, errorText(served));
      const assistantResponse = await fetch(`http://127.0.0.1:${port}/examples/assistant.botfile.json`);
      const assistant = await assistantResponse.json();
      assert.equal(served(assistant), true, errorText(served));
    }
    assert.deepEqual(fetched[0], fetched[1]);

    // The alias URL is a static copy. Its canonical id stays on the pinned v1 schema,
    // which is what a client records after fetching https://botfile.wazoo.dev/schema.json.
    assert.equal(ALIAS_URL.endsWith("/schema.json"), true);
    assert.notEqual(fetched[0].$id, ALIAS_URL);
  } finally {
    server.close();
    await once(server, "close");
  }
});

function collectEnumValues(node, found = new Set()) {
  if (Array.isArray(node)) {
    for (const item of node) collectEnumValues(item, found);
    return found;
  }
  if (node && typeof node === "object") {
    if (Array.isArray(node.enum) && node.enum.every((item) => typeof item === "string")) {
      for (const item of node.enum) found.add(item);
    }
    for (const value of Object.values(node)) collectEnumValues(value, found);
  }
  return found;
}

test("export Agent Skill matches the v1 schema", () => {
  const skill = readText("skills/botfile-export/SKILL.md");
  const readme = readText("README.md");
  const spec = readText("SPEC.md");
  const rawSchemaUrl = "https://raw.githubusercontent.com/wazootech/botfile/main/v1/schema.json";
  const rawSkillUrl = "https://raw.githubusercontent.com/wazootech/botfile/main/skills/botfile-export/SKILL.md";

  assert.equal(existsSync(path.join(root, "prompts/generate-botfile.md")), false);
  assert.equal(existsSync(path.join(root, "prompts")), false);
  assert.equal(skill.includes("prompts/generate-botfile.md"), false);

  assert.ok(skill.includes(CANONICAL_ID), "pinned schema URL");
  assert.ok(skill.includes(rawSchemaUrl), "raw GitHub schema fallback");
  assert.ok(skill.includes("memory.redactions"));
  assert.ok(skill.includes('"1.0"') && skill.includes('"1.1"') && skill.includes('"1.2"'));
  for (const field of [
    "$schema",
    "botfileVersion",
    "exportedAt",
    "profile",
    "agentCard",
    "instructions",
    "routines",
    "skills",
    "sha256",
    "memory",
    "connectors",
    "transport",
    "registryRef",
    "files",
    "channels",
    "teammates",
    "extensions",
  ]) {
    assert.ok(skill.includes(field), field);
  }

  const enumValues = collectEnumValues(schema);
  assert.ok(enumValues.size >= 50);
  for (const value of enumValues) {
    assert.ok(skill.includes(value), `skill missing enum ${value}`);
  }
  for (const format of ["agents-md", "claude-md", "markdown", "text", "custom"]) {
    assert.ok(skill.includes(format), format);
  }

  const heading = "## Generate a Botfile from your Grok Bot";
  const quick = "## Quick start";
  assert.ok(readme.indexOf(heading) > readme.indexOf("Pinned v1 schema"));
  assert.ok(readme.indexOf(heading) < readme.indexOf(quick));
  assert.ok(readme.includes(CANONICAL_ID));
  assert.ok(readme.includes("memory.redactions"));
  assert.equal(readme.includes("prompts/generate-botfile.md"), false);
  assert.ok(readme.includes("](skills/botfile-export/SKILL.md)"));
  const generate = readme.slice(readme.indexOf(heading), readme.indexOf(quick));
  const paste = generate.match(/```text\n([\s\S]*?)```/);
  assert.ok(paste, "copy-paste prompt");
  assert.ok(paste[1].includes(rawSkillUrl));
  assert.ok(paste[1].includes("memory.redactions"));
  assert.ok(paste[1].includes("one per bot"));
  assert.ok(paste[1].trim().split("\n").length <= 3, "copy-paste prompt stays a couple of sentences");
  assert.equal(spec.includes("prompts/generate-botfile.md"), false);
  assert.ok(spec.includes("](skills/botfile-export/SKILL.md)"));

  const layout = readme.slice(readme.indexOf("## Layout"));
  const block = layout.match(/```text\n([\s\S]*?)```/);
  assert.ok(block, "layout tree");
  const columns = block[1]
    .split("\n")
    .filter((row) => row.trim())
    .map((row) => {
      const gap = row.match(/\s{2,}/);
      assert.ok(gap, row);
      return gap.index + gap[0].length;
    });
  assert.deepEqual([...new Set(columns)], [columns[0]]);
  assert.equal(block[1].includes("prompts/generate-botfile.md"), false);
  assert.match(block[1], /skills\/botfile-export\/SKILL\.md\s+portable Agent Skill/);

  assert.match(skill, /^---\n/);
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(frontmatter, "SKILL.md frontmatter");
  const meta = YAML.parse(frontmatter[1]);
  assert.equal(meta.name, "botfile-export");
  assert.equal(meta.name, path.basename(path.dirname(path.join(root, "skills/botfile-export/SKILL.md"))));
  assert.match(meta.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(meta.name.length <= 64);
  assert.equal(typeof meta.description, "string");
  assert.ok(meta.description.length >= 1 && meta.description.length <= 1024);
  assert.match(meta.description, /Use when/);
  assert.equal(typeof meta.compatibility, "string");
  assert.ok(meta.compatibility.length <= 500);
  assert.equal(meta.license, "MIT");
  for (const [key, value] of Object.entries(meta.metadata)) {
    assert.equal(typeof key, "string");
    assert.equal(typeof value, "string", `${key} must be a string`);
  }

  for (const rel of ["skills/botfile-export/SKILL.md", "README.md"]) {
    const text = readText(rel);
    for (const marker of SECRET_MARKERS) {
      assert.equal(marker.test(text), false, `${rel} matched ${marker}`);
    }
  }
});

test("import Agent Skill matches the v1 schema and the README prompt", () => {
  const rel = "skills/botfile-import/SKILL.md";
  const skill = readText(rel);
  const readme = readText("README.md");
  const rawSkillUrl = "https://raw.githubusercontent.com/wazootech/botfile/main/skills/botfile-import/SKILL.md";

  assert.ok(skill.includes(CANONICAL_ID), "pinned schema URL");
  assert.ok(
    skill.includes('"1.0"') && skill.includes('"1.1"') && skill.includes('"1.2"'),
    "accepts 1.0, 1.1, and 1.2",
  );
  assert.ok(skill.includes("memory.redactions"));
  for (const field of [
    "profile",
    "instructions",
    "instructions.files",
    "routines",
    "skills",
    "path",
    "memory",
    "connectors",
    "files",
    "channels",
    "teammates",
    "agentCard",
    "identities",
    "profile.identities",
    "teammates[].identities",
    "[bot]",
  ]) {
    assert.ok(skill.includes(field), field);
  }
  assert.match(skill, /Do not echo the value/);
  assert.match(skill, /\bmerge\b/);
  assert.match(skill, /\breplace\b/);

  assert.match(skill, /^---\n/);
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(frontmatter, "SKILL.md frontmatter");
  const meta = YAML.parse(frontmatter[1]);
  assert.equal(meta.name, "botfile-import");
  assert.equal(meta.name, path.basename(path.dirname(path.join(root, rel))));
  assert.match(meta.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(meta.name.length <= 64);
  assert.equal(typeof meta.description, "string");
  assert.ok(meta.description.length >= 1 && meta.description.length <= 1024);
  assert.match(meta.description, /Use when/);
  assert.equal(typeof meta.compatibility, "string");
  assert.ok(meta.compatibility.length <= 500);
  assert.equal(meta.license, "MIT");
  for (const [key, value] of Object.entries(meta.metadata)) {
    assert.equal(typeof key, "string");
    assert.equal(typeof value, "string", `${key} must be a string`);
  }

  const exportHeading = "## Generate a Botfile from your Grok Bot";
  const importHeading = "## Import a Botfile into your Grok Bot";
  const syncHeading = "## Keep a Botfile in sync";
  const quick = "## Quick start";
  assert.ok(readme.indexOf(exportHeading) < readme.indexOf(importHeading));
  assert.ok(readme.indexOf(importHeading) < readme.indexOf(syncHeading));
  assert.ok(readme.indexOf(syncHeading) < readme.indexOf(quick));
  assert.ok(readme.includes("](skills/botfile-import/SKILL.md)"));

  const section = readme.slice(readme.indexOf(importHeading), readme.indexOf(syncHeading));
  const paste = section.match(/```text\n([\s\S]*?)```/);
  assert.ok(paste, "copy-paste import prompt");
  assert.equal(paste[1].includes(rawSkillUrl), true);
  assert.match(paste[1], /validat/i);
  assert.match(paste[1], /preview the diff/i);
  assert.match(paste[1], /ask before applying/i);
  const lines = paste[1].trim().split("\n");
  assert.ok(lines.length <= 3, "copy-paste prompt stays a couple of sentences");
  assert.equal(lines.length, 2);
  assert.ok(lines.every((line) => line.endsWith(".")));

  const generate = readme.slice(readme.indexOf(exportHeading), readme.indexOf(quick));
  const first = generate.match(/```text\n([\s\S]*?)```/);
  assert.ok(first, "export prompt stays first so the site build can extract it");
  assert.ok(first[1].includes("skills/botfile-export/SKILL.md"));
  assert.equal(first[1].includes("skills/botfile-import/SKILL.md"), false);

  const layout = readme.slice(readme.indexOf("## Layout"));
  const block = layout.match(/```text\n([\s\S]*?)```/);
  assert.ok(block, "layout tree");
  assert.match(block[1], /skills\/botfile-import\/SKILL\.md\s+portable Agent Skill/);

  for (const marker of SECRET_MARKERS) {
    assert.equal(marker.test(skill), false, `${rel} matched ${marker}`);
  }
});

test("the built landing page includes the README copy-paste prompt", () => {
  const out = mkdtempSync(path.join(tmpdir(), "botfile-site-"));
  try {
    execFileSync(process.execPath, [path.join(root, "scripts/build-site.mjs"), out], { stdio: "pipe" });
    const html = readFileSync(path.join(out, "index.html"), "utf8");
    const readme = readText("README.md");
    const heading = "## Generate a Botfile from your Grok Bot";
    const quick = "## Quick start";
    const generate = readme.slice(readme.indexOf(heading), readme.indexOf(quick));
    const paste = generate.match(/```text\n([\s\S]*?)```/);
    assert.ok(paste, "README copy-paste prompt");
    const prompt = paste[1].replace(/\n$/, "");
    const escaped = prompt.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const block = html.match(/<code id="export-prompt">([\s\S]*?)<\/code>/);
    assert.ok(block, "built site copy-paste prompt");
    assert.equal(block[1], escaped);
    assert.equal(html.includes("{{EXPORT_PROMPT}}"), false);
    assert.ok(prompt.includes("https://raw.githubusercontent.com/wazootech/botfile/main/skills/botfile-export/SKILL.md"));
    assert.ok(html.indexOf('id="export"') < html.indexOf('id="start"'), "prompt is above the rest of the page");
    assert.match(html, /<button type="button" class="button primary" id="copy-prompt">Copy<\/button>/);
    assert.match(html, /copyButton\.textContent = "Copied"/);
    assert.match(
      html,
      /href="https:\/\/github\.com\/wazootech\/botfile\/blob\/main\/skills\/botfile-export\/SKILL\.md"/,
    );
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

const profileHandle = (handle, botfileVersion = "1.2") => ({
  botfileVersion,
  profile: { id: "bot.example.minimal", name: "Minimal", handle },
});

const teammateHandle = (handle) => ({
  botfileVersion: "1.2",
  profile: { id: "bot.example.minimal", name: "Minimal" },
  teammates: [{ id: "peer", name: "Peer", handle }],
});

test("handles accept GitHub App [bot] suffixes and dot-separated handles", () => {
  const longHandle = "a".repeat(39);
  const maxHandle = `${"a".repeat(59)}[bot]`;
  assert.equal(maxHandle.length, 64);
  for (const handle of [
    "harbor",
    "renovate[bot]",
    "dependabot[bot]",
    "github-actions[bot]",
    "example-app[bot]",
    "bot.example.com",
    longHandle,
    "a".repeat(64),
    maxHandle,
  ]) {
    assert.equal(validate(profileHandle(handle)), true, `profile ${handle}
${errorText(validate)}`);
    assert.equal(validate(teammateHandle(handle)), true, `teammate ${handle}
${errorText(validate)}`);
  }
  // Older document versions stay valid, and the wider handle is accepted on them too.
  assert.equal(validate(profileHandle("renovate[bot]", "1.1")), true, errorText(validate));
  assert.equal(validate(profileHandle("harbor", "1.0")), true, errorText(validate));
  assert.equal(
    validate({ botfileVersion: "1.2", profile: { id: "bot.example.minimal", name: "Minimal" } }),
    true,
    errorText(validate),
  );
});

test("handles still reject @, whitespace, slashes, query strings, and other brackets", () => {
  for (const handle of [
    "@harbor",
    "harbor bot",
    "harbor\tbot",
    "org/harbor",
    "harbor?tab=1",
    "harbor#top",
    "foo[bar]",
    "foo[bot]x",
    "foo[[bot]]",
    "[bot]",
    "foo[BOT]",
    ".harbor",
    "-harbor",
    "a".repeat(65),
    `${"a".repeat(60)}[bot]`,
  ]) {
    assert.equal(validate(profileHandle(handle)), false, `profile accepted ${JSON.stringify(handle)}`);
    assert.equal(validate(teammateHandle(handle)), false, `teammate accepted ${JSON.stringify(handle)}`);
  }
});

test("profile and teammate identities accept platform accounts", () => {
  const identities = [
    { platform: "github", handle: "example-app[bot]", url: "https://github.com/apps/example-app" },
    { platform: "bluesky", handle: "bot.example.com" },
    { platform: "slack", handle: "harbor" },
    { platform: "discord", handle: "harbor" },
    { platform: "x", handle: "harbor_bot" },
    { platform: "matrix", handle: "harbor" },
    { platform: "custom", handle: "harbor" },
  ];
  const doc = {
    botfileVersion: "1.2",
    profile: { id: "bot.example.minimal", name: "Minimal", handle: "example-app[bot]", identities },
    teammates: [{ id: "peer", name: "Peer", identities: identities.slice(0, 2) }],
  };
  assert.equal(validate(doc), true, errorText(validate));

  const legacy = structuredClone(doc);
  legacy.botfileVersion = "1.1";
  assert.equal(validate(legacy), true, errorText(validate));

  const yaml = YAML.parse(`botfileVersion: "1.2"
profile:
  id: bot.example.minimal
  name: Minimal
  identities:
    - platform: github
      handle: "renovate[bot]"
`);
  assert.equal(yaml.profile.identities[0].handle, "renovate[bot]");
  assert.equal(validate(yaml), true, errorText(validate));
});

test("identities reject unknown keys, secret-bearing URLs, and invalid platforms or handles", () => {
  const withIdentity = (identity, where = "profile") => {
    const doc = {
      botfileVersion: "1.2",
      profile: { id: "bot.example.minimal", name: "Minimal" },
    };
    if (where === "profile") doc.profile.identities = [identity];
    else doc.teammates = [{ id: "peer", name: "Peer", identities: [identity] }];
    return doc;
  };
  const bad = [
    { platform: "github" },
    { handle: "harbor" },
    { platform: "github", handle: "harbor", token: "placeholder" },
    { platform: "github", handle: "harbor", apiKey: "placeholder" },
    { platform: "github", handle: "harbor", url: "https://user:pass@example.com/harbor" },
    { platform: "github", handle: "harbor", url: "https://example.com/harbor?token=placeholder" },
    { platform: "github", handle: "harbor", url: "https://example.com/harbor?api_key=placeholder" },
    { platform: "github", handle: "harbor", url: "ftp://example.com/harbor" },
    { platform: "github", handle: "harbor", url: "example.com/harbor" },
    { platform: "GitHub", handle: "harbor" },
    { platform: "git hub", handle: "harbor" },
    { platform: "", handle: "harbor" },
    { platform: "github", handle: "@harbor" },
    { platform: "github", handle: "harbor bot" },
    { platform: "github", handle: "foo[bar]" },
    { platform: "github", handle: "a".repeat(65) },
  ];
  for (const identity of bad) {
    for (const where of ["profile", "teammate"]) {
      assert.equal(
        validate(withIdentity(identity, where)),
        false,
        `${where} accepted ${JSON.stringify(identity)}`,
      );
    }
  }
  assert.equal(validate(withIdentity({ platform: "github", handle: "renovate[bot]" })), true, errorText(validate));

  const notArray = {
    botfileVersion: "1.2",
    profile: { id: "bot.example.minimal", name: "Minimal", identities: { platform: "github", handle: "harbor" } },
  };
  assert.equal(validate(notArray), false);
});

test("one shared handle definition backs profile, teammate, and identity handles", () => {
  const schema = loadJson("v1/schema.json");
  assert.equal(schema.$defs.handle.pattern, "^[A-Za-z0-9][A-Za-z0-9._-]*(\\[bot\\])?$");
  assert.equal(schema.$defs.handle.maxLength, 64);
  assert.equal(schema.$defs.profile.properties.handle.$ref, "#/$defs/handle");
  assert.equal(schema.$defs.teammate.properties.handle.$ref, "#/$defs/handle");
  assert.equal(schema.$defs.identity.properties.handle.$ref, "#/$defs/handle");
  assert.equal(schema.$defs.identity.properties.url.$ref, "#/$defs/publicUrl");
  assert.deepEqual(schema.$defs.botfileVersion.enum, ["1.0", "1.1", "1.2"]);

  const exportSkill = readText("skills/botfile-export/SKILL.md");
  const importSkill = readText("skills/botfile-import/SKILL.md");
  assert.equal(existsSync(path.join(root, "skills/export-botfile")), false);
  assert.ok(exportSkill.includes("identities"));
  assert.ok(exportSkill.includes(schema.$defs.handle.pattern));
  assert.ok(importSkill.includes("profile.identities"));
  assert.ok(importSkill.includes("teammates[].identities"));
  assert.ok(importSkill.includes(schema.$defs.handle.pattern));
  assert.ok(readText("SPEC.md").includes(schema.$defs.handle.pattern));
});
