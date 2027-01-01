# Operations

Start with the [demo](../README.md). The first build downloads public dependencies and serves a synthetic notebook. Copy `.env.example` to `.env`. Compose interpolates these values at container creation. Recreate the service after changing settings. Use the same `-f` flags on every command for the source you selected.

## Explore the demo

Purple dots represent notes, hollow green circles represent tags and amber marks the selection. Pinch to zoom or use the controls in the full graph. The toolbar includes search, the explorer and the theme switch. On iOS you can try Safari’s Add to Home Screen for a standalone window.

## Sources

Stop the demo first. Use a separate Compose project and volume for each vault. A failed update can leave the last successful site online. Check [site availability](http://localhost:8080/healthz) and verify the actual contents before granting access.

| Source | Settings in `.env` | Start command |
| --- | --- | --- |
| Local folder | `VAULT_PATH=/absolute/path/to/vault` | `docker compose -f compose.yaml -f compose.local.yaml up --build -d` |
| Public GitHub | `SOURCE=git` and `GIT_REPO=https://github.com/OWNER/REPOSITORY.git` | `docker compose up --build -d` |
| Private GitHub | [Configure a deploy key and trusted host keys](#private-github) | `docker compose -f compose.yaml -f compose.git.yaml up --build -d` |

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `SOURCE` | `demo` | `demo`, `local` or `git`. Local and SSH overlays select their own mode. |
| `VAULT_PATH` | unset | Absolute host path required by `compose.local.yaml`. Mounted read-only at `/vault`. |
| `GIT_REPO` | unset | Exact HTTPS or SSH GitHub syntax shown below, including `.git`. |
| `GIT_BRANCH` | `main` | Branch name, including any slash, without `refs/heads/`. |
| `VAULT_SUBDIR` | empty | Relative directory inside the source, e.g. `docs/wiki`. No absolute paths, dot segments or symlinks. |
| `POLL_SECONDS` | `120` | Integer 1–86400. Delay after a completed attempt. Invalid values fall back to 120. |
| `INCLUDE` | empty | Comma-separated case-sensitive file globs relative to the selected directory. Empty selects all eligible files. |
| `EXCLUDE` | empty | File or directory globs. Matching a directory skips its subtree. Exclusions take precedence. |
| `ATTACHMENTS` | `false` | Set exactly `true` to enable the [media allowlist](../SECURITY.md). |
| `DEPLOY_KEY` | `./secrets/deploy_key` | Private key file on the host for the SSH overlay. |
| `KNOWN_HOSTS` | `./secrets/known_hosts` | Trusted SSH host key file for the SSH overlay. |
| `BIND_ADDRESS` | `127.0.0.1` | Host interface. Changing this can expose all published data. |
| `PORT` | `8080` | Host port. The service listens on 8080 inside Docker. |
| `SITE_HOST` | `localhost:8080` | Quartz metadata host with optional port and path, without scheme or trailing slash. Quartz assumes HTTPS for social metadata. |

Example for a local vault with a small publication scope

```dotenv
VAULT_PATH=/srv/notes
INCLUDE=index.md,Public/**/*.md,Images/**/*.png
EXCLUDE=Public/Work/**,**/scratch.md
ATTACHMENTS=true
```

```sh
docker compose -f compose.yaml -f compose.local.yaml up --build -d
```

Grant read and directory traversal access to the container user (UID 1000 on a standard Docker installation). Prefer a dedicated export folder. Keep the vault outside this checkout. Only trusted processes should be able to modify it.

For public GitHub set `SOURCE=git` and `GIT_REPO=https://github.com/OWNER/REPOSITORY.git`. Use the base Compose file alone. The server fetches one branch without tags, submodule initialization, LFS downloads or pushes.

## Private GitHub

1. Create a dedicated SSH key on the machine that runs Compose. Use an empty passphrase for unattended operation. Keep the directory out of version control and backups intended for sharing.

   ```sh
   mkdir -p secrets
   chmod 700 secrets
   ssh-keygen -t ed25519 -N '' -C quartz-mobile -f secrets/deploy_key
   ```

2. Add **only** `secrets/deploy_key.pub` under the repository’s Settings → Deploy keys. Leave **Allow write access** unchecked. See [GitHub’s deploy key guide](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys).
3. Copy the full `github.com ssh-ed25519 …` known-hosts line from [GitHub’s published SSH keys](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints) into `secrets/known_hosts`. Compare `ssh-keygen -lf secrets/known_hosts` with the official fingerprint. Never trust an unauthenticated scan by itself. On a mismatch stop and investigate.
4. Set `GIT_REPO=git@github.com:OWNER/REPOSITORY.git` in `.env`. Configure the branch and optional subdirectory. Do not put keys or tokens in URLs or environment variables.
5. Start and inspect the service.

   ```sh
   docker compose -f compose.yaml -f compose.git.yaml up --build -d
   docker compose -f compose.yaml -f compose.git.yaml logs --tail 20 viewer
   ```

Secrets are runtime file mounts. Startup copies them with mode 0400 to a temporary memory filesystem at `/run/qm-ssh`, then drops privileges. Recreate the container when rotating keys. Revoke unused keys on GitHub. Never export a running container as a shareable image.

## Networking

A host reverse proxy can forward HTTPS to `http://127.0.0.1:8080`. Authenticate **all** paths, including static files and the JSON index. Preserve the request path and disable proxy caching. Prefer a dedicated hostname. For `https://example.org/notes/` use `SITE_HOST=example.org/notes`. Redirect `/notes` to `/notes/` and strip `/notes` when forwarding to the container. A proxy running inside a different container needs a shared network and access to `viewer:8080`. Its own loopback points back to itself.

## Updates and rollback

- After reviewing a new revision, update your checkout and run `docker compose up --build -d` with your overlay if needed. No site data is written to the source vault.
- `docker compose down` preserves the named `releases` volume. It contains the private Git checkout (including excluded files), build state and two site versions under `/data`. Treat it as sensitive. Use one writer per volume. Never scale the service against shared storage.
- A failed build keeps the last successful release online. To roll back a content error, restore the desired source revision or select a known good branch. For an application regression, restore the previous project revision and rebuild. To inspect the previous site locally, use `docker compose cp viewer:/data/previous/site/. ./previous-site` in a **private** directory outside the repository. Protect or delete the copy afterward.
- Before switching vaults, stop the old deployment and use a distinct project name (e.g. `docker compose -p next-vault …`) or deliberately discard its state. **`docker compose down -v` deletes the named volume**, including the retained releases. It leaves the host vault and upstream Git repository alone.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| First build fails | Docker needs outbound access to the image registry, Debian, GitHub codeload and npm. Verify disk space and the archive checksum before changing a pin. |
| Unhealthy or old content | Inspect `docker compose logs --tail 30 viewer`. `/healthz` reports site availability, not freshness. Reload open tabs after updates. |
| Source failure | Verify the mount, reader permissions, URL format, branch, subdirectory, deploy key, host fingerprint and outbound SSH or HTTPS access. |
| Staging failure | Check UTF-8, YAML, reserved paths, normalized slug collisions and permissions. Test using a small export. |
| Build or validation failure | Check `SITE_HOST` syntax, free space and memory. Reproduce with synthetic notes using the development commands. Logs intentionally omit vault text. |
| Missing notes or images | Check the inclusion and exclusion patterns, draft flags, supported attachments and case. A reference in Markdown cannot override a filter. |
| Port in use | Change `PORT` and `SITE_HOST` together, recreate the service and use the new URL. |
