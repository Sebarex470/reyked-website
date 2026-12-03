import { NextResponse } from "next/server";
import { productoPorId } from "@/data/productos";
import { admin } from "@/lib/server/auth";
import { getStore } from "@/lib/server/store";

export const PUT = admin(async req => {
  const payload = await req.json().catch(() => null) as { id?: unknown; precio?: unknown } | null;
  if (!payload || typeof payload.id !== "string" || !Object.hasOwn(productoPorId, payload.id)) {
    return NextResponse.json({ error: "Producto no existe." }, { status: 404 });
  }

  const { id, precio } = payload;
  const st = getStore();
  if (precio === null) {
    await st.del("precios-venta", id);
  } else {
    if (typeof precio !== "number" || !Number.isInteger(precio) || precio < 0 || precio > 100_000_000) {
      return NextResponse.json({ error: "Ingresa un precio neto válido en pesos enteros." }, { status: 400 });
    }
    await st.put("precios-venta", id, { id, precio });
  }
  return NextResponse.json({ id, precio });
});
