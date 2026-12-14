import { NextResponse } from "next/server";
import { admin, camiExiste, habilitarCami } from "@/lib/server/auth";

const sinCache = { "Cache-Control": "private, no-store" };

export const GET = admin(async (_req, _ctx, acceso) => {
  if (acceso.rol !== "propietario") return NextResponse.json({ error: "Función reservada a la cuenta principal." }, { status: 403 });
  return NextResponse.json({ activa: await camiExiste() }, { headers: sinCache });
});

export const POST = admin(async (req, _ctx, acceso) => {
  if (acceso.rol !== "propietario") return NextResponse.json({ error: "Función reservada a la cuenta principal." }, { status: 403 });
  const datos = await req.json().catch(() => null) as { password?: unknown; renovar?: unknown } | null;
  const error = await habilitarCami(datos?.password, datos?.renovar === true);
  if (error) return NextResponse.json({ error }, { status: 400 });
  return NextResponse.json({ activa: true }, { headers: sinCache });
});
