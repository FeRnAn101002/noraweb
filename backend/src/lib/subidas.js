const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const multer = require('multer');
const { ErrorHttp } = require('./errores');

const RAIZ_SUBIDAS = path.join(__dirname, '..', '..', 'uploads');
const TIPOS_IMAGEN = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const MAX_BYTES = 2 * 1024 * 1024;

// Middleware para subir una imagen a uploads/<carpeta>/ con nombre aleatorio
function subirImagen(carpeta) {
  const destino = path.join(RAIZ_SUBIDAS, carpeta);
  fs.mkdirSync(destino, { recursive: true });

  return multer({
    storage: multer.diskStorage({
      destination: destino,
      filename: (_req, archivo, cb) => cb(null, `${randomUUID()}${TIPOS_IMAGEN[archivo.mimetype]}`),
    }),
    limits: { fileSize: MAX_BYTES, files: 1 },
    fileFilter: (_req, archivo, cb) => {
      if (TIPOS_IMAGEN[archivo.mimetype]) cb(null, true);
      else cb(new ErrorHttp(400, 'La imagen debe ser JPG, PNG o WebP'));
    },
  }).single('imagen');
}

// Convierte errores de multer (p. ej. tamaño) en respuestas claras
function manejarSubida(middleware) {
  return (req, res, next) =>
    middleware(req, res, (err) => {
      if (err?.code === 'LIMIT_FILE_SIZE') return next(new ErrorHttp(400, 'La imagen no debe pesar más de 2 MB'));
      next(err);
    });
}

// Borra un archivo subido previamente (url pública /uploads/...)
function borrarSubida(urlPublica) {
  if (!urlPublica?.startsWith('/uploads/')) return;
  const ruta = path.join(RAIZ_SUBIDAS, urlPublica.replace('/uploads/', ''));
  if (ruta.startsWith(RAIZ_SUBIDAS)) fs.rm(ruta, { force: true }, () => {});
}

module.exports = { RAIZ_SUBIDAS, subirImagen, manejarSubida, borrarSubida };
