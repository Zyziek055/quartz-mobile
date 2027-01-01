# Security and privacy

Use trusted vaults and a dedicated origin. The viewer has **no authentication, authorization or per-note access controls**. Anyone with network access can download the published HTML, `static/contentIndex.json`, filenames, search text, tags, relationships and all included media. A private Git repository controls source access only. Keep the default loopback binding until you have a protected network path and HTTPS.

## Publication boundary

- Start with a dedicated export and an explicit `INCLUDE` list. Rules apply **before** Quartz runs. Check the result with synthetic markers before adding sensitive material.
- All hidden components, symlinks, non-regular files and common sensitive names are skipped. The case-insensitive name filter in [source.js](src/source.js) covers private, draft(s), secret(s), credential(s), password(s), token(s), templates, environment and common key names at a word boundary. It also blocks selected key and credential extensions. `.git` and `.obsidian` never enter staging.
- Use UTF-8 `.md` and YAML frontmatter delimited by lines containing `---`. Explicit `draft`, `private`, `unlisted`, `encrypted` or `password` properties exclude a note unless the value is false. When present, `publish` must be true. Use YAML booleans. Quoted values and lists exclude the note. Leading whitespace before the opening delimiter is ignored. Unknown properties are discarded. Only title, tags, aliases and description pass through. Malformed frontmatter can block a build.
- Attachments are disabled by default. When enabled, eligible PNG, JPEG, GIF, WebP, AVIF, PDF, MP3, MP4, OGG, WAV and WebM files can be published **even if unlinked or used only by an excluded note**. Media can contain sensitive metadata. Use separate folders and narrow globs. File types are matched by extension.
- Filters cannot detect secrets in eligible text, transcribed content, names of private links written in public notes, hard links or embedded media. A vault author can still control page content, markup and outbound links. Review the export. Never treat this service as a sandbox for hostile uploads.

## Runtime

The service accepts GET and HEAD. It serves only a validated site's files, sets `no-store` and disallows inline JavaScript, external scripts, framing and form submissions via CSP. Inline styles are allowed. There is no service worker, analytics or remote font dependency. Browsers can remember theme preferences, URLs and navigation state. Browser history, downloads and reverse proxy logs can reveal sensitive information.

The entrypoint starts as root to prepare optional secret files. The HTTP server, Git and Quartz run as UID 1000. Their shared identity means compromise of the builder could expose the deploy key. Restrict its scope to one repository with read-only access. Protect the Docker host and volumes, including cached Git history, temporary staging files and old releases. Never mount the Docker socket. Keep source and state paths separate.

**A failed sync can leave deleted notes online.** For urgent revocation stop access first, rebuild from a reviewed source, verify the live site and consider retained copies, open tabs and backups. Never reuse volumes across trust boundaries.

## Reporting

Use a private maintainer contact or GitHub private vulnerability reporting if available. Include a synthetic reproduction, version and impact. Do not send real notes, keys, private URLs or raw production logs.
