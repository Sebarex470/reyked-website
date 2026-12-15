import { NextResponse } from "next/server";
import { productoPorId } from "@/data/productos";
import { normalizarCodigo, productoPorSku } from "@/lib/codigo-producto";
import { admin, adminPrincipal } from "@/lib/server/auth";
import { getStore } from "@/lib/server/store";

const coleccion = "codigos-de-barras";

export const GET = admin(async req => {
  const codigo = normalizarCodigo(req.nextUrl.searchParams.get("codigo"));
  if (!codigo) return NextResponse.json({ error: "Código inválido." }, { status: 400 });

  const directo = productoPorSku(codigo);
  const producto = directo?.id ?? await getStore().get<string>(coleccion, codigo);
  return NextResponse.json({ producto, asociado: Boolean(producto && !directo) }, {
    headers: { "Cache-Control": "private, no-store" },
  });
});

export const PUT = adminPrincipal(async req => {
  const datos = await req.json().catch(() => null);
  const codigo = normalizarCodigo(datos?.codigo);
  if (!codigo || typeof datos?.producto !== "string" || !Object.hasOwn(productoPorId, datos.producto)) {
    return NextResponse.json({ error: "Selecciona un producto y un código válido." }, { status: 400 });
  }
  if (productoPorSku(codigo)) {
    return NextResponse.json({ error: "Ese código ya es un SKU del catálogo." }, { status: 409 });
  }
  const st = getStore();
  const guardado = await st.putIfAbsent(coleccion, codigo, datos.producto);
  if (!guardado && await st.get(coleccion, codigo) !== datos.producto) {
    return NextResponse.json({ error: "Este código ya está asociado a otro producto." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
});

export const DELETE = adminPrincipal(async req => {
  const codigo = normalizarCodigo((await req.json().catch(() => null))?.codigo);
  if (!codigo) return NextResponse.json({ error: "Código inválido." }, { status: 400 });
  await getStore().del(coleccion, codigo);
  return NextResponse.json({ ok: true });
});
