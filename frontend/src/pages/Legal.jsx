import { Link } from 'react-router';
import { useNegocio } from '../lib/negocio';

// Términos y condiciones y política de privacidad. Los datos del proveedor salen de Administración → Negocio.
// Texto base preparado a partir del FD01–FD03 (RN03–RN12); debe revisarlo la propietaria antes de publicarse.

const VIGENCIA = '15 de octubre de 2026';

function Seccion({ titulo, children }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl">{titulo}</h2>
      <div className="space-y-2 text-stone-700">{children}</div>
    </section>
  );
}

function Documento({ titulo, children }) {
  return (
    <article className="mx-auto max-w-3xl space-y-6 rounded-none border border-stone-200 bg-white p-6 sm:p-10">
      <header>
        <h1 className="text-4xl">{titulo}</h1>
        <p className="text-sm text-stone-500">Vigente desde el {VIGENCIA}</p>
      </header>
      {children}
    </article>
  );
}

function DatosProveedor({ negocio }) {
  if (!negocio) return <p>Cargando…</p>;
  return (
    <ul className="list-none space-y-0.5">
      <li>
        <strong>{negocio.razonSocial || negocio.nombre}</strong>
        {negocio.razonSocial && negocio.razonSocial !== negocio.nombre && ` (nombre comercial: ${negocio.nombre})`}
      </li>
      {negocio.ruc && <li>RUC: {negocio.ruc}</li>}
      <li>Dirección: {negocio.direccion}</li>
      {negocio.email && <li>Correo: {negocio.email}</li>}
      {negocio.telefono && <li>Teléfono: {negocio.telefono}</li>}
    </ul>
  );
}

export function Terminos() {
  const negocio = useNegocio();
  return (
    <Documento titulo="Términos y condiciones">
      <Seccion titulo="1. Quiénes somos">
        <DatosProveedor negocio={negocio} />
        <p>Al usar esta página y hacer un pedido aceptas estos términos. La aceptación de pedidos por medios electrónicos tiene validez según la Ley N.° 27291.</p>
      </Seccion>

      <Seccion titulo="2. Qué vendemos">
        <p>
          Pastel de choclo, humitas y bebidas elaborados en nuestro local de Pachía, para consumir en el local o recoger. Por ahora{' '}
          <strong>no hacemos delivery</strong>: los pedidos web se recogen en el local.
        </p>
      </Seccion>

      <Seccion titulo="3. Tu cuenta">
        <p>Para pedir por la web necesitas una cuenta con datos verdaderos. Eres responsable de guardar tu contraseña y de los pedidos hechos con tu cuenta.</p>
      </Seccion>

      <Seccion titulo="4. Precios y disponibilidad">
        <p>Los precios están en soles e incluyen el IGV. Se cobra el precio vigente al confirmar el pedido.</p>
        <p>
          Producimos cada día en cantidades limitadas. La disponibilidad que muestra la página se actualiza en tiempo real y se confirma al
          pagar: si un producto se agota, no se puede pedir.
        </p>
      </Seccion>

      <Seccion titulo="5. Pedidos anticipados">
        <ul className="list-disc space-y-1 pl-5">
          <li>Puedes pedir con hasta 7 días de anticipación.</li>
          <li>Los pedidos para el mismo día se aceptan hasta las 4:00 p. m. y con al menos 60 minutos de anticipación al recojo.</li>
          <li>Las fuentes enteras se encargan con al menos un día de anticipación, porque la cocción empieza de madrugada.</li>
          <li>La preferencia de corte (borde, centro, esquina o más dorado) no tiene costo y se atiende según la disponibilidad de la fuente.</li>
        </ul>
      </Seccion>

      <Seccion titulo="6. Pago">
        <p>
          Todo pedido anticipado se paga por adelantado y en su totalidad con Yape, al número del negocio que se muestra al pagar. Tus
          productos quedan separados por 10 minutos mientras yapeas y nos envías tu número de operación; si no se reporta en ese tiempo, se
          liberan.
        </p>
        <p>
          Nuestro personal confirma cada pago en la app de Yape del negocio, normalmente en pocos minutos dentro del horario de atención. Al
          confirmarlo recibes tu código de recojo. Las devoluciones se hacen por Yape al mismo número desde el que pagaste.
        </p>
      </Seccion>

      <Seccion titulo="7. Confirmación y recojo">
        <p>
          Cuando el pago se aprueba te enviamos un correo con tu <strong>código de recojo</strong>. Preséntalo en caja a la hora elegida: el
          pedido se entrega solo con ese código. Si no lo recoges a tiempo, lo guardamos hasta el cierre del día.
        </p>
      </Seccion>

      <Seccion titulo="8. Cancelaciones y devoluciones">
        <p>
          Puedes cancelar tu pedido desde "Mis pedidos" hasta <strong>2 horas antes</strong> de la hora de recojo. En ese caso te
          devolvemos el monto total al mismo medio de pago; el tiempo en que se refleja depende de tu banco o billetera.
        </p>
        <p>Pasado ese plazo ya no es posible cancelar, porque el pedido se prepara para la hora elegida.</p>
      </Seccion>

      <Seccion titulo="9. Comprobantes de pago">
        <p>Elige boleta o factura al hacer tu pedido. El comprobante electrónico se emite en el local y se entrega al recoger el pedido.</p>
      </Seccion>

      <Seccion titulo="10. Reclamos">
        <p>
          Si algo no salió bien, cuéntanos en el <Link to="/libro-reclamaciones" className="text-ink underline">Libro de Reclamaciones virtual</Link>.
          Respondemos en un plazo no mayor a 15 días hábiles.
        </p>
      </Seccion>

      <Seccion titulo="11. Ley aplicable">
        <p>
          Estos términos se rigen por las leyes del Perú, en especial el Código de Protección y Defensa del Consumidor (Ley N.° 29571). Tus
          datos se tratan según nuestra <Link to="/privacidad" className="text-ink underline">política de privacidad</Link>.
        </p>
        <p>Podemos actualizar estos términos; los cambios rigen desde su publicación y no afectan los pedidos ya pagados.</p>
      </Seccion>
    </Documento>
  );
}

export function Privacidad() {
  const negocio = useNegocio();
  return (
    <Documento titulo="Política de privacidad">
      <p className="text-stone-700">
        Protegemos tus datos personales conforme a la Ley N.° 29733, Ley de Protección de Datos Personales, y su reglamento (D.S. N.°
        016-2024-JUS).
      </p>

      <Seccion titulo="1. Responsable del tratamiento">
        <DatosProveedor negocio={negocio} />
      </Seccion>

      <Seccion titulo="2. Qué datos recopilamos">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Cuenta:</strong> nombre, correo, celular y contraseña (guardada cifrada; nadie puede leerla).</li>
          <li><strong>Pedidos:</strong> productos, fecha y hora de recojo, notas y estado del pago.</li>
          <li><strong>Comprobantes:</strong> DNI o RUC y razón social, si los indicas.</li>
          <li><strong>Libro de Reclamaciones:</strong> documento, domicilio, teléfono y el detalle de tu reclamo.</li>
          <li>
            <strong>Pagos:</strong> el número de operación de Yape y el nombre de la cuenta con la que pagaste, para verificar tu pago. No
            pedimos ni guardamos datos de tarjetas.
          </li>
        </ul>
        <p>
          No usamos cookies de publicidad ni de analítica. Tu navegador guarda solo tu sesión y tu carrito, para que la página funcione.
        </p>
      </Seccion>

      <Seccion titulo="3. Para qué los usamos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Crear y administrar tu cuenta.</li>
          <li>Registrar, cobrar y entregar tus pedidos, y avisarte su estado por correo.</li>
          <li>Emitir tus comprobantes de pago.</li>
          <li>Atender tus reclamos y quejas.</li>
          <li>Cumplir obligaciones legales y tributarias.</li>
        </ul>
        <p>No usamos tus datos para enviarte publicidad ni los vendemos. Si algún día quisiéramos hacerlo, te pediremos un consentimiento aparte.</p>
      </Seccion>

      <Seccion titulo="4. Con quién los compartimos">
        <p>Solo con quienes nos ayudan a prestar el servicio, y únicamente con los datos necesarios:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>El proveedor de correo electrónico, para enviarte confirmaciones.</li>
          <li>
            El proveedor de servidores en la nube donde funciona la plataforma. Sus servidores pueden estar fuera del Perú, por lo que puede
            haber una transferencia internacional de datos con las garantías que exige la ley.
          </li>
          <li>SUNAT, INDECOPI u otras autoridades, cuando la ley lo exija.</li>
        </ul>
      </Seccion>

      <Seccion titulo="5. Cuánto tiempo los guardamos">
        <p>
          Mientras tengas una cuenta activa y luego el tiempo que exijan las normas tributarias y de protección al consumidor (por ejemplo,
          los reclamos se conservan al menos dos años).
        </p>
      </Seccion>

      <Seccion titulo="6. Cómo los protegemos">
        <p>Toda la comunicación viaja cifrada (HTTPS), las contraseñas se guardan cifradas y solo el personal autorizado accede a la información que necesita según su función.</p>
      </Seccion>

      <Seccion titulo="7. Tus derechos">
        <p>
          Puedes pedir acceso, rectificación, cancelación u oposición al tratamiento de tus datos, y revocar tu consentimiento, escribiendo
          {negocio?.email ? (
            <>
              {' '}a <a href={`mailto:${negocio.email}`} className="text-ink underline">{negocio.email}</a>
            </>
          ) : (
            ' a nuestro correo de contacto'
          )}{' '}
          con una copia de tu documento de identidad. Te responderemos en los plazos que establece la ley.
        </p>
        <p>
          Si no estás conforme con nuestra respuesta, puedes acudir a la Autoridad Nacional de Protección de Datos Personales del Ministerio
          de Justicia y Derechos Humanos.
        </p>
      </Seccion>

      <Seccion titulo="8. Menores de edad">
        <p>Las cuentas son para mayores de 18 años. Un menor puede presentar un reclamo indicando a su padre, madre o apoderado.</p>
      </Seccion>

      <Seccion titulo="9. Cambios">
        <p>Si cambiamos esta política, publicaremos la nueva versión en esta página con su fecha de vigencia.</p>
      </Seccion>
    </Documento>
  );
}
