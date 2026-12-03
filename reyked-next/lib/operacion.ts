import type { Pedido } from "./tipos";

export interface CajaEntrada {
  fecha: string;
  fondo: number;
  ventasMostrador: number;
  otrosIngresos: number;
  salidas: number;
  contado: number;
  nota: string;
}

export interface CierreCaja extends CajaEntrada {
  efectivoPedidos: number;
  otrosMedios: number;
  sinMedio: number;
  esperado: number;
  diferencia: number;
}

export interface Despacho {
  id: string;
  fecha: string;
  comuna: string;
  referencia: string;
  modalidad: "propio" | "courier";
  base: number;
  adicionales: number;
  costo: number;
  recargo: number;
  cobro: number;
}

export interface BencinaJueves {
  id: string;
  fecha: string;
  recorrido: string;
  km: number;
  rendimiento: number;
  litro: number;
  estimado: number;
  real: number | null;
}

export interface Sueldo {
  id: string;
  mes: string;
  persona: string;
  liquido: number;
  pagado: number;
  ultimoPago: string;
}

export interface RegistrosOperacion {
  caja: CierreCaja;
  despachos: Despacho;
  bencina: BencinaJueves;
  sueldos: Sueldo;
}

const dia = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit",
});

export function fechaChile(valor: string | Date = new Date()) {
  const fecha = typeof valor === "string" ? new Date(valor) : valor;
  return Number.isFinite(fecha.getTime()) ? dia.format(fecha) : "";
}

export function fechaValida(valor: unknown): valor is string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(valor + "T00:00:00Z");
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

export function estimarBencina(km: number, rendimiento: number, litro: number) {
  return Math.round(km / rendimiento * litro);
}

export function resumirCobros(pedidos: Pedido[], fecha: string) {
  let efectivoPedidos = 0, otrosMedios = 0, sinMedio = 0;
  for (const pedido of pedidos) {
    if (pedido.pago !== "Pagado" || fechaChile(pedido.pagadoEn || pedido.fecha) !== fecha) continue;
    const medio = pedido.medioPago?.trim().toLowerCase();
    if (medio === "efectivo") efectivoPedidos += pedido.total;
    else if (medio) otrosMedios += pedido.total;
    else sinMedio += pedido.total;
  }
  return { efectivoPedidos, otrosMedios, sinMedio };
}

export function calcularCaja(entrada: CajaEntrada, pedidos: Pedido[]): CierreCaja {
  const cobros = resumirCobros(pedidos, entrada.fecha);
  const esperado = entrada.fondo + entrada.ventasMostrador + entrada.otrosIngresos + cobros.efectivoPedidos - entrada.salidas;
  return { ...entrada, ...cobros, esperado, diferencia: entrada.contado - esperado };
}
