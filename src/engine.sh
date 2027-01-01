#!/bin/sh
set -eu
rev=c133b7950103698a4fdeb8262f14642c1523d9da
archive=$(mktemp)
trap 'rm -f "$archive"' EXIT
curl -fsSL --retry 3 "https://codeload.github.com/jackyzha0/quartz/tar.gz/$rev" -o "$archive"
echo "2573eb0ae26b388355630058dd0f006809a60a55bb4de9697724554109af7d19  $archive" | sha256sum -c -
mkdir .engine
tar -xzf "$archive" -C .engine --strip-components=1 "quartz-$rev"/quartz "quartz-$rev"/package.json "quartz-$rev"/package-lock.json "quartz-$rev"/.npmrc "quartz-$rev"/LICENSE.txt "quartz-$rev"/quartz.config.default.yaml "quartz-$rev"/tsconfig.json "quartz-$rev"/quartz.ts
cd .engine
# Keep upstream source intact while pinning reviewed dependency fixes.
git apply --no-index ../src/quartz-lock.patch
npm ci --ignore-scripts --no-audit --no-fund
