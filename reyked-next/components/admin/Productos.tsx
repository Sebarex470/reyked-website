"use client";

import { useState } from "react";
import { P, aplicarInventario, aplicarPrecio, catName } from "@/data/productos";
import { conIva } from "@/lib/format";
import { api, clp } from "./api";
import type { VistaProps } from "./AdminApp";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function Productos({ datos, recargar, avisar }: VistaProps) {
  const [q, setQ] = useState("");
  const [guardandoPrecio, setGuardandoPrecio] = useState(false);
  const [soloSinCosto, setSoloSinCosto] = useState(false);
  async function guardar(id: string, valor: string) {
    try {
      await api("costos", "PUT", { id, costo: Number(valor) });
      avisar("Costo guardado");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo guardar");
    }
    await recargar();
  }
  async function guardarPrecio(id: string, valor: string) {
    setGuardandoPrecio(true);
    try {
      await api("precios", "PUT", { id, precio: valor === "" ? null : Number(valor) });
      await recargar();
      avisar(valor === "" ? "Precio del catálogo restaurado" : "Precio publicado");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo guardar el precio.");
    } finally {
      setGuardandoPrecio(false);
    }
  }
  const catalogo = P.map(p => aplicarInventario(aplicarPrecio(p, datos.precios), datos.stock));
  const lista = catalogo.filter((p) => (!q || norm(`${p.n} ${p.code}`).includes(norm(q))) && (!soloSinCosto || !(datos.costos[p.id] > 0)));
  const sinCosto = catalogo.filter((p) => p.p > 0 && !(datos.costos[p.id] > 0)).length;
  return (
    <section>
      <h2>Precios de venta y costos</h2>
      <div className="note">
        Carga el <b>costo neto</b> (sin IVA) de cada producto para calcular tu ganancia. Cada pedido guarda el costo vigente al momento de la compra.
        El precio de venta se ingresa neto. Usa 0 para publicar como «a consultar» o deja el campo vacío y guarda para recuperar el precio del catálogo.
        Faltan costos en <b>{sinCosto}</b> productos.
      </div>
      <div className="adm-filters">
        <input type="search" placeholder="Buscar por nombre o código" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="adm-chk"><input type="checkbox" checked={soloSinCosto} onChange={(e) => setSoloSinCosto(e.target.checked)} /> Solo sin costo</label>
      </div>
      <p className="fine">{lista.length} productos</p>
      <div className="adm-scroll">
        <table className="adm-tbl">
          <thead><tr><th>Código</th><th>Producto</th><th>Categoría</th><th className="r">Stock</th><th className="r">Precio neto</th><th className="r">Con IVA</th><th className="r">Costo neto</th><th className="r">Margen</th></tr></thead>
          <tbody>
            {lista.slice(0, 100).map((p) => {
              const costo = datos.costos[p.id] ?? 0;
              const margen = costo > 0 && p.p > 0 ? Math.round(((p.p - costo) / p.p) * 100) : null;
              return (
                <tr key={p.id}>
                  <td className="mono">{p.code}</td><td>{p.n}</td><td>{catName(p.c)}</td><td className="r">{p.stock}</td>
                  <td className="r"><form className="adm-precio" key={`${p.p}-${datos.precios[p.id] ?? "catalogo"}`} onSubmit={e => {
                    e.preventDefault();
                    void guardarPrecio(p.id, String(new FormData(e.currentTarget).get("precio") ?? ""));
                  }}>
                    <input name="precio" type="number" min={0} max={100_000_000} step={1} defaultValue={p.p}
                      aria-label={`Precio neto de ${p.n}`} className="adm-num" disabled={guardandoPrecio} />
                    <button className="btn" type="submit" disabled={guardandoPrecio} aria-label={`Guardar precio de ${p.n}`}>Guardar</button>
                  </form></td>
                  <td className="r">{p.p > 0 ? clp(conIva(p.p)) : "A consultar"}</td>
                  <td className="r"><input type="number" min={0} step={1} defaultValue={costo} key={costo} aria-label={`Costo de ${p.n}`} className="adm-num" onBlur={(e) => Number(e.target.value) !== costo && guardar(p.id, e.target.value)} /></td>
                  <td className="r">{margen === null ? "—" : `${margen}%`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {lista.length > 100 && <p className="fine">Mostrando 100 de {lista.length}: usa el buscador para encontrar el resto.</p>}
    </section>
  );
}
