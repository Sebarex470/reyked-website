import Link from "next/link";
import { inventarioPublico } from "@/lib/server/inventario";
import { preciosPublicos } from "@/lib/server/precios";
import { CATS_ACTIVAS, P, aplicarInventario, aplicarPrecio, seleccionarDestacados } from "@/data/productos";
import { clp, conIva } from "@/lib/format";
import { STORE_ADDRESS, STORE_HOURS, WHATSAPP_URL } from "@/lib/site";
import { ProductImage } from "@/components/ProductImage";
import { HeroGrid } from "@/components/HeroGrid";
import { FeaturedCarousel } from "@/components/FeaturedCarousel";

const fotos: Record<string,string> = {
  aseo:"RK0969", construccion:"RK0607", contenedores:"RK0604", carga:"RK0387",
  industrial:"RK0162", vial:"RK0411", otros:"RK0913"
};

export default async function Inicio() {
  const [precios, stock] = await Promise.all([preciosPublicos(), inventarioPublico()]);
  const productos = P.map(p => aplicarInventario(aplicarPrecio(p, precios), stock));
  const destacados = seleccionarDestacados(productos);
  const portada = productos.find(p => p.code === "RK0642") ?? destacados[0];
  return (
    <div className="wrap local-rk">
      <HeroGrid>
        <div className="presentacion">
          <Link className="ubicacion" href="/envios">
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
            {STORE_ADDRESS}
          </Link>
          <h1>Aseo y seguridad para tu negocio</h1>
          <p>¿Tienes una lista de insumos? Envíanos las cantidades por WhatsApp y te cotizamos el pedido completo.</p>
          <div className="btnrow">
            <Link className="btn primary" href="/tienda">Ver productos</Link>
            <a className="btn" href={WHATSAPP_URL+"?text="+encodeURIComponent("Hola Reyked, quiero cotizar esta lista de insumos.")} target="_blank" rel="noopener">Cotizar mi lista</a>
          </div>
        </div>
        {portada && <Link className="foto-local" href={"/producto/"+portada.id}>
          <ProductImage p={portada} sizes="(max-width:760px) 100vw, 600px" priority />
          <div><strong>{portada.n}</strong>
            <span>{portada.stock <= 0 ? "Ver disponibilidad" : portada.p ? clp(conIva(portada.p))+" con IVA" : "Cotizar"} →</span>
          </div>
        </Link>}
      </HeroGrid>
      <section className="sec familias">
        <div className="sec-h"><h2>Compra por categoría</h2><Link href="/tienda">Ver catálogo →</Link></div>
        <div className="familias-lista">
          {CATS_ACTIVAS.map(c => {
            const p = productos.find(p => p.code === fotos[c.k]) ?? productos.find(p => p.c === c.k)!;
            return <Link href={"/tienda/"+c.k} key={c.k}>
              <span aria-hidden="true"><ProductImage p={p} sizes="92px" /></span>{c.n}
            </Link>;
          })}
        </div>
      </section>
      {destacados.length > 0 && <FeaturedCarousel productos={destacados} />}
      <section className="visitanos">
        <div><h2>Retira en {STORE_ADDRESS}</h2><p>{STORE_HOURS}</p></div>
        <Link href="/envios">Consultar despachos a regiones →</Link>
      </section>
    </div>
  );
}
