// Tickets de 80 mm para la impresora térmica (se imprimen con useImpresion)
import { textoCorte } from '../context/CarritoContext';

const fmt = (n) => Number(n).toFixed(2);
const fechaHora = (f = new Date()) =>
  new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Lima' }).format(new Date(f));
const hora = (f) => new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' }).format(new Date(f));
const TIPOS = { BOLETA: 'BOLETA', FACTURA: 'FACTURA' };
const METODOS = { EFECTIVO: 'Efectivo', YAPE: 'Yape', TARJETA: 'Tarjeta', PASARELA: 'Pago en línea' };

function Linea() {
  return <p>--------------------------------</p>;
}

function Fila({ izq, der, negrita }) {
  return (
    <p className={`flex justify-between gap-2 ${negrita ? 'font-bold' : ''}`}>
      <span>{izq}</span>
      <span className="whitespace-nowrap">{der}</span>
    </p>
  );
}

function Encabezado({ negocio }) {
  return (
    <div className="text-center">
      <p className="text-sm font-bold">{(negocio?.nombre ?? 'Pastel de Choclo y Humitas Nora').toUpperCase()}</p>
      {negocio?.razonSocial && <p>{negocio.razonSocial}</p>}
      {negocio?.ruc && <p>RUC {negocio.ruc}</p>}
      {negocio?.direccion && <p>{negocio.direccion}</p>}
    </div>
  );
}

function Ticket({ children }) {
  return <div className="ticket bg-white p-2 font-mono text-[12px] leading-snug text-black">{children}</div>;
}

export function TicketComanda({ comanda }) {
  const origen = comanda.canal === 'WEB' ? `WEB · ${comanda.cliente ?? comanda.pedido}` : comanda.canal === 'MOSTRADOR' ? 'PARA LLEVAR' : `MESA ${comanda.mesas.join('+')}`;
  return (
    <Ticket>
      <p className="text-center text-base font-bold">COMANDA #{comanda.numero}</p>
      <p className="text-center font-bold">{origen}</p>
      {comanda.mozo && <p className="text-center">Atiende: {comanda.mozo.nombres}</p>}
      {comanda.fechaRecojo && <p className="text-center">RECOJO {hora(comanda.fechaRecojo)}</p>}
      <p>{fechaHora(comanda.createdAt)}</p>
      <Linea />
      {comanda.items
        .filter((i) => !i.anulado)
        .map((i) => (
          <div key={i.id}>
            <p className="font-bold">
              {i.cantidad} {i.nombre}
            </p>
            {i.corte && <p>&gt;&gt; CORTE: {textoCorte(i.corte).toUpperCase()}</p>}
            {i.nota && <p>&nbsp;&nbsp;nota: {i.nota}</p>}
          </div>
        ))}
      <Linea />
    </Ticket>
  );
}

// Precuenta: detalle para que la mesa revise antes de pagar (no es comprobante)
export function TicketPrecuenta({ cuenta, negocio }) {
  return (
    <Ticket>
      <Encabezado negocio={negocio} />
      <p className="mt-1 text-center font-bold">PRECUENTA · MESA {cuenta.mesas.join('+')}</p>
      <p className="text-center">{fechaHora()}</p>
      <Linea />
      {cuenta.items.map((i) => (
        <Fila key={i.id} izq={`${i.cantidad} ${i.nombre}`} der={fmt(i.subtotal)} />
      ))}
      <Linea />
      <Fila izq="TOTAL S/" der={fmt(cuenta.total)} negrita />
      {cuenta.pagado > 0 && (
        <>
          <Fila izq="Pagado" der={fmt(cuenta.pagado)} />
          <Fila izq="Saldo S/" der={fmt(cuenta.saldo)} negrita />
        </>
      )}
      <p className="mt-2 text-center">No es comprobante de pago</p>
    </Ticket>
  );
}

/**
 * Comprobante de un pago: nota de venta interna con desglose de IGV.
 * @param {{comprobante: object, pago: object, detalle: {nombre:string, cantidad:number, subtotal:number}[], referencia: string, negocio: object}} p
 */
export function TicketComprobante({ comprobante, pago, detalle, referencia, negocio }) {
  return (
    <Ticket>
      <Encabezado negocio={negocio} />
      <p className="mt-1 text-center font-bold">NOTA DE VENTA</p>
      <p className="text-center font-bold">{comprobante.numeroCompleto}</p>
      <p className="text-center">{fechaHora(comprobante.createdAt)}</p>
      <p>{referencia}</p>
      {comprobante.docNumero && (
        <p>
          {comprobante.docTipo} {comprobante.docNumero}
          {comprobante.razonSocial && ` · ${comprobante.razonSocial}`}
        </p>
      )}
      <Linea />
      {detalle.map((d, n) => (
        <Fila key={n} izq={d.cantidad ? `${d.cantidad} ${d.nombre}` : d.nombre} der={fmt(d.subtotal)} />
      ))}
      <Linea />
      <Fila izq="Op. gravada" der={fmt(comprobante.opGravada)} />
      <Fila izq="IGV 18%" der={fmt(comprobante.igv)} />
      <Fila izq="TOTAL S/" der={fmt(comprobante.total)} negrita />
      {pago && (
        <>
          <Linea />
          <Fila izq={METODOS[pago.metodo] ?? pago.metodo} der={fmt(pago.recibido ?? pago.monto)} />
          {pago.vuelto > 0 && <Fila izq="Vuelto" der={fmt(pago.vuelto)} />}
        </>
      )}
      {comprobante.tipoSolicitado && <p className="mt-2 text-center">Su {TIPOS[comprobante.tipoSolicitado]} electrónica se entrega por separado</p>}
      <p className="mt-2 text-center">¡Gracias por su visita!</p>
    </Ticket>
  );
}

export function TicketCierre({ sesion, negocio }) {
  const r = sesion.resumen;
  return (
    <Ticket>
      <Encabezado negocio={negocio} />
      <p className="mt-1 text-center font-bold">CIERRE DE CAJA</p>
      <p>Apertura: {fechaHora(sesion.abiertaAt)}</p>
      <p>Cierre: {fechaHora(sesion.cerradaAt)}</p>
      <p>Abrió: {sesion.cajero?.nombres}</p>
      {sesion.cerradaPor && <p>Cerró: {sesion.cerradaPor}</p>}
      <Linea />
      <Fila izq="Fondo inicial" der={fmt(sesion.montoInicial)} />
      <Fila izq={`Efectivo (${r.porMetodo.EFECTIVO.cantidad})`} der={fmt(r.porMetodo.EFECTIVO.total)} />
      <Fila izq="Ingresos" der={fmt(r.ingresos)} />
      <Fila izq="Egresos" der={`-${fmt(r.egresos)}`} />
      <Fila izq="Efectivo esperado" der={fmt(r.efectivoEsperado)} negrita />
      <Fila izq="Efectivo contado" der={fmt(sesion.efectivoContado)} negrita />
      <Fila izq="DIFERENCIA" der={fmt(sesion.diferencia)} negrita />
      {sesion.observacion && <p>Obs.: {sesion.observacion}</p>}
      <Linea />
      <Fila izq={`Yape (${r.porMetodo.YAPE.cantidad})`} der={fmt(r.porMetodo.YAPE.total)} />
      <Fila izq={`Tarjeta (${r.porMetodo.TARJETA.cantidad})`} der={fmt(r.porMetodo.TARJETA.total)} />
      <Fila izq="Total cobrado en caja" der={fmt(r.totalCobrado)} negrita />
      <Fila izq={`Web en línea (${r.web.cantidad})`} der={fmt(r.web.total)} />
      {r.movimientos.length > 0 && (
        <>
          <Linea />
          {r.movimientos.map((m) => (
            <Fila key={m.id} izq={`${m.tipo === 'INGRESO' ? '+' : '-'} ${m.motivo}`} der={fmt(m.monto)} />
          ))}
        </>
      )}
      <p className="mt-6 text-center">______________________</p>
      <p className="text-center">Firma</p>
    </Ticket>
  );
}
