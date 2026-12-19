# Botfile

Botfile is a JSON and YAML manifest for one AI bot. It records the bot's profile, instructions, routines, skills, durable memory, connectors, files, channels, and teammates so that state can be reviewed, versioned, and synced into a knowledge base.

Credentials stay in the runtime's secret store. A Botfile names connectors, scopes, and public endpoints, and it records a redaction where a secret was removed.

The canonical schema is [JSON Schema draft 2020-12](https://json-schema.org/draft/2020-12/schema).

| Document | URL |
| --- | --- |
| Pinned v1 schema | <https://botfile.wazoo.dev/v1/schema.json> |
| Latest stable schema | <https://botfile.wazoo.dev/schema.json> |

`schema.json` and `v1/schema.json` are the same file while v1 is the latest stable major. Both identify themselves with `$id` `https://botfile.wazoo.dev/v1/schema.json`. The schema is self-contained, so either path can be served as a static file.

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

In YAML, quote `botfileVersion` (`1.0` without quotes is a number) and point the language server at the schema:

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

[`examples/minimal.botfile.json`](examples/minimal.botfile.json) is the document above. [`examples/assistant.botfile.json`](examples/assistant.botfile.json) is a full assistant with routines, skills, memory, connectors, and a teammate. Field definitions, versioning, and secret-hygiene rules are in [`SPEC.md`](SPEC.md).

## Layout

```text
schema.json            latest stable schema (alias of the current major)
v1/schema.json         pinned Botfile v1 schema
examples/              valid JSON and YAML manifests
examples/invalid/      fixtures that must fail validation
SPEC.md                field reference and normative rules
test/validate.test.mjs schema and example checks
```

Serve the repository root as the site root. `https://botfile.wazoo.dev/schema.json` maps to `/schema.json`, and `https://botfile.wazoo.dev/v1/schema.json` maps to `/v1/schema.json`.

## Validate

```sh
npm install
npm test
```

The test compiles the schema, checks that `schema.json` matches `v1/schema.json`, accepts every valid example, rejects every invalid fixture, and serves both schema paths over HTTP the way a static host does. [`.github/workflows/validate.yml`](.github/workflows/validate.yml) runs the same check on pull requests and on pushes to `main`.

## Secret hygiene

Write permission names, public URLs, and redaction records. Leave access tokens, refresh tokens, API keys, passwords, private keys, cookies, and connection strings that embed a credential out of the file. Typed objects reject unknown fields, so a `token` or `apiKey` property does not validate. `extensions` also rejects credential-like keys. Exporters keep the same material out of free-text fields such as `prompt`, `content`, and `customInstructions`. When something is removed, add a `memory.redactions` entry that explains the removal and does not quote the secret.

## Prior art

- [listfold/botfile](https://github.com/listfold/botfile) keeps skills and instructions in git and symlinks them into local agent harnesses from `config.toml`. It manages files on a machine.
- [letta-ai/agent-file](https://github.com/letta-ai/agent-file) serializes a Letta agent's prompts, memory blocks, tools, and model settings into a portable `.af` file. Secrets are cleared on export.
- [Agent Manifest](https://agent-manifest-spec.org/) (2026) declares identity, purpose, autonomy, risk, and stopping authority so an agent can be governed before it runs.
- [OpenAgent](https://github.com/openagent-spec/spec) describes persona, skills, adapters, and marketplace metadata in `agent.yaml` so a runtime can load an agent.

Botfile v1 records the bot's full operational state for documentation and knowledge-base sync: routines and triggers, durable memory, skills, connectors, files, channels, and teammates.

## License

[MIT](LICENSE) © 2026 Wazootech
