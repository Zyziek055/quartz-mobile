#!/bin/sh
set -eu
umask 077
if [ "$SOURCE" = git ] && [ -f /run/secrets/deploy_key ]; then
  install -o node -m 400 /run/secrets/deploy_key /run/qm-ssh/key
  install -o node -m 400 /run/secrets/known_hosts /run/qm-ssh/hosts
fi
exec setpriv --reuid=node --regid=node --init-groups --no-new-privs node src/server.js
