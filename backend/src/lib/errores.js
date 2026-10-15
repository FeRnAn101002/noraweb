// Error de negocio con código HTTP; el middleware de errores lo convierte en respuesta JSON.
class ErrorHttp extends Error {
  constructor(status, mensaje, detalles) {
    super(mensaje);
    this.status = status;
    this.detalles = detalles;
  }
}

module.exports = { ErrorHttp };
