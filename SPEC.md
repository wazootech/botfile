# Botfile Specification

Status: stable  
Version: 1.0  
Schema: [JSON Schema draft 2020-12](https://json-schema.org/draft/2020-12/schema)  
Canonical id: `https://botfile.wazoo.dev/v1/schema.json`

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

`botfileVersion` MUST be the string `"1.0"`. In YAML, quote it. An unquoted `1.0` is a number and does not validate.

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
| Wording, descriptions, and examples that do not change validation | Edit in place. `botfileVersion` stays `"1.0"`. |
| New optional fields or new enum values that old documents still pass | Edit `v1/schema.json` in place. Add the new minor to the `botfileVersion` enum. Old `"1.0"` documents remain valid. Copy the file to `schema.json`. |
| Removed fields, type changes, new required fields, or renamed values | Publish `v2/schema.json` with `$id` `https://botfile.wazoo.dev/v2/schema.json`. Point `schema.json` at that major only after v2 is declared stable. |

Unknown properties outside `extensions` fail validation. That is intentional: a typo should not disappear into a free-form bag. Runtime-specific data goes in `extensions`.

## 4. Secret hygiene

A conforming document MUST NOT contain:

- access tokens, refresh tokens, session cookies, or bearer secrets
- API keys, client secrets, passwords, or private keys
- connection strings or URLs that embed those values (userinfo such as `https://user:pass@host`, or query parameters such as `token`, `api_key`, `password`, or `secret`)
- the removed secret, quoted inside a redaction reason or any other free-text field

The schema enforces the structural half of this rule. Objects list their fields and reject anything else, so `token`, `apiKey`, and `password` cannot appear on a profile, routine, skill, connector, or other typed object. `extensions` rejects property names that denote a credential, including nested objects. Public URL fields reject userinfo and those query names. Model settings such as `maxOutputTokens` and `max_tokens` remain valid extension keys.

The schema does not read prose. A secret pasted into `prompt`, `content`, `summary`, or `customInstructions` is still non-conforming. Exporters MUST remove it and SHOULD append a `memory.redactions` record that names the reason and the cleared fields.

Scopes are permission names (`docs:read`), not credentials. Connector status is a label, not a secret.

## 5. Conformance

A document conforms to Botfile 1.0 when all of the following hold:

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
| `botfileVersion` | yes | `"1.0"` | Document version. Quote it in YAML. |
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
| `handle` | string | Public handle with no leading `@`. |
| `avatar` | reference | Relative path or URL of an avatar image. |
| `owner` | object | `name` is required. `kind` is `person`, `organization`, or `system`. `url` is a public page. |
| `visibility` | `private` \| `internal` \| `public` | Who may read this manifest. |
| `tags` | tag[] | Lowercase facets, unique. |
| `links` | object[] | `href` is required. `rel` is a token such as `homepage`, `repository`, or `docs`. |

Identifiers match `^[A-Za-z0-9][A-Za-z0-9._:-]*$` and are at most 128 characters. Tags match `^[a-z0-9][a-z0-9:+._-]*$`.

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
| `files` | object[] | External instruction files. `path` is required. `description` and `sha256` are optional. |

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
| `path` | reference | Workspace-relative path or URL of the skill document. |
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
| `handle` | string | Public handle with no leading `@`. |
| `role` | string | What the peer does in relation to this bot. |
| `relationship` | `peer` \| `delegate` \| `supervisor` | `peer` coordinates as an equal. `delegate` takes work from this bot. `supervisor` assigns work to this bot. |
| `botfile` | reference | Path or URL of the peer's Botfile. |

### 6.12 `extensions`

`extensions` is an object. Keys MUST match `^[A-Za-z0-9][A-Za-z0-9._-]*$` and MUST NOT name a credential. The same rule applies to nested objects. Values are JSON scalars, arrays, or objects that follow the same key rule.

Consumers MUST ignore extension keys they do not understand. Producers MUST keep credential values out of extension strings as well as out of extension keys.

### 6.13 References and public URLs

A reference is a workspace-relative path (`skills/code-review/SKILL.md`) or an absolute URL. A public URL is an absolute `http` or `https` URL.

Both forms MUST omit userinfo (`user:pass@host`) and MUST omit query parameters named `token`, `api_key`, `apiKey`, `access_token`, `password`, or `secret`, in any letter case.

## 7. Extensibility

v1 has one extension point: `extensions`. A new shared field is a minor revision of the v1 schema ([section 3](#3-versioning)). A breaking change is a new major with its own directory (`v2/schema.json`).

`channel.type` is an open lowercase token so a new messaging platform does not require a schema change. Closed enums (`memory.type`, `skill.source`, `lifetime`, `connector.type`, and the status values) change only with a schema revision.

## 8. Examples

| File | What it shows |
| --- | --- |
| [`examples/minimal.botfile.json`](examples/minimal.botfile.json) | Required fields only, in JSON. |
| [`examples/minimal.botfile.yaml`](examples/minimal.botfile.yaml) | The same document in YAML, with a language-server header. |
| [`examples/assistant.botfile.json`](examples/assistant.botfile.json) | A fictional engineering assistant: profile, instructions, routines, skills, memories, connectors, files, a channel, and a teammate. |
| [`examples/assistant.botfile.yaml`](examples/assistant.botfile.yaml) | The same assistant in YAML. |
| [`examples/invalid/`](examples/invalid/) | Documents that must fail: a missing profile, a connector `token` field, and a bounded routine with no `expiresAt`. |

The assistant describes Harbor at the fictional Lumen Workshop. Names, handles, and hosts are examples. The file contains no personal data and no credentials. The redaction entry describes a removed credential and does not include it.

## 9. Prior art

Botfile sits next to several 2026 formats. Each one solves a different job.

[listfold/botfile](https://github.com/listfold/botfile) is a symlink farm. `config.toml` maps a git source of skills and instructions onto the directories local agent harnesses already read. It manages files on a machine.

[letta-ai/agent-file](https://github.com/letta-ai/agent-file) is a portable `.af` snapshot of a Letta agent: system prompt, memory blocks, tools, model settings, and message history. Secrets are nulled on export. The shape follows Letta's agent model.

[Agent Manifest](https://agent-manifest-spec.org/) is a governance declaration. A v1.0 manifest states identity, purpose, autonomy, risk, forbidden actions, and stopping authority before an agent runs.

[OpenAgent](https://github.com/openagent-spec/spec) is a YAML manifest (`agent.yaml`) of persona, skills, adapters, model requirements, and marketplace metadata so a runtime can load an agent.

Botfile v1 is the operational record used for documentation and knowledge-base sync. It captures routines and triggers, durable memory, skills, connectors, files, channels, and teammates, and it leaves credentials in the secret store.

## 10. Validation

From a checkout:

```sh
npm install
npm test
```

The suite compiles `v1/schema.json` with Ajv's draft 2020-12 entry point (`ajv/dist/2020`) in strict mode and with `ajv-formats`. It checks that `schema.json` is identical, resolves every `$ref`, validates the examples, rejects the invalid fixtures, and serves `/schema.json` and `/v1/schema.json` from a local static file server. Continuous integration runs the same command on pull requests and on pushes to `main`.
