export interface RegistroGestion {
  id: string;
  fecha: string;
  creado: string;
  usuario: "cami" | "propietario";
}
export type ClaseDocumento = "cobrar" | "pagar" | "servicio";
export interface Vencimiento extends RegistroGestion {
  clase: ClaseDocumento;
  nombre: string;
  folio: string;
  periodo: string;
  pedido: string;
  vence: string;
  monto: number;
}
export interface Abono extends RegistroGestion {
  documento: string;
  monto: number;
  referencia: string;
}
export interface MovimientoStock extends RegistroGestion {
  sku: string;
  tipo: "entrada" | "salida" | "devolucion" | "conteo";
  cantidad: number;
  referencia: string;
}
export interface Comision extends RegistroGestion {
  pedido: string;
  venta: number;
  tarjeta: number;
  estimadaVenta: number | null;
  estimadaTarjeta: number | null;
  canal: string;
  vendedor: string;
  proveedor: string;
  referencia: string;
}
export interface CuentaGestion extends RegistroGestion {
  nombre: string;
  saldoInicial: number;
  reserva: number;
}
export interface Reparto extends RegistroGestion {
  origen: string;
  destinos: { cuenta: string; monto: number }[];
  referencia: string;
}
export interface GestionCami {
  documentos: Vencimiento[];
  abonos: Abono[];
  stock: MovimientoStock[];
  comisiones: Comision[];
  cuentas: CuentaGestion[];
  repartos: Reparto[];
}

export const seccionesGestion = ["documentos", "abonos", "stock", "comisiones", "cuentas", "repartos"] as const;
export type SeccionGestion = (typeof seccionesGestion)[number];

export function stockActual(inicial: number, movimientos: MovimientoStock[]) {
  return [...movimientos].sort((a, b) => a.creado.localeCompare(b.creado) || a.id.localeCompare(b.id))
    .reduce((saldo, m) => m.tipo === "conteo" ? m.cantidad : saldo + (m.tipo === "salida" ? -m.cantidad : m.cantidad), inicial);
}
export function saldoDocumento(documento: Vencimiento, abonos: Abono[]) {
  return documento.monto - abonos.filter(a => a.documento === documento.id).reduce((s, a) => s + a.monto, 0);
}
export function fechaMasDias(fecha: string, dias: number) {
  const d = new Date(fecha + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export function estadoVencimiento(documento: Vencimiento, saldo: number, hoy: string) {
  if (saldo <= 0) return "Pagado";
  if (documento.vence < hoy) return "Vencido";
  if (documento.vence === hoy) return "Vence hoy";
  if (documento.vence <= fechaMasDias(hoy, 1)) return "Vence mañana";
  if (documento.vence <= fechaMasDias(hoy, 7)) return "Vence esta semana";
  return "Pendiente";
}
export function saldoCuenta(cuenta: CuentaGestion, repartos: Reparto[]) {
  return repartos.reduce((saldo, r) => saldo + r.destinos.reduce((s, d) => s + (
    r.origen === cuenta.id ? -d.monto : d.cuenta === cuenta.id ? d.monto : 0), 0), cuenta.saldoInicial);
}
