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

// El tipo declarado por el cliente (mimetype) no es confiable: se comprueba la firma real del archivo
function esImagenReal(ruta, mimetype) {
  let cabecera;
  try {
    const fd = fs.openSync(ruta, 'r');
    cabecera = Buffer.alloc(12);
    fs.readSync(fd, cabecera, 0, 12, 0);
    fs.closeSync(fd);
  } catch {
    return false;
  }
  if (mimetype === 'image/jpeg') return cabecera.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (mimetype === 'image/png') return cabecera.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimetype === 'image/webp') {
    return cabecera.subarray(0, 4).toString('latin1') === 'RIFF' && cabecera.subarray(8, 12).toString('latin1') === 'WEBP';
  }
  return false;
}

// Convierte errores de multer (p. ej. tamaño) en respuestas claras y descarta archivos que no son imágenes reales
function manejarSubida(middleware) {
  return (req, res, next) =>
    middleware(req, res, (err) => {
      if (err?.code === 'LIMIT_FILE_SIZE') return next(new ErrorHttp(400, 'La imagen no debe pesar más de 2 MB'));
      if (!err && req.file && !esImagenReal(req.file.path, req.file.mimetype)) {
        fs.rm(req.file.path, { force: true }, () => {});
        return next(new ErrorHttp(400, 'La imagen debe ser JPG, PNG o WebP'));
      }
      next(err);
    });
}

// Borra un archivo subido previamente (url pública /uploads/...)
function borrarSubida(urlPublica) {
  if (!urlPublica?.startsWith('/uploads/')) return;
  const ruta = path.join(RAIZ_SUBIDAS, urlPublica.replace('/uploads/', ''));
  if (ruta.startsWith(RAIZ_SUBIDAS + path.sep)) fs.rm(ruta, { force: true }, () => {});
}

module.exports = { RAIZ_SUBIDAS, subirImagen, manejarSubida, borrarSubida };
