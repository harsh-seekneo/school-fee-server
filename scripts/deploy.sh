#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

BACKEND_DOMAIN="${BACKEND_DOMAIN:-backend.aksharapublicschool.net}"
if [[ ! "$BACKEND_DOMAIN" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]]; then
  echo 'BACKEND_DOMAIN must be a hostname or IPv4 address, without protocol or path.' >&2
  exit 1
fi
if [[ ! -s .env.production ]]; then
  echo 'Create .env.production from .env.production.example first.' >&2
  exit 1
fi
chmod 600 .env.production
for dependency in docker nginx curl; do
  command -v "$dependency" >/dev/null || { echo 'Run bash scripts/setup-ubuntu.sh first.' >&2; exit 1; }
done
sudo systemctl start docker nginx

# Build and validate before touching the running container.
sudo docker build -t school-fee-backend:latest .
sudo docker run --rm --env-file .env.production school-fee-backend:latest \
  node scripts/validateDeploymentEnv.js

# Preserve Certbot's HTTPS configuration on subsequent deployments.
NGINX_CONFIG=/etc/nginx/conf.d/school-fee.conf
if ! sudo test -f "$NGINX_CONFIG"; then
  config_tmp=$(mktemp)
  trap 'rm -f "$config_tmp"' EXIT
  sed "s/server_name .*/server_name ${BACKEND_DOMAIN};/" nginx/school-fee.conf > "$config_tmp"
  sudo install -m 644 "$config_tmp" "$NGINX_CONFIG"
fi
sudo nginx -t
sudo systemctl reload nginx
mkdir -p public/uploads

rollback() {
  trap - ERR
  echo 'Deployment failed. Restoring the previous container if available.' >&2
  sudo docker rm -f school-fee-backend >/dev/null 2>&1 || true
  if sudo docker container inspect school-fee-backend-previous >/dev/null 2>&1; then
    sudo docker rename school-fee-backend-previous school-fee-backend
    sudo docker start school-fee-backend
  fi
  exit 1
}

# Keep the old container and environment until the replacement is healthy.
sudo docker rm -f school-fee-backend-previous >/dev/null 2>&1 || true
if sudo docker container inspect school-fee-backend >/dev/null 2>&1; then
  sudo docker stop school-fee-backend
  sudo docker rename school-fee-backend school-fee-backend-previous
fi
trap rollback ERR
sudo docker run -d \
  --name school-fee-backend \
  --restart unless-stopped \
  --log-opt max-size=10m --log-opt max-file=3 \
  -p 127.0.0.1:5000:5000 \
  --env-file .env.production \
  --mount "type=bind,source=$(pwd)/public/uploads,target=/app/public/uploads" \
  --health-cmd 'node -e "fetch(\"http://127.0.0.1:5000/health\").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"' \
  --health-interval 10s --health-timeout 5s --health-start-period 30s --health-retries 6 \
  school-fee-backend:latest

for attempt in {1..30}; do
  if curl --fail --silent --max-time 3 http://127.0.0.1:5000/health >/dev/null; then
    trap - ERR
    sudo docker rm school-fee-backend-previous >/dev/null 2>&1 || true
    echo "Deployed successfully. Check https://${BACKEND_DOMAIN}/health after HTTPS setup."
    exit 0
  fi
  sleep 2
done
echo 'Health check timed out. Check MongoDB access and the container logs.' >&2
rollback
