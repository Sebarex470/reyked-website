import { NextResponse, type NextRequest } from "next/server";
import { normalizarCodigo } from "@/lib/codigo-producto";
import { transmitirLectura } from "@/lib/server/lector";

export async function POST(req: NextRequest) {
  if (req.headers.get("x-requested-with") !== "reyked") {
    return NextResponse.json({ error: "Solicitud no permitida." }, { status: 403 });
  }
  const datos = await req.json().catch(() => null);
  let lectura;
  if (datos?.codigo !== undefined) {
    const codigo = normalizarCodigo(datos.codigo);
    if (!codigo || typeof datos.id !== "string" || !/^[a-f0-9-]{36}$/.test(datos.id)) {
      return NextResponse.json({ error: "Ingresa un SKU o código de barras válido." }, { status: 400 });
    }
    lectura = { id: datos.id, codigo };
  }
  try {
    const activo = await transmitirLectura(datos?.token, lectura);
    return activo ? NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } })
      : NextResponse.json({ error: "El vínculo terminó. Abre un nuevo QR en Inventario." }, { status: 410 });
  } catch {
    return NextResponse.json({ error: "No se pudo conectar con el inventario." }, { status: 503 });
  }
}
