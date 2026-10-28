# Despliegue del piloto en Azure for Students

NoraWeb corre en una sola máquina virtual con Nginx, la API (Node 22 + PM2) y la tienda compilada.
La base de datos va en Azure Database for MySQL Flexible Server. Todo entra en los servicios gratuitos
de Azure for Students; lo único que consume crédito es la IP pública y el tráfico (unos pocos dólares).

| Pieza | Servicio | Costo |
|---|---|---|
| Servidor | VM Linux Ubuntu 24.04, tamaño B1s (750 h/mes gratis) | Gratis |
| Base de datos | MySQL Flexible Server B1ms, 32 GB, respaldos de 7 días | Gratis 12 meses |
| Dirección | `NOMBRE.REGION.cloudapp.azure.com` + HTTPS de Let's Encrypt | Gratis |

**No usar App Service F1**: limita a 5 conexiones WebSocket y Socket.IO las necesita.

## 1. Crear los recursos (una sola vez)

Con la [CLI de Azure](https://learn.microsoft.com/cli/azure/install-azure-cli) y la sesión iniciada (`az login`):

```bash
GRUPO=noraweb-piloto
REGION=chilecentral            # si la suscripción no la permite: eastus2
NOMBRE=pastelnora             # queda pastelnora.chilecentral.cloudapp.azure.com
DB=noraweb-db-$RANDOM
ssh-keygen -t ed25519 -f ~/.ssh/noraweb_azure -N ""

az group create -n $GRUPO -l $REGION
az vm create -g $GRUPO -n noraweb-vm --image Ubuntu2404 --size Standard_B1s \
  --admin-username azureuser --ssh-key-values ~/.ssh/noraweb_azure.pub \
  --public-ip-sku Standard --public-ip-address-dns-name $NOMBRE --os-disk-size-gb 30
az vm open-port -g $GRUPO -n noraweb-vm --port 80,443 --priority 900
az mysql flexible-server create -g $GRUPO -n $DB -l $REGION --tier Burstable --sku-name Standard_B1ms \
  --storage-size 32 --version 8.0.21 --admin-user noraadmin --admin-password 'CLAVE_LARGA' \
  --public-access $(az vm show -d -g $GRUPO -n noraweb-vm --query publicIps -o tsv) --yes
az mysql flexible-server db create -g $GRUPO -s $DB -d noraweb
```

La base solo acepta conexiones desde la IP de la VM.

**Alerta de presupuesto:** Portal → Cost Management → Presupuestos → US$ 5 con aviso al correo.

## 2. Preparar la VM (una sola vez)

```bash
scp -i ~/.ssh/noraweb_azure -r deploy azureuser@DOMINIO:/tmp/noraweb-deploy
ssh -i ~/.ssh/noraweb_azure azureuser@DOMINIO \
  "sudo DOMINIO=DOMINIO CORREO=tu@correo.com bash /tmp/noraweb-deploy/preparar-vm.sh"
```

Instala Node 22, PM2, Nginx, el cortafuegos y el certificado HTTPS (se renueva solo).

Luego crear `/srv/noraweb/backend/.env` a partir de [`deploy/backend.env.example`](../deploy/backend.env.example).

## 3. Publicar (cada vez que haya cambios)

En tu equipo, crear `deploy/destino.local` (no se sube a git):

```bash
SERVIDOR=azureuser@DOMINIO
```

y desde la raíz del repo, en Git Bash:

```bash
bash deploy/publicar.sh
```

Compila la tienda, sube el código, instala dependencias, aplica las migraciones (`prisma migrate deploy`,
nunca `migrate reset`) y reinicia la API sin cortar el servicio.

## 4. Datos iniciales (solo la primera vez)

```bash
ssh -i ~/.ssh/noraweb_azure azureuser@DOMINIO
cd /srv/noraweb/backend
ADMIN_EMAIL=correo@real.com ADMIN_NOMBRE="Nombre" ADMIN_CLAVE='clave-temporal-larga' node prisma/produccion.js
```

Crea el catálogo, las mesas, las series propias (B002/F002/NV01; B001 la usa Nubefact), los datos del
negocio (RUC 10706583241, Distrito Pachía S/N) y la cuenta de administración, que debe cambiar su clave al
primer ingreso. Los mozos, la caja y la cocina se crean después desde **Administración → Usuarios**.
Antes de abrir la tienda: cargar el stock del día y el cupo de preventa en **Administración**.

## 5. Operación

| Tarea | Comando (en la VM) |
|---|---|
| Ver si la API está viva | `pm2 status` |
| Ver errores | `pm2 logs noraweb-api --lines 100` |
| Reiniciar la API | `pm2 restart noraweb-api` |
| Respaldo manual | `mysqldump -h SERVIDOR.mysql.database.azure.com -u noraadmin -p --ssl-mode=REQUIRED noraweb > respaldo.sql` |

Azure guarda además respaldos automáticos de 7 días de la base.

## 6. Al terminar el piloto

La suscripción de estudiante es personal y vence: los datos de los clientes (Ley 29733) no deben quedarse ahí.
Exportar con `mysqldump`, importarlos en el servidor de la empresa (presupuestado en FD01) y borrar el grupo:

```bash
az group delete -n noraweb-piloto
```

## Pendientes para operar en serio

- **Pago con Yape:** con `PASARELA=yape` el cliente yapea al QR del negocio y reporta su número de operación;
  la caja lo confirma en **Caja → Pagos Yape** (o **Administración → Pagos Yape**) después de verlo en la app.
  Antes de abrir la tienda, cargar el número, el titular y el QR en **Administración → Negocio**. Las devoluciones
  de pedidos cancelados se hacen a mano desde la app de Yape. El simulador está desactivado en producción.
- **Correos:** sin SMTP (Brevo o Resend gratis) no salen la confirmación con el código de recojo ni las
  constancias del Libro de Reclamaciones.
- **Comprobantes:** el negocio emite boletas y facturas en Nubefact (serie B001). NoraWeb emite nota de venta
  interna; la integración con la API de Nubefact necesita su token.
