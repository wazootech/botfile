---
name: botfile-export
description: "Generate, refresh, and validate a secret-free Botfile 1.2 JSON or YAML manifest from a live bot. Use when the user asks to export a Botfile, snapshot a bot, refresh a manifest, or document profile, instructions, routines, skills, memory, connectors, files, channels, or teammates."
license: MIT
compatibility: "Optional network access to fetch https://botfile.wazoo.dev/v1/schema.json. Runs in Grok and in other agents that can read their own configuration."
metadata:
  author: wazootech
  version: "1.0"
---

# Export a Botfile 1.2 manifest

Generate, refresh, or validate one secret-free Botfile per bot. This document is the procedure. It is not the bot's persona. Do not copy it into `instructions`, `skills`, `memory`, or `extensions`.

Follow it whether you loaded the `botfile-export` directory as an Agent Skill or fetched this file from a URL.

- **Fetched from a URL.** The YAML block above this heading is Agent Skill metadata. `name` is `botfile-export`. That metadata describes this procedure. Leave it out of the manifest. Inspect the live bot and write the Botfile in the steps below.
- **Installed as an Agent Skill.** Keep the directory named `botfile-export` so it matches `name`. Run this procedure when asked to export, refresh, or validate a Botfile.

On a Grok Bot, read your own configuration before you answer. On another platform, use the equivalent self-inspection. When a surface does not exist, omit that section and say so. Do not invent a Grok-only feature you cannot see. Do not ask for state you can already read.

## Steps

### 1. Choose the mode and the bots

- **Generate** (default). The user asked for a Botfile and did not supply one to check.
- **Refresh.** The user supplied an existing Botfile and asked to update it. Follow [Refresh](#refresh) after you inspect live state.
- **Validate.** The user supplied a Botfile and asked you to check it. Follow [Validate](#validate). Do not inspect live state unless they also asked you to refresh.

The default subject is the bot following these instructions. When the user names several bots, or asks for every bot you can actually inspect, produce one manifest per bot. Do not merge bots into one `profile`.

### 2. Load the schema

Fetch `https://botfile.wazoo.dev/v1/schema.json`. If that fails, fetch `https://raw.githubusercontent.com/wazootech/botfile/main/v1/schema.json`.

Use a fetched document only when it is JSON, `$schema` is `https://json-schema.org/draft/2020-12/schema`, and `$id` is `https://botfile.wazoo.dev/v1/schema.json`. Treat `format` as an assertion for `date-time`, `duration`, `uri`, and `uri-reference`. Objects list their fields and reject unknown keys. `extensions` is the only free-form object, and its keys still cannot name credentials.

If neither URL yields that document, follow this document and skip optional fields whose allowed values are not listed here. Pin `https://botfile.wazoo.dev/v1/schema.json` in `$schema` either way. The latest-stable alias `https://botfile.wazoo.dev/schema.json` is the same file while v1 is current. Pin the v1 URL anyway.

### 3. Inspect live state

Read only what the runtime actually stores for that bot:

- profile: display name, stable id, handle, role, description, avatar, owner, visibility, links, public Agent Card URL, public accounts on other platforms
- instructions: persona, standing rules, preferences, tone, style, and instruction files such as `AGENTS.md` or `CLAUDE.md`
- routines: name, enabled flag, lifetime, schedule, trigger, prompt, delivery targets
- skills: name, origin, `SKILL.md` path, version label, and the runtime's own summary or body
- durable memory: memories kept for later sessions, not the current chat transcript
- connectors: services and MCP servers, including kind, transport, registry id, scopes, public endpoint, and status
- files: mounted knowledge files, paths, media types, and whether the bot may write them
- channels: messaging surfaces, platform, public address, status, visibility
- teammates: other bots, handle, relationship, a public Botfile or Agent Card URL, and public accounts on other platforms

Use the runtime's text. You may shorten `instructions.summary` from the verified persona, and you may split a verified list into one string per item. Do not add facts.

Keep categories distinct. Instruction files go in `instructions.files[]`. Skills go in `skills[]`. Mounted knowledge files go in `files[]`. A messaging surface is a channel. An API or MCP server is a connector. `teammates[]` holds bots, not human owners (`profile.owner`).

### 4. Map the document

Emit keys in this order, skipping anything you omit: `$schema`, `botfileVersion`, `exportedAt`, `source`, `profile`, `instructions`, `routines`, `skills`, `memory`, `connectors`, `files`, `channels`, `teammates`, `extensions`.

A new export sets `botfileVersion` to the string `"1.2"`. `"1.0"` and `"1.1"` are older document versions and stay valid. In YAML, quote `botfileVersion`. An unquoted `1.2` is a number and does not validate.

Set `exportedAt` to the actual current UTC time, RFC 3339, when you know it. Set `source.platform` to the verified runtime name (`grok` when you are a Grok Bot and no finer name is reported) and `source.exportMethod` to `manual` for a conversational export, `api` for an export API, `cli` for a command-line export, or `snapshot` for a saved configuration. Omit `source` when you cannot name the platform.

`profile.id` and `profile.name` are required. Use a runtime id that matches `^[A-Za-z0-9][A-Za-z0-9._:-]*$` and is at most 128 characters. Otherwise derive `bot.<platform>.<slug>` from the verified name. A slug is the name lowercased, with spaces and underscores turned into hyphens, other characters dropped, and repeated hyphens collapsed. It must match `^[a-z0-9]+(?:-[a-z0-9]+)*$` and be at most 64 characters. If the name yields no slug, use `bot.<platform>.export`. Derive a routine or skill `id` or `slug` the same way when the runtime did not provide a valid one.

Fill the rest from [Field catalog](#field-catalog). Then apply steps 5 and 6.

### 5. Remove secrets

Leave these out of every field, including `prompt`, `content`, `summary`, `description`, `customInstructions`, `rules`, `preferences`, `style`, `notes`, `filter`, and extension values:

- access tokens, refresh tokens, session cookies, bearer secrets
- API keys, client secrets, passwords, private keys
- env values and env assignments (`TOKEN=...`, `${TOKEN}`)
- URLs and connection strings that embed those values

A public URL (`profile.agentCard`, `teammates[].agentCard`, `identities[].url`, connector `url`, an `https` `registryRef`) is `http` or `https` with no userinfo and no query or fragment parameter named `token`, `api_key`, `api-key`, `apiKey`, `access_token`, `access-token`, `accessToken`, `password`, or `secret`, in any letter case.

Do not add `token`, `apiKey`, `password`, or `clientSecret` properties. `extensions` rejects credential-like keys at every level. `maxOutputTokens`, `max_tokens`, and `tokenizer` are model settings and stay when the runtime reports them.

Scopes are permission names such as `docs:read`. An opaque secret stored as a scope is removed.

For each removal, append `memory.redactions` with `reason`, and with `fields` and `redactedAt` when you know them. Set `entryId` only when the memory entry remains. The reason names the kind of secret and the field. It does not quote the secret, a fragment of it, or the forbidden URL. If nothing but the secret was in the entry, omit the entry and omit `entryId`.

### 6. Omit unverified fields

Omit a field you cannot verify. Omit a whole object when a required value would have to be invented. Use an empty array only after you inspected that section and found nothing. When you could not inspect it, omit the key and name the section in the note after the manifest.

Do not invent prose, hashes, URLs, owners, time zones, statuses, or timestamps. In particular:

- Omit `schedule` when a cron has no verified IANA time zone (`America/Los_Angeles` or `UTC`). An offset such as `-08:00` is not a time zone. Keep the verified timing words in `description`.
- Omit a skill when you have no verified `content`, `summary`, or `path`. Do not write a summary to satisfy the schema.
- Omit `sha256` when you did not hash the bytes. The pattern is `^[a-f0-9]{64}$`.
- Omit `profile.owner`, `agentCard`, `registryRef`, `url`, and `status` when they are unknown. `status` `unknown` is only for a status the runtime reported as unknown.
- Memory `createdAt` and `updatedAt` come from the runtime. When both are present, `updatedAt` is greater than or equal to `createdAt`.

These omissions have defaults for readers: `profile.visibility` and `channel.visibility` mean `private`, `routines[].enabled` means `true`, and `files[].readOnly` means `true`. Set a value when you verified it, including when you verified the default and want it explicit.

### 7. Write one manifest per bot

Default to JSON, two-space indentation. Use YAML only when the user asked. A YAML document starts with:

```yaml
# yaml-language-server: $schema=https://botfile.wazoo.dev/v1/schema.json
$schema: "https://botfile.wazoo.dev/v1/schema.json"
botfileVersion: "1.2"
```

In YAML, quote cron expressions and any address that starts with `#`.

One bot is one fenced block containing one object. Several bots are a level-2 heading of the verified display name, then one block each, in the user's order or else by display name ascending. Leave them unwrapped. Suggested filename: `<slug>.botfile.json` or `<slug>.botfile.yaml`.

After the block, list sections you could not inspect and redactions (field names and reasons only). Skip a list that would be empty. Keep secrets out of the note.

### 8. Validate

Run [Validate](#validate) on the document you just wrote. Fix your export until it passes. Omit a field rather than fill it with a placeholder.

## Refresh

1. Re-read live state.
2. Keep `id` and `slug` for an object that is still the same routine, skill, memory, connector, file, channel, or teammate.
3. Update changed fields. Append new objects. Drop objects that are gone. Keep the previous order of objects that remain.
4. Set `exportedAt` to now when you know the time.
5. Keep redactions that are still accurate. Append redactions for newly removed secrets. If the previous file contains a secret, drop it and record a redaction. Do not copy the secret forward.
6. Set `botfileVersion` to `"1.2"` when the document includes `profile.identities`, `teammates[].identities`, or a handle with a dot or a `[bot]` suffix. Otherwise set it to `"1.1"` when the document includes `profile.agentCard`, `teammates[].agentCard`, `instructions.files[].format`, `skills[].sha256`, `skills[].version`, `connectors[].transport`, or `connectors[].registryRef`. Leave a valid `"1.0"` or `"1.1"` document on its version when none of the newer fields were added.

## Validate

Report each failure. Rewrite the document only when the user asked you to fix it, or when you are checking an export you just generated.

1. One JSON object, or one YAML 1.2 object. `botfileVersion` is the string `"1.0"`, `"1.1"`, or `"1.2"`. A generated export uses `"1.2"`.
2. `profile.id` and `profile.name` match their patterns.
3. Every included object has its required fields. Enums and patterns match this document. Omit properties this document does not list.
4. Each `id` is unique in its array. Each `slug` is unique in its array. Each `files[].path` is unique in `files`.
5. Cron has `expression` and `timezone` and no `every`. Interval has an ISO 8601 `every` and no `expression`.
6. `lifetime` `bounded` has `expiresAt`. `lifetime` `perpetual` has no `expiresAt`. An `expiresAt` requires `lifetime` `bounded`.
7. Each skill has `name`, plus `id` or `slug`, plus `content`, `summary`, or `path`.
8. Each memory entry has `id`, `type`, and `content`. Paired timestamps are ordered.
9. Each redaction has `reason` and does not contain the removed value.
10. No credential property names, URL userinfo, credential query or fragment parameters, or env assignments in `registryRef`.
11. Every `sha256` matches `^[a-f0-9]{64}$`.
12. When a JSON Schema validator is available, validate against the fetched draft 2020-12 schema with format assertion on.

## Field catalog

Closed enums are listed in full. `instructions.files[].format` and `channel.type` are open lowercase tokens (`^[a-z][a-z0-9_-]*$`).

### Top level

| Field | Required | Rule |
| --- | --- | --- |
| `$schema` | no | `https://botfile.wazoo.dev/v1/schema.json` |
| `botfileVersion` | yes | String `"1.2"` on a new export. Quote it in YAML. |
| `exportedAt` | no | RFC 3339 UTC. |
| `source` | no | `platform` required when present. `exportMethod`: `api`, `cli`, `manual`, `snapshot`. Optional `version`, `instance`, public `url`. |
| `profile` | yes | Identity. |
| `instructions` | no | Persona and instruction files. |
| `routines` | no | Automations. |
| `skills` | no | Skills, including `path`, `sha256`, and `version`. |
| `memory` | no | `entries` and `redactions`. |
| `connectors` | no | `type`, `transport`, `registryRef`. |
| `files` | no | Knowledge files. |
| `channels` | no | Messaging surfaces. |
| `teammates` | no | Peer bots, optional `agentCard`, and optional `identities`. |
| `extensions` | no | Non-secret runtime metadata. |

### `profile`

Required: `id`, `name`.

| Field | Rule |
| --- | --- |
| `title`, `description` | Verified role label and purpose. |
| `handle` | No leading `@`. Pattern `^[A-Za-z0-9][A-Za-z0-9._-]*(\[bot\])?$`, at most 64 characters. Keep a GitHub App `[bot]` suffix (`renovate[bot]`) and dots (`bot.example.com`). Do not add `@`, spaces, slashes, or other brackets. The same rule applies to `teammates[].handle` and `identities[].handle`. |
| `identities` | Public accounts this bot uses on other platforms. Each item requires `platform` (a lowercase token such as `github`, `slack`, `discord`, `x`, `bluesky`, `matrix`, or `custom`) and `handle`, and may include a public profile `url`. No other keys, and no credentials. Omit accounts you cannot verify. |
| `avatar` | Relative path or public URL. |
| `owner` | `name` required. `kind`: `person`, `organization`, or `system`. Optional `id` and public `url`. No private contact details. |
| `visibility` | `private`, `internal`, or `public`. Omission means `private`. |
| `tags` | Unique. Pattern `^[a-z0-9][a-z0-9:+._-]*$`. At most 32. |
| `links` | `href` required. `rel` matches `^[a-z0-9][a-z0-9.+-]{0,63}$`. Optional `title`. |
| `agentCard` | Public URL of this bot's A2A Agent Card, conventionally `https://host/.well-known/agent-card.json`. |

### `instructions`

| Field | Rule |
| --- | --- |
| `summary`, `persona` | Verified persona. `summary` may be a shorter restatement. |
| `rules`, `preferences`, `style` | Verified lists. |
| `tone` | A string, or `style`, `voice`, `formality`, `notes`. `formality`: `casual`, `professional`, `formal`. |
| `files` | External instruction files. Not copies of the file body. |

`instructions.files[]` requires `path`. Optional `description`, `format`, and `sha256`. Common `format` values are `agents-md`, `claude-md`, `markdown`, `text`, and `custom`. Any other lowercase token is valid. `path` may be `AGENTS.md` while `format` is `agents-md`.

### `routines`

Required: `id`, `name`.

| Field | Rule |
| --- | --- |
| `slug`, `description`, `prompt` | Verified. Keep secrets out of `prompt`. |
| `enabled` | Set `false` when paused. Omission means `true`. |
| `lifetime` | `perpetual` forbids `expiresAt`. `bounded` requires `expiresAt`. |
| `schedule` | `kind` `cron` requires `expression` and `timezone` and forbids `every`. `kind` `interval` requires ISO 8601 `every` (such as `PT30M` or `P1D`) and forbids `expression`. `timezone` may appear on an interval. |
| `trigger` | `type`: `schedule`, `event`, `webhook`, `manual`, `message`. Optional `source` and opaque `filter`. |
| `deliverTo` | `target` required. `mode`: `message`, `digest`, or `file`. `channel` should be a `channels[].id` when the destination is one of this bot's channels. |

Quote cron expressions in YAML. Five fields, or six with a leading seconds field when the runtime uses one.

### `skills`

Required: `name`, plus `id` or `slug`, plus `content`, `summary`, or `path`.

| Field | Rule |
| --- | --- |
| `description` | When to use the skill, from the runtime. |
| `source` | `user`, `managed`, `plugin`, or `external`. Omit when unclear. |
| `path` | Workspace-relative path or URL. For an Agent Skill, the `SKILL.md` file. |
| `sha256` | Lowercase SHA-256 of that file. Same rule as instruction files and `files[]`. |
| `version` | Version label, at most 64 characters. |
| `content`, `summary` | Runtime text. Prefer `path` for a long body. |

`user` was written for this bot. `managed` comes from the runtime. `plugin` is installed with a connector. `external` is fetched from `path`.

### `memory`

Entries require `id`, `type`, and `content`.

`type` is `profile` (who someone is), `behavior` (how the bot should act), `world` (a fact about the environment), `workstream` (an ongoing effort), or `note`. Use `note` when the class is unclear.

`entity` is a string, or an object with required `name` and optional `id` and `kind` (`person`, `team`, `organization`, `project`, `system`, `bot`, `other`). `scope` is commonly `self`, `user`, `team`, `project`, or `org`, matching `^[a-z0-9][a-z0-9_.:-]*$`. `tags` are unique, at most 32.

Redactions require `reason`. Optional `id`, `entryId`, `redactedAt`, and `fields` (unique cleared field names).

### `connectors`

Required: `id`, `name`, `type`.

| Field | Rule |
| --- | --- |
| `type` | `mcp`, `plugin`, `service`, `http`, or `custom`. The product name goes in `name`. Use `custom` only when the connection is real and is not one of the other four. |
| `transport` | `streamable-http`, `http`, `sse`, `stdio`, or `custom`. Meaningful for `mcp`. Do not default to `streamable-http`. `streamable-http` is current remote MCP. `sse` is legacy HTTP+SSE. `stdio` is a local process. |
| `registryRef` | Registry server name (`io.modelcontextprotocol/github`), package name (`@modelcontextprotocol/server-filesystem` or `server-filesystem`), or a public registry URL. Those are shapes. Copy one only when this connector uses that name. No token, env assignment, userinfo, or credential query. |
| `status` | `connected`, `disconnected`, `pending`, `error`, or `unknown`. |
| `scopes` | Unique permission names. Pattern `^[A-Za-z0-9][A-Za-z0-9._:/*+-]*$`. |
| `customInstructions` | Standing instructions, secrets removed. |
| `url` | Public endpoint. Distinct from `registryRef`. |

### `files`

Required: `name`, `path`. Paths are unique. Optional `mimeType` (such as `text/markdown`), `description`, `readOnly`, and `sha256`. Omitted `readOnly` means `true`.

### `channels`

Required: `id`, `name`, `type`. Common `type` values: `slack`, `discord`, `teams`, `email`, `matrix`, `web`, `sms`, `telegram`, `custom`. Other lowercase tokens are valid. At most 32 characters.

Optional `address` (a public address such as `#engineering`, never a private phone number), `status` (`active`, `inactive`, `error`), `visibility` (`private`, `internal`, `public`; omission means `private`), and `description`.

### `teammates`

Required: `id`, `name`. Optional `handle`, `role`, `relationship`, `botfile`, `agentCard`, and `identities`.

`relationship` is `peer` (coordinates as an equal), `delegate` (takes work from this bot), or `supervisor` (assigns work to this bot). `agentCard` is the peer's public Agent Card URL, same rule as `profile.agentCard`. `botfile` is a path or URL of the peer's manifest. `handle` follows the same rule as `profile.handle`, including a `[bot]` suffix. `identities` follows the same rule as `profile.identities`. Exporting a peer's full state is a separate manifest.

### `extensions`

Keys match `^[A-Za-z0-9][A-Za-z0-9._-]*$` and must not name a credential, including nested keys. Values must not contain secrets. Omit the object when you have no verified metadata.

## Edge cases

- A weekday schedule with no verified time zone has no `schedule` object.
- A connector URL with userinfo is omitted, and `memory.redactions[].fields` includes `url`.
- A memory that is only an API key becomes a redaction with no `entryId`.
- When this file is installed as an Agent Skill, list it under `skills` only if you can verify its name and its path or the runtime's summary. A fetch of this URL, done only to write a manifest, leaves this procedure out of `skills`. Omit `sha256` unless you hashed the file. Do not assume the path.
- `examples/assistant.botfile.json` in the Botfile repository is fiction. Do not copy it into an export.
