const { ErrorHttp } = require('../lib/errores');

// Valida req.body con un esquema zod y reemplaza el body por los datos limpios
function validar(esquema) {
  return (req, _res, next) => {
    const resultado = esquema.safeParse(req.body ?? {});
    if (!resultado.success) {
      const detalles = resultado.error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message }));
      return next(new ErrorHttp(400, 'Revisa los datos ingresados', detalles));
    }
    req.body = resultado.data;
    next();
  };
}

module.exports = { validar };
