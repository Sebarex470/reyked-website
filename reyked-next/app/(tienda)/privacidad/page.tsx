import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { BUSINESS_NAME, COOKIES_PATH, PRIVACY_PATH } from "@/lib/legal";
import { BUSINESS_RUT } from "@/lib/server/legal";
import { CONTACT_EMAIL } from "@/lib/site";

const title = "Política de privacidad";

export const metadata: Metadata = {
  title,
  description: "Cómo usa Reyked los datos para atender consultas y gestionar pedidos.",
  alternates: { canonical: PRIVACY_PATH },
};

export default function PrivacidadPage() {
  return (
    <LegalPage title={title}>
      <section>
        <h2>Responsable de los datos</h2>
        <p>{BUSINESS_NAME}{BUSINESS_RUT && `, RUT ${BUSINESS_RUT}`}. Para consultas y solicitudes sobre tus datos, escríbenos a <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
      </section>
      <section>
        <h2>Qué datos usamos y para qué</h2>
        <ul>
          <li><strong>Consultas y cotizaciones.</strong> Usamos tu nombre, correo y el contenido que envíes para responderte. Si eliges WhatsApp, el formulario prepara un mensaje con esos datos para que lo revises y envíes.</li>
          <li><strong>Pedidos.</strong> Al solicitar un pedido guardamos tu nombre, teléfono, correo y el detalle de los productos. Si solicitas despacho, también usamos la dirección de entrega. Los datos tributarios se solicitan cuando corresponde para documentar la venta.</li>
          <li><strong>Entrega, facturación y posventa.</strong> Usamos los datos necesarios para coordinar el pago y la entrega, emitir el documento correspondiente y atender cambios, devoluciones, garantías y reclamos.</li>
        </ul>
        <p>La autorización del formulario de pedido cubre esos fines. Cualquier suscripción a comunicaciones promocionales se solicita por separado.</p>
      </section>
      <section>
        <h2>Servicios que intervienen</h2>
        <p>Reyked utiliza servicios de alojamiento y almacenamiento para operar la tienda. Si solicitas despacho, podemos comunicar al transportista los datos necesarios para entregar tu pedido. También podemos comunicar los datos necesarios al servicio de facturación o a una autoridad cuando corresponda por ley.</p>
        <p>Si decides continuar por WhatsApp, ese servicio también recibe los datos incluidos en el mensaje preparado, según sus propias condiciones. La tienda no te pide números de tarjeta ni códigos de seguridad.</p>
      </section>
      <section>
        <h2>Conservación y derechos</h2>
        <p>Conservamos los datos durante el tiempo necesario para responder, gestionar el pedido y atender las obligaciones tributarias, de garantía u otras obligaciones legales aplicables.</p>
        <p>Puedes solicitar acceso, rectificación, eliminación o bloqueo de tus datos cuando corresponda, y retirar por escrito la autorización que hayas dado. Escríbenos al correo indicado con la solicitud y los datos mínimos para identificarla, como el número de pedido cuando aplique.</p>
      </section>
      <section>
        <h2>Cookies y almacenamiento del navegador</h2>
        <p>Puedes autorizar la medición de visitas con herramientas de Google y retirar ese permiso en cualquier momento. Si incorporamos publicidad personalizada, te pediremos una autorización aparte. Puedes revisar o cambiar tu elección en <Link href={COOKIES_PATH + "#preferencias"}>Cookies y preferencias</Link>.</p>
      </section>
    </LegalPage>
  );
}
