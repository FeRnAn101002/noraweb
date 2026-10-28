#!/usr/bin/env bash
# Publica la versión actual en la VM. Se ejecuta desde la raíz del repo, en Git Bash:
#   bash deploy/publicar.sh
# Lee el destino de deploy/destino.local (no se sube a git):  SERVIDOR=azureuser@pastelnora.chilecentral.cloudapp.azure.com
set -euo pipefail
cd "$(dirname "$0")/.."
source <(tr -d "" < deploy/destino.local)
: "${SERVIDOR:?Define SERVIDOR en deploy/destino.local}"
LLAVE="${LLAVE:-$HOME/.ssh/noraweb_azure}"
SSH=(ssh -i "$LLAVE" -o StrictHostKeyChecking=accept-new "$SERVIDOR")

echo "→ Compilando la tienda"
npm run build --prefix frontend >/dev/null

echo "→ Empaquetando (solo archivos del repositorio: sin .env, sin node_modules, sin fotos subidas)"
paquete="$(mktemp -d)/noraweb.tgz"
{ git ls-files --cached --others --exclude-standard backend deploy; find frontend/dist -type f; } | tar -czf "$paquete" -T -

echo "→ Subiendo a $SERVIDOR"
scp -i "$LLAVE" -q "$paquete" "$SERVIDOR:/tmp/noraweb.tgz"

"${SSH[@]}" bash -s <<'REMOTO'
set -euo pipefail
cd /srv/noraweb
rm -rf frontend/dist
tar -xzf /tmp/noraweb.tgz && rm /tmp/noraweb.tgz
cd backend
npm ci --no-audit --no-fund --loglevel=error
npx prisma migrate deploy
pm2 startOrReload /srv/noraweb/deploy/ecosystem.config.cjs --update-env
pm2 save >/dev/null
REMOTO

echo "✓ Publicado"
