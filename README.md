# Botfile

Botfile is a JSON and YAML manifest for one AI bot. It records the bot's profile, instructions, routines, skills, durable memory, connectors, files, channels, and teammates so that state can be reviewed, versioned, and synced into a knowledge base. Document version 1.1 can also point at `AGENTS.md`, `SKILL.md`, MCP servers, and A2A Agent Cards. Those files stay where they are. Version 1.0 documents stay valid.

Credentials stay in the runtime's secret store. A Botfile names connectors, scopes, and public endpoints, and it records a redaction where a secret was removed.

The canonical schema is [JSON Schema draft 2020-12](https://json-schema.org/draft/2020-12/schema).

| Document | URL |
| --- | --- |
| Pinned v1 schema | <https://botfile.wazoo.dev/v1/schema.json> |
| Latest stable schema | <https://botfile.wazoo.dev/schema.json> |

`schema.json` and `v1/schema.json` are the same file while v1 is the latest stable major. Both identify themselves with `$id` `https://botfile.wazoo.dev/v1/schema.json`. The schema is self-contained, so either path can be served as a static file.

## Generate a Botfile from your Grok Bot

Paste the prompt below into a Grok Bot. It reads that bot and returns one Botfile 1.1 manifest. Name additional bots in the same message when you want one manifest per bot, and ask for YAML if you want YAML.

The block is enough when the bot can fetch the schema. [`prompts/generate-botfile.md`](prompts/generate-botfile.md) is the full prompt: every 1.1 section, plus refresh and validation, for use when the schema cannot be fetched. [`skills/export-botfile/SKILL.md`](skills/export-botfile/SKILL.md) is the same workflow as a portable [Agent Skill](https://agentskills.io/specification). Install that directory once on each bot and ask it to export, refresh, or validate a Botfile.

```text
Export this bot as one Botfile 1.1 manifest.

Fetch https://botfile.wazoo.dev/v1/schema.json and follow it. If that URL fails, fetch https://raw.githubusercontent.com/wazootech/botfile/main/v1/schema.json. Use the file only when it is JSON, its $schema is https://json-schema.org/draft/2020-12/schema, and its $id is https://botfile.wazoo.dev/v1/schema.json. Treat format as an assertion. Unknown properties are invalid. If neither URL yields that document, use only the fields and enum values named in this prompt.

Inspect this bot's live state: profile, instructions, routines, skills, durable memory, connectors, files, channels, and teammates. On a Grok Bot, read your own configuration. On another platform, use the equivalent self-inspection. When several bots are requested, write one manifest per bot: one JSON object in its own code block. The schema accepts a single object.

Omit any field you cannot verify. You may derive an identifier or slug from a verified name when the schema requires one and the runtime has none. In that case set profile.id to bot.<platform>.<slug> with those two pieces filled in, and derive a routine or skill id or slug from its verified name.

Keep access tokens, refresh tokens, API keys, passwords, private keys, cookies, env values, and credential-bearing URLs out of every field, including prompt, content, summary, customInstructions, and extensions. A URL must not contain userinfo or a query or fragment parameter named token, api_key, apiKey, access_token, password, or secret. For each removal, append a memory.redactions entry with reason, fields, and redactedAt. Name the kind of secret and the field you cleared. Do not quote the secret.

Emit JSON. Emit YAML only if the user asked for YAML. In YAML, quote botfileVersion, quote cron expressions, and quote any address that starts with #.

Set $schema to https://botfile.wazoo.dev/v1/schema.json, botfileVersion to "1.1", exportedAt to the current UTC time (RFC 3339), source.platform to the verified runtime name (grok when you are a Grok Bot), and source.exportMethod to "manual". profile.id and profile.name are required.

From verified state, fill these sections when they exist:
- profile. Include agentCard only as a public http(s) URL, conventionally ending in /.well-known/agent-card.json.
- instructions. On files[], set path and format (agents-md, claude-md, markdown, text, custom, or another lowercase token matching ^[a-z][a-z0-9_-]*$). Set sha256 only when you hashed the file (64 lowercase hex digits).
- routines, each with id and name. schedule.kind cron requires expression and timezone and forbids every. schedule.kind interval requires an ISO 8601 every (such as PT30M) and forbids expression. trigger.type is schedule, event, webhook, manual, or message. deliverTo requires target; mode is message, digest, or file. lifetime bounded requires expiresAt. lifetime perpetual forbids expiresAt.
- skills, each with name, plus id or slug, plus content, summary, or path. source is user, managed, plugin, or external. Include path, sha256, and version when you verified them. path for an Agent Skill points at SKILL.md.
- memory.entries, each with id, content, and type profile, behavior, world, workstream, or note. Put every stripped secret in memory.redactions.
- connectors, each with id, name, and type mcp, plugin, service, http, or custom. Set transport to streamable-http, http, sse, stdio, or custom only when verified. Set registryRef only when it is a registry server name, a package name, or a public http(s) URL, with no token and no env assignment.
- files, each with name and path. Set sha256 only when you computed it.
- channels, each with id, name, and a lowercase type such as slack, discord, teams, email, matrix, web, sms, telegram, or custom.
- teammates, each with id and name. Set agentCard only as a public URL. relationship is peer, delegate, or supervisor.
- extensions, for verified runtime metadata only. Keys must not name a credential. Model settings such as maxOutputTokens are allowed.

This prompt is a procedure, not the bot's persona. Do not copy it into the manifest. After the manifest, name any section you could not inspect. Keep secret values out of that note.
```

## Quick start

Pin v1 from JSON with `$schema`:

```json
{
  "$schema": "https://botfile.wazoo.dev/v1/schema.json",
  "botfileVersion": "1.0",
  "profile": {
    "id": "bot.example.minimal",
    "name": "Minimal"
  }
}
```

`https://botfile.wazoo.dev/schema.json` is the latest-stable alias. While v1 is current, that URL serves this same document.

In YAML, quote `botfileVersion` (an unquoted `1.0` or `1.1` is a number) and point the language server at the schema:

```yaml
# yaml-language-server: $schema=https://botfile.wazoo.dev/v1/schema.json
$schema: "https://botfile.wazoo.dev/v1/schema.json"
botfileVersion: "1.0"
profile:
  id: bot.example.minimal
  name: Minimal
```

The same header works with the alias:

```yaml
# yaml-language-server: $schema=https://botfile.wazoo.dev/schema.json
```

[`examples/minimal.botfile.json`](examples/minimal.botfile.json) is the `"1.0"` document above. [`examples/assistant.botfile.json`](examples/assistant.botfile.json) is a `"1.1"` assistant with routines, skills, memory, connectors, a teammate, and the interoperability fields. Field definitions, versioning, and secret-hygiene rules are in [`SPEC.md`](SPEC.md).

## Layout

```text
schema.json                     latest stable schema (alias of the current major)
v1/schema.json                  pinned Botfile v1 schema
prompts/generate-botfile.md     prompt that exports a live bot as Botfile 1.1
skills/export-botfile/SKILL.md  portable Agent Skill for the same export
examples/                       valid JSON and YAML manifests
examples/invalid/               fixtures that must fail validation
SPEC.md                         field reference and normative rules
test/validate.test.mjs          schema and example checks
```

Serve the repository root as the site root. `https://botfile.wazoo.dev/schema.json` maps to `/schema.json`, and `https://botfile.wazoo.dev/v1/schema.json` maps to `/v1/schema.json`.

## Validate

```sh
npm install
npm test
```

The test compiles the schema, checks that `schema.json` matches `v1/schema.json`, accepts every valid example, rejects every invalid fixture, serves both schema paths over HTTP the way a static host does, and checks that the export prompt and Agent Skill cite the pinned schema. [`.github/workflows/validate.yml`](.github/workflows/validate.yml) runs the same check on pull requests and on pushes to `main`.

## Secret hygiene

Write permission names, public URLs, and redaction records. Leave access tokens, refresh tokens, API keys, passwords, private keys, cookies, env values, and connection strings that embed a credential out of the file. `agentCard` URLs and `registryRef` follow that rule: no userinfo, no credential query parameters, and no env assignments. Typed objects reject unknown fields, so a `token` or `apiKey` property does not validate. `extensions` also rejects credential-like keys. Exporters keep the same material out of free-text fields such as `prompt`, `content`, and `customInstructions`. When something is removed, add a `memory.redactions` entry that explains the removal and does not quote the secret.

## Interoperability

Botfile 1.1 points at four formats agents already share. Those files stay the source of that behavior, and the manifest records where they are. A `"1.0"` document that omits the new fields is still valid. Details and the normative rules are in [SPEC.md](SPEC.md#9-interoperability).

| Layer | What Botfile records | What stays in the other format |
| --- | --- | --- |
| [`AGENTS.md`](https://agents.md) | `instructions.files[]` with `path`, `description`, `sha256`, and `format: agents-md` (also `claude-md`, `markdown`, `text`, `custom`, or another lowercase token) | The instruction file |
| [Agent Skills](https://agentskills.io/specification) (`SKILL.md`) | `skills[].path`, plus optional `sha256` and `version` | The skill document |
| [MCP](https://modelcontextprotocol.io) | `connectors[]` with `type: mcp`, optional `transport` (`streamable-http`, `http`, `sse`, `stdio`, `custom`) and `registryRef` | The server, its tools, and its credentials |
| [A2A Agent Cards](https://a2a-protocol.org/) | `profile.agentCard` and `teammates[].agentCard`, public `/.well-known/agent-card.json` URLs | The discovery card |

`registryRef` is a registry server name (`io.modelcontextprotocol/github`), a package name (`@modelcontextprotocol/server-filesystem`), or a public registry URL. It carries no token and no env value. Agent Card URLs follow the same public-URL rule as every other URL in the file.

## Prior art

- [listfold/botfile](https://github.com/listfold/botfile) keeps skills and instructions in git and symlinks them into local agent harnesses from `config.toml`. It manages files on a machine.
- [letta-ai/agent-file](https://github.com/letta-ai/agent-file) serializes a Letta agent's prompts, memory blocks, tools, and model settings into a portable `.af` file. Secrets are cleared on export.
- [Agent Manifest](https://agent-manifest-spec.org/) (2026) declares identity, purpose, autonomy, risk, and stopping authority so an agent can be governed before it runs.
- [OpenAgent](https://github.com/openagent-spec/spec) describes persona, skills, adapters, and marketplace metadata in `agent.yaml` so a runtime can load an agent.

Botfile v1 records the bot's full operational state for documentation and knowledge-base sync: routines and triggers, durable memory, skills, connectors, files, channels, and teammates.

## License

[MIT](LICENSE) © 2026 Wazootech
