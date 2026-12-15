import { NextResponse } from "next/server";
import { admin } from "@/lib/server/auth";
import { ajustes, costosGuardados } from "@/lib/server/pedidos";
import { preciosGuardados } from "@/lib/server/precios";
import { configuracionDte, pedidosConEmision } from "@/lib/server/dtemite";
import { inventarioPublico } from "@/lib/server/inventario";
import { getStore } from "@/lib/server/store";
import type { DatosAdmin, Gasto, Pedido } from "@/lib/tipos";

export const GET = admin(async (_req, _ctx, acceso) => {
  const st = getStore();
  const principal = acceso.rol === "propietario";
  const [pedidos, gastos, aj, costos, precios, stock] = await Promise.all([
    st.list<Pedido>("pedidos"), principal ? st.list<Gasto>("gastos") : [], principal ? ajustes() : { presupuesto: 0 },
    costosGuardados(), preciosGuardados(), inventarioPublico(),
  ]);
  pedidos.sort((a, b) => b.fecha.localeCompare(a.fecha));
  gastos.sort((a, b) => b.fecha.localeCompare(a.fecha));
  const datos: DatosAdmin = { pedidos: await pedidosConEmision(st, pedidos), gastos, ajustes: aj, costos, precios, stock, dtemiteDisponible: Boolean(configuracionDte()), puedeGestionarAcceso: principal };
  return NextResponse.json(datos);
});
