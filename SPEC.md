# Botfile Specification

Status: stable  
Version: 1.2  
Schema: [JSON Schema draft 2020-12](https://json-schema.org/draft/2020-12/schema)  
Canonical id: `https://botfile.wazoo.dev/v1/schema.json`

Document versions `"1.0"`, `"1.1"`, and `"1.2"` are all valid. `"1.1"` and `"1.2"` add optional fields. They do not invalidate `"1.0"`.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT, and MAY are used as in [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119).

## 1. Purpose

A Botfile describes one AI bot as it is configured. The document is small enough to read, strict enough to validate, and safe enough to commit. Producers use it to export a bot. Reviewers use it to see what the bot will do. Knowledge bases use it as the unit they index.

A Botfile covers:

- who the bot is (`profile`)
- how it should behave (`instructions`)
- what it runs on a schedule or in response to an event (`routines`)
- which skills it can apply (`skills`)
- what it remembers (`memory`)
- which services it is connected to (`connectors`)
- which knowledge files it has mounted (`files`)
- where it can send and receive messages (`channels`)
- which other bots it works with (`teammates`)

The document is an operational snapshot for documentation and sync. A runtime that wants extra fields puts them in `extensions`.

Version 1.1 can also point at instruction files such as `AGENTS.md`, skill files such as `SKILL.md`, MCP servers, and A2A Agent Cards. Those formats remain separate documents. See [section 9](#9-interoperability).

The Agent Skill at [`skills/botfile-export/SKILL.md`](skills/botfile-export/SKILL.md) restates this specification for a bot that is reading its own configuration. This document remains the normative rule.

## 2. Documents

A Botfile is one JSON object. Producers MAY write it as JSON or as [YAML 1.2](https://yaml.org/spec/1.2.2/). A consumer MUST parse YAML with the YAML 1.2 core schema (or a compatible JSON schema) and then validate the resulting value against the JSON Schema.

Recommended filenames:

| Format | Filename |
| --- | --- |
| JSON | `<name>.botfile.json` |
| YAML | `<name>.botfile.yaml` |

JSON documents SHOULD include `$schema`. YAML documents SHOULD include the language-server header and MAY also include `$schema` as a field.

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

```yaml
# yaml-language-server: $schema=https://botfile.wazoo.dev/v1/schema.json
$schema: "https://botfile.wazoo.dev/v1/schema.json"
botfileVersion: "1.0"
profile:
  id: bot.example.minimal
  name: Minimal
```

`botfileVersion` MUST be the string `"1.0"`, `"1.1"`, or `"1.2"`. In YAML, quote it. An unquoted `1.0`, `1.1`, or `1.2` is a number and does not validate.

Quote YAML cron expressions. A bare `*` starts an alias. Quote any address that starts with `#`, such as `"#engineering"`.

Two schema URLs are published:

| URL | Role |
| --- | --- |
| `https://botfile.wazoo.dev/v1/schema.json` | Pinned v1 schema. `$id` is this URL. |
| `https://botfile.wazoo.dev/schema.json` | Latest stable alias. |

While v1 is the latest stable major, the alias file is a byte-for-byte copy of `v1/schema.json` and its `$id` remains `https://botfile.wazoo.dev/v1/schema.json`. Clients that fetch the alias learn which major they received from `$id`. Clients that only need "whatever is stable today" put the alias in `$schema` or in the YAML header.

The schema uses only fragment `$ref`s (`#/$defs/...`). A static file server can host the repository root and serve both URLs with no build step:

- `https://botfile.wazoo.dev/schema.json` → `/schema.json`
- `https://botfile.wazoo.dev/v1/schema.json` → `/v1/schema.json`

Conforming validators MUST treat `format` as an assertion for `date-time`, `duration`, `uri`, and `uri-reference`.

## 3. Versioning

`botfileVersion` is the document version. The path major (`v1`) is the schema generation.

| Change | What happens |
| --- | --- |
| Wording, descriptions, and examples that do not change validation | Edit in place. Leave the `botfileVersion` enum unchanged. |
| New optional fields or new enum values that old documents still pass | Edit `v1/schema.json` in place. Add the new minor to the `botfileVersion` enum. Old `"1.0"` documents remain valid. Copy the file to `schema.json`. |
| Removed fields, type changes, new required fields, or renamed values | Publish `v2/schema.json` with `$id` `https://botfile.wazoo.dev/v2/schema.json`. Point `schema.json` at that major only after v2 is declared stable. |

Unknown properties outside `extensions` fail validation. That is intentional: a typo should not disappear into a free-form bag. Runtime-specific data goes in `extensions`.

`botfileVersion` `"1.1"` and `"1.2"` are minors in the second row. `"1.1"` adds the optional fields in [section 9](#9-interoperability). `"1.2"` accepts GitHub App `[bot]` handles and dot-separated handles, and adds the optional `identities` arrays in [section 9.5](#95-handles-and-identities). `"1.0"` and `"1.1"` stay in the enum, and a document that omits the new fields still validates. The schema accepts the new fields on any version. A producer that sets a 1.1 field SHOULD use `"1.1"` or later, and a producer that sets `identities` or a handle with a dot or a `[bot]` suffix SHOULD use `"1.2"`, so a reader can see which revision the document was written against.

## 4. Secret hygiene

A conforming document MUST NOT contain:

- access tokens, refresh tokens, session cookies, or bearer secrets
- API keys, client secrets, passwords, or private keys
- connection strings or URLs that embed those values (userinfo such as `https://user:pass@host`, or query parameters such as `token`, `api_key`, `password`, or `secret`)
- the removed secret, quoted inside a redaction reason or any other free-text field

The schema enforces the structural half of this rule. Objects list their fields and reject anything else, so `token`, `apiKey`, and `password` cannot appear on a profile, routine, skill, connector, or other typed object. `extensions` rejects property names that denote a credential, including nested objects. Public URL fields reject userinfo and those query names. That includes `profile.agentCard`, `teammates[].agentCard`, `identities[].url`, connector `url`, and an `https` `registryRef`. `connectors[].registryRef` is a registry name, a package name, or that kind of URL. It is not an env assignment (`TOKEN=...`, `${TOKEN}`) and not a token. Model settings such as `maxOutputTokens` and `max_tokens` remain valid extension keys.

The schema does not read prose. A secret pasted into `prompt`, `content`, `summary`, or `customInstructions` is still non-conforming. Exporters MUST remove it and SHOULD append a `memory.redactions` record that names the reason and the cleared fields.

Scopes are permission names (`docs:read`), not credentials. Connector status is a label, not a secret.

## 5. Conformance

A document conforms to Botfile v1 when all of the following hold:

1. It decodes to one JSON object through JSON or YAML 1.2.
2. The object validates against `v1/schema.json`.
3. It satisfies [section 4](#4-secret-hygiene), including free-text fields.
4. Each `id` is unique within its array. Each `slug` is unique within its array. Each `files[].path` is unique within `files`.
5. When a memory entry has both `createdAt` and `updatedAt`, `updatedAt` is greater than or equal to `createdAt`.

A validator in this repository (`npm test`) checks the schema, the alias file, the examples, and the negative fixtures. Secret-free prose remains the exporter's responsibility.

Omitted values:

| Field | Consumers SHOULD treat the omission as |
| --- | --- |
| `profile.visibility` | `private` |
| `channel.visibility` | `private` |
| `routines[].enabled` | `true` |
| `files[].readOnly` | `true` |

## 6. Field reference

Required fields are required by the schema. Conditional requirements are noted in the description.

### 6.1 Top level

| Field | Required | Type | Description |
| --- | --- | --- | --- |
| `$schema` | no | string | Schema URI. Pin the v1 URL, or use the alias for the latest stable major. |
| `botfileVersion` | yes | `"1.0"` \| `"1.1"` \| `"1.2"` | Document version. Quote it in YAML. `"1.1"` adds the optional fields in [section 9](#9-interoperability), and `"1.2"` adds handles and identities ([section 9.5](#95-handles-and-identities)). `"1.0"` and `"1.1"` documents remain valid. |
| `exportedAt` | no | date-time | RFC 3339 export time. Producers that serialize a live bot SHOULD set it. |
| `source` | no | object | Runtime that produced the document. |
| `profile` | yes | object | Identity of the bot. |
| `instructions` | no | object | Persona, rules, preferences, and tone. |
| `routines` | no | array | Scheduled and event-driven automations. |
| `skills` | no | array | Reusable skills and workflows. |
| `memory` | no | object | Durable memories and redaction records. |
| `connectors` | no | array | Connected services, MCP servers, and plugins. |
| `files` | no | array | Mounted knowledge files. |
| `channels` | no | array | Messaging surfaces. |
| `teammates` | no | array | Peer bots. |
| `extensions` | no | object | Runtime-specific metadata. |

### 6.2 `source`

Required: `platform`.

| Field | Type | Description |
| --- | --- | --- |
| `platform` | string | Runtime or product name, such as `lumen-runtime`. |
| `version` | string | Runtime version. |
| `exportMethod` | `api` \| `cli` \| `manual` \| `snapshot` | How the document was produced. |
| `instance` | identifier | Non-secret id of the exporting instance. |
| `url` | public URL | Public base URL of the runtime. |

### 6.3 `profile`

Required: `id`, `name`.

| Field | Type | Description |
| --- | --- | --- |
| `id` | identifier | Stable id. Recommended form: `bot.<catalog>.<name>`. |
| `name` | string | Display name. |
| `title` | string | Short role label. |
| `description` | string | What the bot is for. |
| `handle` | handle | Public handle with no leading `@`. May end in a GitHub App `[bot]` suffix and may contain dots. |
| `avatar` | reference | Relative path or URL of an avatar image. |
| `owner` | object | `name` is required. `kind` is `person`, `organization`, or `system`. `url` is a public page. |
| `visibility` | `private` \| `internal` \| `public` | Who may read this manifest. |
| `tags` | tag[] | Lowercase facets, unique. |
| `links` | object[] | `href` is required. `rel` is a token such as `homepage`, `repository`, or `docs`. |
| `agentCard` | public URL | This bot's [A2A](https://a2a-protocol.org/) Agent Card, conventionally `https://host/.well-known/agent-card.json`. No userinfo and no credential query parameters. |
| `identities` | identity[] | Public accounts this bot uses on other platforms. See [section 9.5](#95-handles-and-identities). |

Identifiers match `^[A-Za-z0-9][A-Za-z0-9._:-]*$` and are at most 128 characters. Handles match `^[A-Za-z0-9][A-Za-z0-9._-]*(\[bot\])?$` and are at most 64 characters. Tags match `^[a-z0-9][a-z0-9:+._-]*$`.

### 6.4 `instructions`

Every field is optional. A useful export includes `summary`.

| Field | Type | Description |
| --- | --- | --- |
| `summary` | string | Persona and role summary. |
| `persona` | string | Character and stance. |
| `rules` | string[] | Standing behavioral rules. |
| `preferences` | string[] | Standing preferences. |
| `tone` | string or object | A short tone string, or `{ style, voice, formality, notes }`. `formality` is `casual`, `professional`, or `formal`. |
| `style` | string[] | Concrete style rules. |
| `files` | object[] | External instruction files. `path` is required. `description`, `format`, and `sha256` are optional. `format` is an open lowercase token. Common values: `agents-md`, `claude-md`, `markdown`, `text`, `custom`. |

### 6.5 `routines`

Required on each routine: `id`, `name`.

| Field | Type | Description |
| --- | --- | --- |
| `id` | identifier | Unique within `routines`. |
| `slug` | slug | Lowercase hyphenated short name, unique within `routines`. |
| `name` | string | Display name. |
| `description` | string | What the routine does. |
| `enabled` | boolean | Whether the runtime should fire it. |
| `lifetime` | `perpetual` \| `bounded` | `perpetual` runs until disabled. `bounded` runs through `expiresAt`. |
| `expiresAt` | date-time | Required when `lifetime` is `bounded`. Forbidden when `lifetime` is `perpetual`. |
| `schedule` | object | When a scheduled routine runs. |
| `trigger` | object | What starts the routine. |
| `prompt` | string | Instruction for the run. |
| `deliverTo` | object[] | Destinations. Each item requires `target` and MAY include `channel` and `mode` (`message`, `digest`, or `file`). |

`schedule.kind` is `cron` or `interval`.

| Kind | Required | Forbidden |
| --- | --- | --- |
| `cron` | `expression`, `timezone` | `every` |
| `interval` | `every` (ISO 8601 duration, such as `PT30M`) | `expression` |

`timezone` is an IANA name (`America/Los_Angeles`) or `UTC`. Interval schedules MAY include it. Cron expressions are five fields (minute, hour, day of month, month, day of week), or six when the runtime accepts a leading seconds field. Quote them in YAML.

`trigger.type` is `schedule`, `event`, `webhook`, `manual`, or `message`. `source` names the emitting system. `filter` is an opaque string for that system. Botfile stores the filter and does not evaluate it.

### 6.6 `skills`

Required on each skill: `name`, plus at least one of `id` or `slug`, plus at least one of `content`, `summary`, or `path`.

| Field | Type | Description |
| --- | --- | --- |
| `id` | identifier | Unique within `skills`. |
| `slug` | slug | Unique within `skills`. |
| `name` | string | Display name. |
| `description` | string | When to use the skill. |
| `source` | `user` \| `managed` \| `plugin` \| `external` | `user` was written for this bot. `managed` comes from the runtime. `plugin` is installed with a connector. `external` is fetched from `path`. |
| `path` | reference | Workspace-relative path or URL of the skill document. For an Agent Skill this SHOULD be the `SKILL.md` file. |
| `sha256` | string | Lowercase hexadecimal SHA-256 of the skill file bytes. Same digest as `instructions.files[]` and `files[]`. |
| `version` | string | Version label for the skill document, such as a `SKILL.md` revision or a package version. |
| `content` | string | Inline body. Prefer `path` for long documents. |
| `summary` | string | Short form used when the body lives elsewhere. |

### 6.7 `memory`

`memory` is an object with `entries` and `redactions`, both optional arrays.

Each entry requires `id`, `type`, and `content`.

| Field | Type | Description |
| --- | --- | --- |
| `id` | identifier | Unique within `entries`. |
| `type` | `profile` \| `behavior` \| `world` \| `workstream` \| `note` | `profile` is who someone is. `behavior` is how the bot should act. `world` is a fact about the environment. `workstream` is an ongoing effort. `note` is anything else worth keeping. |
| `content` | string | Text a knowledge base should index. |
| `entity` | string or object | Who or what the memory is about. An object requires `name` and MAY include `id` and `kind` (`person`, `team`, `organization`, `project`, `system`, `bot`, `other`). |
| `scope` | string | Retrieval facet. Common values: `self`, `user`, `team`, `project`, `org`. |
| `createdAt` | date-time | When the memory was created. |
| `updatedAt` | date-time | When the memory was last updated. |
| `tags` | tag[] | Unique lowercase facets. |

Each redaction requires `reason`.

| Field | Type | Description |
| --- | --- | --- |
| `id` | identifier | Unique within `redactions`. |
| `entryId` | identifier | Entry the redaction applies to, when that entry remains. |
| `reason` | string | Why material was removed. Do not quote the secret. |
| `redactedAt` | date-time | When it was removed. |
| `fields` | string[] | Field names that were cleared, such as `content`. |

### 6.8 `connectors`

Required: `id`, `name`, `type`.

| Field | Type | Description |
| --- | --- | --- |
| `id` | identifier | Unique within `connectors`. |
| `name` | string | Product or connection name, such as `Studio docs`. |
| `type` | `mcp` \| `plugin` \| `service` \| `http` \| `custom` | Kind of connection. The product name belongs in `name`. |
| `transport` | `streamable-http` \| `http` \| `sse` \| `stdio` \| `custom` | How the runtime reaches the connector. Meaningful for `type` `mcp`. `streamable-http` is the current remote MCP transport. `sse` is the legacy HTTP+SSE transport. `stdio` is a local process. |
| `registryRef` | string | Non-secret MCP Registry server name (`io.modelcontextprotocol/github`), package name (`@modelcontextprotocol/server-filesystem`), or public `https` URL of a registry entry. No tokens, env assignments, userinfo, or credential query parameters. |
| `status` | `connected` \| `disconnected` \| `pending` \| `error` \| `unknown` | Last known status. |
| `scopes` | string[] | Permission names, such as `docs:read`. Unique. |
| `customInstructions` | string | Standing instructions for this connector. |
| `url` | public URL | Public endpoint. No userinfo and no credential query parameters. |

There is no field for a token, API key, or client secret. Those values stay in the runtime secret store.

### 6.9 `files`

Required: `name`, `path`.

| Field | Type | Description |
| --- | --- | --- |
| `name` | string | Display name. |
| `path` | reference | Workspace-relative path or URL. Unique within `files`. |
| `mimeType` | string | Media type, such as `text/markdown`. |
| `description` | string | What the file is for. |
| `readOnly` | boolean | Whether the bot may modify the file. |
| `sha256` | string | Lowercase hexadecimal SHA-256 of the file bytes. |

### 6.10 `channels`

Required: `id`, `name`, `type`.

| Field | Type | Description |
| --- | --- | --- |
| `id` | identifier | Unique within `channels`. |
| `name` | string | Display name. |
| `type` | string | Lowercase platform token. Common values: `slack`, `discord`, `teams`, `email`, `matrix`, `web`, `sms`, `telegram`, `custom`. Other lowercase tokens are valid. |
| `address` | string | Public address, such as `#engineering`. |
| `status` | `active` \| `inactive` \| `error` | Whether the bot currently uses the channel. |
| `visibility` | `private` \| `internal` \| `public` | Who can see traffic. |
| `description` | string | What the channel is used for. |

`deliverTo[].channel` SHOULD use a `channels[].id` when the destination is one of this bot's channels.

### 6.11 `teammates`

Required: `id`, `name`.

| Field | Type | Description |
| --- | --- | --- |
| `id` | identifier | Stable id of the peer bot. Unique within `teammates`. |
| `name` | string | Display name. |
| `handle` | handle | Public handle with no leading `@`. May end in a GitHub App `[bot]` suffix and may contain dots. |
| `role` | string | What the peer does in relation to this bot. |
| `relationship` | `peer` \| `delegate` \| `supervisor` | `peer` coordinates as an equal. `delegate` takes work from this bot. `supervisor` assigns work to this bot. |
| `botfile` | reference | Path or URL of the peer's Botfile. |
| `agentCard` | public URL | The peer's A2A Agent Card, conventionally `https://host/.well-known/agent-card.json`. Same public-URL rule as `profile.agentCard`. |
| `identities` | identity[] | Public accounts this peer uses on other platforms. See [section 9.5](#95-handles-and-identities). |

### 6.12 `extensions`

`extensions` is an object. Keys MUST match `^[A-Za-z0-9][A-Za-z0-9._-]*$` and MUST NOT name a credential. The same rule applies to nested objects. Values are JSON scalars, arrays, or objects that follow the same key rule.

Consumers MUST ignore extension keys they do not understand. Producers MUST keep credential values out of extension strings as well as out of extension keys.

### 6.13 References and public URLs

A reference is a workspace-relative path (`skills/code-review/SKILL.md`) or an absolute URL. A public URL is an absolute `http` or `https` URL.

Both forms MUST omit userinfo (`user:pass@host`) and MUST omit query parameters named `token`, `api_key`, `apiKey`, `access_token`, `password`, or `secret`, in any letter case. `profile.agentCard`, `teammates[].agentCard`, and `identities[].url` are public URLs. An `https` `registryRef` is a public URL. A non-URL `registryRef` uses the same prohibition on userinfo, credential query parameters, and env assignments.

## 7. Extensibility

v1 has one extension point: `extensions`. A new shared field is a minor revision of the v1 schema ([section 3](#3-versioning)). A breaking change is a new major with its own directory (`v2/schema.json`).

`channel.type` and `instructions.files[].format` are open lowercase tokens, so a new messaging platform or instruction-file convention does not require a schema change. Closed enums (`memory.type`, `skill.source`, `lifetime`, `connector.type`, `connector.transport`, and the status values) change only with a schema revision. `format` stays open because instruction-file conventions keep appearing. `transport` stays closed: MCP's standard transports, plus `http` and `custom`. A new transport is a schema revision.

## 8. Examples

| File | What it shows |
| --- | --- |
| [`examples/minimal.botfile.json`](examples/minimal.botfile.json) | Required fields only, document version `"1.0"`, in JSON. |
| [`examples/minimal.botfile.yaml`](examples/minimal.botfile.yaml) | The same `"1.0"` document in YAML, with a language-server header. |
| [`examples/assistant.botfile.json`](examples/assistant.botfile.json) | A fictional engineering assistant on `"1.1"`: profile, instructions, routines, skills, memories, connectors, files, a channel, a teammate, and the interoperability fields. |
| [`examples/assistant.botfile.yaml`](examples/assistant.botfile.yaml) | The same `"1.1"` assistant in YAML. |
| [`examples/invalid/`](examples/invalid/) | Documents that must fail: a missing profile, a connector `token` field, and a bounded routine with no `expiresAt`. |

The assistant describes Harbor at the fictional Lumen Workshop. Names, handles, and hosts are examples. The file contains no personal data and no credentials. The redaction entry describes a removed credential and does not include it.

## 9. Interoperability

Botfile records one bot. It does not replace the instruction files, skill documents, tool protocols, or discovery cards that agents already share. Those formats stay the source of the behavior they define. A Botfile points at them, labels them, and keeps the surrounding state (routines, memory, channels, teammates) in the same secret-free document.

Every field in this section is optional. A `"1.0"` document that omits them remains valid. A producer that sets any of them SHOULD set `botfileVersion` to `"1.1"`.

### 9.1 `AGENTS.md` and other instruction files

[`AGENTS.md`](https://agents.md) is a Markdown file of repository instructions for coding agents. `CLAUDE.md` is the Claude Code instruction file. Other projects use their own names. Botfile does not copy those files into the manifest.

`instructions.files[]` references the file. `path` is the location (`AGENTS.md`). `format` tells an exporter which convention it follows. `description` says what the file is for. `sha256` is the lowercase SHA-256 of the file bytes, so a consumer can detect drift without inlining the file.

| `format` | Usual file |
| --- | --- |
| `agents-md` | `AGENTS.md` |
| `claude-md` | `CLAUDE.md` |
| `markdown` | Other Markdown instructions |
| `text` | Plain text |
| `custom` | A project-specific convention |

`format` is an open lowercase token, like `channel.type`. A convention that does not appear in the table is still valid. The token is not the filename: `path` can be `AGENTS.md` while `format` is `agents-md`.

### 9.2 Agent Skills (`SKILL.md`)

An [Agent Skill](https://agentskills.io/specification) is a directory whose instructions live in `SKILL.md`. `skills[]` names that skill for this bot. `path` SHOULD point at the `SKILL.md` file, for example `skills/code-review/SKILL.md`. `summary` or `content` MAY carry a short form for a knowledge base that does not fetch the file. `sha256` is the digest of the skill file, the same lowercase SHA-256 used by `instructions.files[]` and `files[]`. `version` is the skill's own version label.

Botfile does not parse `SKILL.md` front matter and does not become the skill. The skill file remains the skill. The manifest records where it was at export time and which bytes were hashed.

### 9.3 MCP (Model Context Protocol)

[MCP](https://modelcontextprotocol.io) is how a bot calls tools on a server. A connector with `type` `mcp` is one of those servers. The server definition, its tools, and its credentials stay with the runtime and the MCP server. The Botfile records the connection a reviewer can audit.

`transport` says how the runtime reaches it:

| Value | Meaning |
| --- | --- |
| `streamable-http` | Current remote MCP transport (Streamable HTTP). |
| `http` | Plain HTTP. |
| `sse` | Legacy HTTP+SSE transport from MCP `2024-11-05`. |
| `stdio` | Local process on standard streams. |
| `custom` | Another transport the runtime understands. |

`url` is the public endpoint when the server has one. `registryRef` names the server without authenticating to it. It is one of:

- an MCP Registry server name, such as `io.modelcontextprotocol/github`
- a package name, such as `@modelcontextprotocol/server-filesystem` or `server-filesystem`
- an absolute `http` or `https` URL of a registry entry

`registryRef` MUST NOT contain a token, an env assignment (`TOKEN=...` or `${TOKEN}`), userinfo, or a credential query parameter. An `https` value uses the public URL rule. Scopes stay permission names. The credential that authenticates the connection stays in the secret store.

### 9.4 A2A Agent Cards

An [A2A](https://a2a-protocol.org/) Agent Card is the discovery document for an agent. Clients fetch it at `/.well-known/agent-card.json` on the agent's origin.

`profile.agentCard` is the public URL of this bot's card. `teammates[].agentCard` is the public URL of a peer's card. Both are `publicUrl` values: `http` or `https`, no userinfo, and no query parameter named `token`, `api_key`, `apiKey`, `access_token`, `password`, or `secret`.

The card describes how to talk to the agent. The Botfile describes how the bot is configured. Each file MAY link to the other. Neither file embeds the other's credentials.

### 9.5 Handles and identities

Version 1.2 widens `handle` and adds `identities`.

A handle is a public account name with no leading `@`. `profile.handle`, `teammates[].handle`, and `identities[].handle` share one definition: `^[A-Za-z0-9][A-Za-z0-9._-]*(\[bot\])?$`, at most 64 characters. That accepts:

- a plain handle, such as `harbor`
- a GitHub App bot login, such as `renovate[bot]` or `dependabot[bot]`. The `[bot]` suffix is part of the login. `my-app` and `my-app[bot]` are different accounts, so the suffix is kept.
- a dot-separated handle, such as `bot.example.com`

It still rejects a leading `@`, whitespace, slashes, query strings, and any bracket other than a trailing `[bot]`, such as `foo[bar]` or `foo[bot]x`. Handles that were valid in 1.0 and 1.1 stay valid.

`profile.identities[]` and `teammates[].identities[]` list the public accounts a bot or a peer uses on other platforms. `profile.handle` stays the one primary handle. Each identity requires `platform` and `handle`:

| Field | Type | Description |
| --- | --- | --- |
| `platform` | string | Lowercase platform token, the same form as `channel.type`. Common values: `github`, `slack`, `discord`, `x`, `bluesky`, `matrix`, `custom`. Other lowercase tokens are valid. |
| `handle` | handle | The account's handle on that platform, with the same rule as `profile.handle`. |
| `url` | public URL | Public profile URL on that platform. No userinfo and no credential query parameters. |

An identity records a public name, never a credential. Unknown keys are rejected, so `token`, `apiKey`, and `password` cannot appear on an identity.

## 10. Prior art

Botfile sits next to several 2026 formats. Each one solves a different job. The formats in [section 9](#9-interoperability) are documents a Botfile points at. The projects below are not embedded in the schema.

[listfold/botfile](https://github.com/listfold/botfile) is a symlink farm. `config.toml` maps a git source of skills and instructions onto the directories local agent harnesses already read. It manages files on a machine.

[letta-ai/agent-file](https://github.com/letta-ai/agent-file) is a portable `.af` snapshot of a Letta agent: system prompt, memory blocks, tools, model settings, and message history. Secrets are nulled on export. The shape follows Letta's agent model.

[Agent Manifest](https://agent-manifest-spec.org/) is a governance declaration. A v1.0 manifest states identity, purpose, autonomy, risk, forbidden actions, and stopping authority before an agent runs.

[OpenAgent](https://github.com/openagent-spec/spec) is a YAML manifest (`agent.yaml`) of persona, skills, adapters, model requirements, and marketplace metadata so a runtime can load an agent.

Botfile v1 is the operational record used for documentation and knowledge-base sync. It captures routines and triggers, durable memory, skills, connectors, files, channels, and teammates, and it leaves credentials in the secret store.

## 11. Validation

From a checkout:

```sh
npm install
npm test
```

The suite compiles `v1/schema.json` with Ajv's draft 2020-12 entry point (`ajv/dist/2020`) in strict mode and with `ajv-formats`. It checks that `schema.json` is identical, resolves every `$ref`, validates the examples, rejects the invalid fixtures, and serves `/schema.json` and `/v1/schema.json` from a local static file server. It also checks that `"1.0"` documents still validate, that the `"1.1"` interoperability fields accept the values in [section 9](#9-interoperability), and that an `agentCard` URL with credentials or an invalid `sha256` on a skill fails. It checks that [`skills/botfile-export/SKILL.md`](skills/botfile-export/SKILL.md) cites the pinned schema and names the fields and enum values a 1.2 export uses. It checks that [`skills/botfile-import/SKILL.md`](skills/botfile-import/SKILL.md) accepts `"1.0"`, `"1.1"`, and `"1.2"` and documents handles and `identities`. Continuous integration runs the same command on pull requests and on pushes to `main`.
