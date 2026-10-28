#!/usr/bin/env bash
# Prepara una VM Ubuntu 24.04 recién creada para NoraWeb. Se ejecuta una sola vez, como root:
#   sudo DOMINIO=pastelnora.chilecentral.cloudapp.azure.com [CORREO=tu@correo.com] bash preparar-vm.sh
set -euo pipefail
: "${DOMINIO:?Falta DOMINIO}"
USUARIO_APP="${SUDO_USER:-azureuser}"

export DEBIAN_FRONTEND=noninteractive
timedatectl set-timezone America/Lima

# Memoria de intercambio: la VM gratuita tiene ~1 GB de RAM y npm/prisma la necesitan
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update -y
apt-get install -y ca-certificates curl gnupg nginx certbot python3-certbot-nginx ufw

# Node.js 22 (NodeSource) y PM2
if ! command -v node >/dev/null || ! node -v | grep -q '^v22'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
npm install -g pm2

# Carpeta de la aplicación
mkdir -p /srv/noraweb/backend/uploads /srv/noraweb/frontend/dist
chown -R "$USUARIO_APP":"$USUARIO_APP" /srv/noraweb

# Nginx
sed "s/__DOMINIO__/$DOMINIO/" /tmp/noraweb-deploy/nginx-noraweb.conf > /etc/nginx/sites-available/noraweb
ln -sf /etc/nginx/sites-available/noraweb /etc/nginx/sites-enabled/noraweb
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# Cortafuegos: solo SSH y web
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

# HTTPS gratis con Let's Encrypt (se renueva solo)
# Sin CORREO no llegan avisos de vencimiento, pero la renovación es automática igual
if [ -n "${CORREO:-}" ]; then registro=(-m "$CORREO" --no-eff-email); else registro=(--register-unsafely-without-email); fi
certbot --nginx -d "$DOMINIO" "${registro[@]}" --agree-tos --redirect -n

# PM2 arranca con la VM
env PATH="$PATH" pm2 startup systemd -u "$USUARIO_APP" --hp "/home/$USUARIO_APP" >/dev/null

echo "VM lista para $DOMINIO"
