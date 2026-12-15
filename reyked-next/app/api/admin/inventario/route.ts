import { NextResponse } from "next/server";
import { admin } from "@/lib/server/auth";
import { configurarHoja, inventarioPublico, leerUrlHoja, sincronizarHoja, urlHoja } from "@/lib/server/inventario";
import { getStore } from "@/lib/server/store";

export const GET = admin(async () => {
  const hoja = await sincronizarHoja(getStore());
  const stock = await inventarioPublico();
  return NextResponse.json({
    stock, hoja: hoja ? { url: urlHoja(hoja), ultimaSync: hoja.ultimaSync, error: hoja.error } : null,
  }, { headers: { "Cache-Control": "private, no-store" } });
});

export const PUT = admin(async (req, _ctx, acceso) => {
  if (acceso.rol !== "propietario") return NextResponse.json({ error: "La cuenta principal vincula la planilla." }, { status: 403 });
  const body = await req.json().catch(() => null);
  const hoja = leerUrlHoja(body?.url);
  if (!hoja) return NextResponse.json({ error: "Pega el enlace de la pestaña Inventario de Google Sheets." }, { status: 400 });
  const st = getStore();
  if (!(await st.putIfAbsent("gestion-cami-bloqueo", "inventario-google", true))) {
    return NextResponse.json({ error: "Hay una sincronización en curso. Vuelve a intentar." }, { status: 409 });
  }
  try {
    await configurarHoja(st, hoja);
    return NextResponse.json({ url: urlHoja(hoja) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo leer la hoja." }, { status: 400 });
  } finally {
    await st.del("gestion-cami-bloqueo", "inventario-google");
  }
});
