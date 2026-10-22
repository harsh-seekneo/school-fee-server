#!/usr/bin/env bash
set -Eeuo pipefail

source /etc/os-release
if [[ "$ID" != ubuntu ]]; then
  echo 'This setup script requires Ubuntu.' >&2
  exit 1
fi

sudo apt-get update
sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y \
  ca-certificates curl git docker.io nginx openssl
sudo systemctl enable --now docker nginx
echo 'Ubuntu setup complete. Next: configure .env.production and run bash scripts/deploy.sh.'
