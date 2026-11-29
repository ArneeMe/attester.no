#!/bin/sh
# Run by attester-update.timer. Follows main: the compose and Caddy files
# from git, the API image from GHCR. Restarts only what changed.
set -eu
cd "$(dirname "$0")"
git pull --ff-only -q
docker compose pull -q
docker compose up -d --remove-orphans
docker image prune -f >/dev/null
