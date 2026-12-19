import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFileSync, readdirSync, statSync } from "node:fs";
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
