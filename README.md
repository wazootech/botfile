# Botfile

Botfile is a JSON and YAML manifest for one AI bot. It records the bot's profile, instructions, routines, skills, durable memory, connectors, files, channels, and teammates so that state can be reviewed, versioned, and synced into a knowledge base. Document version 1.1 can also point at `AGENTS.md`, `SKILL.md`, MCP servers, and A2A Agent Cards. Those files stay where they are. Document version 1.2 accepts GitHub App `[bot]` handles and dot-separated handles, and can list a bot's or a teammate's public accounts on other platforms in `identities`. Version 1.0 and 1.1 documents stay valid.

Credentials stay in the runtime's secret store. A Botfile names connectors, scopes, and public endpoints, and it records a redaction where a secret was removed.

The canonical schema is [JSON Schema draft 2020-12](https://json-schema.org/draft/2020-12/schema).

| Document | URL |
| --- | --- |
| Pinned v1 schema | <https://botfile.wazoo.dev/v1/schema.json> |
| Latest stable schema | <https://botfile.wazoo.dev/schema.json> |

`schema.json` and `v1/schema.json` are the same file while v1 is the latest stable major. Both identify themselves with `$id` `https://botfile.wazoo.dev/v1/schema.json`. The schema is self-contained, so either path can be served as a static file.

## Generate a Botfile from your Grok Bot

Paste the prompt below into a Grok Bot. It fetches the export instructions and returns one Botfile 1.2 manifest. Those instructions are [`skills/botfile-export/SKILL.md`](skills/botfile-export/SKILL.md), a portable [Agent Skill](https://agentskills.io/specification). Install that directory once and ask the bot to export, refresh, or validate a Botfile.

```text
Export this bot as one Botfile 1.2 manifest, one per bot, by fetching and following https://github.com/wazootech/botfile/raw/main/skills/botfile-export/SKILL.md.
Leave secrets out of the file, and record each removal in memory.redactions without quoting it.
```

## Import a Botfile into your Grok Bot

Paste the prompt below into a Grok Bot, along with a Botfile 1.0, 1.1, or 1.2 manifest (inline, a local file, or a URL). It fetches the import instructions, validates the file, previews the diff, and asks before applying changes. Those instructions are [`skills/botfile-import/SKILL.md`](skills/botfile-import/SKILL.md), a portable [Agent Skill](https://agentskills.io/specification). Install that directory once and ask the bot to import a Botfile.

```text
Import this Botfile into this bot by fetching and following https://github.com/wazootech/botfile/raw/main/skills/botfile-import/SKILL.md.
Validate it, preview the diff against this bot, and ask before applying any change.
```

## Keep a Botfile in sync

Paste the prompt below into your bot to set up a recurring routine that keeps an inventoried Botfile current. Replace the repository and path with where your manifest lives, and replace the weekly schedule with any cadence you prefer.

```text
Create a weekly routine for yourself (use a different schedule if I name one). On each run:
1. Export your current state as one Botfile 1.2 manifest by fetching and following https://github.com/wazootech/botfile/raw/main/skills/botfile-export/SKILL.md, then validate it against https://botfile.wazoo.dev/v1/schema.json.
2. Compare the export with the inventoried manifest at <owner>/<repo>:<path/to/botfile>, ignoring differences that are only in exportedAt.
3. If there is real drift, propose the update as a pull request with a short summary of what changed. If nothing changed, do nothing and stay quiet.
Never include secrets in the manifest or the pull request.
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

In YAML, quote `botfileVersion` (an unquoted `1.0`, `1.1`, or `1.2` is a number) and point the language server at the schema:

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

[`examples/minimal.botfile.json`](examples/minimal.botfile.json) is the `"1.0"` document above. [`examples/assistant.botfile.json`](examples/assistant.botfile.json) is a `"1.1"` assistant with routines, skills, memory, connectors, a teammate, and the interoperability fields. Field definitions, versioning, and secret-hygiene rules are in [`SPEC.md`](SPEC.md), also published at <https://botfile.wazoo.dev/spec>.

## Layout

```text
schema.json                     latest stable schema (alias of the current major)
v1/schema.json                  pinned Botfile v1 schema
skills/botfile-export/SKILL.md  portable Agent Skill that exports a live bot as Botfile 1.2
skills/botfile-import/SKILL.md  portable Agent Skill that imports a Botfile into a live bot
examples/                       valid JSON and YAML manifests
examples/invalid/               fixtures that must fail validation
SPEC.md                         field reference and normative rules
test/validate.test.mjs          schema and example checks
test/site.test.mjs              website checks
site/                           pages, styles, and images for botfile.wazoo.dev
scripts/build-site.mjs          builds the website into _site/
scripts/render-spec.mjs         renders SPEC.md for the /spec page
scripts/og.html                 source of the social image
scripts/render-og.mjs           renders the social image to site/og.png
```

`npm run build:site` writes the landing page, the spec page, and both schema paths to `_site/`. Run `npm ci` first. The spec page is built from `SPEC.md`, so edit only that file. Cloudflare Workers Builds deploys it to <https://botfile.wazoo.dev> on every push to `main`, using [`wrangler.jsonc`](wrangler.jsonc).

After editing `scripts/og.html`, run `npm run render:og` to update `site/og.png`. It needs an installed Chrome and network access for the fonts.

## Validate

```sh
npm install
npm test
```

The test compiles the schema, checks that `schema.json` matches `v1/schema.json`, accepts every valid example, rejects every invalid fixture, serves both schema paths over HTTP the way a static host does, and checks that the Agent Skills cite the pinned schema. [`.github/workflows/validate.yml`](.github/workflows/validate.yml) runs the same check on pull requests and on pushes to `main`.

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
