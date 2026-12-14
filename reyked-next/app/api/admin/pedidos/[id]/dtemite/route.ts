import { NextResponse } from "next/server";
import { admin } from "@/lib/server/auth";
import { aplicarEmision, bloqueosDte, configuracionDte, emisionesDte, enviarDte, prepararDte } from "@/lib/server/dtemite";
import { getStore } from "@/lib/server/store";
import type { Pedido } from "@/lib/tipos";

export const maxDuration = 25;

export const POST = admin(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const config = configuracionDte();
  if (!config) return NextResponse.json({ error: "La emisión de DTEmite aún no está habilitada." }, { status: 503 });
  const datos: unknown = await req.json().catch(() => null);
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) {
    return NextResponse.json({ error: "Revisa los datos de emisión." }, { status: 400 });
  }

  const { id } = await ctx.params;
  const st = getStore();
  if (!(await st.putIfAbsent(bloqueosDte, id, true))) {
    return NextResponse.json({ error: "El documento se está procesando." }, { status: 409 });
  }

  let pedido: Pedido;
  let preparado: Exclude<ReturnType<typeof prepararDte>, string>;
  try {
    const actual = await st.get<Pedido>("pedidos", id);
    if (!actual) return NextResponse.json({ error: "Pedido no existe." }, { status: 404 });
    pedido = actual;
    const resultado = prepararDte(pedido, datos as Record<string, unknown>, config);
    if (typeof resultado === "string") return NextResponse.json({ error: resultado }, { status: 400 });
    preparado = resultado;
    if (!(await st.putIfAbsent(emisionesDte, id, preparado.emision))) {
      return NextResponse.json({ error: "Ya existe una solicitud de emisión para este pedido." }, { status: 409 });
    }
  } finally {
    await st.del(bloqueosDte, id);
  }

  const folio = await enviarDte(preparado);
  if (!folio) {
    return NextResponse.json({ error: "DTEmite no devolvió un folio verificable. Consulta la referencia del pedido en DTEmite antes de emitir otro documento." }, { status: 502 });
  }
  const emitido = { ...preparado.emision, folio };
  await st.put(emisionesDte, id, emitido);
  return NextResponse.json(aplicarEmision(pedido, emitido));
});
