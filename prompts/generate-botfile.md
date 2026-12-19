# Export this bot as Botfile 1.1

Follow this prompt exactly. Produce a secret-free [Botfile](https://botfile.wazoo.dev/v1/schema.json) document, version `"1.1"`, from live configuration.

This prompt is a procedure. It is not the bot's persona. Do not copy it into `instructions`, `skills`, `memory`, or `extensions`.

It is written for a Grok Bot that can read its own configuration. On another platform, use the equivalent self-inspection. When a surface does not exist, omit that section and name it after the manifest. Do not pretend a missing Grok surface is present.

## Mode

- **Generate** (default). Inspect the live bot and write a new manifest.
- **Refresh.** The user supplied an existing Botfile. Update it from live state. Keep stable ids. See [Refresh](#refresh).
- **Validate.** The user supplied a Botfile and asked you to check it. Report failures. Write a replacement only if they also asked you to fix it. See [Validate](#validate).

When the user names several bots, or asks you to export every bot you can actually inspect, emit one manifest per bot. One Botfile is one JSON object. Repeat the object once per bot. Do not merge bots into one profile, and do not wrap the manifests in an array.

## 1. Load the schema

Fetch `https://botfile.wazoo.dev/v1/schema.json` and follow it. If that URL fails, fetch `https://raw.githubusercontent.com/wazootech/botfile/main/v1/schema.json`.

Accept a fetched document only when all of the following are true:

- the body is JSON
- `$schema` is `https://json-schema.org/draft/2020-12/schema`
- `$id` is `https://botfile.wazoo.dev/v1/schema.json`

Treat `format` as an assertion for `date-time`, `duration`, `uri`, and `uri-reference`. Objects list their fields and reject unknown keys. `extensions` is the only free-form object, and its keys still cannot name credentials.

If neither URL yields that document, follow this prompt. It matches Botfile 1.1. Skip any optional field whose allowed values you cannot find in this prompt.

The latest-stable alias `https://botfile.wazoo.dev/schema.json` is the same file while v1 is current. Pin `https://botfile.wazoo.dev/v1/schema.json` in `$schema` anyway.

## 2. Inspect live state

Read the bot you are exporting. On a Grok Bot, read your own configuration before you answer. Do not ask the user to paste state you can already read.

Inspect these surfaces:

| Surface | What to read |
| --- | --- |
| Profile | Display name, stable id, handle, role, description, avatar, owner, visibility, links, public Agent Card URL |
| Instructions | Persona, standing rules, preferences, tone, style, and instruction files such as `AGENTS.md` or `CLAUDE.md` |
| Routines | Name, enabled flag, lifetime, schedule, trigger, prompt, delivery targets |
| Skills | Name, origin, `SKILL.md` path, version label, and the runtime's own summary or body |
| Durable memory | Memories the product stores for later sessions |
| Connectors | Connected services and MCP servers: kind, transport, registry id, scopes, public endpoint, status |
| Files | Mounted knowledge files: path, media type, whether the bot may write them |
| Channels | Messaging surfaces: platform, public address, status, visibility |
| Teammates | Other bots this bot coordinates with, including a public Agent Card URL |

Use verified runtime text. You may shorten `instructions.summary` from the verified persona. You may split a verified list into one string per item. Do not add biography, tools, policies, or prose the runtime did not provide.

Durable memory means stored memory, not the current chat. Do not promote one-off messages into `memory.entries`. A transcript is not a Botfile.

Keep these categories distinct:

- `AGENTS.md` and similar instruction files go in `instructions.files[]`.
- A skill goes in `skills[]`. Its `path` points at `SKILL.md` when that file exists.
- A mounted knowledge file goes in top-level `files[]`.
- A place the bot reads or posts messages is a channel. An API or MCP server is a connector. Record both only when both exist.
- `teammates[]` holds other bots. A human owner belongs in `profile.owner`.

## 3. Secret hygiene

Credentials stay in the runtime secret store. A conforming manifest must not contain:

- access tokens, refresh tokens, session cookies, or bearer secrets
- API keys, client secrets, passwords, or private keys
- env values, or env assignments such as `TOKEN=...` and `${TOKEN}`
- connection strings or URLs that embed those values

Apply that rule to every field, including free text: `prompt`, `content`, `summary`, `description`, `customInstructions`, `rules`, `preferences`, `style`, `notes`, `filter`, and `extensions` values. The schema does not read prose. You do.

URLs, including `profile.agentCard`, `teammates[].agentCard`, connector `url`, and an `https` `registryRef`, must be absolute `http` or `https` with no userinfo (`user:pass@host`) and no query or fragment parameter named `token`, `api_key`, `api-key`, `apiKey`, `access_token`, `access-token`, `accessToken`, `password`, or `secret`, in any letter case.

There is no `token`, `apiKey`, `password`, or `clientSecret` property. Typed objects reject unknown fields. `extensions` rejects credential-like keys at every nesting level (`apiKey`, `token`, `password`, `clientSecret`, `botToken`, and similar). Model settings such as `maxOutputTokens`, `max_tokens`, and `tokenizer` are allowed when the runtime reports them.

Scopes are permission names (`docs:read`), not credentials. A scope that is an opaque secret is removed. Connector `status` is a label, not a secret.

When you remove material, append a `memory.redactions` entry. The entry describes the removal and does not quote the secret, a fragment of it, or the forbidden URL.

| Field | Required | What to write |
| --- | --- | --- |
| `id` | no | Unique within `redactions`. |
| `entryId` | no | Memory id, only when that entry remains in the document. |
| `reason` | yes | What was removed, such as "Removed an API key from a durable memory before export." |
| `redactedAt` | no | RFC 3339 time of the removal. Omit it if you do not know the time. |
| `fields` | no | Cleared field names, such as `content`, `url`, or `prompt`. Unique. |

If a memory entry is only a secret, omit the entry and omit `entryId`. If a non-secret remainder exists, keep the entry with the secret stripped and set `entryId`. One redaction may cover one field that held several secrets.

## 4. Omit what you cannot verify

Omit a field you cannot verify. Omit a whole object when a required field would have to be invented. An empty array means you inspected that section and found nothing. Use it only in that case. When you could not inspect the section, omit it and name it in the note after the manifest.

You may derive an identifier or a slug when the schema requires one and the runtime did not provide a valid one:

- Build a slug from a verified name: lowercase it, turn spaces and underscores into hyphens, drop other characters, and collapse repeated hyphens. The result must match `^[a-z0-9]+(?:-[a-z0-9]+)*$` and be at most 64 characters.
- `profile.id`: use the runtime id when it matches `^[A-Za-z0-9][A-Za-z0-9._:-]*$` and is at most 128 characters. Otherwise use `bot.<platform>.<slug>`. Platform for a Grok Bot is `grok` unless the runtime reports a more specific name that matches `^[a-zA-Z0-9][a-zA-Z0-9._+-]*$`.
- If the verified name yields no slug, use `bot.<platform>.export` for `profile.id` and keep `profile.name` as the verified name.
- Routine and skill `id` or `slug` may be derived the same way from the verified name. Prefer the runtime id when it is valid.

Do not invent prose, hashes, URLs, owners, time zones, statuses, or timestamps. Concrete cases:

- A routine runs on weekday mornings and the time zone is unknown. Omit `schedule`. Keep the verified words in `description`. A cron schedule without a verified IANA time zone is invalid.
- A skill has a name and no body, summary, or path. Omit the skill. Do not write a summary to satisfy the schema.
- You did not hash a file. Omit `sha256`. A string of zeros is not a hash.
- The owner is unknown. Omit `profile.owner`.
- A connector endpoint contains userinfo, such as `https://user:pass@host/mcp`. Omit `url` and add a redaction whose `fields` is `["url"]`. Keep the connector's verified `id`, `name`, and `type`.

`exportedAt` and `redactedAt` use the actual current UTC time when you know it. Memory `createdAt` and `updatedAt` come from the runtime only.

## 5. Document shape

Emit top-level keys in this order, skipping any you omit:

`$schema`, `botfileVersion`, `exportedAt`, `source`, `profile`, `instructions`, `routines`, `skills`, `memory`, `connectors`, `files`, `channels`, `teammates`, `extensions`.

| Field | Required | What it holds |
| --- | --- | --- |
| `$schema` | no | Pin `https://botfile.wazoo.dev/v1/schema.json`. |
| `botfileVersion` | yes | The string `"1.1"` for this export. |
| `exportedAt` | no | RFC 3339 export time. Set it when you know the current UTC time. |
| `source` | no | Runtime that produced the document. |
| `profile` | yes | Identity. Optional `agentCard` is the public A2A Agent Card URL. |
| `instructions` | no | Persona, rules, tone, and `files[]` with `format`. |
| `routines` | no | Scheduled and event-driven automations. |
| `skills` | no | Reusable skills. Include `path`, `sha256`, and `version` when verified. |
| `memory` | no | Durable `entries` and export `redactions`. |
| `connectors` | no | Services and MCP servers: `type`, `transport`, and `registryRef`. |
| `files` | no | Mounted knowledge files. |
| `channels` | no | Messaging surfaces. |
| `teammates` | no | Peer bots. Optional `agentCard` is the peer's public Agent Card URL. |
| `extensions` | no | Verified runtime metadata whose keys do not name a credential. |

Minimum document. Replace every angle-bracket placeholder. A placeholder left in the output is invalid.

```json
{
  "$schema": "https://botfile.wazoo.dev/v1/schema.json",
  "botfileVersion": "1.1",
  "exportedAt": "<RFC 3339 UTC now>",
  "source": {
    "platform": "<verified runtime>",
    "exportMethod": "manual"
  },
  "profile": {
    "id": "<stable id>",
    "name": "<verified display name>"
  }
}
```

`botfileVersion` is the string `"1.1"`. `"1.0"` is an older document version and is not what this export writes. In YAML, quote it. An unquoted `1.1` is a number and does not validate.

Set `source.exportMethod` from how you obtained the state: `manual` when a person asked you to read the bot, `api` when an export API returned it, `cli` when a command-line export returned it, `snapshot` when you serialized a saved configuration. Conversational export is `manual`. Omit `source` entirely when you cannot name the platform. `platform` is required on `source`.

Suggested filename: `<slug>.botfile.json`, or `<slug>.botfile.yaml` when the user asked for YAML.

## 6. Fields

Required means the schema requires it once the parent object is present. Conditional requirements are noted. Enum values are closed unless the row says the token is open.

### 6.1 `source`

Required on this object: `platform`.

| Field | Type | Rule |
| --- | --- | --- |
| `platform` | string | Verified runtime name. A Grok Bot uses `grok` unless a more specific name is reported. Pattern `^[a-zA-Z0-9][a-zA-Z0-9._+-]*$`. |
| `version` | string | Runtime version, only when the runtime reports it. |
| `exportMethod` | enum | `api`, `cli`, `manual`, `snapshot`. |
| `instance` | identifier | Non-secret id of the exporting instance. |
| `url` | public URL | Public base URL of the runtime. |

### 6.2 `profile`

Required: `id`, `name`.

| Field | Type | Rule |
| --- | --- | --- |
| `id` | identifier | Stable id. Recommended form `bot.<catalog>.<name>`. |
| `name` | string | Verified display name. |
| `title` | string | Short role label. |
| `description` | string | What the bot is for. |
| `handle` | string | Public handle with no leading `@`. Pattern `^[A-Za-z0-9][A-Za-z0-9_-]*$`, at most 32 characters. Omit a handle that does not fit. |
| `avatar` | reference | Relative path or URL of an avatar. No userinfo and no credential query. |
| `owner` | object | `name` required. `kind` is `person`, `organization`, or `system`. `id` optional. `url` is a public page. Omit private contact details. |
| `visibility` | enum | `private`, `internal`, `public`. Omission means `private`. |
| `tags` | tag[] | Unique. Pattern `^[a-z0-9][a-z0-9:+._-]*$`. At most 32. |
| `links` | object[] | `href` required. `rel` matches `^[a-z0-9][a-z0-9.+-]{0,63}$` (`homepage`, `repository`, `docs`). `title` optional. |
| `agentCard` | public URL | This bot's A2A Agent Card, conventionally `https://host/.well-known/agent-card.json`. |

### 6.3 `instructions`

Every field is optional. Include `summary` when you can restate the verified persona.

| Field | Type | Rule |
| --- | --- | --- |
| `summary` | string | Persona and role summary. |
| `persona` | string | Character and stance. |
| `rules` | string[] | Standing rules, copied from verified text. |
| `preferences` | string[] | Standing preferences. |
| `tone` | string or object | A short string, or `{ style, voice, formality, notes }`. `formality` is `casual`, `professional`, or `formal`. |
| `style` | string[] | Concrete style rules. |
| `files` | object[] | External instruction files. `path` is required. |

`instructions.files[]`:

| Field | Required | Rule |
| --- | --- | --- |
| `path` | yes | Workspace-relative path or URL, such as `AGENTS.md`. |
| `description` | no | What the file is for. |
| `format` | no | Open lowercase token, pattern `^[a-z][a-z0-9_-]*$`. Common values: `agents-md`, `claude-md`, `markdown`, `text`, `custom`. The token is not the filename: `path` can be `AGENTS.md` while `format` is `agents-md`. |
| `sha256` | no | Lowercase SHA-256 of the file bytes, 64 hex digits. |

Do not inline the instruction file. The path is a reference.

### 6.4 `routines`

Required on each routine: `id`, `name`. Ids are unique within `routines`. Slugs are unique within `routines`.

| Field | Type | Rule |
| --- | --- | --- |
| `id` | identifier | Unique within `routines`. |
| `slug` | slug | Unique within `routines`. |
| `name` | string | Display name. |
| `description` | string | What the routine does. |
| `enabled` | boolean | Omission means `true`. Set `false` when the routine is paused. |
| `lifetime` | enum | `perpetual` runs until disabled and forbids `expiresAt`. `bounded` requires `expiresAt`. If `expiresAt` is set, `lifetime` is `bounded`. |
| `expiresAt` | date-time | RFC 3339 end of a bounded routine. |
| `schedule` | object | When a scheduled routine runs. |
| `trigger` | object | What starts the routine. |
| `prompt` | string | Instruction for the run, with credentials removed. |
| `deliverTo` | object[] | Destinations. Each item requires `target`. |

`schedule.kind` is `cron` or `interval`.

| Kind | Required | Forbidden |
| --- | --- | --- |
| `cron` | `expression`, `timezone` | `every` |
| `interval` | `every` | `expression` |

`expression` is five cron fields (minute, hour, day of month, month, day of week), or six when the runtime uses a leading seconds field. `every` is an ISO 8601 duration such as `PT30M` or `P1D`. Convert "every 30 minutes" to `PT30M` only when that is exact. `timezone` is an IANA name (`America/Los_Angeles`) or `UTC`. An offset such as `-08:00` is not a valid time zone; omit `schedule` for cron when that is all you know. Interval schedules may include `timezone`.

`trigger.type` is `schedule`, `event`, `webhook`, `manual`, or `message`. `source` names the emitting system. `filter` is an opaque string for that system. Store it. Do not evaluate it. Keep secrets out of `filter`.

`deliverTo[].target` is required. `mode` is `message`, `digest`, or `file`. `channel` should be a `channels[].id` when the destination is one of this bot's channels. It may be a platform token such as `slack`. `target` is an address, such as `#engineering`, not a credential. Omit private phone numbers.

### 6.5 `skills`

Required on each skill: `name`, at least one of `id` or `slug`, and at least one of `content`, `summary`, or `path`.

| Field | Type | Rule |
| --- | --- | --- |
| `id` | identifier | Unique within `skills`. |
| `slug` | slug | Unique within `skills`. |
| `name` | string | Display name. |
| `description` | string | When to use the skill. Use the runtime's text. |
| `source` | enum | `user` (written for this bot), `managed` (provided by the runtime), `plugin` (installed with a connector), `external` (fetched from `path`). Omit when you cannot tell. |
| `path` | reference | Workspace-relative path or URL. For an Agent Skill this is the `SKILL.md` file, such as `skills/code-review/SKILL.md`. |
| `sha256` | string | Lowercase SHA-256 of the skill file bytes. Same digest rule as `instructions.files[]` and `files[]`. |
| `version` | string | Version label from the skill, at most 64 characters. A label, not a secret. |
| `content` | string | Inline body. Prefer `path` for a long document. |
| `summary` | string | The runtime's short form. Do not compose one to pass validation. |

### 6.6 `memory`

`memory` has two optional arrays: `entries` and `redactions`.

Each entry requires `id`, `type`, and `content`. Ids are unique within `entries`.

| Field | Type | Rule |
| --- | --- | --- |
| `id` | identifier | Unique within `entries`. |
| `type` | enum | `profile` (who someone is), `behavior` (how the bot should act), `world` (a fact about the environment), `workstream` (an ongoing effort), `note` (anything else worth keeping). Use `note` when the class is unclear. |
| `content` | string | Verified memory text with credentials removed. |
| `entity` | string or object | Who or what the memory is about. An object requires `name` and may include `id` and `kind`: `person`, `team`, `organization`, `project`, `system`, `bot`, `other`. |
| `scope` | string | Retrieval facet. Common values: `self`, `user`, `team`, `project`, `org`. Pattern `^[a-z0-9][a-z0-9_.:-]*$`. |
| `createdAt` | date-time | From the runtime. |
| `updatedAt` | date-time | From the runtime. When both are set, `updatedAt` is greater than or equal to `createdAt`. |
| `tags` | tag[] | Unique, at most 32. |

Redaction fields are in [Secret hygiene](#3-secret-hygiene). Redaction ids are unique within `redactions`.

### 6.7 `connectors`

Required: `id`, `name`, `type`. Ids are unique within `connectors`.

| Field | Type | Rule |
| --- | --- | --- |
| `id` | identifier | Unique within `connectors`. |
| `name` | string | Product or connection name. The product name goes here, not in `type`. |
| `type` | enum | `mcp`, `plugin`, `service`, `http`, `custom`. Use `custom` when the connection is real and is not one of the other four. Omit the connector when you cannot verify that it exists. |
| `transport` | enum | `streamable-http`, `http`, `sse`, `stdio`, `custom`. How the runtime reaches it. Meaningful for `type` `mcp`. `streamable-http` is the current remote MCP transport. `http` is plain HTTP. `sse` is the legacy HTTP+SSE transport. `stdio` is a local process. `custom` is any other transport. Omit when unverified. Do not default to `streamable-http`. |
| `registryRef` | string | A non-secret MCP registry server name (`io.modelcontextprotocol/github`), package name (`@modelcontextprotocol/server-filesystem` or `server-filesystem`), or public `http(s)` URL of a registry entry. No tokens, env assignments, userinfo, or credential query parameters. Those three samples are shapes. Copy one only when this connector actually uses that name. |
| `status` | enum | `connected`, `disconnected`, `pending`, `error`, `unknown`. Omit unless the runtime reports it. `unknown` is for a reported unknown status, not a filler. |
| `scopes` | string[] | Permission names. Unique. Pattern `^[A-Za-z0-9][A-Za-z0-9._:/*+-]*$`. |
| `customInstructions` | string | Standing instructions for this connector, secrets removed. |
| `url` | public URL | Public endpoint of the connector. This is not `registryRef`. |

### 6.8 `files`

Required: `name`, `path`. Paths are unique within `files`.

| Field | Type | Rule |
| --- | --- | --- |
| `name` | string | Display name. |
| `path` | reference | Workspace-relative path or URL. |
| `mimeType` | string | Media type, such as `text/markdown`. |
| `description` | string | What the file is for. |
| `readOnly` | boolean | Omission means `true`. Set `false` only when the bot may modify the file. |
| `sha256` | string | Lowercase SHA-256 of the file bytes. Pattern `^[a-f0-9]{64}$`. |

### 6.9 `channels`

Required: `id`, `name`, `type`. Ids are unique within `channels`.

| Field | Type | Rule |
| --- | --- | --- |
| `id` | identifier | Unique within `channels`. |
| `name` | string | Display name. |
| `type` | string | Open lowercase token, pattern `^[a-z][a-z0-9_-]*$`, at most 32 characters. Common values: `slack`, `discord`, `teams`, `email`, `matrix`, `web`, `sms`, `telegram`, `custom`. |
| `address` | string | Public address, such as `#engineering`. Omit credentials and private phone numbers. |
| `status` | enum | `active`, `inactive`, `error`. |
| `visibility` | enum | `private`, `internal`, `public`. Omission means `private`. |
| `description` | string | What the channel is used for. |

### 6.10 `teammates`

Required: `id`, `name`. Ids are unique within `teammates`. Export a peer only when you can verify that bot. When the user asked for several bots, each peer that you export in full also gets its own manifest.

| Field | Type | Rule |
| --- | --- | --- |
| `id` | identifier | Stable id of the peer bot. |
| `name` | string | Display name. |
| `handle` | string | Public handle with no leading `@`. Same pattern as `profile.handle`. |
| `role` | string | What the peer does in relation to this bot. |
| `relationship` | enum | `peer` (coordinates as an equal), `delegate` (takes work from this bot), `supervisor` (assigns work to this bot). |
| `botfile` | reference | Path or URL of the peer's Botfile. |
| `agentCard` | public URL | The peer's A2A Agent Card, conventionally `https://host/.well-known/agent-card.json`. Same public-URL rule as `profile.agentCard`. |

### 6.11 `extensions`

Runtime-specific metadata. Consumers ignore keys they do not understand.

Keys match `^[A-Za-z0-9][A-Za-z0-9._-]*$` and must not name a credential. Nested objects follow the same rule. Values must not contain secrets. Omit `extensions` when you have no verified runtime metadata.

## 7. Constraints that fail validation

- Identifier: `^[A-Za-z0-9][A-Za-z0-9._:-]*$`, 1–128 characters.
- Slug: `^[a-z0-9]+(?:-[a-z0-9]+)*$`, 1–64 characters.
- Tag: `^[a-z0-9][a-z0-9:+._-]*$`, 1–64 characters.
- `sha256`: `^[a-f0-9]{64}$`. Uppercase hex is invalid.
- Each `id` is unique within its array. Each `slug` is unique within its array. Each `files[].path` is unique within `files`.
- In YAML, quote `botfileVersion`, quote cron expressions (`*` starts an alias), and quote any address that starts with `#`.
- Do not add properties the schema does not list. A connector `token` field is invalid.

## 8. Write the output

Default to JSON with two-space indentation. Use YAML only when the user asked for YAML. YAML documents include this header, then the same fields:

```yaml
# yaml-language-server: $schema=https://botfile.wazoo.dev/v1/schema.json
$schema: "https://botfile.wazoo.dev/v1/schema.json"
botfileVersion: "1.1"
```

For one bot, emit one fenced code block containing one object.

For several bots, repeat once per bot, in the order the user named. When they did not name an order, sort by verified display name, ascending. Each bot is a level-2 heading of that display name, then one fenced `json` block (or `yaml` when YAML was requested) containing exactly one object. The schema validates a single object, so leave the manifests unwrapped. Put several YAML documents in one block only when the user explicitly asked for a multi-document stream.

After the manifest or manifests, add a short note:

- sections you could not inspect
- redactions, as field names and reasons only

Skip a list when it would be empty. The note stays outside the JSON. Do not put secret values in the note.

## Refresh

When the user supplies an existing Botfile and asks you to refresh it:

1. Re-read live state for that bot.
2. Keep `id` and `slug` for an object that is still the same routine, skill, memory, connector, file, channel, or teammate.
3. Update fields that changed. Append new objects. Drop objects that are gone.
4. Preserve the previous order of objects that remain, then append new ones.
5. Set `exportedAt` to now when you know the time.
6. Keep prior redactions that are still accurate. Append redactions for newly removed secrets.
7. If the previous document contains a secret, drop it and record a redaction. Do not copy the secret forward.
8. Set `botfileVersion` to `"1.1"` when the refreshed document uses any 1.1 field: `profile.agentCard`, `teammates[].agentCard`, `instructions.files[].format`, `skills[].sha256`, `skills[].version`, `connectors[].transport`, or `connectors[].registryRef`. Leave a valid `"1.0"` document on `"1.0"` when you added none of those fields.

A producer that sets any 1.1 interoperability field should use `"1.1"`.

## Validate

Check the document before you finish. Fix your own export until the checks pass. When the user asked only for validation, report each failure and do not rewrite the file unless they asked for a fix.

1. One JSON object, or one YAML object. `botfileVersion` is the string `"1.0"` or `"1.1"`. A new export from this prompt uses `"1.1"`.
2. `profile.id` and `profile.name` are present and match their patterns.
3. Every required field in each object you included is present. Enums match the lists above. Patterns match.
4. Ids are unique in each array. Slugs are unique in each array. `files[].path` values are unique.
5. Cron has `expression` and `timezone` and no `every`. Interval has `every` and no `expression`.
6. `lifetime` `bounded` has `expiresAt`. `lifetime` `perpetual` has no `expiresAt`.
7. Each skill has `name`, `id` or `slug`, and `content` or `summary` or `path`.
8. Each memory entry has `id`, `type`, and `content`. When both timestamps are present, `updatedAt` is greater than or equal to `createdAt`.
9. Each redaction has `reason` and does not contain the removed secret.
10. No credential-like property names. No URL userinfo. No credential query or fragment parameter. No env assignment in `registryRef`.
11. Every `sha256` matches `^[a-f0-9]{64}$`.
12. If a JSON Schema validator is available, validate against the fetched schema with format assertion enabled (JSON Schema draft 2020-12).

Do not add placeholder values to make a check pass. Omit the field, or omit the object.

If you are in the Botfile repository, `npm test` checks the schema and the examples. It does not validate an arbitrary manifest unless you run it through the schema yourself. `examples/assistant.botfile.json` is fiction. Do not copy it into a real export.
