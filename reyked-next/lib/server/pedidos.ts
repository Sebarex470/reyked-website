import "server-only";
import crypto from "node:crypto";
import { aplicarInventario, aplicarPrecio, comprable, productoPorId } from "@/data/productos";
import { desglosarProductos } from "@/lib/iva";
import { LEGAL_VERSION } from "@/lib/legal";
import type { Ajustes, Pedido } from "@/lib/tipos";
import { inventarioPublico } from "./inventario";
import { preciosGuardados } from "./precios";
import { getStore } from "./store";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function costosGuardados(): Promise<Record<string, number>> {
  const rows = await getStore().list<{ id: string; costo: number }>("costos");
  return Object.fromEntries(rows.map((r) => [r.id, r.costo]));
}

export async function ajustes(): Promise<Ajustes> {
  return (await getStore().get<Ajustes>("ajustes", "general")) ?? { presupuesto: 0 };
}

/** Valida el pedido del checkout y lo arma con precios y totales calculados en el servidor. */
export async function armarPedido(body: unknown): Promise<Pedido | string> {
  const b = (body ?? {}) as Record<string, unknown>;
  const consentimiento = b.consentimiento as Record<string, unknown> | null | undefined;
  if (consentimiento?.version !== LEGAL_VERSION) return "Actualiza la página y revisa las políticas antes de continuar.";
  if (consentimiento.terminosAceptados !== true || consentimiento.privacidadAutorizada !== true) {
    return "Acepta los términos y autoriza el uso de tus datos para preparar la solicitud.";
  }
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) return "Tu carrito está vacío.";
  const [costos, precios, stock] = await Promise.all([costosGuardados(), preciosGuardados(), inventarioPublico()]);
  const cantidades = new Map<string, number>();
  const items: Pedido["items"] = [];
  for (const raw of b.items as { id?: unknown; q?: unknown; precioNeto?: unknown }[]) {
    const original = typeof raw?.id === "string" && Object.hasOwn(productoPorId, raw.id) ? productoPorId[raw.id] : undefined;
    const p = original ? aplicarInventario(aplicarPrecio(original, precios), stock) : undefined;
    const q = Number(raw?.q);
    if (!p || !comprable(p)) return "Uno de los productos ya no está disponible.";
    if (raw.precioNeto !== undefined && raw.precioNeto !== p.p) return `El precio de "${p.n}" cambió. Revisa el total antes de confirmar.`;
    if (!Number.isInteger(q) || q < 1 || q > 999) return "Cantidad inválida.";
    const cantidad = (cantidades.get(p.id) ?? 0) + q;
    cantidades.set(p.id, cantidad);
    if (cantidad > p.stock) return `Solo quedan ${p.stock} unidades de "${p.n}".`;
    items.push({ id: p.id, n: p.n, q, p: p.p, costo: costos[p.id] ?? 0 });
  }
  const c = (b.cliente ?? {}) as Record<string, unknown>;
  const cliente = { nombre: str(c.nombre, 100), tel: str(c.tel, 30), mail: str(c.mail, 120), rut: str(c.rut, 60) };
  if (!cliente.nombre) return "Escribe tu nombre.";
  if (!/^[+\d][\d\s()-]{6,}$/.test(cliente.tel)) return "Escribe un teléfono válido.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cliente.mail)) return "Escribe un correo válido.";
  const entrega = b.entrega === "envio" ? "envio" : "retiro";
  const dir = entrega === "envio" ? str(b.dir, 200) : "";
  if (entrega === "envio" && !dir) return "Escribe la dirección de despacho.";

  const { sub, iva, total } = desglosarProductos(items);
  const fecha = new Date().toISOString();
  return {
    id: "RK-" + crypto.randomBytes(5).toString("hex").toUpperCase(),
    fecha,
    estado: "Pendiente",
    pago: "Pendiente",
    medioPago: "",
    pagadoEn: "",
    items, sub, iva, total, entrega, dir, cliente,
    consentimiento: { version: LEGAL_VERSION, fecha },
    documento: { tipo: cliente.rut ? "factura" : "boleta", estado: "Por emitir", numero: "", fecha: "", url: "" },
    nota: "",
  };
}
