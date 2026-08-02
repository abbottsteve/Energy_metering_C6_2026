#!/usr/bin/env bash
# Deploy the Soft Energy Meter backend + frontend to a bare-metal server.
#
# Usage:  ./deploy.sh [server] [user]
#   default server: 217.154.240.251
#   default user:   root
#
# Requires: rsync, ssh. The server needs: node 20, postgres+timescaledb,
# redis, nginx (see spec.docx). Run ./provision.sh first on a fresh server.
set -euo pipefail

SERVER="${1:-217.154.240.251}"
USER="${2:-root}"
APP_DIR="/var/www/softmeter"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo "==> Syncing sources to ${USER}@${SERVER}:${APP_DIR}"
rsync -az --delete \
  --exclude node_modules --exclude .next --exclude dist \
  --exclude '*.log' --exclude .env \
  "$ROOT_DIR/backend/" "${USER}@${SERVER}:${APP_DIR}/backend/"
rsync -az --delete \
  --exclude node_modules --exclude .next --exclude .env \
  "$ROOT_DIR/frontend/" "${USER}@${SERVER}:${APP_DIR}/frontend/"

echo "==> Building & restarting on server"
ssh "${USER}@${SERVER}" bash -s <<'EOF'
set -euo pipefail
APP_DIR=/var/www/softmeter

mkdir -p /var/log/softmeter
chown -R softmeter:softmeter /var/log/softmeter 2>/dev/null || true

cd "$APP_DIR/backend"
npm install --omit=dev
npm run build
chown -R softmeter:softmeter "$APP_DIR/backend"

cd "$APP_DIR/frontend"
npm install --omit=dev
npm run build
chown -R softmeter:softmeter "$APP_DIR/frontend"

systemctl restart softmeter-backend softmeter-frontend || true
systemctl --no-pager status softmeter-backend --lines=5 || true
systemctl --no-pager status softmeter-frontend --lines=5 || true
EOF

echo "==> Done. Health checks:"
curl -sf "http://${SERVER}/api/meters" -o /dev/null && echo "  backend OK" || echo "  backend unreachable"
curl -sf "http://${SERVER}/" -o /dev/null && echo "  frontend OK" || echo "  frontend unreachable"
