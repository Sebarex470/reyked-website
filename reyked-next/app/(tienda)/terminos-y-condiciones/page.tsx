import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { BUSINESS_NAME, PRIVACY_PATH, TERMS_PATH } from "@/lib/legal";
import { BUSINESS_RUT, LEGAL_REPRESENTATIVE } from "@/lib/server/legal";
import { CONTACT_EMAIL, STORE_ADDRESS, WHATSAPP_NUMBER, WHATSAPP_URL } from "@/lib/site";

const title = "Términos y condiciones";

export const metadata: Metadata = {
  title,
  description: "Condiciones de cotización, pedidos y compras en Reyked.",
  alternates: { canonical: TERMS_PATH },
};

export default function TerminosPage() {
  return (
    <LegalPage title={title} description="Condiciones para cotizar, solicitar y comprar productos en Reyked.">
      <section>
        <h2>Quién vende</h2>
        <dl className="info legal-identity">
          <div><dt>Razón social</dt><dd>{BUSINESS_NAME}</dd></div>
          {BUSINESS_RUT && <div><dt>RUT</dt><dd>{BUSINESS_RUT}</dd></div>}
          <div><dt>Domicilio y retiro</dt><dd>{STORE_ADDRESS}, Región del Biobío</dd></div>
          {LEGAL_REPRESENTATIVE && <div><dt>Representante legal</dt><dd>{LEGAL_REPRESENTATIVE}</dd></div>}
          <div><dt>Correo</dt><dd><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></dd></div>
          <div><dt>Teléfono y WhatsApp</dt><dd><a href={WHATSAPP_URL}>{WHATSAPP_NUMBER}</a></dd></div>
        </dl>
        <p>Reyked se comunica contigo por el correo o número de teléfono que indiques, incluido WhatsApp para coordinar tu solicitud.</p>
      </section>
      <section>
        <h2>Productos, precios y disponibilidad</h2>
        <p>Los precios se expresan en pesos chilenos. El resumen de los productos muestra el IVA y el total de los productos con IVA. Cuando un producto aparece como «Cotizar», solicita el precio y la disponibilidad antes de comprar.</p>
        <p>Antes de aceptar la compra, Reyked te informa la disponibilidad, el precio total, los medios de pago, el costo desglosado del despacho si eliges envío y el plazo o rango de entrega.</p>
      </section>
      <section>
        <h2>Solicitud y confirmación de compra</h2>
        <p>Revisa los productos, cantidades, datos de contacto y modalidad de entrega antes de preparar la solicitud. El sitio genera un número de pedido para que lo compartas con Reyked por WhatsApp. Ese registro prepara la solicitud y todavía no realiza ningún cobro.</p>
        <p>Reyked coordina por escrito el precio final, la disponibilidad, el medio de pago y la entrega. Cuando aceptes expresamente la oferta final, Reyked debe enviarte por escrito la confirmación y una copia de las condiciones aplicables a tu compra, en un formato que puedas guardar o imprimir.</p>
        <p>Si necesitas factura, indica los datos tributarios al solicitarla. El sitio no pide datos de tarjeta.</p>
      </section>
      <section>
        <h2>Envío y retiro</h2>
        <p>Puedes solicitar retiro en tienda o despacho. Cuando corresponda un envío por pagar, Reyked informa antes de la compra el costo, a quién se paga y las condiciones de entrega. Revisa los detalles en <Link href="/envios">Envíos y retiro</Link>.</p>
      </section>
      <section>
        <h2>Garantía, retracto y devoluciones</h2>
        <p>Si un producto presenta una falla cubierta por la garantía legal, puedes elegir entre reparación gratuita, cambio o devolución del dinero dentro de los seis meses desde que lo recibiste. En las compras a distancia puedes ejercer el retracto dentro de los diez días desde la recepción, con las condiciones y excepciones que establece la ley.</p>
        <p>Consulta los plazos, las formas de contacto y el procedimiento en <Link href="/cambios">Cambios y devoluciones</Link>.</p>
      </section>
      <section>
        <h2>Consultas y datos personales</h2>
        <p>Puedes escribirnos para hacer preguntas, solicitar posventa o presentar un reclamo. El tratamiento de tus datos se explica en la <Link href={PRIVACY_PATH}>Política de privacidad</Link>. Tus derechos como consumidor se rigen por la legislación chilena aplicable.</p>
      </section>
    </LegalPage>
  );
}
