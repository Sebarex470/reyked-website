import { NextResponse } from "next/server";
import { productoPorId } from "@/data/productos";
import { fechaChile, fechaValida } from "@/lib/operacion";
import { fechaMasDias, saldoCuenta, saldoDocumento, seccionesGestion, type GestionCami, type RegistroGestion, type SeccionGestion } from "@/lib/gestion-cami";
import { cantidadesInventario, sincronizarHoja } from "@/lib/server/inventario";
import { admin } from "@/lib/server/auth";
import { getStore, type Store } from "@/lib/server/store";
import type { Pedido } from "@/lib/tipos";

const coll = (seccion: SeccionGestion) => "gestion-cami-" + seccion;
const error = (mensaje: string, status = 400) => NextResponse.json({ error: mensaje }, { status });
const sinCache = { "Cache-Control": "private, no-store" };
const texto = (value: unknown, max = 130) => typeof value === "string" ? value.trim().slice(0, max) : "";
function entero(value: unknown, max = 1_000_000_000) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n <= max ? n : null;
}
async function leer<K extends SeccionGestion>(st: Store, seccion: K): Promise<GestionCami[K]> {
  const filas = await st.list<GestionCami[K][number]>(coll(seccion));
  return filas.sort((a, b) => a.creado.localeCompare(b.creado)) as GestionCami[K];
}

export const GET = admin(async () => {
  const st = getStore();
  const datos = await Promise.all(seccionesGestion.map(async s => [s, await leer(st, s)] as const));
  return NextResponse.json(Object.fromEntries(datos), { headers: sinCache });
});

export const POST = admin(async (req, _ctx, acceso) => {
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  const seccion = b?.seccion as SeccionGestion;
  const id = texto(b?.id, 45);
  if (!b || !seccionesGestion.includes(seccion) || !/^[a-f\d-]{36}$/i.test(id)) return error("Registro inválido.");
  const st = getStore();
  if (!(await st.putIfAbsent("gestion-cami-bloqueo", "registro", true))) return error("Hay otro movimiento en curso. Intenta de nuevo.", 409);
  try {
    const existente = await st.get<RegistroGestion>(coll(seccion), id);
    if (existente) return NextResponse.json(existente, { headers: sinCache });
    const fecha = texto(b.fecha, 10);
    if (!fechaValida(fecha) || fecha > fechaChile()) return error("Ingresa una fecha válida hasta hoy.");
    const base = { id, fecha, creado: new Date().toISOString(), usuario: acceso.rol };

    async function guardar<T extends RegistroGestion>(registro: T) {
      await st.put(coll(seccion), id, registro);
      return NextResponse.json(registro, { status: 201, headers: sinCache });
    }

    switch (seccion) {
      case "documentos": {
        const clase = texto(b.clase);
        const nombre = texto(b.nombre);
        const folio = texto(b.folio);
        const periodo = texto(b.periodo, 7);
        const pedido = texto(b.pedido);
        const importe = entero(b.monto);
        const plazo = entero(b.plazo);
        if (!["cobrar", "pagar", "servicio"].includes(clase) || !nombre || !importe) return error("Completa el nombre y el monto.");
        if (clase !== "servicio" && (!folio || plazo !== 15 && plazo !== 30)) return error("Ingresa el folio y un plazo de 15 o 30 días.");
        if (clase === "servicio" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) return error("Indica el período del servicio.");
        const vence = clase === "servicio" ? texto(b.vence, 10) : fechaMasDias(fecha, plazo!);
        if (!fechaValida(vence)) return error("Fecha de vencimiento inválida.");
        const documentos = await leer(st, "documentos");
        if (documentos.some(d => d.clase === clase && d.nombre.toLowerCase() === nombre.toLowerCase()
          && (clase === "servicio" ? d.periodo === periodo : d.folio === folio))) return error("Ya existe un registro con esos datos.", 409);
        if (pedido) {
          const vinculado = await st.get<Pedido>("pedidos", pedido);
          if (clase !== "cobrar" || !vinculado || vinculado.estado === "Cancelado" || vinculado.pago !== "Pendiente" || importe !== vinculado.total) return error("El pedido debe estar pendiente de pago y coincidir con el monto de la factura.");
          if (documentos.some(d => d.pedido === pedido)) return error("El pedido ya tiene una factura a plazo registrada.", 409);
        }
        return guardar({ ...base, clase, nombre, folio, periodo, pedido, vence, monto: importe });
      }
      case "abonos": {
        const documento = await st.get<GestionCami["documentos"][number]>(coll("documentos"), texto(b.documento));
        const monto = entero(b.monto);
        const referencia = texto(b.referencia);
        if (!documento || !monto || !referencia) return error("Selecciona el documento e ingresa el monto y la referencia.");
        if (fecha < documento.fecha || monto > saldoDocumento(documento, await leer(st, "abonos"))) return error("Revisa la fecha y el saldo pendiente.");
        return guardar({ ...base, documento: documento.id, monto, referencia });
      }
      case "stock": {
        const sku = texto(b.sku);
        const tipo = texto(b.tipo);
        const cantidad = entero(b.cantidad, 1_000_000);
        const referencia = texto(b.referencia);
        const producto = Object.hasOwn(productoPorId, sku) ? productoPorId[sku] : undefined;
        if (!producto || !["entrada", "salida", "devolucion", "conteo"].includes(tipo) || cantidad === null || (tipo !== "conteo" && !cantidad) || !referencia) return error("Completa el producto, la cantidad y el motivo.");
        const stock = cantidadesInventario(await leer(st, "stock"), await sincronizarHoja(st));
        if (tipo === "salida" && cantidad > stock[sku]) return error("El inventario operativo quedaría negativo.");
        return guardar({ ...base, sku, tipo, cantidad, referencia });
      }
      case "comisiones": {
        const pedido = await st.get<Pedido>("pedidos", texto(b.pedido));
        const venta = entero(b.venta), tarjeta = entero(b.tarjeta);
        const referencia = texto(b.referencia);
        const estimadaVenta = entero(b.estimadaVenta), estimadaTarjeta = entero(b.estimadaTarjeta);
        if (!pedido || pedido.estado === "Cancelado" || pedido.pago !== "Pagado" || venta === null || tarjeta === null || !referencia) return error("Elige un pedido pagado, ingresa las comisiones y la referencia. Usa cero cuando no aplique.");
        if (venta + tarjeta > pedido.total) return error("Las comisiones superan el total del pedido.");
        if ((await leer(st, "comisiones")).some(c => c.pedido === pedido.id)) return error("Ese pedido ya tiene una liquidación registrada.", 409);
        return guardar({ ...base, pedido: pedido.id, venta, tarjeta, estimadaVenta, estimadaTarjeta, canal: texto(b.canal), vendedor: texto(b.vendedor), proveedor: texto(b.proveedor), referencia });
      }
      case "cuentas": {
        const nombre = texto(b.nombre, 60);
        const saldoInicial = entero(b.saldoInicial), reserva = entero(b.reserva);
        if (!nombre || saldoInicial === null || reserva === null || reserva > saldoInicial) return error("Revisa el nombre, el saldo conciliado y la reserva.");
        if ((await leer(st, "cuentas")).some(c => c.nombre.toLowerCase() === nombre.toLowerCase())) return error("Ya existe una cuenta con ese nombre.", 409);
        return guardar({ ...base, nombre, saldoInicial, reserva });
      }
      case "repartos": {
        const cuentas = await leer(st, "cuentas");
        const origen = cuentas.find(a => a.id === b.origen);
        const destinos = [{ cuenta: texto(b.destino), monto: entero(b.monto) ?? 0 }];
        if (b.destinoDos) destinos.push({ cuenta: texto(b.destinoDos), monto: entero(b.montoDos) ?? 0 });
        const referencia = texto(b.referencia);
        if (!origen || !referencia || destinos.some(d => !d.monto || d.cuenta === origen.id || !cuentas.some(c => c.id === d.cuenta)) || new Set(destinos.map(d => d.cuenta)).size !== destinos.length) return error("Selecciona cuentas distintas, montos positivos y una referencia.");
        const total = destinos.reduce((s, d) => s + d.monto, 0);
        if (total > saldoCuenta(origen, await leer(st, "repartos")) - origen.reserva) return error("El reparto supera el saldo disponible de la cuenta de origen.");
        return guardar({ ...base, origen: origen.id, destinos, referencia });
      }
    }
  } finally {
    await st.del("gestion-cami-bloqueo", "registro");
  }
});
