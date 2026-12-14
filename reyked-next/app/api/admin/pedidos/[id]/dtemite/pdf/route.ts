import { NextResponse } from "next/server";
import { admin } from "@/lib/server/auth";
import { configuracionDte, emisionesDte, pdfDte, type EmisionDte } from "@/lib/server/dtemite";
import { getStore } from "@/lib/server/store";

export const GET = admin(async (_req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const config = configuracionDte();
  if (!config) return NextResponse.json({ error: "DTEmite no está habilitado." }, { status: 503 });
  const emision = await getStore().get<EmisionDte>(emisionesDte, id);
  if (!emision?.folio) return NextResponse.json({ error: "Documento no disponible." }, { status: 404 });
  const pdf = await pdfDte(config, emision);
  if (!pdf) return NextResponse.json({ error: "DTEmite no entregó el PDF. Revisa el documento en el portal." }, { status: 502 });
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="DTE-${emision.tipo}-${emision.folio}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
