import { fechaMasDias, type MovimientoStock } from "./gestion-cami";
import { P } from "@/data/productos";

export type Politica = { minimo: number; dias: number };
export const inicial: Politica = { minimo: 5, dias: 7 };
export interface Riesgo {
  id: string;
  unidades: number;
  dias: number | null;
  estado: "Agotado" | "Stock bajo" | "Por agotarse";
  contado: boolean;
}
export interface Revision {
  riesgos: Riesgo[];
  politica: Politica;
  stock: Record<string, number>;
  errorHoja?: string;
  destinos: { nombre: string; telefono: string }[];
}

// Pronóstico por media móvil ponderada de cuatro semanas. Dos días distintos de
// salidas como mínimo para evitar extrapolar un único pedido grande.
export function evaluar(stock: Record<string, number>, movimientos: MovimientoStock[], contados: string[], politica: Politica, hoy: string) {
  const registrados = new Set(contados);
  const pesos = new Map(Array.from({length:28}, (_, i) => [fechaMasDias(hoy, -i), 4 - Math.floor(i / 7)]));
  const historial = new Map<string, { suma: number; fechas: Set<string> }>();
  for (const m of movimientos) {
    if (m.tipo === "conteo") registrados.add(m.sku);
    const peso = pesos.get(m.fecha);
    if (!peso || m.tipo !== "salida" || m.cantidad <= 0) continue;
    const h = historial.get(m.sku) ?? { suma: 0, fechas: new Set<string>() };
    h.suma += peso * m.cantidad;
    h.fechas.add(m.fecha);
    historial.set(m.sku, h);
  }
  const riesgos: Riesgo[] = [];
  for (const p of P) {
    const unidades = stock[p.id];
    const h = historial.get(p.id);
    const dias = h && h.fechas.size >= 2 ? Math.ceil(Math.max(0, unidades) * 70 / h.suma) : null;
    if (unidades <= politica.minimo || (dias !== null && dias <= politica.dias)) {
      riesgos.push({ id: p.id, unidades, dias, contado: registrados.has(p.id),
        estado: unidades <= 0 ? "Agotado" : unidades <= politica.minimo ? "Stock bajo" : "Por agotarse" });
    }
  }
  return riesgos.sort((a,b) => Number(b.contado)-Number(a.contado) ||
    Number(a.unidades>0)-Number(b.unidades>0) || (a.dias ?? Infinity)-(b.dias ?? Infinity) || a.unidades-b.unidades);
}
