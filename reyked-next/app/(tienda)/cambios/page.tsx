import type { Metadata } from "next";
import { Crumbs } from "@/components/Crumbs";
import { Human } from "@/components/Human";
import { CONTACT_EMAIL, WHATSAPP_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Cambios y devoluciones",
  description: "Cómo gestionar un cambio, reparación o devolución con Reyked.",
  alternates: { canonical: "/cambios" },
};

export default function Cambios() {
  return (
    <div className="wrap page">
      <Crumbs items={[["Inicio", "/"], ["Cambios y devoluciones", null]]} />
      <h1>Cambios y devoluciones</h1>
      <div className="cards3">
        <section className="infocard">
          <h2>Garantía legal</h2>
          <p>Si un producto tiene una falla cubierta por la ley, puedes elegir entre reparación gratuita, cambio o devolución del dinero durante los seis meses siguientes a la recepción. Puedes acreditar tu compra con la boleta, factura u otro comprobante válido.</p>
        </section>
        <section className="infocard">
          <h2>Retracto en compras a distancia</h2>
          <p>Puedes arrepentirte dentro de los diez días siguientes a la recepción del producto, en los casos que establece la ley. Si no recibiste la confirmación escrita exigida por la ley, el plazo se extiende a noventa días.</p>
          <p>Las exclusiones válidas deben informarse de manera destacada antes de contratar. Puedes usar el mismo medio que usaste para comprar.</p>
        </section>
        <section className="infocard">
          <h2>Solicita ayuda</h2>
          <p>Escríbenos por <a href={WHATSAPP_URL}>WhatsApp</a> o a <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Indica el producto, el número de pedido o comprobante y si solicitas garantía, retracto u otra solución.</p>
          <p>En caso de retracto, Reyked restituirá las sumas que le hayas abonado, sin retener gastos, a la brevedad posible y como máximo dentro de los cuarenta y cinco días siguientes a tu comunicación.</p>
        </section>
      </div>
      <Human />
    </div>
  );
}
