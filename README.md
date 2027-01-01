# quartz-mobile

**A read-only Obsidian vault viewer for your homelab.** Explore your notes on a phone, follow backlinks and search the full text. One Docker Compose service builds a [Quartz](https://github.com/jackyzha0/quartz) site from a local folder or GitHub and keeps the previous version online during updates.

[Quick start](#quick-start) · [Private GitHub setup](docs/operations.md#private-github) · [Configuration](docs/operations.md) · [Security](SECURITY.md) · [Architecture](docs/architecture.md)

<p align="center">
  <img src="docs/home.png" width="31%" alt="Global graph with isolated notes and tags">
  <img src="docs/note.png" width="31%" alt="A note with links, a local graph and backlinks">
  <img src="docs/selected.png" width="31%" alt="Expanded graph with a selected note and its neighbors">
</p>

## Quick start

From a checkout with Docker and the Compose plugin, run

```sh
docker compose up --build
```

Open **[http://localhost:8080](http://localhost:8080)** after the first `Site activated` message. The initial build downloads public dependencies. The included notebook is synthetic and needs no account. Check [health](http://localhost:8080/healthz) or press Ctrl+C to stop.

Tap a dot or its label to expand the graph. Pan, pinch or use the controls. Tap the selected title to open its page. Purple dots represent notes, hollow green circles represent tags and amber highlights the current selection. **Graph as text** lists links without requiring canvas interaction. Search, the explorer and the theme switch are in the toolbar. On iOS, use Safari’s Add to Home Screen for a standalone window.

**No built-in authentication.** Anyone who can reach the service can read the entire published index and included attachments. The default binding is loopback. Keep the port private and [review the publication rules](SECURITY.md) before connecting a real vault.

## Use your own vault

Stop the demo first. Copy `.env.example` to `.env` and choose one source.

| Source | Settings in `.env` | Start command |
| --- | --- | --- |
| Local folder | `VAULT_PATH=/absolute/path/to/vault` | `docker compose -f compose.yaml -f compose.local.yaml up --build -d` |
| Public GitHub | `SOURCE=git` and `GIT_REPO=https://github.com/OWNER/REPOSITORY.git` | `docker compose up --build -d` |
| Private GitHub | [Configure a deploy key and trusted host keys](docs/operations.md#private-github) | `docker compose -f compose.yaml -f compose.git.yaml up --build -d` |

Use a separate Compose project and volume for each trust boundary. The last successful site remains readable even when the next source cannot be built. Changes are checked every 120 seconds by default. Attachments are opt-in. The source stays read-only.

## Project

- [Operations, updates and troubleshooting](docs/operations.md)
- [Design, dependencies and limitations](docs/architecture.md)
- [Development and verification](CONTRIBUTING.md)
- [Desktop demo](docs/desktop.png)

Independent community project. No affiliation with Obsidian or Quartz. Original code is [MIT licensed](LICENSE). See [third-party notices](docs/architecture.md#third-party-software).
