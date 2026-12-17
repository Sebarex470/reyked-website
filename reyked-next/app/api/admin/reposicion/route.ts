import { NextResponse } from "next/server";
import { admin } from "@/lib/server/auth";
import { cantidadesInventario, sincronizarHoja } from "@/lib/server/inventario";
import { getStore } from "@/lib/server/store";
import { fechaChile } from "@/lib/operacion";
import type { MovimientoStock } from "@/lib/gestion-cami";
import { evaluar, inicial, type Politica, type Revision } from "@/lib/reposicion";

const headers = { "Cache-Control": "private, no-store" };
export const GET = admin(async () => {
  const st = getStore();
  const [hoja, movimientos, config] = await Promise.all([
    sincronizarHoja(st), st.list<MovimientoStock>("gestion-cami-stock"), st.get<Politica>("reposicion","politica")
  ]);
  const politica = config ?? inicial;
  const stock = cantidadesInventario(movimientos, hoja);
  const riesgos = evaluar(stock, movimientos, Object.keys(hoja?.filas ?? {}), politica, fechaChile());
  const numeros = (process.env.REYKED_ALERTAS_WA ?? "").split(",").map(s=>s.trim());
  const destinos = numeros.length===3 && numeros.every(n=>/^569[0-9]{8}$/.test(n))
    ? numeros.map((telefono,i)=>({nombre:["Kelly","Cami","Seba"][i],telefono})) : [];
  return NextResponse.json<Revision>({ destinos, riesgos, stock, politica, errorHoja: hoja?.error }, { headers });
});

export const PUT = admin(async req => {
  const { minimo, dias } = await req.json().catch(() => null) ?? {};
  if (!Number.isInteger(minimo) || minimo < 0 || minimo > 1000000 || !Number.isInteger(dias) || dias < 1 || dias > 90) {
    return NextResponse.json({error:"Ingresa un mínimo de 0 a 1.000.000 y un plazo de 1 a 90 días."}, {status:400});
  }
  await getStore().put("reposicion", "politica", { minimo, dias });
  return NextResponse.json({ minimo, dias }, { headers });
});
