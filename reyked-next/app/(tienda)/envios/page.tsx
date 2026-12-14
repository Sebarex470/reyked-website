import type { Metadata } from "next";
import { Crumbs } from "@/components/Crumbs";
import { Human } from "@/components/Human";
import { STORE_ADDRESS, STORE_HOURS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Envíos y retiro",
  description: "Retiro en tienda en Concepción y envíos por pagar a todo Chile.",
  alternates: { canonical: "/envios" },
};

export default function Envios() {
  return (
    <div className="wrap page">
      <Crumbs items={[["Inicio", "/"], ["Envíos y retiro", null]]} />
      <h1>Envíos y retiro</h1>
      <p className="sub">Elige cómo recibir tu pedido.</p>
      <div className="cards3">
        <div className="infocard"><h2>Retiro en tienda</h2><p>{STORE_ADDRESS}</p><p>{STORE_HOURS}</p></div>
        <div className="infocard"><h2>Envío a todo Chile</h2><p>Consulta la cobertura para tu dirección. Antes de aceptar la compra, Reyked te informa el costo de despacho por separado, el plazo y el transportista. Si el envío es por pagar, te indicamos a quién se paga.</p></div>
        <div className="infocard"><h2>Medios de pago</h2><p>Reyked te informa el medio de pago disponible al coordinar la solicitud por WhatsApp. Si necesitas factura, indícanos tus datos tributarios.</p></div>
      </div>
      <Human />
    </div>
  );
}
