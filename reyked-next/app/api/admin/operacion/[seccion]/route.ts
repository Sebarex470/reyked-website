import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { calcularCaja, estimarBencina, fechaChile, fechaValida, type RegistrosOperacion } from "@/lib/operacion";
import { admin } from "@/lib/server/auth";
import { getStore } from "@/lib/server/store";
import type { Pedido } from "@/lib/tipos";

type Seccion = keyof RegistrosOperacion;
type Contexto = { params: Promise<{ seccion: string }> };
const colecciones = { caja: "cierres-caja", despachos: "despachos", bencina: "bencina-jueves", sueldos: "sueldos" };
const seccionValida = (valor: string): valor is Seccion => Object.hasOwn(colecciones, valor);
const texto = (v: unknown, max: number) => typeof v === "string" ? v.trim().slice(0, max) : "";
const importe = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000_000;
const positivo = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 100_000;
const uuid = (v: unknown): v is string => typeof v === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(v);
const error = (m: string, status = 400) => NextResponse.json({ error: m }, { status });

export const GET = admin(async (_req, { params }: Contexto, acceso) => {
  const { seccion } = await params;
  if (!seccionValida(seccion)) return error("Sección inexistente.", 404);
  if (acceso.rol !== "propietario" && seccion !== "caja") return error("Disponible solo en la administración principal.", 403);
  const filas = await getStore().list<{ fecha?: string; mes?: string }>(colecciones[seccion]);
  return NextResponse.json(filas.sort((a, b) => (b.fecha ?? b.mes ?? "").localeCompare(a.fecha ?? a.mes ?? "")), {
    headers: { "Cache-Control": "private, no-store" },
  });
});

export const POST = admin(async (req, { params }: Contexto, acceso) => {
  const { seccion } = await params;
  if (!seccionValida(seccion)) return error("Sección inexistente.", 404);
  if (acceso.rol !== "propietario" && seccion !== "caja") return error("Disponible solo en la administración principal.", 403);
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!b || typeof b !== "object" || Array.isArray(b)) return error("Revisa los datos ingresados.");
  const st = getStore();

  if (seccion === "caja") {
    const { fecha, fondo, ventasMostrador, otrosIngresos, salidas, contado } = b;
    if (!fechaValida(fecha) || fecha > fechaChile() || !importe(fondo) || !importe(ventasMostrador) ||
      !importe(otrosIngresos) || !importe(salidas) || !importe(contado)) return error("Completa una fecha válida y los montos de caja.");
    const cierre = calcularCaja({ fecha, fondo, ventasMostrador, otrosIngresos, salidas, contado, nota: texto(b.nota, 250) }, await st.list<Pedido>("pedidos"));
    if (cierre.sinMedio > 0) return error("Asigna el medio de pago a todos los pedidos pagados antes de cerrar.", 409);
    const creado = await st.putIfAbsent(colecciones.caja, fecha, cierre);
    if (!creado) return error("Ya existe un cierre para este día.", 409);
    return NextResponse.json(cierre, { status: 201 });
  }

  const { id } = b;
  if (!uuid(id)) return error("Identificador inválido.");
  if (seccion === "sueldos") {
    const { mes, liquido, pagado } = b;
    const persona = texto(b.persona, 100);
    const ultimoPago = b.ultimoPago === "" ? "" : b.ultimoPago;
    if (typeof mes !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) || !persona || !importe(liquido) || liquido === 0 ||
      !importe(pagado) || pagado > liquido || (pagado > 0 && (!fechaValida(ultimoPago) || ultimoPago > fechaChile())) ||
      (pagado === 0 && ultimoPago !== "")) return error("Revisa el mes, el monto líquido y la fecha del pago registrado.");
    const sueldo = { id, mes, persona, liquido, pagado, ultimoPago };
    const nombre = persona.normalize("NFC").toLocaleLowerCase("es-CL").replace(/\s+/g, " ");
    const clave = createHash("sha256").update(`${mes}:${nombre}`).digest("hex");
    const actual = await st.get<RegistrosOperacion["sueldos"]>(colecciones.sueldos, clave);
    if (actual?.id === id) {
      await st.put(colecciones.sueldos, clave, sueldo);
    } else if (actual || !await st.putIfAbsent(colecciones.sueldos, clave, sueldo)) {
      return error("Ya hay un sueldo para esta persona y mes. Ábrelo desde el historial para actualizarlo.", 409);
    }
    return NextResponse.json(sueldo);
  }

  const { fecha, km, rendimiento, litro } = b;
  if (!fechaValida(fecha)) return error("Ingresa una fecha válida.");
  if (seccion === "bencina") {
    const { real } = b;
    const recorrido = texto(b.recorrido, 120);
    if (new Date(fecha + "T00:00:00Z").getUTCDay() !== 4) return error("El registro de bencina debe corresponder a un jueves.");
    if (!recorrido || !positivo(km) || !positivo(rendimiento) || !importe(litro) || litro === 0 ||
      (real !== null && !importe(real))) return error("Completa recorrido, kilómetros, rendimiento y precio por litro.");
    const estimado = estimarBencina(km, rendimiento, litro);
    if (!importe(estimado)) return error("Revisa el costo estimado del recorrido.");
    const registro = { id, fecha, recorrido, km, rendimiento, litro, estimado, real };
    await st.put(colecciones.bencina, id, registro);
    return NextResponse.json(registro);
  }

  const { modalidad, adicionales, recargo, tarifaCourier } = b;
  const comuna = texto(b.comuna, 80);
  const referencia = texto(b.referencia, 50);
  if (!comuna || !importe(adicionales) || !importe(recargo) || (modalidad !== "propio" && modalidad !== "courier")) {
    return error("Completa la comuna, modalidad y los montos.");
  }
  let base: number;
  if (modalidad === "propio") {
    if (!positivo(km) || !positivo(rendimiento) || !importe(litro) || litro === 0) return error("Completa kilómetros, rendimiento y precio por litro.");
    base = estimarBencina(km, rendimiento, litro);
  } else {
    if (!importe(tarifaCourier)) return error("Ingresa la tarifa del courier.");
    base = tarifaCourier;
  }
  const costo = base + adicionales;
  const cobro = costo + recargo;
  if (!importe(cobro)) return error("El monto del despacho está fuera de rango.");
  const despacho = { id, fecha, comuna, referencia, modalidad, base, adicionales, costo, recargo, cobro };
  await st.put(colecciones.despachos, id, despacho);
  return NextResponse.json(despacho);
});
