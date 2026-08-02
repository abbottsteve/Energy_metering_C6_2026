#!/usr/bin/env bash
# One-time provisioning for the Soft Energy Meter (bare-metal, Ubuntu 22.04).
# Run as root:  sudo bash provision.sh
set -euo pipefail

echo "==> Installing system packages"
apt-get update
apt-get install -y curl rsync nginx redis-server postgresql postgresql-contrib \
  timescaledb-2-postgresql-14 mosquitto mosquitto-clients

echo "==> Node.js 20"
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

echo "==> TimescaleDB tuning"
timescaledb-tune --quiet --yes || true
systemctl restart postgresql

echo "==> Creating app user + directories"
id -u softmeter &>/dev/null || useradd -r -m -s /bin/bash softmeter
mkdir -p /var/www/softmeter/backend /var/www/softmeter/frontend /var/log/softmeter
chown -R softmeter:softmeter /var/www/softmeter /var/log/softmeter

echo "==> Database: softmeter user + timescaledb"
sudo -u postgres psql <<'SQL'
CREATE USER softmeter WITH PASSWORD 'change-me';
CREATE DATABASE softmeter OWNER softmeter;
\c softmeter
CREATE EXTENSION IF NOT EXISTS timescaledb;
SQL

echo "==> Enabling services"
systemctl enable --now postgresql redis-server mosquitto nginx

echo "==> Done."
echo "Next steps:"
echo "  1. Set DB_PASSWORD in /var/www/softmeter/backend/.env (match the CREATE USER above)"
echo "  2. Set MQTT_USER/MQTT_PASSWORD/MQTT_TOPIC_FILTER (see backend/info.txt)"
echo "  3. cp deploy/systemd/*.service /etc/systemd/system/ && systemctl daemon-reload"
echo "  4. cp deploy/nginx/softmeter.conf /etc/nginx/sites-available/ && ln -sf ... && nginx -t && systemctl reload nginx"
echo "  5. npm install && npm run build in backend + frontend, then systemctl start softmeter-backend softmeter-frontend"
