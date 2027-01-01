# Contributing

Use synthetic notes and screenshots. Keep private vaults, credentials and generated sites outside the checkout. The development environment needs Linux, Node 24, npm, Git, curl and tar.

```sh
npm ci --ignore-scripts
npm run engine
npm test
docker compose up --build -d --wait
npx playwright install --with-deps chromium webkit
npm run browser
docker compose down
```

Run `npm run engine` once in a clean checkout. It creates an ignored `.engine` directory from a verified archive. Keep the explicit Docker build context in `.dockerignore` in sync with runtime and demo files. For a fast development loop, stop Compose and run `POLL_SECONDS=3 npm start`. The host preview binds to loopback and writes to ignored `data/`. Restart it after changing server code.

The core checks exercise real Quartz builds, synthetic Git commits, exclusions across output files, activation, rollback retention and 500-note layout. Browser checks use the demo at `http://127.0.0.1:8080/` or `TEST_URL` with a trailing slash. They record canvas labels, exercise navigation and save screenshots in `test-results/`. The large browser fixture uses port 18096 and a simulated prefix-stripping proxy. Headless emulation cannot certify physical iOS behavior. Test pinch, safe areas, orientation changes, standalone launch and VoiceOver on hardware before advertising device support.

When updating Quartz, check its license and dependency lock, verify the new commit and checksum, review or retire `src/quartz-lock.patch`, run `npm audit` in both the root and `.engine`, then test in a fresh checkout. Review the rendered head, SPA navigation events, script names, explorer callbacks, search index and link normalization. Inspect browser network requests for off-site dependencies.

## Suggested GitHub description

> A self-hosted, read-only Obsidian vault viewer for your homelab with a mobile-first interface, interactive graphs, full-text search and GitHub sync.
