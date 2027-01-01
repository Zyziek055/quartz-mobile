# quartz-mobile

A self-hosted, read-only Obsidian vault viewer for your homelab. Search notes, follow backlinks and explore the graph on your phone. One Docker Compose service builds the site with [Quartz](https://github.com/jackyzha0/quartz) and checks for changes every two minutes.

<p align="center">
  <img src="docs/home.png" width="31%" alt="Global graph with isolated notes and tags">
  <img src="docs/note.png" width="31%" alt="A note with links, a local graph and backlinks">
  <img src="docs/selected.png" width="31%" alt="Expanded graph with a selected note and its neighbors">
</p>

## Try the demo

From the repository root, run

```sh
docker compose up --build
```

When the terminal shows `Site activated`, open [http://localhost:8080](http://localhost:8080) on the Docker host. Explore 19 sample notes without an account or a vault of your own.

Tap a dot, then its title to open a note. **Graph as text** lists connections as links. Press Ctrl+C to stop.

## Connect your vault

**There is no built-in authentication.** Anyone who can reach the service can read the entire published index and included attachments. Keep the default loopback binding until you have [protected access](docs/operations.md#networking).

[Choose a local folder or public GitHub repository](docs/operations.md#sources), or [configure a private repository](docs/operations.md#private-github). Attachments are off by default. Review the [publication rules](SECURITY.md) first.

[Operations](docs/operations.md) · [Architecture and limitations](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [Desktop demo](docs/desktop.png) · [MIT license](LICENSE)

Independent community project with no affiliation to Obsidian or Quartz.
