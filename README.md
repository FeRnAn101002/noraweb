# NoraWeb

Plataforma web de gestión integral con pedidos anticipados y pago en línea para **Pastel de Choclo y Humitas Nora** (Pachía, Tacna).
Proyecto del curso Gestión de Proyectos de TI — UPT, 2026. Equipo CQV.

| Carpeta | Contenido |
|---|---|
| `backend/` | API REST (Node.js 22+, Express 5, Prisma 6, MySQL 8) y Socket.IO |
| `frontend/` | SPA (React 19, Vite 7, Tailwind CSS 4, React Router 7) |
| `docker-compose.yml` | MySQL 8.4, Mailpit (correo de prueba) y Adminer (visor de BD) |
| `docker/mysql/init/` | Script de permisos para el usuario de desarrollo |

> **Importante:** no guardes el proyecto dentro de Google Drive: Drive no soporta bien
> `node_modules` ni `.git`. El respaldo del código es GitHub (riesgo R10 del FD01).

## Requisitos

- Node.js 22 LTS o superior
- Docker Desktop
- Git

## Puesta en marcha (primera vez)

```bash
# 1. Servicios (MySQL en el puerto 3307, Mailpit, Adminer)
docker compose up -d

# 2. Dependencias de la raíz, backend y frontend
npm run instalar

# 3. Variables de entorno del backend
cp backend/.env.example backend/.env

# 4. Crear las tablas y cargar los datos de ejemplo
npm run db:migrate
npm run db:seed

# 5. Levantar API (4000) y frontend (5173)
npm run dev
```

Abrir http://localhost:5173.

### Uso diario

```bash
docker compose up -d   # si los contenedores están detenidos
npm run dev
```

## Direcciones locales

| Servicio | URL |
|---|---|
| Tienda / paneles | http://localhost:5173 |
| API | http://localhost:4000/api/health |
| Mailpit (correos enviados) | http://localhost:8025 |
| Adminer (servidor `mysql`, usuario `noraweb`, clave `noraweb_dev`, BD `noraweb`) | http://localhost:8080 |
| MySQL desde el host | `localhost:3307` |

## Usuarios de prueba (solo entorno local)

Clave para todos: `Nora2026!`. El personal también puede ingresar con PIN.

| Rol | Correo | PIN | Pantalla |
|---|---|---|---|
| Administradora | admin@noraweb.local | 1111 | /admin |
| Caja | caja@noraweb.local | 2222 | /caja |
| Cocina | cocina@noraweb.local | 3333 | /cocina |
| Mozo | mozo1@noraweb.local | 4444 | /mozo |
| Mozo | mozo2@noraweb.local | 5555 | /mozo |
| Cliente | cliente@noraweb.local | — | / |

## Datos de ejemplo (`backend/prisma/seed.js`)

- Productos y precios del FD01 (pastel dulce S/ 7.00, salado S/ 8.00, humita dulce S/ 3.50, humita salada S/ 4.50).
- Bebidas y fuentes enteras con **precios de referencia que la propietaria debe confirmar**.
- Stock de hoy registrado (la humita dulce aparece **Agotada** para probar la RN02) y cupos de preventa para los próximos 7 días.
- 12 mesas, series de comprobantes (NV01, B002, F002, BC02) y reglas de negocio en `configuracion`.
- Dos pedidos demo: uno web pagado y otro de las mesas 4+5 unidas con comanda en cocina.

El seed se puede volver a ejecutar sin duplicar datos ni descuadrar el stock.

## Probar en el local con celulares (misma red Wi-Fi)

```bash
npm run dev:lan
```

Vite mostrará una dirección `http://192.168.x.x:5173` para abrir desde los celulares.
Sin HTTPS no funcionan la cámara (lector de QR) ni el aviso de pago de la pasarela; para eso usar
**Cloudflare Tunnel** (`cloudflared tunnel --url http://localhost:5173`), que da una URL HTTPS pública gratuita.

## Pruebas

```bash
npm test   # requiere los contenedores levantados y la BD sembrada
```

- `backend/tests/disponibilidad.test.js`: reglas de stock (unitarias, sin BD).
- `backend/tests/api.test.js`: salud, catálogo y autenticación (integración con MySQL).
- `backend/tests/sprint1.test.js`: stock del día (RN01, ajustes, sobreventa concurrente), preventa, productos e imágenes, usuarios.
  Crea sus propios datos y los borra al terminar.
- `backend/tests/reglas.test.js`: horarios de recojo (RN03, RN04), cancelación (RN07), preventa y firma HMAC de Izipay.
- `backend/tests/sprint2.test.js`: reserva de stock, pago aprobado/rechazado, vencimiento a los 10 min, IPN (firma,
  idempotencia, monto alterado, pago tardío) y cancelación con devolución.
- `backend/tests/reclamos.test.js`: Libro de Reclamaciones (plazo de 15 días hábiles, hoja virtual) y datos del negocio.
- `backend/tests/sprint3.test.js`: mesas (unir, separar), pedido en salón y pedidos web en cocina.
- `backend/tests/sprint4.test.js`: caja (sesión, cobro y división de cuentas, mostrador), recojo de pedidos web y reportes.
- `backend/tests/yape.test.js`: pago con Yape reportado por el cliente y verificado en caja.

Las mismas pruebas y la compilación del frontend se ejecutan en GitHub Actions (`.github/workflows/ci.yml`)
en cada `push` y `pull request`.

## Pedidos anticipados y pagos (Sprint 2)

Flujo: catálogo (elige el día) → carrito (corte y nota) → `/checkout` (hora, boleta/factura, términos) →
`/pagar/:codigo` (10 min de reserva) → `/pedidos/:codigo` (código de recojo con QR).

- Al confirmar el checkout se crea el pedido **Pendiente de pago** y se **reserva** el stock del día de recojo
  (RN06). Para días sin producción registrada se usa el cupo de preventa.
- Una tarea en el servidor libera cada minuto las reservas vencidas.
- Un pago rechazado deja reintentar mientras dure la reserva.
- Si un pago llega tarde (ya vencido) se confirma si aún hay stock; si no, queda registrado en `auditoria`
  como `REEMBOLSO_PENDIENTE`. Igual pasa si el monto pagado no coincide con el pedido.
- Al confirmarse: código de recojo, comanda para cocina (evento `comanda:nueva`) y correo de confirmación.

### Solicitudes para otros días (RN04)

La dueña solo registra el stock del día; los pedidos para otros días los aprueba ella.

- Para **hoy** se vende contra la producción registrada, como arriba.
- Para **otro día** el cupo de preventa (`/admin/preventa`) es opcional: si alcanza, el pedido se paga al instante.
  Si no hay cupo o no alcanza, el producto se ve **A pedido** y el pedido queda **Solicitado**, sin reserva ni cobro.
- En **Caja → Solicitudes** (o **Administración → Solicitudes**) suena un aviso. **Aprobar** amplía el cupo de ese
  día con lo aprobado, separa el stock y da 2 horas para pagar con Yape (`reglas.pedidos.horasPagoAprobado`).
  **Rechazar** exige motivo; el cliente lo ve al instante y no se le cobra nada.
- Si el pedido aprobado no se paga a tiempo, vence y devuelve lo comprometido del cupo. Una solicitud sin revisar
  se cierra sola al llegar la hora de recojo.
- Código: `backend/src/modules/pedidos/solicitudes.service.js` y `frontend/src/features/caja/Solicitudes.jsx`.

### Pasarela

`PASARELA` en `backend/.env` elige la implementación (todas cumplen la misma interfaz):

| Valor | Uso |
|---|---|
| `simulador` (por defecto) | Desarrollo sin credenciales: botones "Simular pago aprobado / rechazado". Desactivado en producción. |
| `yape` | **Usado en producción.** QR y número Yape del negocio; la caja confirma cada pago. Sin comisión. |
| `izipay` | Formulario incrustado de Izipay (tarjeta y Yape). Requiere las claves de API REST. Desactivado por decisión del negocio. |

Con **Yape**:

1. En *Administración → Negocio → Pago con Yape* se cargan el celular, el titular y el QR (Mi QR → Descargar en la app).
2. El cliente yapea y reporta su número de operación; el pedido queda **Verificando tu Yape** y ya no vence.
3. En *Caja → Pagos Yape* (o *Administración → Pagos Yape*) suena un aviso; se busca el pago en la app y se
   pulsa **Sí llegó, confirmar** o **No llegó** con un motivo. El cliente ve el resultado al instante.
4. Las devoluciones de pedidos cancelados se hacen a mano desde la app de Yape.

Para usar **Izipay sandbox**:

1. En el Back Office de Izipay: *Configuración → Tienda → Claves de API REST*. Copiar las de **prueba** a
   `IZIPAY_USERNAME`, `IZIPAY_PASSWORD` (testpassword_…), `IZIPAY_PUBLIC_KEY` y `IZIPAY_HMAC_KEY`.
2. Poner `PASARELA=izipay` y reiniciar la API.
3. IPN (aviso servidor a servidor): exponer la API con `cloudflared tunnel --url http://localhost:4000` y
   configurar `https://<túnel>/api/pagos/izipay/ipn` en *Configuración → Reglas de notificaciones → URL de
   notificación al final del pago* (o en `IZIPAY_IPN_URL`). Sin IPN el pedido igual se confirma por el retorno
   del navegador, que se valida con la clave HMAC.
4. Probar con las tarjetas de prueba de la documentación de Izipay.

## Libro de Reclamaciones y textos legales (Sprint 2b)

- `/libro-reclamaciones`: Hoja de Reclamación virtual con datos del proveedor, del consumidor (y apoderado si es
  menor), bien contratado, reclamo o queja, pedido y medio de respuesta. Genera un correlativo `R-AAAA-NNNNNN`,
  calcula la fecha límite (**15 días hábiles**, sin fines de semana ni feriados) y envía copia inmediata al
  consumidor y aviso al negocio. Se puede imprimir la constancia.
- `/admin/reclamos`: pendientes ordenados por vencimiento, con alerta de días hábiles restantes; la respuesta se
  envía por correo o queda registrada para enviarla por carta.
- `/admin/negocio`: razón social, RUC, dirección y correos (se muestran en la hoja, términos y privacidad) y la
  lista de feriados.
- `/terminos` y `/privacidad`: redactados a partir de las reglas de negocio del SRS (RN03–RN12), la Ley 29571 y la
  Ley 29733. **Deben revisarlos la propietaria (y de ser posible un abogado) antes del piloto.**

Pendientes fuera del sistema, a cargo del negocio:

1. Completar razón social y RUC en *Administración → Negocio*.
2. Inscribir el banco de datos de clientes en el Registro Nacional de Protección de Datos Personales.
3. Verificar cada año los feriados con la publicación oficial en El Peruano.
4. No borrar reclamos en producción: el correlativo debe ser continuo y se conservan al menos dos años.

## Salón y cocina (Sprint 3)

| Ruta | Rol | Qué hace |
|---|---|---|
| `/mozo` | Mozo (y caja) | Plano de mesas por estado: libre, ocupada, platos listos, pidió la cuenta. "Unir mesas" abre varias juntas. |
| `/mozo/pedido/:codigo` | Mozo | Productos con stock en vivo, ronda con corte y nota, "Enviar a cocina", anular o cambiar ítems con motivo, servir, pedir la cuenta, unir, separar o cambiar de mesa |
| `/cocina` | Cocina | Tablero Nuevas → En preparación → Listas, con minutos de espera (rojo desde 15 min), corte resaltado, sonido e impresión del ticket de 80 mm |

- Al enviar una ronda el stock se descuenta en la misma transacción; si no alcanza, no se envía nada.
- Anular un ítem exige motivo y queda en `auditoria`. Si cocina aún no empezó la comanda, el producto vuelve al
  stock; si ya la empezó, no (es merma). Un pedido pagado solo lo modifican caja o administración (RN10).
- Dos mozos no pueden abrir la misma mesa a la vez: las mesas se bloquean dentro de la transacción.
- Los pedidos web aparecen en cocina el día de recojo, ordenados para estar listos 30 min antes; al marcarse
  "Lista" el pedido del cliente pasa a "Listo para recoger".
- Las mesas con consumo se liberan al cobrar en caja (Sprint 4).
- **Impresión automática** en la laptop de cocina: activar "Imprimir automáticamente" y abrir Chrome con
  `--kiosk-printing` para que no aparezca el diálogo de impresión.

## Caja y reportes (Sprint 4)

| Ruta | Rol | Qué hace |
|---|---|---|
| `/caja/sesion` | Caja | Abrir con fondo inicial, ingresos/egresos con motivo, cierre con arqueo (efectivo contado contra esperado; si no cuadra exige observación) e impresión del cierre |
| `/caja/cobrar` | Caja | Cuentas de mesa (primero las que pidieron la cuenta). Dividir todo junto, en partes iguales, por ítems o por monto; efectivo con vuelto, Yape o tarjeta; un comprobante por pago; precuenta. Al saldar, la mesa queda libre. |
| `/caja/mostrador` | Caja | Venta para llevar: descuenta stock, cobra, imprime y manda la comanda a cocina; se entrega cuando cocina la marca lista |
| `/caja/recojos` | Caja | Pedidos web de hoy; entrega solo con el código de recojo (o escaneando el QR en Chrome/Edge) |
| `/admin/reportes` | Admin | Ventas por día y canal, métodos de pago, productos más vendidos y demanda promedio por día de la semana; descarga CSV para Excel e impresión a PDF |

**Comprobantes:** mientras no se integre un proveedor de facturación electrónica (PSE/OSE), NoraWeb emite una
**nota de venta interna** (serie `NV01`) con el desglose de IGV. Si el cliente pide boleta o factura, queda
registrado en la nota y el comprobante electrónico se emite en el sistema de facturación vigente (RN12).

**Impresión:** los tickets se imprimen con `window.print()` en formato de 80 mm, uno por página (por ejemplo, un
comprobante por cada persona al dividir la cuenta). En la PC de caja conviene abrir Chrome con
`--kiosk-printing` y dejar la ticketera como impresora predeterminada.

## Pantallas del Sprint 1

| Ruta | Rol | Qué hace |
|---|---|---|
| `/cocina` | Cocina | Registra la producción del día una sola vez (±1 y ±12 por fuente) y ve la disponibilidad en vivo |
| `/admin/productos` | Admin | Productos, precios, fotos, fuentes enteras como porciones de otro producto, categorías |
| `/admin/stock` | Admin | Lo mismo que cocina, más ajustes con motivo y conteo de bebidas |
| `/admin/preventa` | Admin | Cupo de venta web por producto para los próximos 7 días |
| `/admin/usuarios` | Admin | Alta con clave temporal, roles, PIN, restablecer clave, desactivar |
| `/cambiar-clave` | Personal | Obligatorio al ingresar con clave temporal |

Todos los cambios de stock, precios y usuarios quedan en la tabla `auditoria`.

## Estructura del backend

```
backend/src/
  config/env.js          variables de entorno
  lib/                   prisma, correo, fechas (hora de Lima), códigos, errores
  middlewares/           JWT y roles, validación con zod, manejo de errores
  modules/<módulo>/      rutas → servicio (reglas de negocio) → Prisma
  sockets/               Socket.IO con salas por rol (salon, caja, cocina, admin)
```

## Estado

| Sprint | Alcance | Estado |
|---|---|---|
| Base | Repositorio, BD, seed, catálogo con disponibilidad, login con contraseña y PIN | ✅ |
| 1 | Stock del día (cocina), ajustes con motivo, cupos de preventa, productos y categorías con fotos, usuarios con clave temporal y PIN | ✅ |
| 2 | Registro de clientes, carrito con corte, pedidos anticipados con horario, reserva de 10 min, pago (simulador + Izipay), IPN, código de recojo con QR, correo, cancelación con devolución | ✅ (Izipay falta probar con credenciales sandbox) |
| 2b | Libro de Reclamaciones virtual (plazo de 15 días hábiles con feriados), panel de respuesta, términos, privacidad, datos del negocio | ✅ (textos legales por revisar con la propietaria) |
| 3 | Plano de mesas (unir, separar, mover, liberar), pedidos desde el celular del mozo con descuento de stock, anulaciones con motivo, tablero de cocina en tiempo real con sonido e impresión, aviso al mozo, pedidos web del día en cocina | ✅ |
| 4 | Caja (apertura, movimientos, cierre con arqueo), cobro con división por ítems, partes iguales o monto, pago mixto con vuelto, nota de venta con IGV, venta para llevar, entrega de pedidos web con código o QR, tickets de 80 mm y reportes con exportación | ✅ |
