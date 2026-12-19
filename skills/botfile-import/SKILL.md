---
name: botfile-import
description: "Import a Botfile 1.0, 1.1, or 1.2 JSON or YAML manifest into a live bot. Use when the user asks to import a Botfile, apply a manifest, restore a bot from a file, or load profile, instructions, memory, skills, or routines from a Botfile."
license: MIT
compatibility: "Optional network access to fetch https://botfile.wazoo.dev/v1/schema.json and a manifest URL. Runs in Grok and in other agents that can read and update their own configuration."
metadata:
  author: wazootech
  version: "1.0"
---

# Import a Botfile into a live bot

Import one Botfile `"1.0"`, `"1.1"`, or `"1.2"` manifest into the live bot that is following these instructions. The manifest may be JSON or YAML, inline in the conversation, a local file, or a URL. This works on a Grok Bot and on any other Agent Skills runtime that can read and update its own configuration.

This document is the procedure. It is not the bot's persona. Do not copy it into `instructions`, `skills`, `memory`, or `extensions`.

Follow it whether you loaded the `botfile-import` directory as an Agent Skill or fetched this file from a URL.

- **Fetched from a URL.** The YAML block above this heading is Agent Skill metadata. `name` is `botfile-import`. That metadata describes this procedure. Leave it out of the bot. The message that tells you to fetch this file is not permission to write.
- **Installed as an Agent Skill.** Keep the directory named `botfile-import` so it matches `name`. Run this procedure when asked to import, apply, or restore a Botfile.

On a Grok Bot, read and update your own configuration. On another runtime, use the equivalent self-inspection and the runtime's own writes. When a surface does not exist, skip that write and put it in [Manual steps](#manual-steps). Do not invent a control you cannot see. Do not ask for state you can already read. Do not mutate the bot before the user confirms the plan in [Preview and confirm](#5-preview-and-confirm).

## Steps

### 1. Take one manifest

Accept exactly one document for the bot that is running this procedure.

- **Inline.** One JSON object, or one YAML 1.2 document, in the message. A fenced block is the document. Prose around it is not.
- **Local file.** A path the runtime can read, such as `harbor.botfile.json` or `harbor.botfile.yaml`.
- **URL.** An `http` or `https` URL with no userinfo and no query or fragment parameter named `token`, `api_key`, `api-key`, `apiKey`, `access_token`, `access-token`, `accessToken`, `password`, or `secret`, in any letter case. Fetch it without cookies and without an `Authorization` header. If a redirect fails that rule, stop. Do not send credentials to get the file.

`"1.0"`, `"1.1"`, and `"1.2"` are all valid inputs. Do not upgrade a `"1.0"` or `"1.1"` document, and do not require newer fields on an older file. In YAML, `botfileVersion` must be a string. An unquoted `1.0`, `1.1`, or `1.2` is a number. Report that and stop. Do not stringify it and continue.

If the message has several manifests, stop and ask which one to apply. Do not merge them. If the path or URL does not parse to one object, stop. Do not apply a guessed subset. Do not fetch an example from the Botfile repository unless the user gave that URL or path.

`$schema`, `botfileVersion`, `exportedAt`, and `source` describe the document. They are not bot state. Mention `exportedAt` and `source` in the plan when they are present, and do not write them onto the bot.

### 2. Validate before any write

Fetch `https://botfile.wazoo.dev/v1/schema.json`. If that fails, fetch `https://raw.githubusercontent.com/wazootech/botfile/main/v1/schema.json`.

Use a fetched document only when it is JSON, `$schema` is `https://json-schema.org/draft/2020-12/schema`, and `$id` is `https://botfile.wazoo.dev/v1/schema.json`. Treat `format` as an assertion for `date-time`, `duration`, `uri`, and `uri-reference`. The latest-stable alias `https://botfile.wazoo.dev/schema.json` is the same file while v1 is current. Validate against the pinned v1 document anyway, even when the manifest pins the alias or omits `$schema`.

If the manifest's `$schema` is a different URL, say so and still validate against the pinned v1 document.

If neither URL yields that document, stop. Do not apply. A remembered schema is not a substitute.

Then check the parsed object:

1. When a JSON Schema validator is available, validate against the fetched schema with format assertion on. Report every error. Any error stops the import.
2. Always run [Structural checks](#structural-checks), using required fields, enums, and patterns from the fetched schema rather than from memory. Any failure stops the import.
3. Run [Secret scan](#3-scan-for-secrets) even when the schema accepts the document. The schema does not read prose.

Do not repair an invalid document as part of applying it. If validation fails, still give any secret warning you already have, without echoing the value, and stop. If the user asks you to fix the file, edit it in the conversation, validate again, and only then build a plan. Do not drop unknown properties and continue unless they asked for that repair. An unknown property is a failed document.

### 3. Scan for secrets

A Botfile is not a secret store. Before any write, look through every field, including `prompt`, `content`, `summary`, `description`, `customInstructions`, `rules`, `preferences`, `style`, `notes`, `filter`, and extension values, for:

- access tokens, refresh tokens, session cookies, bearer secrets
- API keys, client secrets, passwords, private keys
- env values and env assignments (`TOKEN=...`, `${TOKEN}`)
- URLs and connection strings that embed those values
- a private phone number used where a public address belongs

Also treat these as secret-like, even if a validator was not available: a `token`, `apiKey`, `password`, or `clientSecret` property; a credential-like `extensions` key at any depth; URL userinfo; a query or fragment parameter named in step 1.

Warn the user. Name the field path and the kind of secret, such as `routines[id=routine.weekly].prompt` contains an API key, or `connectors[id=conn.docs].url` contains userinfo. Do not echo the value, a fragment of it, the line that holds it, or the URL that embeds it.

Do not copy that value into the bot, the plan, memory, a skill, a routine, a redaction reason, or a later summary. Drop the field from the working copy. If the object has no remaining purpose, drop the object and say which id you dropped and why, still without the value.

When the scan finds anything, ask whether to continue with those fields omitted or to stop. Wait for an answer before you build the plan. Silence is not an answer. Continuing still requires the apply confirmation in step 5. When the scan finds nothing, go on to the diff. Do not invent a replacement credential.

`memory.redactions` is a record that a secret was already removed. It is not the secret. Surface every entry in the plan. Do not reconstruct the removed value from `reason`, `fields`, or `entryId`.

### 4. Inspect and diff

Read the live bot before you propose a change. Read only what the runtime actually stores:

- profile: display name, stable id, handle, role, description, avatar, owner, visibility, links, public Agent Card URL, and public accounts on other platforms (`identities`)
- instructions: persona, standing rules, preferences, tone, style, and instruction files such as `AGENTS.md` or `CLAUDE.md`
- routines: name, enabled flag, lifetime, schedule, trigger, prompt, delivery targets
- skills: name, origin, `SKILL.md` path, version label, and the runtime's own summary or body
- durable memory: memories kept for later sessions, not the current chat transcript
- connectors: services and MCP servers, including kind, transport, registry id, scopes, public endpoint, and status
- files: mounted knowledge files, paths, media types, and whether the bot may write them
- channels: messaging surfaces, platform, public address, status, visibility
- teammates: other bots, handle, relationship, a public Botfile or Agent Card URL, and public accounts on other platforms (`identities`)

A section you could not read is a section you do not write. Say `not inspected`. Do not treat an unread section as empty.

Pair objects with [Match objects](#match-objects). Classify each pair:

- `add` — in the manifest, not live
- `update` — paired, and at least one field differs
- `unchanged` — paired, same writable fields
- `keep` — live only. Merge mode leaves it. Replace mode may delete it, and only in a writable section
- `skip` — present in the manifest, and this procedure will not write it

Diff in this order, skipping a section the manifest omitted and you are not deleting from: `profile`, `instructions`, `routines`, `skills`, `memory`, `connectors`, `files`, `channels`, `teammates`.

For an update, name each changed field and show the live value and the manifest value. Shorten a value that is longer than a sentence, and say that you shortened it. Do not show a secret by shortening it.

Surface every `memory.redactions` entry: `id`, `entryId`, `fields`, `reason`, and `redactedAt`, when present. A redaction is a report, not a memory to create.

Check every referenced local file or URL the manifest actually sets:

- `instructions.files[].path`
- `skills[].path`
- `files[].path`
- `profile.agentCard`
- `profile.identities[].url`
- `teammates[].agentCard`
- `teammates[].botfile`
- `teammates[].identities[].url`

A relative path is checked against the files the runtime can read. `found` means you read it. `missing` means you could look and it was not there. A public `http` or `https` URL is checked with a request that sends no cookies and no `Authorization` header. A 2xx response is `found`. Anything else you could request is `unreachable`. A URL that fails the public-URL rule in step 1 is `rejected`. Do not request it, and do not print it. When you cannot check, use `not checked` and say why (no filesystem, or no network). `not checked` is not `found`.

When the manifest gives `sha256` and you read the bytes, hash them and compare. The pattern is `^[a-f0-9]{64}$`. A mismatch is `differs`, not `missing`. Do not overwrite a file to force the hash to match. Do not rebuild a file from `description`, `summary`, `sha256`, or its name.

`profile` is one object and always pairs with the live profile. If `profile.id` differs from the live bot's id, say that in the first line of the plan. The manifest may be for a different bot. Do not change the live id unless the user confirms that id change as its own decision. The default is to keep the live id and continue with the other fields only after they confirm this file is meant for this bot.

#### Handles and identities

`profile.handle`, `teammates[].handle`, and `identities[].handle` share one rule: `^[A-Za-z0-9][A-Za-z0-9._-]*(\[bot\])?$`, at most 64 characters. That accepts a plain handle (`harbor`), a GitHub App login (`renovate[bot]`, `dependabot[bot]`), and a dot-separated handle (`bot.example.com`). The `[bot]` suffix is part of the login. `my-app` and `my-app[bot]` are different accounts, so keep the suffix when it is there and do not add one when it is not. Reject a leading `@`, whitespace, slashes, and any bracket other than a trailing `[bot]`, such as `foo[bar]` or `foo[bot]x`. When a handle changes, show `handle: live → manifest` with both strings in full so a suffix or a dot stays visible.

`profile.identities` and `teammates[].identities` list public accounts on other platforms. `profile.handle` stays the one primary handle. Each identity requires `platform` and `handle`, and may include a public `url`. `platform` is a lowercase token, the same form as `channel.type`. Common values are `github`, `slack`, `discord`, `x`, `bluesky`, `matrix`, and `custom`. Other lowercase tokens are valid. Unknown keys fail validation, so an identity cannot carry `token`, `apiKey`, or `password`.

Inspect identities only where the runtime stores them. If you could not read that list, say `not inspected` and do not write it. Pair identities inside one profile or one teammate on `platform` plus `handle`. Do not strip a dot or a `[bot]` suffix to force a match. Report each one:

- `add` — in the manifest, not live
- `update` — the same `platform` and `handle`, and `url` differs
- `unchanged` — the same `platform`, `handle`, and `url`
- `keep` — live only. Merge leaves it
- `skip` — the runtime has no place to store identities. List every manifest identity (`platform`, `handle`, and `url` when present) and move the row to manual steps

Merge adds manifest identities the live list does not have and keeps live identities the file omits. It updates `url` only for a confirmed pair. Replace may drop a live-only identity only when the runtime stores that list and the confirmed plan lists that delete. Teammate identities are reported with the teammate. Linking the teammate stays a manual step, so replace does not delete a live teammate or that teammate's identities. A public `identities[].url` uses the same check result as `agentCard`. Do not invent an account, and do not write a credential into an identity.

### 5. Preview and confirm

Build the plan before any write. Default to [merge](#merge-and-replace). Use replace only when the user's words select it.

The message that asked you to follow this skill is not confirmation. A confirmation is a later reply to a plan you already showed. Show the plan and stop. Do not apply in that same turn.

Use these headings, in order, and omit a heading that would be empty:

1. **Mode.** `merge` or `replace`, and the words that selected it.
2. **Validation.** Pass, or the failures. If no schema compiler ran, say that the structural checks passed against the fetched schema.
3. **Secrets.** Field paths and kinds only, or omit the heading when there are none.
4. **Changes.** One subsection per section that has a row. Each row is `add`, `update`, `keep`, `delete`, or `skip`, then the id or name, then the fields. An update shows `field: live → manifest`.
5. **Redactions.** Every `memory.redactions` entry, without the removed value.
6. **References.** Each checked path or URL, with `found`, `missing`, `unreachable`, `differs`, `rejected`, or `not checked`.
7. **Manual.** The connector, channel, vault, teammate, and file steps from [Manual steps](#manual-steps).
8. **Confirm.** The mode you are waiting for. State that nothing has been written.

`import`, `apply`, `load`, `merge`, and `update from this file` select merge. `replace`, `overwrite`, `restore exactly`, `make this bot match the file`, and `drop anything not in the file` select replace. If the wording is ambiguous, choose merge and say so.

A confirmation names that mode and tells you to apply: `apply the merge`, `yes, merge`, `apply the replace`, or `yes, replace`. `yes` alone counts only when your question named one mode and one plan. A question, an edit, `preview`, or silence is not a confirmation. If they change the mode, the sections, the pairing, or the manifest, show a new plan and wait again. A replace confirmation does not cover a merge plan, and a merge confirmation does not cover a delete list.

Do not overwrite a live field that the confirmed plan did not list. The confirmation is the authorization for those rows only.

### 6. Apply the confirmed rows

Write only after that confirmation, and only the `add` and `update` rows the plan listed. In replace mode, also apply the `delete` rows the plan listed. Follow [Apply catalog](#apply-catalog).

Write in this order: profile, instruction text, memory entries, user-created skills, routines. If a write fails, stop. Do not start the next section. Report what landed, what failed, and what was not attempted. Do not retry with invented fields. Do not roll back unless the runtime gives you a real undo. If it does not, say that the earlier writes remain.

On create, set an omitted default only when the runtime requires a value: `profile.visibility` means `private`, and `routines[].enabled` means `true`. Say that you applied the default. On a matched object in merge mode, an omitted field leaves the live value. Do not turn a paused routine back on because the file left `enabled` out.

Do not import the current chat as memory. Do not install this procedure as a skill unless the manifest lists `botfile-import` and the confirmed plan includes that row. Do not fabricate a token, key, password, cookie, or connection string. Do not mark a connector, channel, or teammate as connected because the file said so.

### 7. Guide the manual steps

After the writes, or instead of them when nothing was writable, give [Manual steps](#manual-steps) for what remains. Use names and ids from the manifest. Do not invent a settings URL, a button name, or a credential.

If a section was `not inspected`, say that, and do not give steps that pretend you saw it.

### 8. Verify

Re-read every section you wrote. Compare it to the confirmed rows. Then answer [Verification checklist](#verification-checklist) in the same reply. A mismatch is a failed check. Say what differs. Do not report success over an unread section.

## Structural checks

Report each failure. These sit on top of the fetched schema. They do not replace it.

1. One JSON object, or one YAML 1.2 object. `botfileVersion` is the string `"1.0"`, `"1.1"`, or `"1.2"`.
2. `profile.id` and `profile.name` match the patterns in the fetched schema.
3. Every included object has the required fields from the fetched schema. Enums and patterns come from that schema. Unknown properties fail.
4. Each `id` is unique in its array. Each `slug` is unique in its array. Each `files[].path` is unique in `files`.
5. Cron has `expression` and `timezone` and no `every`. Interval has an ISO 8601 `every` and no `expression`. `timezone` is an IANA name or `UTC`. An offset such as `-08:00` is not a time zone.
6. `lifetime` `bounded` has `expiresAt`. `lifetime` `perpetual` has no `expiresAt`. An `expiresAt` requires `lifetime` `bounded`.
7. Each skill has `name`, plus `id` or `slug`, plus `content`, `summary`, or `path`.
8. Each memory entry has `id`, `type`, and `content`. When both timestamps are present, `updatedAt` is greater than or equal to `createdAt`.
9. Each redaction has `reason` and does not contain the removed value.
10. No credential property names, URL userinfo, credential query or fragment parameters, or env assignments in `registryRef` or any other field.
11. Every `sha256` matches `^[a-f0-9]{64}$`.
12. Every `profile.handle`, `teammates[].handle`, and `identities[].handle` matches `^[A-Za-z0-9][A-Za-z0-9._-]*(\[bot\])?$` and is at most 64 characters. Each identity has `platform` and `handle` and no unknown keys.

## Match objects

Pair within one section. Do not pair across sections. A channel is not a connector. A skill is not an instruction file. `teammates[]` holds bots, not `profile.owner`.

1. Pair on `id` when both sides have the same `id`.
2. Otherwise pair routines and skills on `slug` when that slug is unique on both sides.
3. Otherwise pair `files`, `instructions.files`, and skills on `path` when that path is unique on both sides.
4. Otherwise pair on `name` when that name is unique on both sides.
5. Otherwise do not pair them. The manifest object is `add`. The live object is `keep`. In replace mode, do not delete an unpaired live object until the user tells you which manifest object it is, or tells you to delete it by id.

Memory entries pair on `id` only. The same sentence with a different id is a different entry. Show both.

Connectors, channels, and teammates pair so the plan can say "already present" or "not present". Pairing them does not make them writable.

## Merge and replace

**Merge** is the default. Add objects that are not live. Update a paired object only in the fields the plan lists. Keep live-only objects. For a list of strings (`rules`, `preferences`, `style`, `tags`, `scopes`), merge adds manifest items and keeps live items that the file does not have. It does not drop a live item. A scalar such as `name`, `prompt`, or `content` changes only when its update row was confirmed. That confirmation is what allows the overwrite. There is no silent overwrite.

**Replace** does everything merge does, and then deletes live-only objects in the writable sections: instruction text that the file replaced, memory entries, user-created skills, and routines. The plan lists every delete before you ask. A replace that deletes more objects than it adds says that count in **Mode**. Profile fields the file omits go back to the documented default only when the delete plan lists that reset. Replace does not delete connectors, channels, teammates, mounted files, or managed and plugin skills. Those stay, and the manual steps say how to unlink them if the user wants them gone.

Neither mode changes `profile.id` unless that id change was its own confirmed decision. Neither mode writes a secret. Neither mode creates a bot other than the one you are running as. If the runtime is a new bot with no name yet, set `profile.name` from the manifest and keep whatever id the runtime already assigned unless they confirmed the manifest id.

## Apply catalog

Writable means the runtime exposes a place to store that field. When it does not, move the row to [Manual steps](#manual-steps).

| Section | Action | Rule |
| --- | --- | --- |
| `profile` | write | Name, title, description, handle, `identities`, avatar, visibility, tags, links, owner, and `agentCard` when the runtime stores them. A handle may end in `[bot]` and may contain dots. Do not strip a `[bot]` suffix and do not add one. Write `profile.identities` only when the runtime stores public platform accounts. Each item is `platform`, `handle`, and an optional public `url`. If the runtime has no place for identities, report them under manual steps. Storing `agentCard` stores the URL. It does not publish the card. Keep the live id by default. |
| `instructions` text | write | `summary`, `persona`, `rules`, `preferences`, `style`, and `tone`. Lists follow the mode. Do not paste an instruction file's body into these fields. |
| `instructions.files` | manual | References, not copies. Attach one only when the file was `found` and the user confirmed that row. |
| `memory.entries` | write | Match on `id`. Write `type`, `content`, `entity`, `scope`, and `tags` from the file. Keep `createdAt` and `updatedAt` from the file when the runtime stores them. Do not stamp "now" over a timestamp the file already has. |
| `memory.redactions` | report | Do not create a memory from a redaction. Do not fill in the cleared value. |
| `skills` `source: user`, or `source` omitted | write | User-created skills. Prefer a `found` `path` when the runtime can point at `SKILL.md`. Otherwise write `content`. A `summary` without `content` or a found `path` is a summary, not a body you invent. When `source` is omitted, the plan says you will import it as a user skill. |
| `skills` `managed` | skip | The runtime owns it. Do not recreate it as a user skill. |
| `skills` `plugin` | manual | It arrives with a connector. Do not recreate it as a user skill. |
| `skills` `external` | manual | Fetch or attach `path` only when it was `found` and the confirmed plan includes that install. |
| `routines` | write | `id`, `name`, `slug`, `description`, `prompt`, `enabled`, `lifetime`, `expiresAt`, `schedule`, `trigger`, and `deliverTo`. Do not invent a cron, a time zone, or an interval. A missing `schedule` stays missing. Create `enabled: false` as paused. |
| `connectors` | manual | Install and authenticate. Do not write tokens. Do not set `status` to `connected` yourself. |
| `files` | manual | Restore the bytes, then mount the path if the user asks. Omitted `readOnly` means `true` on create. |
| `channels` | manual | Connect the surface. Do not ask for a bot token in chat. |
| `teammates` | manual | Link the peer. Report `handle` and `identities` with that link. Do not message them, and do not treat an identity as a connection. |
| `extensions` | skip | Leave them out unless the user names one key the runtime actually stores, and the plan lists that key. |
| `$schema`, `botfileVersion`, `exportedAt`, `source` | skip | Document metadata. |

A skill whose `path` is `missing` or `unreachable`, and that has no `content`, is not writable. Skip it and list the path. When `content` is present and `path` is not found, you may write the content as a user skill and still report the missing path. When `sha256` `differs`, do not treat the local file as the skill body. Report it, and write `content` only if the file has `content` and the plan says the content wins.

A routine whose `deliverTo.channel` is not connected can still be written. The channel remains a manual step. Say that delivery will not work until the channel is connected.

## Manual steps

Give only the rows the file contains. For each one, use the public fields below and no others.

**Connectors.** `name`, `id`, `type`, `transport`, `registryRef`, public `url`, `scopes`, and `status`. Tell the user to install that connector in the runtime and to authenticate in the runtime's own flow. `scopes` are permission names to grant, such as `docs:read`, not secrets. If `status` is `connected`, say the file described an authenticated connection and this bot still needs its own. If the live connector is already present, say what differs, including scopes, and leave the credentials alone.

**Channels.** `name`, `id`, `type`, public `address`, `visibility`, and `status`. Tell the user to connect that channel in the runtime. Do not ask them to paste a bot token, a webhook secret, or a cookie. Those belong in the vault or secret store.

**Vault.** For each redaction, give `fields`, `reason`, `entryId`, and `redactedAt` when present. Tell the user to create the secret again in the runtime's vault or secret store and to attach it to the connector, channel, or setting those fields name. Do not ask them to paste the secret into the chat or into the Botfile. Do not propose a placeholder, and do not generate a key. A redaction with no `entryId` has no memory entry to restore. Say that.

**Teammates.** `name`, `id`, `handle`, `relationship`, `botfile`, `agentCard`, and `identities`. `relationship` is `peer` (coordinates as an equal), `delegate` (takes work from this bot), or `supervisor` (assigns work to this bot). Keep a `[bot]` suffix and dots in `handle`. For each identity, give `platform`, `handle`, and public `url` when present, and whether that URL was `found`, `missing`, `unreachable`, `rejected`, or `not checked`. An identity is a public account name, not a login. Tell the user to link that bot in the runtime's teammate settings. Include whether `botfile` and `agentCard` were `found`, `missing`, `unreachable`, or `not checked`. Do not claim the peer is linked.

**Files.** For each instruction file, mounted file, and skill path, give the path and the check result. When it is `missing` or `unreachable`, tell the user to put the file back at that location or to supply a new path. When it `differs`, say the bytes do not match `sha256` and do not overwrite the file. When `profile.agentCard` is `missing` or `unreachable`, say so. The URL on the profile is not the card.

## Edge cases

- The schema URL did not return the pinned v1 document. Apply nothing.
- Validation failed. List each failure. Apply nothing.
- YAML `botfileVersion` is a number. Report it. Apply nothing.
- The file is `"1.0"` or `"1.1"`. Accept it. Do not add newer fields so that it looks like `"1.2"`.
- A handle ends in `[bot]` or contains a dot, such as `renovate[bot]` or `bot.example.com`. Keep it exactly. Do not strip the suffix, do not add one, and do not treat `[bot]` as a separate field.
- `profile.identities` or `teammates[].identities` lists a public account. Show `platform` and `handle` in the plan. Write `profile.identities` only when the runtime stores that list. Otherwise report the accounts in the manual steps. Report teammate identities with the teammate link.
- A secret is in prose the schema accepted. Warn with the field path and the kind. Drop the field. Do not echo the value.
- A redaction has no `entryId`. There is no value to put back, and no entry to recreate from the reason.
- `profile.id` does not match the live bot. Keep the live id unless that change is confirmed on its own.
- A skill's `source` is `managed` or `plugin`. Do not clone it into a user skill.
- A skill `path` is missing and there is no `content`. Skip the skill. Do not invent a body.
- A replace plan has no confirmed delete list. Delete nothing.
- You could not inspect a section. Do not write it, and do not call it empty.
- The user confirms a plan, then the live bot or the file changes. Diff again and ask again.
- This file was fetched from a URL only to run an import. That fetch does not install `botfile-import`.

## Verification checklist

Answer this list at the end of the reply, after a preview and after an apply. Use `yes`, `no`, or `not yet`. A `no` needs one sentence on what is wrong. Do not mark a write `yes` unless you re-read it.

- Schema: the pinned v1 document was fetched, and the manifest passed before any write.
- Secrets: no secret was echoed, copied, or written. Each warning named a field path and a kind.
- Diff: every `memory.redactions` entry was shown, and every reference in step 4 has a check result.
- Plan: the mode was stated, and a later reply confirmed that same plan before any write.
- Writes: profile, instruction text, memory entries, user-created skills, and routines match the confirmed rows.
- Identities: each `profile.identities` and `teammates[].identities` entry was shown as `platform` and `handle`, a `[bot]` suffix and dots were kept, and a list the runtime cannot store was reported instead of written.
- Overwrite: merge kept live-only objects, and no field changed unless its row was confirmed.
- Manual: connectors, channels, vault secrets, teammates, and external files were handed back without a fabricated credential.
- Re-read: live state for every section you wrote matches what you reported.
