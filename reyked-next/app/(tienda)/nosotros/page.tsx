import type { Metadata } from "next";
import { Crumbs } from "@/components/Crumbs";
import { Human } from "@/components/Human";
import { STORE_ADDRESS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Nosotros",
  description: "Reyked es una empresa de Concepción que vende productos de aseo y seguridad industrial con atención personalizada.",
  alternates: { canonical: "/nosotros" },
};

export default function Nosotros() {
  return (
    <div className="wrap page">
      <Crumbs items={[["Inicio", "/"], ["Nosotros", null]]} />
      <h1>Nosotros</h1>
      <div className="about">
        <div>
          <p>Somos Reyked. En nuestro local de {STORE_ADDRESS} atendemos a vecinos, empresas y equipos de mantención de edificios, obras y comercios.</p>
          <p>Si estás reponiendo insumos, trae tu lista o mándala por WhatsApp. Nos sirve saber las medidas y el formato que usas, desde el tamaño de las bolsas de basura hasta el largo de los rollos de papel.</p>
        </div>
        <div className="vm">
          <div><b>Para el aseo diario</b><span>Papeles, químicos de limpieza, paños, mopas, bolsas y contenedores.</span></div>
          <div><b>Para tu equipo y tu espacio</b><span>Guantes, protección auditiva, conos, cintas de demarcación e insumos para embalaje.</span></div>
        </div>
      </div>
      <section className="sec">
        <div className="sec-h"><h2>Así trabajamos</h2></div>
        <ol className="steps3">
          <li className="step3 rv"><b>Cuéntanos qué necesitas</b><span>Dinos si es una bodega, una obra o un local. Te orientamos sin compromiso.</span></li>
          <li className="step3 rv"><b>Elegimos contigo</b><span>Te recomendamos el producto y la cantidad. Si compras por volumen, te cotizamos.</span></li>
          <li className="step3 rv"><b>Retiras o despachamos</b><span>Retiro en {STORE_ADDRESS}, o envío por pagar a todo Chile.</span></li>
        </ol>
      </section>
      <Human />
    </div>
  );
}
